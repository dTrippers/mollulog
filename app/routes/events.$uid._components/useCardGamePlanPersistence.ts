import { useCallback, useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import type { CardGamePlan } from "~/domain/event-shop/card-game";
import { defaultCardGamePlan } from "~/domain/event-shop/card-game-plan";
import { normalizeCardGamePlan } from "~/domain/planner-state";
import type { CardGamePlanPersistenceState } from "~/lib/event-shop/plan-context";
import { updateGuestPlanner } from "~/lib/guest-planner.client";
import { cardGameLocale } from "~/locales/ko";

type CardGameSaveResponse = { success?: boolean; error?: string; plan?: CardGamePlan };

const SAVE_DELAY_MS = 800;

function planKey(plan: CardGamePlan | null): string {
  return JSON.stringify(plan && (normalizeCardGamePlan(plan) ?? plan));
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
        const snapshot = await updateGuestPlanner((envelope) => ({
          ...envelope,
          document: {
            ...envelope.document,
            cardGameProgress: { ...envelope.document.cardGameProgress, [shopStateUid]: submitted },
          },
        }));
        if (snapshot.status !== "ready") {
          setSaveError(cardGameLocale.save.guestFailed);
          return;
        }
        setStored(submitted);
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
