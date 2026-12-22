import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  calculateRecruitmentOdds,
  getNonPickupPullLimit,
  type RecruitmentRuleSet,
  type RecruitmentStacks,
} from "~/domain/recruitment-simulation";
import {
  chooseExchange,
  createSimulationSession,
  getCompletionPulls,
  getObtainedPull,
  pullHundred,
  pullTen,
  resetSession,
  type SessionContext,
  type SimulatedRow,
  type SimulationSession,
  setActivePickup,
  setStartStack,
  startAutoRun,
  stepAutoRun,
  stopAutoRun,
  toggleTarget,
} from "~/domain/recruitment-simulation-session";
import type { RecruitmentPoolSnapshot } from "~/domain/recruitment-simulator";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";

// A ten-pull of the automatic recruitment comes this often, and faster while the effects are skipped.
const AUTO_STEP_DELAY = 500;
const AUTO_STEP_DELAY_SKIPPING = 70;
// How long a new row of results stays a closed envelope.
const REVEAL_DELAY = 450;

/**
 * The simulator's state: the session (targets, stacks, results), what the screen shows around it, and the automatic
 * recruitment's timer. The session itself changes only through the pure transitions of
 * `recruitment-simulation-session.ts`, always from the latest value, so a timer tick and a press never work on an old one.
 */
export function useRecruitmentSimulator({
  snapshot,
  ruleSet,
  initialStacks,
}: {
  snapshot: RecruitmentPoolSnapshot;
  ruleSet: RecruitmentRuleSet;
  initialStacks: RecruitmentStacks;
}) {
  const context = useMemo<SessionContext>(() => ({ snapshot, ruleSet }), [snapshot, ruleSet]);
  const [session, setSession] = useState<SimulationSession>(() => createSimulationSession(context, initialStacks));
  const sessionRef = useRef(session);
  const [skipEffects, setSkipEffectsState] = useState(false);
  const skipEffectsRef = useRef(false);
  const [star3Only, setStar3Only] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [hiddenRowIds, setHiddenRowIds] = useState<ReadonlySet<string>>(() => new Set());
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  // Counts the pulls added, for the screen to bring the newest results into view.
  const [pullSignal, setPullSignal] = useState(0);
  const revealTimers = useRef(new Set<number>());

  const apply = useCallback((next: SimulationSession) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  useEffect(() => {
    const timers = revealTimers.current;
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);

  const revealRows = useCallback((added: readonly SimulatedRow[]) => {
    if (skipEffectsRef.current) return;
    const ids = added.filter((row) => row.type === "pull").map((row) => row.id);
    if (ids.length === 0) return;
    setHiddenRowIds((current) => new Set([...current, ...ids]));
    const timer = window.setTimeout(() => {
      revealTimers.current.delete(timer);
      setHiddenRowIds((current) => {
        const next = new Set(current);
        for (const id of ids) next.delete(id);
        return next;
      });
    }, REVEAL_DELAY);
    revealTimers.current.add(timer);
  }, []);

  const afterPulls = useCallback(
    (added: readonly SimulatedRow[]) => {
      revealRows(added);
      setPullSignal((count) => count + 1);
    },
    [revealRows],
  );

  const stepAuto = useCallback(() => {
    const result = stepAutoRun(sessionRef.current, context);
    apply(result.session);
    if (result.added.length > 0) afterPulls(result.added);
  }, [afterPulls, apply, context]);

  useEffect(() => {
    if (session.status !== "running") return;
    const timer = window.setInterval(stepAuto, skipEffects ? AUTO_STEP_DELAY_SKIPPING : AUTO_STEP_DELAY);
    return () => window.clearInterval(timer);
  }, [session.status, skipEffects, stepAuto]);

  const pull = useCallback(
    (hundred: boolean) => {
      const result = (hundred ? pullHundred : pullTen)(sessionRef.current, context);
      if (result.added.length === 0) return;
      apply(result.session);
      afterPulls(result.added);
      trackGoogleAnalyticsEvent("recruitment_simulated", { mode: hundred ? "hundred_pull" : "ten_pull" });
    },
    [afterPulls, apply, context],
  );

  const runUntilTargets = useCallback(() => {
    const started = startAutoRun(sessionRef.current);
    if (started === sessionRef.current) return;
    apply(started);
    trackGoogleAnalyticsEvent("recruitment_simulated", { mode: "until_target" });
    stepAuto();
  }, [apply, stepAuto]);

  const setSkipEffects = useCallback((value: boolean) => {
    skipEffectsRef.current = value;
    setSkipEffectsState(value);
    if (value) setHiddenRowIds(new Set());
  }, []);

  // The odds follow the targets and the start stacks. A calculation that takes long (many targets, or a non-pickup
  // one) runs for the deferred values after the screen has drawn what the user just did.
  const deferredTargets = useDeferredValue(session.targets);
  const deferredStartStacks = useDeferredValue(session.startStacks);
  const oddsStale = deferredTargets !== session.targets || deferredStartStacks !== session.startStacks;
  // Changes only when the run passes what is calculated so far.
  const nonPickupPullLimit = getNonPickupPullLimit(session.run.total);
  const odds = useMemo(
    () =>
      calculateRecruitmentOdds({
        snapshot,
        ruleSet,
        targets: deferredTargets,
        stacks: deferredStartStacks,
        nonPickupPullLimit,
      }),
    [snapshot, ruleSet, deferredTargets, deferredStartStacks, nonPickupPullLimit],
  );

  const completionPulls = useMemo(
    () => getCompletionPulls(session.run, session.targets),
    [session.run, session.targets],
  );
  const targetHits = useMemo(() => {
    const hits = new Map<string, number>();
    for (const uid of session.targets) {
      const pulls = getObtainedPull(session.run, uid);
      if (pulls !== null) hits.set(uid, pulls);
    }
    return hits;
  }, [session.run, session.targets]);

  return {
    session,
    odds,
    oddsStale,
    completionPulls,
    targetHits,
    skipEffects,
    setSkipEffects,
    star3Only,
    setStar3Only,
    historyExpanded,
    expandHistory: useCallback(() => setHistoryExpanded(true), []),
    hiddenRowIds,
    pullSignal,
    resetDialogOpen,
    pullTen: useCallback(() => pull(false), [pull]),
    pullHundred: useCallback(() => pull(true), [pull]),
    runUntilTargets,
    stop: useCallback(() => apply(stopAutoRun(sessionRef.current)), [apply]),
    toggleTarget: useCallback((uid: string) => apply(toggleTarget(sessionRef.current, context, uid)), [apply, context]),
    setStartStack: useCallback(
      (scope: keyof RecruitmentStacks, value: number) => apply(setStartStack(sessionRef.current, scope, value)),
      [apply],
    ),
    choosePickup: useCallback((uid: string) => apply(setActivePickup(sessionRef.current, uid)), [apply]),
    chooseExchange: useCallback(
      (rowId: string, uid: string) => apply(chooseExchange(sessionRef.current, context, rowId, uid)),
      [apply, context],
    ),
    // A press on 초기화 stops a running recruitment first, so the dialog asks about a run that is no longer moving.
    requestReset: useCallback(() => {
      apply(stopAutoRun(sessionRef.current));
      setResetDialogOpen(true);
    }, [apply]),
    cancelReset: useCallback(() => setResetDialogOpen(false), []),
    confirmReset: useCallback(() => {
      apply(resetSession(sessionRef.current, context));
      setHiddenRowIds(new Set());
      setHistoryExpanded(false);
      setResetDialogOpen(false);
    }, [apply, context]),
  };
}
