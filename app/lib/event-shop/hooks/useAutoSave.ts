import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { type EventShopState, eventShopSaveBase, eventShopStatesEqual } from "~/domain/event-shop-state";
import { mergeGuestPlannerEventShopPlan } from "~/domain/guest-planner";
import {
  flushGuestPlannerEventShopPlan,
  type GuestPlannerSnapshot,
  readGuestPlanner,
  updateGuestPlanner,
} from "~/lib/guest-planner.client";
import { sendAfter, sendOnLeave, useFlushOnLeave } from "~/lib/leave-save";
import { trackEventShopPlanSaved } from "~/lib/google-analytics-events.client";
import type { ShopState } from "./useShopState";

export type GuestPlannerStatus = "ready" | "memory" | "conflict" | "corrupt" | "unavailable" | "loading" | "none";

type UseAutoSaveParams = {
  state: ShopState;
  signedIn: boolean;
  timelineUid: string;
  shopStateUid: string;
  savedShopState: EventShopState | null;
  isInitialLoad: boolean;
  guestPlannerStatus: GuestPlannerStatus;
};

type PendingAccountSave = {
  state: EventShopState;
  requestId: string;
  // Settles when the request and the reload after it are done, also after the screen is gone.
  settled: Promise<unknown>;
  // The state sent on leaving before this save, which this save replaces once it lands.
  replaces: EventShopState | null;
};

type SaveActionData = {
  success?: boolean;
  error?: string;
  requestId?: string;
};

type AccountSaveResolution =
  | { status: "pending" }
  | { status: "success" }
  | { status: "failure"; error: string }
  | { status: "mismatch"; error: string };

export function resolveAccountSaveResponse({
  fetcherState,
  fetcherData,
  requestId,
}: {
  fetcherState: "idle" | "submitting" | "loading";
  fetcherData: SaveActionData | undefined;
  requestId: string;
}): AccountSaveResolution {
  if (fetcherState !== "idle") return { status: "pending" };
  if (fetcherData?.requestId !== requestId) {
    return {
      status: "mismatch",
      error: "저장 응답을 확인하지 못했어요. 현재 입력은 유지되어 있어요. 다시 시도해주세요.",
    };
  }
  if (fetcherData.success === true) return { status: "success" };
  return {
    status: "failure",
    error: fetcherData.error ?? "상점 계획을 저장하지 못했어요. 다시 시도해주세요.",
  };
}

function toEventShopState(state: ShopState): EventShopState {
  return {
    itemQuantities: state.itemQuantities,
    itemPurchaseDays: state.itemPurchaseDays,
    selectedBonusStudentUids: state.selectedBonusStudentUids,
    bonusStudentSelectionMode: state.bonusStudentSelectionMode,
    selectedBonusStudentUidsByItem: state.selectedBonusStudentUidsByItem,
    enabledStages: state.enabledStages,
    includeRecruitedStudents: state.includeRecruitedStudents,
    existingPaymentItemQuantities: state.existingPaymentItemQuantities,
    includeFirstClear: state.includeFirstClear,
    extraStageRuns: state.extraStageRuns,
    minigameStartRound: state.minigameStartRound,
    minigamePlayCount: state.minigamePlayCount,
    minigamePaymentQuantityMode: state.minigamePaymentQuantityMode,
    cardFlipStrategy: state.cardFlipStrategy,
    overriddenRequiredQuantities: state.overriddenRequiredQuantities,
  };
}

function guestStorageError(status: GuestPlannerStatus): string {
  switch (status) {
    case "memory":
      return "브라우저 저장 공간을 쓸 수 없어 현재 탭에 임시 보관 중이에요.";
    case "conflict":
      return "다른 탭에서 같은 상점 계획을 수정했어요. 현재 입력은 이 탭에 남아 있지만 아직 저장되지 않았어요.";
    case "corrupt":
      return "저장된 게스트 상점 계획을 읽지 못했어요. 현재 입력은 저장되지 않았어요.";
    case "unavailable":
      return "브라우저 상점 계획 저장소에 접근할 수 없어요. 현재 입력은 저장되지 않았어요.";
    case "loading":
      return "브라우저 플래너를 불러오고 있어요. 잠시 후 다시 시도해주세요.";
    case "ready":
    case "none":
      return "브라우저에 상점 계획을 저장하지 못했어요.";
  }
}

export async function resolveGuestSave(
  save: () => Promise<GuestPlannerSnapshot>,
): Promise<{ snapshot: GuestPlannerSnapshot | null; error: string | null }> {
  try {
    const snapshot = await save();
    return {
      snapshot,
      error: snapshot.status === "ready" ? null : guestStorageError(snapshot.status),
    };
  } catch {
    return { snapshot: null, error: guestStorageError("ready") };
  }
}

/** Lets only the most recent guest save or teardown flush write, so a queued stale save cannot undo a newer one. */
export function createGuestSaveGate() {
  let generation = 0;
  return {
    begin(): () => boolean {
      const current = ++generation;
      return () => current === generation;
    },
  };
}

/** Saves guest changes to browser storage and account changes only after server acknowledgement. */
export function useAutoSave({
  state,
  signedIn,
  timelineUid,
  shopStateUid,
  savedShopState,
  isInitialLoad,
  guestPlannerStatus,
}: UseAutoSaveParams) {
  const fetcher = useFetcher<SaveActionData>();
  const renderedState = toEventShopState(state);
  const currentStateKey = JSON.stringify(renderedState);
  const currentState = useMemo(() => JSON.parse(currentStateKey) as EventShopState, [currentStateKey]);
  const currentStateRef = useRef(currentState);
  const fetcherStateRef = useRef(fetcher.state);
  const fetcherSubmitRef = useRef(fetcher.submit);
  const lastSavedStateRef = useRef<EventShopState | null>(null);
  const pendingAccountSaveRef = useRef<PendingAccountSave | null>(null);
  const sentOnLeaveRef = useRef<EventShopState | null>(null);
  const accountSaveSequenceRef = useRef(0);
  const accountSaveFailedRef = useRef(false);
  const initialAccountSavePendingRef = useRef(signedIn && savedShopState === null);
  const [guestSaveGate] = useState(createGuestSaveGate);
  const [saveError, setSaveError] = useState<string | null>(() =>
    !signedIn && guestPlannerStatus !== "ready" && guestPlannerStatus !== "none"
      ? guestStorageError(guestPlannerStatus)
      : null,
  );

  currentStateRef.current = currentState;
  fetcherStateRef.current = fetcher.state;
  fetcherSubmitRef.current = fetcher.submit;

  useEffect(() => {
    if (lastSavedStateRef.current === null) {
      lastSavedStateRef.current = savedShopState ?? currentStateRef.current;
      return;
    }

    if (savedShopState && eventShopStatesEqual(lastSavedStateRef.current, savedShopState)) {
      lastSavedStateRef.current = savedShopState;
    }
  }, [savedShopState]);

  const saveGuestState = useCallback(
    async (nextState: EventShopState, force = false) => {
      const isLatest = guestSaveGate.begin();
      const baseline = lastSavedStateRef.current;
      if (baseline && eventShopStatesEqual(baseline, nextState) && !force) return;
      const baseState = baseline ?? nextState;
      let superseded = false;
      const resolution = await resolveGuestSave(() =>
        updateGuestPlanner((envelope) => {
          if (!isLatest()) {
            superseded = true;
            return envelope;
          }
          return mergeGuestPlannerEventShopPlan(envelope, { timelineUid, shopStateUid, state: nextState, baseState });
        }),
      );
      if (superseded) return;
      if (resolution.error) {
        setSaveError(resolution.error);
        return;
      }
      if (resolution.snapshot?.status !== "ready") return;
      lastSavedStateRef.current = nextState;
      setSaveError(null);
      trackEventShopPlanSaved(true);
    },
    [guestSaveGate, shopStateUid, timelineUid],
  );

  const flushGuestState = useCallback(
    (nextState: EventShopState, force = false) => {
      guestSaveGate.begin();
      const baseline = lastSavedStateRef.current;
      if (baseline && eventShopStatesEqual(baseline, nextState) && !force) return;
      try {
        const result = flushGuestPlannerEventShopPlan(
          { timelineUid, shopStateUid, state: nextState },
          baseline ?? nextState,
        );
        if (result.status === "ready") {
          lastSavedStateRef.current = nextState;
          setSaveError(null);
          trackEventShopPlanSaved(true);
          return;
        }
        setSaveError(guestStorageError(result.status));
      } catch {
        setSaveError(guestStorageError("ready"));
      }
    },
    [guestSaveGate, shopStateUid, timelineUid],
  );

  useEffect(() => {
    if (signedIn || isInitialLoad) return;
    void saveGuestState(currentState, guestPlannerStatus === "memory");
  }, [currentState, guestPlannerStatus, isInitialLoad, saveGuestState, signedIn]);

  useEffect(() => {
    if (signedIn) return;
    const flush = () => flushGuestState(currentStateRef.current, guestPlannerStatus === "memory");
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flushGuestState, guestPlannerStatus, signedIn]);

  const submitAccountSave = useCallback(
    (nextState: EventShopState) => {
      const sentOnLeave = sentOnLeaveRef.current;
      const baseState = eventShopSaveBase(
        lastSavedStateRef.current ?? nextState,
        sentOnLeave ? [sentOnLeave] : [],
        nextState,
      );
      const requestId = `detail-save-${Date.now()}-${++accountSaveSequenceRef.current}`;
      const pending: PendingAccountSave = {
        state: nextState,
        requestId,
        settled: Promise.resolve(),
        replaces: sentOnLeave,
      };
      pendingAccountSaveRef.current = pending;
      try {
        pending.settled = Promise.resolve(
          fetcherSubmitRef.current(
            { save: nextState, base: baseState, requestId },
            {
              method: "post",
              action: `/api/events/${timelineUid}/shop-state`,
              encType: "application/json",
            },
          ),
        );
      } catch {
        pendingAccountSaveRef.current = null;
        accountSaveFailedRef.current = true;
        setSaveError("상점 계획을 저장하지 못했어요. 다시 시도해주세요.");
      }
    },
    [timelineUid],
  );

  useEffect(() => {
    if (!signedIn || isInitialLoad) return;

    const interval = setInterval(() => {
      if (accountSaveFailedRef.current || pendingAccountSaveRef.current) return;
      if (fetcherStateRef.current !== "idle") return;

      const currentState = currentStateRef.current;
      const needsInitialSave = initialAccountSavePendingRef.current;
      const sentOnLeave = sentOnLeaveRef.current;
      if (
        !needsInitialSave &&
        lastSavedStateRef.current &&
        eventShopStatesEqual(lastSavedStateRef.current, currentState) &&
        (!sentOnLeave || eventShopStatesEqual(sentOnLeave, currentState))
      ) {
        return;
      }

      submitAccountSave(currentState);
    }, 1500);

    return () => clearInterval(interval);
  }, [isInitialLoad, signedIn, submitAccountSave]);

  // Account edits that the interval has not saved yet are sent when the screen is left.
  useFlushOnLeave((reason) => {
    const confirmed = lastSavedStateRef.current;
    if (!signedIn || isInitialLoad || !confirmed) return;
    const nextState = currentStateRef.current;
    const pending = pendingAccountSaveRef.current;
    const sentOnLeave = sentOnLeaveRef.current;
    if (sentOnLeave && eventShopStatesEqual(sentOnLeave, nextState)) return;
    const unconfirmed = [sentOnLeave, pending?.state ?? null].filter((state) => state !== null);
    if ([confirmed, ...unconfirmed].every((state) => eventShopStatesEqual(state, nextState))) return;
    // The running save outlives a screen change and carries this state already.
    if (reason === "unmount" && pending && eventShopStatesEqual(pending.state, nextState)) return;

    const body = { save: nextState, base: eventShopSaveBase(confirmed, unconfirmed, nextState) };
    const send = () => sendOnLeave(`/api/events/${timelineUid}/shop-state`, body);
    // The server merges saves in the order it gets them, so a newer one waits for the running one while it can.
    if (reason === "unmount" && pending) sendAfter(pending.settled, send);
    else send();
    sentOnLeaveRef.current = nextState;
  });

  useEffect(() => {
    if (!pendingAccountSaveRef.current) return;

    const pendingSave = pendingAccountSaveRef.current;
    const resolution = resolveAccountSaveResponse({
      fetcherState: fetcher.state,
      fetcherData: fetcher.data,
      requestId: pendingSave.requestId,
    });
    if (resolution.status === "pending") return;

    pendingAccountSaveRef.current = null;
    if (resolution.status === "success") {
      lastSavedStateRef.current = pendingSave.state;
      if (sentOnLeaveRef.current === pendingSave.replaces) sentOnLeaveRef.current = null;
      initialAccountSavePendingRef.current = false;
      accountSaveFailedRef.current = false;
      setSaveError(null);
      trackEventShopPlanSaved(true);
      return;
    }

    accountSaveFailedRef.current = true;
    setSaveError(resolution.error);
  }, [fetcher.data, fetcher.state]);

  const retrySave = useCallback(() => {
    const currentState = currentStateRef.current;
    if (!signedIn) {
      if (
        savedShopState === null &&
        lastSavedStateRef.current &&
        eventShopStatesEqual(lastSavedStateRef.current, currentState)
      ) {
        const snapshot = readGuestPlanner();
        setSaveError(snapshot.status === "ready" ? null : guestStorageError(snapshot.status));
        return;
      }
      saveGuestState(currentState, true);
      return;
    }
    if (fetcherStateRef.current !== "idle" || pendingAccountSaveRef.current) return;

    accountSaveFailedRef.current = false;
    submitAccountSave(currentState);
  }, [savedShopState, saveGuestState, signedIn, submitAccountSave]);

  const isSaving = fetcher.state === "submitting" || fetcher.state === "loading";
  return { isSaving, saveError, retrySave };
}
