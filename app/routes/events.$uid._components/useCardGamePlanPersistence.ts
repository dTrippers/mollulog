import { useCallback, useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import type { CardGamePlan } from "~/domain/event-shop/card-game";
import { clampSweepsDone, defaultCardGamePlan } from "~/domain/event-shop/card-game-plan";
import { setGuestPlannerCardGamePlan } from "~/domain/guest-planner";
import { normalizeCardGamePlan } from "~/domain/planner-state";
import type { CardGamePlanPersistenceState } from "~/lib/event-shop/plan-context";
import { flushGuestPlannerCardGamePlan, updateGuestPlanner } from "~/lib/guest-planner.client";
import { cardGameLocale } from "~/locales/ko";

type CardGameSaveResponse = { success?: boolean; error?: string; plan?: CardGamePlan };

const SAVE_DELAY_MS = 800;

// What would be saved: the sweeps done are held back to the sweeps only here, so editing the sweep count does not lose them.
function savablePlan(plan: CardGamePlan): CardGamePlan {
  return clampSweepsDone(plan);
}

function planKey(plan: CardGamePlan | null): string {
  const savable = plan && savablePlan(plan);
  return JSON.stringify(savable && (normalizeCardGamePlan(savable) ?? savable));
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

// Keeps the card game plan the Sensei edits and saves it apart from the shop plan: to the account when signed in, to
// the browser otherwise. A plan that equals the default and was never saved is not saved, so visiting the screen
// leaves nothing behind. The plan the shop calculator counts is null until a plan exists.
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
  const guestSaveInFlightRef = useRef(false);
  const flushedKeyRef = useRef<string | null>(null);
  const [guestSaving, setGuestSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const setPlan = useCallback((next: CardGamePlan) => {
    planRef.current = next;
    setPlanState(next);
  }, []);

  const isDirty = planKey(plan) !== planKey(stored ?? defaultCardGamePlan());

  // The loader's saved plan changes when the shop changes or the page reloads its data. An untouched plan follows it.
  useEffect(() => {
    const shopChanged = loadedShopStateUidRef.current !== shopStateUid;
    const savedChanged = planKey(lastExternalRef.current) !== planKey(savedPlan);
    if (!shopChanged && !savedChanged) return;
    loadedShopStateUidRef.current = shopStateUid;
    lastExternalRef.current = savedPlan;
    const untouched = planKey(planRef.current) === planKey(storedRef.current ?? defaultCardGamePlan());
    if (shopChanged || untouched) {
      submittedRef.current = null;
      setSaveError(null);
      setStored(savedPlan);
      setPlan(savedPlan ?? defaultCardGamePlan());
    }
  }, [savedPlan, setPlan, shopStateUid]);

  const saveGuestPlan = useCallback(
    async (submitted: CardGamePlan) => {
      if (guestSaveInFlightRef.current) return;
      guestSaveInFlightRef.current = true;
      setGuestSaving(true);
      setSaveError(null);
      try {
        const snapshot = await updateGuestPlanner((envelope) =>
          setGuestPlannerCardGamePlan(envelope, shopStateUid, savablePlan(submitted)),
        );
        if (snapshot.status !== "ready") {
          setSaveError(cardGameLocale.save.guestFailed);
          return;
        }
        setStored(savablePlan(submitted));
      } catch {
        setSaveError(cardGameLocale.save.guestFailed);
      } finally {
        guestSaveInFlightRef.current = false;
        setGuestSaving(false);
      }
    },
    [shopStateUid],
  );

  const submitAccountPlan = useCallback(
    (submitted: CardGamePlan) => {
      submittedRef.current = submitted;
      setSaveError(null);
      try {
        fetcher.submit(
          { shopStateUid, plan: savablePlan(submitted) },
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
    if (response.success && response.plan) {
      submittedRef.current = null;
      setStored(response.plan);
      setSaveError(null);
    } else {
      submittedRef.current = null;
      setSaveError(response.error ?? cardGameLocale.save.failed);
    }
  }, [fetcher.data]);

  // Saves the plan a moment after the last change. A failed save waits for the retry button instead of looping.
  useEffect(() => {
    if (!isDirty || saveError || guestSaving || guestSaveInFlightRef.current || fetcher.state !== "idle") return;
    const timeout = setTimeout(() => {
      if (signedIn) submitAccountPlan(plan);
      else void saveGuestPlan(plan);
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [fetcher.state, guestSaving, isDirty, plan, saveError, saveGuestPlan, signedIn, submitAccountPlan]);

  // An edit made in the last moments before the page goes away (a link, a reload, closing the tab) is saved at once
  // instead of waiting for the delay: to the browser synchronously, to the account by a request that outlives the page.
  // A plan that is saved already, or was flushed a moment ago by the page hiding, is not sent again.
  useEffect(() => {
    const flush = () => {
      const latest = planRef.current;
      const key = planKey(latest);
      if (key === planKey(storedRef.current ?? defaultCardGamePlan()) || key === flushedKeyRef.current) return;
      flushedKeyRef.current = key;
      const savable = savablePlan(latest);
      if (signedIn) {
        sendAccountPlanOnLeave(shopStateUid, savable);
        return;
      }
      try {
        if (flushGuestPlannerCardGamePlan(shopStateUid, savable).status === "ready") setStored(savable);
      } catch {
        // The browser refused the write while the page is leaving; the debounced save has already reported failures.
      }
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [shopStateUid, signedIn]);

  const retrySave = useCallback(() => setSaveError(null), []);

  return {
    plan,
    setPlan,
    // What the shop calculator counts: nothing until a plan is saved or the Sensei changes the default.
    calculationPlan: stored === null && !isDirty ? null : plan,
    persistence: {
      isSaving: guestSaving || fetcher.state !== "idle",
      saveError,
      retrySave,
    } satisfies CardGamePlanPersistenceState,
  };
}
