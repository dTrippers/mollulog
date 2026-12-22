import { useCallback, useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import type { CardGamePlan } from "~/domain/event-shop/card-game";
import { defaultCardGamePlan } from "~/domain/event-shop/card-game-plan";
import { writeGuestPlannerCardGamePlan } from "~/lib/guest-planner.client";
import type { CardGamePlanPersistenceState } from "~/lib/event-shop/plan-context";
import { cardGameLocale } from "~/locales/ko";

type CardGameSaveResponse = { success?: boolean; error?: string; plan?: CardGamePlan };

const SAVE_DELAY_MS = 800;

// What a plan holds, without the stamp of its last edit: two plans with the same key are the same plan to the Sensei.
function contentKey(plan: CardGamePlan | null): string {
  return JSON.stringify(plan && { games: plan.games, sweeps: plan.sweeps, sweepsDone: plan.sweepsDone });
}

function stampOf(plan: CardGamePlan | null): number {
  return plan?.editedAt ?? 0;
}

// Sends the account's plan so that it still arrives while the page is going away.
function sendAccountPlanOnLeave(shopStateUid: string, plan: CardGamePlan) {
  try {
    void fetch("/api/planner/card-game", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shopStateUid, plan }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Nothing more can be done while the page is leaving.
  }
}

// Keeps the card game plan the Sensei edits and saves it apart from the shop plan: to the browser when signed out, to the
// account otherwise. A plan that equals the default and was never saved is not saved, so visiting the screen leaves
// nothing behind. The plan the shop calculator counts is null until a plan exists.
//
// Every edit is stamped with the time it was made, and the newest stamp wins wherever plans meet.
// - Signed out: each edit is written to the browser at once, in order, by one synchronous write. There is no delay to
//   leave early and no second writer to overtake it.
// - Signed in: the plan is sent a moment after the last edit, and at once when the page unmounts or hides. The server keeps
//   the plan with the newer stamp, so a request that arrives late cannot overwrite a newer edit.
export function useCardGamePlanPersistence({
  shopStateUid,
  signedIn,
  savedPlan,
}: {
  shopStateUid: string;
  signedIn: boolean;
  savedPlan: CardGamePlan | null;
}) {
  const fetcher = useFetcher<CardGameSaveResponse>();
  const [plan, setPlanState] = useState<CardGamePlan>(savedPlan ?? defaultCardGamePlan());
  const planRef = useRef(plan);
  planRef.current = plan;
  // What storage holds, as far as this page knows: the saved plan, or null for none.
  const [stored, setStored] = useState<CardGamePlan | null>(savedPlan);
  const storedRef = useRef(stored);
  storedRef.current = stored;
  const loadedShopStateUidRef = useRef(shopStateUid);
  const lastExternalRef = useRef(savedPlan);
  const submittedRef = useRef<CardGamePlan | null>(null);
  const handledResponseRef = useRef<unknown>(null);
  const flushedKeyRef = useRef<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // The plan the page shows changes to a plan that is already saved (the loader's, or the one the server kept).
  const adoptPlan = useCallback((next: CardGamePlan) => {
    planRef.current = next;
    setPlanState(next);
  }, []);

  const writeGuestPlan = useCallback(
    (next: CardGamePlan) => {
      try {
        if (writeGuestPlannerCardGamePlan(shopStateUid, next).status === "ready") {
          setStored(next);
          setSaveError(null);
          return;
        }
      } catch {
        // Reported below, as for any write the browser refuses.
      }
      setSaveError(cardGameLocale.save.guestFailed);
    },
    [shopStateUid],
  );

  // An edit by the Sensei. Its stamp is later than the plan's before it, even within one millisecond.
  const setPlan = useCallback(
    (next: CardGamePlan) => {
      const stamped = { ...next, editedAt: Math.max(Date.now(), stampOf(planRef.current) + 1) };
      adoptPlan(stamped);
      if (signedIn) return;
      if (contentKey(stamped) === contentKey(storedRef.current ?? defaultCardGamePlan())) return;
      writeGuestPlan(stamped);
    },
    [adoptPlan, signedIn, writeGuestPlan],
  );

  const isDirty = contentKey(plan) !== contentKey(stored ?? defaultCardGamePlan());

  // The loader's saved plan, or the browser's, changes when the shop changes, the page reloads its data, or this page
  // wrote it. The newest stamp wins: a saved plan that is the plan on screen or older than it changes nothing, so the
  // echo of a write cannot reset what the Sensei is typing. An untouched plan follows a saved plan that is not older.
  useEffect(() => {
    const shopChanged = loadedShopStateUidRef.current !== shopStateUid;
    const savedChanged = JSON.stringify(lastExternalRef.current) !== JSON.stringify(savedPlan);
    if (!shopChanged && !savedChanged) return;
    loadedShopStateUidRef.current = shopStateUid;
    lastExternalRef.current = savedPlan;
    const local = planRef.current;
    if (!shopChanged && savedPlan && JSON.stringify(savedPlan) === JSON.stringify(local)) {
      setStored(savedPlan);
      return;
    }
    const untouched = contentKey(local) === contentKey(storedRef.current ?? defaultCardGamePlan());
    const newer = stampOf(savedPlan) > stampOf(local);
    const older = stampOf(savedPlan) < stampOf(local);
    if (shopChanged || (untouched && !older) || newer) {
      submittedRef.current = null;
      setSaveError(null);
      setStored(savedPlan);
      adoptPlan(savedPlan ?? defaultCardGamePlan());
    }
  }, [adoptPlan, savedPlan, shopStateUid]);

  const submitAccountPlan = useCallback(
    (submitted: CardGamePlan) => {
      submittedRef.current = submitted;
      setSaveError(null);
      try {
        fetcher.submit(
          { shopStateUid, plan: submitted },
          { method: "post", action: "/api/planner/card-game", encType: "application/json" },
        );
      } catch {
        submittedRef.current = null;
        setSaveError(cardGameLocale.save.failed);
      }
    },
    [fetcher.submit, shopStateUid],
  );

  useEffect(() => {
    const response = fetcher.data;
    if (!response || handledResponseRef.current === response) return;
    handledResponseRef.current = response;
    const submitted = submittedRef.current;
    submittedRef.current = null;
    if (response.success && response.plan) {
      setStored(response.plan);
      setSaveError(null);
      // The server kept a plan newer than the one sent, which another page saved: that plan is the plan now.
      if (submitted && stampOf(response.plan) > stampOf(planRef.current)) adoptPlan(response.plan);
    } else {
      setSaveError(response.error ?? cardGameLocale.save.failed);
    }
  }, [adoptPlan, fetcher.data]);

  // Signed in: sends the plan a moment after the last change. A failed save waits for the retry button instead of looping.
  useEffect(() => {
    if (!signedIn || !isDirty || saveError || fetcher.state !== "idle") return;
    const timeout = setTimeout(() => submitAccountPlan(plan), SAVE_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [fetcher.state, isDirty, plan, saveError, signedIn, submitAccountPlan]);

  // Signed in: an edit made in the last moments before the page goes away (a link, a reload, closing the tab) is sent at
  // once by a request that outlives the page. A plan that is saved already, or was sent a moment ago by the page hiding,
  // is not sent again. If an earlier request is still on its way, the newer stamp decides on the server.
  useEffect(() => {
    if (!signedIn) return;
    const flush = () => {
      const latest = planRef.current;
      const key = JSON.stringify(latest);
      const content = contentKey(latest);
      // A request on its way may store something else than the plan last known to be stored, so it must match as well.
      const saved =
        content === contentKey(storedRef.current ?? defaultCardGamePlan()) &&
        (submittedRef.current === null || content === contentKey(submittedRef.current));
      if (saved || key === flushedKeyRef.current) return;
      flushedKeyRef.current = key;
      sendAccountPlanOnLeave(shopStateUid, latest);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [shopStateUid, signedIn]);

  // The browser write is retried by writing the plan again; the account save is retried by the effect above.
  const retrySave = useCallback(() => {
    if (signedIn) {
      setSaveError(null);
      return;
    }
    writeGuestPlan(planRef.current);
  }, [signedIn, writeGuestPlan]);

  return {
    plan,
    setPlan,
    // What the shop calculator counts: nothing until a plan is saved or the Sensei changes the default.
    calculationPlan: stored === null && !isDirty ? null : plan,
    persistence: {
      isSaving: fetcher.state !== "idle",
      saveError,
      retrySave,
    } satisfies CardGamePlanPersistenceState,
  };
}
