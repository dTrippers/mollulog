// The state of one run of the recruitment simulator screen, as pure transitions: the targets in the order the user
// picked them, the stacks the run started from, the results so far, which pickup is recruited next, and whether an
// automatic recruitment is running. The odds of the targets are `recruitment-simulation.ts`; this module only moves the
// run forward by the same rules (`drawRecruitmentSimulationTenPull`, `selectActivePickup`).

import type { CallChargeDrawResult } from "~/domain/recruitment-call-charge-simulation";
import type { RandomSource } from "~/domain/recruitment-sampling";
import {
  drawRecruitmentSimulationTenPull,
  isLegacyExchangePoint,
  isPickupTarget,
  type RecruitmentRuleSet,
  type RecruitmentStacks,
  selectActivePickup,
  selectLegacyExchangeTarget,
} from "~/domain/recruitment-simulation";
import type { RecruitmentPoolSnapshot } from "~/domain/recruitment-simulator";

export type SimulatedResult = CallChargeDrawResult & {
  /** 1-based position across the whole run. */
  index: number;
};

export type SimulatedPullRow = {
  type: "pull";
  id: string;
  /** The first pull count of the row; the row holds ten results. */
  start: number;
  results: SimulatedResult[];
  /** The pickup this ten-pull recruited. */
  pickupUid: string;
  /** Whether this row recruits another pickup than the row before it (or is the first row). */
  pickupChanged: boolean;
};

/** Under `legacy_points` every 200 pulls one pickup student can be chosen. */
export type SimulatedExchangeRow = {
  type: "exchange";
  id: string;
  /** The pull count the exchange comes at. */
  count: number;
  selectedUid: string | null;
};

export type SimulatedRow = SimulatedPullRow | SimulatedExchangeRow;

export type SimulationRun = {
  rows: readonly SimulatedRow[];
  /** Pulls made, a multiple of ten. */
  total: number;
  /** ★3 students among the pulls. */
  tier3: number;
  /** The stacks now; the run started from the session's `startStacks`. */
  stacks: RecruitmentStacks;
  /** The pull count at which each student first came in a pull. */
  firstPull: Readonly<Record<string, number>>;
};

export type SessionStatus = "idle" | "running" | "stopped";

export type SimulationSession = {
  /** Student uids in the order the user picked them: the order they are recruited in. */
  targets: readonly string[];
  /** The stacks a run starts from; they change only while no pull has been made. */
  startStacks: RecruitmentStacks;
  run: SimulationRun;
  /** The pickup the next ten-pull recruits; null only when the event has no pickup. */
  activeUid: string | null;
  status: SessionStatus;
};

export type SessionContext = { snapshot: RecruitmentPoolSnapshot; ruleSet: RecruitmentRuleSet };

const TEN_PULL = 10;
const HUNDRED_PULL_TEN_PULLS = 10;

export function createSimulationRun(stacks: RecruitmentStacks): SimulationRun {
  return { rows: [], total: 0, tier3: 0, stacks: { ...stacks }, firstPull: {} };
}

/** The pull count at which a student was obtained: a pull, or a legacy exchange. Null when not obtained. */
export function getObtainedPull(run: SimulationRun, uid: string): number | null {
  let pulls = run.firstPull[uid] ?? Number.POSITIVE_INFINITY;
  for (const row of run.rows) {
    if (row.type === "exchange" && row.selectedUid === uid) pulls = Math.min(pulls, row.count);
  }
  return Number.isFinite(pulls) ? pulls : null;
}

export function getObtainedTargets(run: SimulationRun, targets: readonly string[]): Set<string> {
  return new Set(targets.filter((uid) => getObtainedPull(run, uid) !== null));
}

/** The pull count at which the last target was obtained; null while a target is missing or there is no target. */
export function getCompletionPulls(run: SimulationRun, targets: readonly string[]): number | null {
  if (targets.length === 0) return null;
  let pulls = 0;
  for (const uid of targets) {
    const obtained = getObtainedPull(run, uid);
    if (obtained === null) return null;
    pulls = Math.max(pulls, obtained);
  }
  return pulls;
}

function chooseNextPickup(
  { snapshot }: SessionContext,
  run: SimulationRun,
  targets: readonly string[],
  last: string | null,
): string | null {
  return selectActivePickup(snapshot, targets, getObtainedTargets(run, targets), last);
}

function drawTenPullInto(
  run: SimulationRun,
  context: SessionContext,
  pickupUid: string,
  random: RandomSource | undefined,
): { run: SimulationRun; added: SimulatedRow[] } {
  const pull = drawRecruitmentSimulationTenPull({
    snapshot: context.snapshot,
    ruleSet: context.ruleSet,
    pickupUid,
    stacks: run.stacks,
    random,
  });
  const start = run.total + 1;
  const results: SimulatedResult[] = pull.results.map((result, offset) => ({ ...result, index: start + offset }));
  const firstPull: Record<string, number> = { ...run.firstPull };
  for (const result of results) firstPull[result.student.uid] ??= result.index;
  const previous = [...run.rows].reverse().find((row): row is SimulatedPullRow => row.type === "pull");
  const added: SimulatedRow[] = [
    { type: "pull", id: `pull-${start}`, start, results, pickupUid, pickupChanged: previous?.pickupUid !== pickupUid },
  ];
  const total = run.total + TEN_PULL;
  if (context.ruleSet === "legacy_points" && isLegacyExchangePoint(total)) {
    added.push({ type: "exchange", id: `exchange-${total}`, count: total, selectedUid: null });
  }
  return {
    run: {
      rows: [...run.rows, ...added],
      total,
      tier3: run.tier3 + results.filter((result) => result.rarity === 3).length,
      stacks: pull.stacks,
      firstPull,
    },
    added,
  };
}

/** A manual ten-pull of the pickup being recruited moves the recruitment on once that pickup is a target obtained. */
function advanceActive(
  context: SessionContext,
  run: SimulationRun,
  targets: readonly string[],
  active: string | null,
): string | null {
  if (active && targets.includes(active) && getObtainedPull(run, active) !== null) {
    return chooseNextPickup(context, run, targets, active);
  }
  return active;
}

function settleStatus(session: SimulationSession): SessionStatus {
  return session.status === "stopped" ? "idle" : session.status;
}

/** A new session: the event's first pickup is the target (the user can take it out), and nothing is recruited yet. */
export function createSimulationSession(context: SessionContext, startStacks: RecruitmentStacks): SimulationSession {
  const run = createSimulationRun(startStacks);
  const targets = context.snapshot.pickupStudents.slice(0, 1).map((student) => student.uid);
  return {
    targets,
    startStacks: { ...startStacks },
    run,
    activeUid: chooseNextPickup(context, run, targets, null),
    status: "idle",
  };
}

/** One ten-pull of the pickup being recruited. Does nothing while an automatic recruitment runs. */
export function pullTen(
  session: SimulationSession,
  context: SessionContext,
  random?: RandomSource,
): { session: SimulationSession; added: SimulatedRow[] } {
  if (session.status === "running" || !session.activeUid) return { session, added: [] };
  const { run, added } = drawTenPullInto(session.run, context, session.activeUid, random);
  return {
    session: {
      ...session,
      run,
      activeUid: advanceActive(context, run, session.targets, session.activeUid),
      status: settleStatus(session),
    },
    added,
  };
}

/** Ten ten-pulls, moving to the next pickup target as soon as one is obtained. */
export function pullHundred(
  session: SimulationSession,
  context: SessionContext,
  random?: RandomSource,
): { session: SimulationSession; added: SimulatedRow[] } {
  if (session.status === "running" || !session.activeUid) return { session, added: [] };
  let { run } = session;
  let activeUid: string = session.activeUid;
  const added: SimulatedRow[] = [];
  for (let count = 0; count < HUNDRED_PULL_TEN_PULLS; count += 1) {
    const pull = drawTenPullInto(run, context, activeUid, random);
    run = pull.run;
    added.push(...pull.added);
    // A pickup is always chosen: advancing keeps the pickup in use when no other one is left to recruit.
    activeUid = advanceActive(context, run, session.targets, activeUid) ?? activeUid;
  }
  return { session: { ...session, run, activeUid, status: settleStatus(session) }, added };
}

/** Whether an automatic recruitment can start: it needs a target that is not obtained yet. */
export function canRunUntilTargets(session: SimulationSession): boolean {
  return session.targets.length > 0 && getCompletionPulls(session.run, session.targets) === null;
}

export function startAutoRun(session: SimulationSession): SimulationSession {
  return canRunUntilTargets(session) ? { ...session, status: "running" } : session;
}

/** Uses every legacy exchange the user has not used yet for the earliest pickup target not obtained yet. */
function spendOpenExchanges(run: SimulationRun, context: SessionContext, targets: readonly string[]): SimulationRun {
  let next = run;
  for (const row of run.rows) {
    if (row.type !== "exchange" || row.selectedUid !== null) continue;
    const exchanged = selectLegacyExchangeTarget(context.snapshot, targets, getObtainedTargets(next, targets));
    if (!exchanged) break;
    next = setExchangeStudent(next, row.id, exchanged);
  }
  return next;
}

/**
 * One ten-pull of an automatic recruitment: it recruits the earliest pickup target not obtained yet, and under
 * `legacy_points` exchanges for it at every 200 pulls. Exchanges the user left unused before it started are used first,
 * without a pull when they complete the targets. The run ends (status `idle`) once every target is obtained.
 */
export function stepAutoRun(
  session: SimulationSession,
  context: SessionContext,
  random?: RandomSource,
): { session: SimulationSession; added: SimulatedRow[] } {
  if (session.status !== "running") return { session, added: [] };
  if (session.targets.length === 0 || getCompletionPulls(session.run, session.targets) !== null) {
    return { session: { ...session, status: "idle" }, added: [] };
  }
  const startRun = spendOpenExchanges(session.run, context, session.targets);
  const pickupUid = chooseNextPickup(context, startRun, session.targets, session.activeUid);
  if (!pickupUid || getCompletionPulls(startRun, session.targets) !== null) {
    return { session: { ...session, run: startRun, activeUid: pickupUid, status: "idle" }, added: [] };
  }
  const pull = drawTenPullInto(startRun, context, pickupUid, random);
  const run = spendOpenExchanges(pull.run, context, session.targets);
  const finished = getCompletionPulls(run, session.targets) !== null;
  return {
    session: {
      ...session,
      run,
      activeUid: finished ? chooseNextPickup(context, run, session.targets, pickupUid) : pickupUid,
      status: finished ? "idle" : "running",
    },
    added: pull.added.map((row) => run.rows.find((candidate) => candidate.id === row.id) ?? row),
  };
}

export function stopAutoRun(session: SimulationSession): SimulationSession {
  return session.status === "running" ? { ...session, status: "stopped" } : session;
}

/** Clears the results and goes back to the start stacks; the targets and the pickup being recruited stay. */
export function resetSession(session: SimulationSession, context: SessionContext): SimulationSession {
  const run = createSimulationRun(session.startStacks);
  return {
    ...session,
    run,
    activeUid: chooseNextPickup(context, run, session.targets, null),
    status: "idle",
  };
}

/** Changes a start stack while no pull has been made; with pulls made it does nothing. */
export function setStartStack(
  session: SimulationSession,
  scope: keyof RecruitmentStacks,
  value: number,
): SimulationSession {
  if (session.run.total > 0 || session.startStacks[scope] === value) return session;
  const startStacks = { ...session.startStacks, [scope]: value };
  return { ...session, startStacks, run: createSimulationRun(startStacks) };
}

/** Adds the student as the last target, or takes it out of the targets. */
export function toggleTarget(session: SimulationSession, context: SessionContext, uid: string): SimulationSession {
  const targets = session.targets.includes(uid)
    ? session.targets.filter((target) => target !== uid)
    : [...session.targets, uid];
  const { run } = session;
  let activeUid = session.activeUid;
  if (run.total === 0 || !activeUid || !targets.includes(activeUid) || getObtainedPull(run, activeUid) !== null) {
    activeUid = chooseNextPickup(context, run, targets, activeUid);
  }
  let status = session.status;
  // An automatic recruitment with nothing left to recruit ends.
  if (status === "running" && (targets.length === 0 || getCompletionPulls(run, targets) !== null)) status = "idle";
  return { ...session, targets, activeUid, status };
}

/** Chooses the pickup the next ten-pull recruits. Results and stacks stay as they are. */
export function setActivePickup(session: SimulationSession, uid: string): SimulationSession {
  return session.status === "running" ? session : { ...session, activeUid: uid };
}

function setExchangeStudent(run: SimulationRun, rowId: string, uid: string): SimulationRun {
  return {
    ...run,
    rows: run.rows.map((row) => (row.type === "exchange" && row.id === rowId ? { ...row, selectedUid: uid } : row)),
  };
}

/** The pickup student a legacy exchange takes. */
export function chooseExchange(
  session: SimulationSession,
  context: SessionContext,
  rowId: string,
  uid: string,
): SimulationSession {
  if (!isPickupTarget(context.snapshot, uid)) return session;
  const run = setExchangeStudent(session.run, rowId, uid);
  return { ...session, run, activeUid: advanceActive(context, run, session.targets, session.activeUid) };
}
