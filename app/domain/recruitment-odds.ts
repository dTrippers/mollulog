// The exact distribution of the pulls until every target of a recruitment is obtained, for the recruitment
// simulator. It follows the same rules as a ten-pull drawn on the screen (`simulateCallChargeTenPull` and
// `drawRecruitmentTenPull`), pull by pull:
//
// - The active pickup is chosen at the start of each ten-pull and stays for all ten pulls: the earliest pickup
//   target not obtained yet; with none left, the last active pickup (the event's first pickup when no target
//   is a pickup).
// - An ordinary pull gives the active pickup at its own rate and any other student at the rate left in its
//   tier: the ★3 share of the slot (the active pickup's share taken out) over the tier's pool without the
//   active pickup. The ten-pull's last slot has no ★1.
// - call_charge_v1: the stack of the active pickup's scope rises by one per pull. Its 100th pull gives the active
//   pickup or else a ★3 student of the pool (each equally likely), the 200th always gives the active pickup, and
//   an active pickup resets the stack. The other scope's stack stays until a pickup of that scope is active.
// - legacy_points: there is no stack, and every 200 pulls exchange the earliest pickup target not obtained yet.
// - A run ends when every target is obtained, and the rest of that ten-pull is still billed.
//
// Obtaining one target off-rate while another pickup is recruited is part of the walk, so the pickups of
// different scopes and the non-pickup targets all depend on each other as they do in a real run. The walk is
// over states (pickup targets obtained, non-pickup targets obtained per tier, active pickup, stacks), so the
// result is exact, not sampled, and its cost grows with the number of pickup targets, not with the number of
// non-pickup targets (those of one tier are interchangeable).

import { CALL_CHARGE_CEILING, CALL_CHARGE_MIDPOINT } from "~/domain/recruitment-call-charge-simulation";
import {
  getRecruitmentChargeScope,
  normalizeRecruitmentCharge,
  type RecruitmentChargeScope,
  type RecruitmentRuleSet,
} from "~/domain/recruitment-cost";
import {
  createDefaultRecruitmentRateTable,
  type RecruitmentPoolSnapshot,
  type RecruitmentSlotRate,
} from "~/domain/recruitment-simulator";

const PULLS_PER_BATCH = 10;
const LEGACY_EXCHANGE_INTERVAL = 200;
const STACK_VALUES = CALL_CHARGE_CEILING;
// The stack the other scope was left at by an earlier active pickup, 0 to 9: that pickup was obtained in the ten-pull
// that ended just before, and the ten-pull's remaining pulls raised the stack. 10 stands for the start stack.
const OTHER_STACK_START = 10;
const OTHER_STACK_VALUES = OTHER_STACK_START + 1;
// Masses below this are dropped; they cannot add up to anything visible.
const MIN_MASS = 1e-20;
// The walk stops when this little probability is left.
const END_MASS = 1e-13;

type Tier = 1 | 2 | 3;
const TIERS: Tier[] = [1, 2, 3];

type ActivePickup = {
  uid: string;
  tier: 2 | 3;
  scope: RecruitmentChargeScope | null;
  pickupRate: number;
  // The rate of one student of each tier, other than this pickup, in an ordinary slot and in a last slot.
  normalRates: Record<Tier, number>;
  lastRates: Record<Tier, number>;
  // The chance that a stack-100 pull that misses the active pickup gives one given other ★3 student.
  midpointRate: number;
};

type Edge = { dest: Node | null; probability: number };

type SlotTransitions = { hit: number; edges: Edge[]; stay: number };

type Node = {
  pickupMask: number;
  // Mixed-radix index of how many non-pickup targets of each tier are obtained.
  countIndex: number;
  activeId: number;
  otherStack: number;
  current: Float64Array;
  next: Float64Array;
  stamp: number;
  // The destination of the active pickup being drawn; null once every target is obtained.
  hit: Node | null;
  normal: SlotTransitions;
  last: SlotTransitions;
  midpointMiss: SlotTransitions;
  boundary: BoundaryStep | null;
  exchange: BoundaryStep | null;
};

// What happens to a node's mass at the start of a ten-pull: a new active pickup, which may swap the stacks.
type BoundaryStep =
  | { kind: "stay" }
  | { kind: "move"; dest: Node | null }
  // The other scope's stack becomes the active one, so the destination depends on the stack the old scope is at.
  | { kind: "swap"; dests: (Node | null)[]; newStack: number };

export type OddsEngineInput = {
  snapshot: RecruitmentPoolSnapshot;
  ruleSet: RecruitmentRuleSet;
  /** Student uids in recruiting order, without duplicates. */
  targets: readonly string[];
  /** Stacks the recruitment starts from; ignored under `legacy_points`. */
  stacks: Record<RecruitmentChargeScope, number>;
  /** The walk stops at this many pulls; later completions are left out. */
  maxPulls: number;
};

export type OddsEngineResult = {
  /** P(every target is obtained at exactly this many pulls), indexed by pulls. */
  distribution: number[];
  /**
   * P(the last target comes at exactly this pull), indexed by pulls: `distribution` before its completions are billed at
   * the end of their ten-pull. A legacy exchange counts at its own pull count.
   */
  obtainedAt: number[];
  /** The pull count the walk went up to; every completion up to it is in `distribution`. */
  coveredPulls: number;
};

function tierKey(tier: Tier): keyof RecruitmentSlotRate {
  return `tier${tier}`;
}

function buildActivePickup(snapshot: RecruitmentPoolSnapshot, uid: string, callCharge: boolean): ActivePickup {
  const pickup = snapshot.pickupStudents.find((student) => student.uid === uid);
  if (!pickup) throw new Error(`${uid} is not a pickup of ${snapshot.recruitmentGroupUid}`);
  if (pickup.initialTier !== 2 && pickup.initialTier !== 3) {
    throw new Error(`pickup ${uid} must be a ★2 or ★3 student`);
  }
  const scope = getRecruitmentChargeScope(pickup.recruitmentType);
  if (callCharge && !scope)
    throw new Error(`pickup ${uid} has no call-charge scope for type ${pickup.recruitmentType}`);

  const table = createDefaultRecruitmentRateTable(snapshot, uid);
  const pickupRate = table.pickupRates[uid] ?? 0;
  const pools: Record<Tier, readonly { uid: string }[]> = {
    1: snapshot.nonPickupStudentsByTier.tier1,
    2: snapshot.nonPickupStudentsByTier.tier2,
    3: snapshot.nonPickupStudentsByTier.tier3,
  };
  const poolWithoutActive = (tier: Tier) => Math.max(1, pools[tier].filter((student) => student.uid !== uid).length);
  const perStudent = (slot: RecruitmentSlotRate): Record<Tier, number> => {
    const rate = (tier: Tier) =>
      Math.max(0, slot[tierKey(tier)] - (tier === pickup.initialTier ? pickupRate : 0)) / poolWithoutActive(tier);
    return { 1: rate(1), 2: rate(2), 3: rate(3) };
  };
  return {
    uid,
    tier: pickup.initialTier,
    scope,
    pickupRate,
    normalRates: perStudent(table.normalSlot),
    lastRates: perStudent(table.guaranteedSlot),
    midpointRate: 0.5 / poolWithoutActive(3),
  };
}

/**
 * The distribution of the pulls until every target is obtained, with the given stacks and targets. Pickup
 * targets must be ★2 or ★3 pickups of the snapshot; any other target must be in the snapshot's pool.
 */
export function computeRecruitmentCompletionDistribution(input: OddsEngineInput): OddsEngineResult {
  const { snapshot, ruleSet, targets } = input;
  // Completions are billed at ten-pull ends, so the walk ends on one.
  const maxPulls = Math.ceil(input.maxPulls / PULLS_PER_BATCH) * PULLS_PER_BATCH;
  const callCharge = ruleSet === "call_charge_v1";
  const stackValues = callCharge ? STACK_VALUES : 1;

  // Sort the targets into pickups (in order) and, by tier, the non-pickup students.
  const pickupTargets: { uid: string; tier: 2 | 3; scope: RecruitmentChargeScope | null }[] = [];
  const nonPickupCount: Record<Tier, number> = { 1: 0, 2: 0, 3: 0 };
  const pool: Record<Tier, readonly { uid: string }[]> = {
    1: snapshot.nonPickupStudentsByTier.tier1,
    2: snapshot.nonPickupStudentsByTier.tier2,
    3: snapshot.nonPickupStudentsByTier.tier3,
  };
  const builtPickups = new Map<string, ActivePickup>();
  for (const uid of targets) {
    if (snapshot.pickupStudents.some((student) => student.uid === uid)) {
      const active = buildActivePickup(snapshot, uid, callCharge);
      builtPickups.set(uid, active);
      pickupTargets.push({ uid, tier: active.tier, scope: active.scope });
      continue;
    }
    const tier = TIERS.find((candidate) => pool[candidate].some((student) => student.uid === uid));
    if (!tier) throw new Error(`target ${uid} is neither a pickup nor in the pool of ${snapshot.recruitmentGroupUid}`);
    nonPickupCount[tier] += 1;
  }

  const pickupCount = pickupTargets.length;
  const fullPickupMask = (1 << pickupCount) - 1;
  const stride: Record<Tier, number> = {
    1: 1,
    2: nonPickupCount[1] + 1,
    3: (nonPickupCount[1] + 1) * (nonPickupCount[2] + 1),
  };
  const countStates = stride[3] * (nonPickupCount[3] + 1);
  const fullCountIndex = countStates - 1;
  const obtainedOfTier = (countIndex: number, tier: Tier) =>
    Math.floor(countIndex / stride[tier]) % (nonPickupCount[tier] + 1);

  // The students that can be active: each pickup target, or the event's first pickup when no target is one.
  const idlePickup = snapshot.pickupStudents[0];
  if (!idlePickup) throw new Error(`recruitment ${snapshot.recruitmentGroupUid} has no pickup to recruit`);
  const actives = (pickupCount > 0 ? pickupTargets.map(({ uid }) => uid) : [idlePickup.uid]).map(
    (uid) => builtPickups.get(uid) ?? buildActivePickup(snapshot, uid, callCharge),
  );
  const activeCount = actives.length;

  const startStacks = {
    regular: callCharge ? normalizeRecruitmentCharge(input.stacks.regular) : 0,
    limited: callCharge ? normalizeRecruitmentCharge(input.stacks.limited) : 0,
  };

  const isComplete = (pickupMask: number, countIndex: number) =>
    pickupMask === fullPickupMask && countIndex === fullCountIndex;

  // Whether a pickup target of the other scope is still to come, so the other scope's stack matters.
  const otherStackMatters = (pickupMask: number, activeId: number) => {
    const scope = actives[activeId]?.scope;
    if (!callCharge || !scope) return false;
    return pickupTargets.some((target, index) => !(pickupMask & (1 << index)) && target.scope !== scope);
  };
  const normalizeOtherStack = (pickupMask: number, activeId: number, otherStack: number) =>
    otherStackMatters(pickupMask, activeId) ? otherStack : 0;

  // The pickup recruited in a ten-pull that starts with these targets obtained.
  const selectActive = (pickupMask: number, activeId: number) => {
    for (let index = 0; index < pickupCount; index += 1) if (!(pickupMask & (1 << index))) return index;
    return activeId;
  };

  const nodes = new Map<number, Node>();
  const pending: Node[] = [];
  const getNode = (pickupMask: number, countIndex: number, activeId: number, otherStack: number): Node | null => {
    if (isComplete(pickupMask, countIndex)) return null;
    const normalizedOther = normalizeOtherStack(pickupMask, activeId, otherStack);
    const key =
      ((pickupMask * countStates + countIndex) * activeCount + activeId) * OTHER_STACK_VALUES + normalizedOther;
    let node = nodes.get(key);
    if (!node) {
      node = {
        pickupMask,
        countIndex,
        activeId,
        otherStack: normalizedOther,
        current: new Float64Array(stackValues),
        next: new Float64Array(stackValues),
        stamp: -1,
        hit: null,
        normal: { hit: 0, edges: [], stay: 1 },
        last: { hit: 0, edges: [], stay: 1 },
        midpointMiss: { hit: 0, edges: [], stay: 1 },
        boundary: null,
        exchange: null,
      };
      nodes.set(key, node);
      pending.push(node);
    }
    return node;
  };

  // Resolves what a node's pulls lead to.
  const linkNode = (node: Node) => {
    const active = actives[node.activeId]!;
    const activeIsUnobtainedTarget = pickupCount > 0 && !(node.pickupMask & (1 << node.activeId));
    node.hit = activeIsUnobtainedTarget
      ? getNode(node.pickupMask | (1 << node.activeId), node.countIndex, node.activeId, node.otherStack)
      : node;

    // Every other target still to come, with the node it leads to.
    const others: { dest: Node | null; tier: Tier; weight: number }[] = [];
    pickupTargets.forEach((target, index) => {
      if (index === node.activeId || node.pickupMask & (1 << index)) return;
      others.push({
        dest: getNode(node.pickupMask | (1 << index), node.countIndex, node.activeId, node.otherStack),
        tier: target.tier,
        weight: 1,
      });
    });
    for (const tier of TIERS) {
      const unobtained = nonPickupCount[tier] - obtainedOfTier(node.countIndex, tier);
      if (unobtained <= 0) continue;
      others.push({
        dest: getNode(node.pickupMask, node.countIndex + stride[tier], node.activeId, node.otherStack),
        tier,
        weight: unobtained,
      });
    }

    const transitions = (rates: Record<Tier, number>): SlotTransitions => {
      const edges = others
        .map(({ dest, tier, weight }) => ({ dest, probability: rates[tier] * weight }))
        .filter(({ probability }) => probability > 0);
      const hit = active.pickupRate;
      const stay = 1 - hit - edges.reduce((sum, edge) => sum + edge.probability, 0);
      return { hit, edges, stay: Math.max(0, stay) };
    };
    node.normal = transitions(active.normalRates);
    node.last = transitions(active.lastRates);

    // The 100th pull of a stack: half the active pickup, otherwise one ★3 student of the pool.
    const midpointEdges = others
      .filter(({ tier }) => tier === 3)
      .map(({ dest, weight }) => ({ dest, probability: active.midpointRate * weight }));
    node.midpointMiss = {
      hit: 0.5,
      edges: midpointEdges,
      stay: Math.max(0, 0.5 - midpointEdges.reduce((sum, edge) => sum + edge.probability, 0)),
    };
  };

  // The ten-pull starting with this node's state: the exchange of a pickup (legacy), then the new active pickup.
  const boundaryStep = (node: Node, exchangeFirst: boolean): BoundaryStep => {
    let source: Node | null = node;
    if (exchangeFirst) {
      const exchanged = selectExchange(node.pickupMask);
      if (exchanged !== -1) {
        source = getNode(node.pickupMask | (1 << exchanged), node.countIndex, node.activeId, node.otherStack);
        if (!source) return { kind: "move", dest: null };
      }
    }
    const nextActive = selectActive(source.pickupMask, source.activeId);
    if (nextActive === source.activeId) return source === node ? { kind: "stay" } : { kind: "move", dest: source };
    const oldScope = actives[source.activeId]?.scope;
    const newScope = actives[nextActive]?.scope;
    if (!callCharge || !oldScope || !newScope || oldScope === newScope) {
      return {
        kind: "move",
        dest: getNode(source.pickupMask, source.countIndex, nextActive, source.otherStack),
      };
    }
    // The old scope's stack becomes the other stack, and the stored other stack the active one.
    const newStack = source.otherStack === OTHER_STACK_START ? startStacks[newScope] : source.otherStack;
    const dests: (Node | null)[] = [];
    for (let leftover = 0; leftover < OTHER_STACK_START; leftover += 1) {
      dests.push(getNode(source.pickupMask, source.countIndex, nextActive, leftover));
    }
    return { kind: "swap", dests, newStack };
  };
  const selectExchange = (pickupMask: number) => {
    for (let index = 0; index < pickupCount; index += 1) if (!(pickupMask & (1 << index))) return index;
    return -1;
  };

  // The first ten-pull.
  const firstActive = selectActive(0, 0);
  const firstScope = actives[firstActive]?.scope;
  const start = getNode(0, 0, firstActive, OTHER_STACK_START);
  if (!start) throw new Error("recruitment has no target");
  start.current[callCharge && firstScope ? startStacks[firstScope] : 0] = 1;

  const distribution: number[] = [];
  const obtainedAt: number[] = [];
  const addMass = (masses: number[], pulls: number, mass: number) => {
    if (mass <= 0) return;
    while (masses.length <= pulls) masses.push(0);
    masses[pulls] = (masses[pulls] ?? 0) + mass;
  };

  let alive: Node[] = [start];
  let touched: Node[] = [];
  let step = 0;
  let sink = 0;
  const put = (dest: Node | null, index: number, mass: number) => {
    if (dest === null) {
      sink += mass;
      return;
    }
    if (dest.stamp !== step) {
      dest.stamp = step;
      touched.push(dest);
    }
    dest.next[index] = (dest.next[index] ?? 0) + mass;
  };
  // Hands the mass written this step to its nodes and clears what was consumed.
  const finishStep = () => {
    for (const node of alive) node.current.fill(0);
    for (const node of touched) {
      const consumed = node.current;
      node.current = node.next;
      node.next = consumed;
    }
    alive = touched;
    touched = [];
    step += 1;
  };

  let linked = 0;
  const linkPending = () => {
    while (linked < pending.length) {
      linkNode(pending[linked]!);
      linked += 1;
    }
  };

  const applyBoundary = (pulls: number) => {
    const exchange = !callCharge && pulls > 0 && pulls % LEGACY_EXCHANGE_INTERVAL === 0;
    for (const node of alive) {
      let boundary = exchange ? node.exchange : node.boundary;
      if (!boundary) {
        boundary = boundaryStep(node, exchange);
        if (exchange) node.exchange = boundary;
        else node.boundary = boundary;
        linkPending();
      }
      const mass = node.current;
      if (boundary.kind === "stay") {
        for (let index = 0; index < stackValues; index += 1) {
          if (mass[index]! >= MIN_MASS) put(node, index, mass[index]!);
        }
      } else if (boundary.kind === "move") {
        for (let index = 0; index < stackValues; index += 1) {
          if (mass[index]! >= MIN_MASS) put(boundary.dest, index, mass[index]!);
        }
      } else {
        // Only the stacks left by the ten-pull that obtained the old pickup (0 to 9) are possible here.
        for (let leftover = 0; leftover < OTHER_STACK_START; leftover += 1) {
          if (mass[leftover]! >= MIN_MASS) put(boundary.dests[leftover]!, boundary.newStack, mass[leftover]!);
        }
      }
    }
    finishStep();
    addMass(distribution, pulls, sink);
    addMass(obtainedAt, pulls, sink);
    sink = 0;
  };

  linkPending();
  // The first boundary only picks the active pickup, which `start` already holds.
  let pulls = 0;
  let pendingCompletion = 0;
  while (pulls < maxPulls) {
    pulls += 1;
    const lastSlot = pulls % PULLS_PER_BATCH === 0;
    for (const node of alive) {
      const transitions = lastSlot ? node.last : node.normal;
      const current = node.current;
      if (!callCharge) {
        const mass = current[0]!;
        if (mass < MIN_MASS) continue;
        put(node.hit, 0, mass * transitions.hit);
        for (const edge of transitions.edges) put(edge.dest, 0, mass * edge.probability);
        put(node, 0, mass * transitions.stay);
        continue;
      }
      for (let stack = 0; stack < stackValues; stack += 1) {
        const mass = current[stack]!;
        if (mass < MIN_MASS) continue;
        const reached = stack + 1;
        if (reached === CALL_CHARGE_CEILING) {
          put(node.hit, 0, mass);
        } else if (reached === CALL_CHARGE_MIDPOINT) {
          const miss = node.midpointMiss;
          put(node.hit, 0, mass * miss.hit);
          for (const edge of miss.edges) put(edge.dest, reached, mass * edge.probability);
          put(node, reached, mass * miss.stay);
        } else {
          put(node.hit, 0, mass * transitions.hit);
          for (const edge of transitions.edges) put(edge.dest, reached, mass * edge.probability);
          put(node, reached, mass * transitions.stay);
        }
      }
    }
    finishStep();
    linkPending();
    addMass(obtainedAt, pulls, sink);
    pendingCompletion += sink;
    sink = 0;

    if (pulls % PULLS_PER_BATCH !== 0) continue;
    addMass(distribution, pulls, pendingCompletion);
    pendingCompletion = 0;
    let remaining = 0;
    for (const node of alive) for (let index = 0; index < stackValues; index += 1) remaining += node.current[index]!;
    if (remaining < END_MASS) break;
    applyBoundary(pulls);
    linkPending();
  }
  return { distribution, obtainedAt, coveredPulls: pulls };
}
