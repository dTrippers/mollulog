// The rules of the recruitment simulator screen, as pure functions: which pickup is recruited next, one
// ten-pull on the two stacks, the probability of getting every target within n pulls, and the spending.
//
// A target list is the student uids in the order the user picked them, pickups and non-pickups mixed. The
// recruitment always aims at the earliest pickup target not obtained yet. With none left it keeps the last
// pickup it used, and with none ever used the event's first pickup.

import { EMPTY_RECRUITMENT_STACKS, type RecruitmentStacks } from "~/domain/pyroxene-recruitment-goal";
import { type CallChargeDrawResult, simulateCallChargeTenPull } from "~/domain/recruitment-call-charge-simulation";
import {
  getFundedRecruitmentPulls,
  getRecruitmentChargeScope,
  getUsableRecruitmentPerkTenPullTicketCount,
  normalizeRecruitmentCharge,
  type RecruitmentChargeScope,
  type RecruitmentRuleSet,
} from "~/domain/recruitment-cost";
import { computeRecruitmentCompletionDistribution } from "~/domain/recruitment-odds";
import { createRandomSource, type RandomSource } from "~/domain/recruitment-sampling";
import {
  drawRecruitmentTenPull,
  type PickupSimulationStudent,
  type RecruitmentPoolSnapshot,
  type SimulationStudent,
} from "~/domain/recruitment-simulator";

export type { RecruitmentChargeScope, RecruitmentRuleSet, RecruitmentStacks };
export { EMPTY_RECRUITMENT_STACKS };

/** Under `legacy_points` every this many pulls one pickup is exchanged. */
export const LEGACY_EXCHANGE_INTERVAL = 200;

/** Pyroxene one pull costs. */
export const RECRUITMENT_PYROXENE_PER_PULL = 120;

const TEN_PULL = 10;

/**
 * Pulls the probability is calculated up to when a target is a non-pickup student, before a run goes past them. One
 * non-pickup ★3 student takes several thousand pulls on average, so the calculation has to stop somewhere;
 * `getNonPickupPullLimit` moves the end with a longer run.
 */
export const NON_PICKUP_PULL_LIMIT = 3000;

/** The pulls to calculate up to with a non-pickup target, so that a run of `pullsMade` pulls is covered. */
export function getNonPickupPullLimit(pullsMade: number): number {
  let limit = NON_PICKUP_PULL_LIMIT;
  while (limit < pullsMade) limit *= 2;
  return limit;
}

/** The axis of a probability chart is at least this long (a multiple of `AXIS_STEP`). */
const AXIS_MIN_PULLS = 100;
const AXIS_MIN_PULLS_WITH_NON_PICKUP = 400;
/** With a non-pickup target the axis goes on until the targets are this likely, or to the end of the calculation. */
const AXIS_PROBABILITY_WITH_NON_PICKUP = 0.99;
const AXIS_STEP = 50;
// The axis stops where the distribution's tail drops below this, and a distribution that adds up to less than
// one minus this was cut short.
const TAIL_PROBABILITY = 1e-6;

const ODDS_CACHE_SIZE = 40;

export type RecruitmentTenPull = {
  results: CallChargeDrawResult[];
  /** The stacks after this ten-pull: only the recruited pickup's scope moved. */
  stacks: RecruitmentStacks;
  /** The scope of the recruited pickup; null under `legacy_points`, which has no stack. */
  scope: RecruitmentChargeScope | null;
};

function findPickup(snapshot: RecruitmentPoolSnapshot, uid: string): PickupSimulationStudent | undefined {
  return snapshot.pickupStudents.find((student) => student.uid === uid);
}

/** Whether a banner of this event features the student. */
export function isPickupTarget(snapshot: RecruitmentPoolSnapshot, uid: string): boolean {
  return findPickup(snapshot, uid) !== undefined;
}

/**
 * The stack scope of a pickup of this event, or null when the student is not a pickup of the event (or its
 * recruitment type has no stack, which `legacy_points` events never use).
 */
export function getPickupStackScope(snapshot: RecruitmentPoolSnapshot, uid: string): RecruitmentChargeScope | null {
  const pickup = findPickup(snapshot, uid);
  return pickup ? getRecruitmentChargeScope(pickup.recruitmentType) : null;
}

/** Every student a target can be: the event's pickups and the students its pool can draw. */
export function listRecruitmentTargetCandidates(snapshot: RecruitmentPoolSnapshot): SimulationStudent[] {
  const { tier1, tier2, tier3 } = snapshot.nonPickupStudentsByTier;
  const students = new Map<string, SimulationStudent>();
  for (const student of [...snapshot.pickupStudents, ...tier3, ...tier2, ...tier1]) {
    if (!students.has(student.uid)) students.set(student.uid, student);
  }
  return [...students.values()];
}

/**
 * The pickup to recruit next: the earliest pickup target not obtained yet; with none left, the last one
 * used, else the event's first pickup. Null only when the event has no pickup.
 */
export function selectActivePickup(
  snapshot: RecruitmentPoolSnapshot,
  targets: readonly string[],
  obtained: ReadonlySet<string>,
  lastPickupUid: string | null,
): string | null {
  const next = targets.find((uid) => !obtained.has(uid) && isPickupTarget(snapshot, uid));
  return next ?? lastPickupUid ?? snapshot.pickupStudents[0]?.uid ?? null;
}

/**
 * The pickup target a legacy exchange takes: the earliest one not obtained yet. Null when every pickup
 * target is obtained, so the exchange has nothing to take.
 */
export function selectLegacyExchangeTarget(
  snapshot: RecruitmentPoolSnapshot,
  targets: readonly string[],
  obtained: ReadonlySet<string>,
): string | null {
  return targets.find((uid) => !obtained.has(uid) && isPickupTarget(snapshot, uid)) ?? null;
}

/** Whether a legacy exchange follows a ten-pull that brought the total to `totalPulls`. */
export function isLegacyExchangePoint(totalPulls: number): boolean {
  return totalPulls > 0 && totalPulls % LEGACY_EXCHANGE_INTERVAL === 0;
}

/**
 * One ten-pull recruiting `pickupUid`. Only the stack of that pickup's scope moves (it rises by the
 * ten pulls and resets when the pickup is drawn); the other scope's stack stays. Under `legacy_points`
 * there are no stacks and the given ones come back unchanged.
 */
export function drawRecruitmentSimulationTenPull({
  snapshot,
  ruleSet,
  pickupUid,
  stacks,
  random = Math.random,
}: {
  snapshot: RecruitmentPoolSnapshot;
  ruleSet: RecruitmentRuleSet;
  pickupUid: string;
  stacks: RecruitmentStacks;
  random?: RandomSource;
}): RecruitmentTenPull {
  const pickup = findPickup(snapshot, pickupUid);
  if (!pickup) throw new Error(`recruiting student ${pickupUid} is not a pickup of ${snapshot.recruitmentGroupUid}`);
  if (ruleSet === "legacy_points") {
    const results = drawRecruitmentTenPull({ snapshot, activePickupStudentUid: pickupUid, random }).map((result) => ({
      ...result,
      adjustment: null,
      resetCharge: false,
    }));
    return { results, stacks: { ...stacks }, scope: null };
  }
  const scope = getRecruitmentChargeScope(pickup.recruitmentType);
  if (!scope) throw new Error(`pickup ${pickupUid} has no call-charge scope for type ${pickup.recruitmentType}`);
  const { results, charge } = simulateCallChargeTenPull({
    snapshot,
    activePickupStudentUid: pickupUid,
    startingCharge: normalizeRecruitmentCharge(stacks[scope]),
    random,
  });
  return { results, stacks: { ...stacks, [scope]: charge }, scope };
}

export type AutoRecruitmentRun = {
  /** Pulls recruited, a multiple of ten. */
  totalPulls: number;
  /** False when the run stopped at `maxPulls` before every target was obtained. */
  completed: boolean;
  stacks: RecruitmentStacks;
  /** The pull count at which each obtained target came (a legacy exchange counts at its own pull count). */
  obtainedAt: ReadonlyMap<string, number>;
};

/**
 * Recruits ten pulls at a time, as the screen's automatic recruitment does, until every target is
 * obtained: the earliest unobtained pickup target is recruited, and under `legacy_points` every 200 pulls
 * exchange the earliest unobtained pickup target. Seeded by `random` for reproducible runs.
 */
export function simulateAutoRecruitment({
  snapshot,
  ruleSet,
  targets,
  stacks = EMPTY_RECRUITMENT_STACKS,
  random = createRandomSource(),
  maxPulls = NON_PICKUP_PULL_LIMIT,
}: {
  snapshot: RecruitmentPoolSnapshot;
  ruleSet: RecruitmentRuleSet;
  targets: readonly string[];
  stacks?: RecruitmentStacks;
  random?: RandomSource;
  maxPulls?: number;
}): AutoRecruitmentRun {
  const obtainedAt = new Map<string, number>();
  const obtained = new Set<string>();
  const wanted = new Set(targets);
  let currentStacks = { ...stacks };
  let lastPickupUid: string | null = null;
  let totalPulls = 0;

  while (obtained.size < wanted.size && totalPulls < maxPulls) {
    const pickupUid = selectActivePickup(snapshot, targets, obtained, lastPickupUid);
    if (!pickupUid) throw new Error(`recruitment ${snapshot.recruitmentGroupUid} has no pickup to recruit`);
    lastPickupUid = pickupUid;
    const pull = drawRecruitmentSimulationTenPull({ snapshot, ruleSet, pickupUid, stacks: currentStacks, random });
    currentStacks = pull.stacks;
    pull.results.forEach((result, offset) => {
      const uid = result.student.uid;
      if (wanted.has(uid) && !obtained.has(uid)) {
        obtained.add(uid);
        obtainedAt.set(uid, totalPulls + offset + 1);
      }
    });
    totalPulls += TEN_PULL;
    if (ruleSet === "legacy_points" && isLegacyExchangePoint(totalPulls)) {
      const exchanged = selectLegacyExchangeTarget(snapshot, targets, obtained);
      if (exchanged) {
        obtained.add(exchanged);
        obtainedAt.set(exchanged, totalPulls);
      }
    }
  }
  return { totalPulls, completed: obtained.size === wanted.size, stacks: currentStacks, obtainedAt };
}

export type RecruitmentOdds = {
  /** P(every target is obtained at exactly this many pulls), indexed by pulls; only multiples of 10 are non-zero. */
  distribution: number[];
  /** P(every target is obtained within this many pulls), indexed by pulls. */
  cumulative: number[];
  /**
   * P(the last target has come by this pull), indexed by pulls. Equal to `cumulative` at multiples of 10; in between it
   * counts the pulls of the ten-pull one by one.
   */
  obtainedBy: number[];
  /** Mean pulls until every target is obtained; null when the calculation stopped before all runs finished. */
  mean: number | null;
  /** Whether a target is a non-pickup student. */
  hasNonPickupTarget: boolean;
  /**
   * The last pull count the calculation covers: beyond it `probabilityWithin` stays at its value here. It is
   * the end of the distribution unless the calculation stopped early (`nonPickupPullLimit`).
   */
  coveredPulls: number;
  /** The axis length before the pulls already made are taken into account; see `getOddsAxisMax`. */
  baseAxisMax: number;
};

export type RecruitmentOddsInput = {
  snapshot: RecruitmentPoolSnapshot;
  ruleSet: RecruitmentRuleSet;
  /** Student uids in recruiting order, without duplicates. */
  targets: readonly string[];
  /** Stacks the recruitment starts from; ignored under `legacy_points`. */
  stacks?: RecruitmentStacks;
  /** The pulls to calculate up to when a target is a non-pickup student; see `getNonPickupPullLimit`. */
  nonPickupPullLimit?: number;
};

const oddsCache = new Map<string, RecruitmentOdds>();

function oddsCacheKey({
  snapshot,
  ruleSet,
  targets,
  stacks,
  nonPickupPullLimit = NON_PICKUP_PULL_LIMIT,
}: RecruitmentOddsInput): string {
  const { tier1, tier2, tier3 } = snapshot.nonPickupStudentsByTier;
  return JSON.stringify([
    snapshot.recruitmentGroupUid,
    snapshot.recruitmentType,
    snapshot.pickupStudents.map((student) => [student.uid, student.initialTier, student.recruitmentType]),
    [tier1.length, tier2.length, tier3.length],
    ruleSet,
    targets,
    ruleSet === "call_charge_v1" ? [stacks?.regular ?? 0, stacks?.limited ?? 0] : null,
    nonPickupPullLimit,
  ]);
}

function runningTotal(masses: readonly number[]): number[] {
  let sum = 0;
  return masses.map((mass) => {
    sum += mass;
    return sum;
  });
}

function lastPullsAbove(distribution: readonly number[], minProbability: number): number {
  let last = distribution.length - 1;
  while (last > 0 && (distribution[last] ?? 0) < minProbability) last -= 1;
  return last;
}

// The longest a recruitment of pickup targets alone can take: one stack cycle per pickup, plus the pulls the
// previous pickup's ten-pull leaves over.
const MAX_PULLS_PER_PICKUP = 220;

/**
 * The probability that every target is obtained within n pulls, from the same rules `simulateAutoRecruitment`
 * follows: targets are recruited in order, a non-pickup target (or a later pickup) can also come off-rate while
 * another pickup is recruited, and only the recruited pickup's stack moves. Exact for the rules, not sampled.
 * Null when there is no target.
 */
export function calculateRecruitmentOdds(input: RecruitmentOddsInput): RecruitmentOdds | null {
  const { snapshot, ruleSet, targets, nonPickupPullLimit = NON_PICKUP_PULL_LIMIT } = input;
  if (targets.length === 0) return null;
  if (new Set(targets).size !== targets.length) throw new Error("recruitment targets must be unique");
  const key = oddsCacheKey(input);
  const cached = oddsCache.get(key);
  if (cached) return cached;

  const stacks = input.stacks ?? EMPTY_RECRUITMENT_STACKS;
  const pickupTargets = targets.filter((uid) => isPickupTarget(snapshot, uid));
  const hasNonPickupTarget = pickupTargets.length < targets.length;
  const pickupMaxPulls = Math.max(1, pickupTargets.length) * MAX_PULLS_PER_PICKUP;
  const { distribution, obtainedAt, coveredPulls } = computeRecruitmentCompletionDistribution({
    snapshot,
    ruleSet,
    targets,
    stacks,
    maxPulls: hasNonPickupTarget ? nonPickupPullLimit : pickupMaxPulls,
  });

  const cumulative = runningTotal(distribution);
  const sum = cumulative.at(-1) ?? 0;
  // A walk that stopped early leaves the rest of the probability unaccounted for, so it has no mean.
  const mean = sum >= 1 - TAIL_PROBABILITY ? distribution.reduce((total, p, pulls) => total + p * pulls, 0) : null;

  // The axis holds every run of the pickup targets. A non-pickup target's tail may run for many thousands of pulls, so of
  // those the axis holds the pulls a user can plan with, not the whole tail.
  const pickupDistribution =
    hasNonPickupTarget && pickupTargets.length > 0
      ? computeRecruitmentCompletionDistribution({
          snapshot,
          ruleSet,
          targets: pickupTargets,
          stacks,
          maxPulls: pickupMaxPulls,
        }).distribution
      : distribution;
  const pickupPulls = pickupTargets.length > 0 ? lastPullsAbove(pickupDistribution, TAIL_PROBABILITY) : 0;
  const likely = cumulative.findIndex((probability) => probability >= AXIS_PROBABILITY_WITH_NON_PICKUP);
  const likelyPulls = likely >= 0 ? likely : Math.min(coveredPulls, NON_PICKUP_PULL_LIMIT);
  const baseAxisMax = Math.max(
    AXIS_MIN_PULLS,
    Math.ceil(pickupPulls / AXIS_STEP) * AXIS_STEP,
    hasNonPickupTarget ? AXIS_MIN_PULLS_WITH_NON_PICKUP : 0,
    hasNonPickupTarget ? Math.ceil(likelyPulls / AXIS_STEP) * AXIS_STEP : 0,
  );

  const odds: RecruitmentOdds = {
    distribution,
    cumulative,
    obtainedBy: runningTotal(obtainedAt),
    mean,
    hasNonPickupTarget,
    coveredPulls: Math.max(coveredPulls, distribution.length - 1),
    baseAxisMax,
  };
  if (oddsCache.size >= ODDS_CACHE_SIZE) oddsCache.clear();
  oddsCache.set(key, odds);
  return odds;
}

/** P(every target is obtained within `pulls` pulls); 0 for no pulls. */
export function probabilityWithin(odds: RecruitmentOdds, pulls: number): number {
  if (pulls <= 0) return 0;
  const index = Math.min(Math.floor(pulls), odds.cumulative.length - 1);
  return Math.min(1, odds.cumulative[index] ?? 0);
}

/**
 * The pulls the chart's horizontal axis ends at: the length of the distribution rounded up to 50 (at least 100; with a
 * non-pickup target at least 400, and on to where the targets are 99% likely or to 3,000), and never shorter than the pulls already made, so the current result
 * stays on the chart.
 */
export function getOddsAxisMax(odds: RecruitmentOdds, pullsMade = 0): number {
  return Math.max(odds.baseAxisMax, Math.ceil(pullsMade / AXIS_STEP) * AXIS_STEP);
}

export type RecruitmentOddsBin = {
  /** The bin ends at this many pulls and starts ten pulls earlier. */
  pulls: number;
  /** P(every target is obtained in exactly this ten-pull). */
  probability: number;
  /** P(every target is obtained within this many pulls). */
  cumulative: number;
};

/** P(the last target has come by the pull `pulls`), pull by pull; 0 for no pulls. */
export function probabilityObtainedBy(odds: RecruitmentOdds, pulls: number): number {
  if (pulls <= 0) return 0;
  const index = Math.min(Math.floor(pulls), odds.obtainedBy.length - 1);
  return Math.min(1, odds.obtainedBy[index] ?? 0);
}

/** The distribution per ten pulls up to `axisMax`, for a bar chart of the pulls needed. */
export function getOddsBins(odds: RecruitmentOdds, axisMax: number): RecruitmentOddsBin[] {
  const bins: RecruitmentOddsBin[] = [];
  for (let pulls = TEN_PULL; pulls <= axisMax; pulls += TEN_PULL) {
    bins.push({ pulls, probability: odds.distribution[pulls] ?? 0, cumulative: probabilityWithin(odds, pulls) });
  }
  return bins;
}

export type RecruitmentSpending = {
  /** 10-pull tickets the recruitment mileage gives within the pulls, counted once on all pulls of the period. */
  tickets: number;
  /** Free pulls used: the ones the tickets do not already cover. */
  freePulls: number;
  /** Pulls paid with pyroxene. */
  paidPulls: number;
  pyroxene: number;
};

/**
 * What `pulls` pulls of one period cost. Under `call_charge_v1` the mileage tickets are used as soon as they
 * are earned, counted on all pulls of the period (free pulls earn mileage too, and so do both scopes together), as the
 * pyroxene planner counts them; `legacy_points` has no mileage tickets.
 */
export function calculateRecruitmentSpending({
  ruleSet,
  pulls,
  freePulls = 0,
}: {
  ruleSet: RecruitmentRuleSet;
  pulls: number;
  freePulls?: number;
}): RecruitmentSpending {
  const callCharge = ruleSet === "call_charge_v1";
  const tickets = callCharge ? getUsableRecruitmentPerkTenPullTicketCount(pulls) : 0;
  const paidPulls = getFundedRecruitmentPulls(pulls, { freePulls, recruitmentPerks: callCharge });
  const usedFreePulls = Math.min(Math.max(0, freePulls), Math.max(0, pulls - tickets * TEN_PULL));
  return { tickets, freePulls: usedFreePulls, paidPulls, pyroxene: paidPulls * RECRUITMENT_PYROXENE_PER_PULL };
}
