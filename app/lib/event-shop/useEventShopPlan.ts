import { useEffect, useMemo, useRef, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { calculateCardFlipStrategyComparison } from "~/domain/card-flip-strategy";
import type { MinigameConfig, MinigamePayment, RewardItem, RoadPuzzleMap } from "~/domain/event-shop";
import { buildCollectableResources } from "~/domain/event-shop/calculations/collectable-resources";
import { calculateResourceLedger } from "~/domain/event-shop/calculations/ledger";
import { type CardGamePlan, cardGameRemaining, deriveCardGameDisplay } from "~/domain/event-shop/card-game";
import {
  deriveEventLocationModel,
  type EventLocationPlan,
  eventLocationRemaining,
} from "~/domain/event-shop/event-location";
import {
  convertClueSearchCostsToPoints,
  filterClueSearchShopResources,
  resolveClueSearchExchange,
} from "~/domain/event-shop/clue-search";
import { deriveJankenPlan, getJankenResourceRoles } from "~/domain/event-shop/janken";
import {
  calculateTreasureHuntEstimate,
  getTreasureHuntRoundSelection,
  shouldHoldTreasureHuntShopCalculations,
  type TreasureHuntEstimate,
} from "~/domain/event-shop/treasure-hunt";
import { calculateMinigamePaymentCosts } from "~/domain/event-shop/utils";
import type { SavedShopStateSource } from "~/domain/event-shop-state-key";
import type { JankenPlannerEntry } from "~/domain/planner-state";
import { getRoadPuzzleTotalCost, getRoadPuzzleTotalRewards } from "~/domain/road-puzzle/calculator";
import type { GuestPlannerStatus } from "~/lib/event-shop/hooks";
import { useAutoSave, useBonusCalculation, useShopCalculations, useShopState } from "~/lib/event-shop/hooks";
import { useRoadPuzzleStats } from "~/lib/event-shop/hooks/useRoadPuzzleStats";
import { useTreasureHuntStats } from "~/lib/event-shop/hooks/useTreasureHuntStats";
import type {
  CardGamePlanPersistenceState,
  EventLocationApState,
  EventLocationPlanPersistenceState,
  EventShopPlanContext,
  TreasureHuntSectionState,
} from "~/lib/event-shop/plan-context";
import type { EventShopState } from "~/models/event-shop-state";

const EMPTY_ROAD_PUZZLE_MAPS: RoadPuzzleMap[] = [];
const EMPTY_JANKEN_STAGE_PLAYS: Record<string, number> = {};
const NO_MINIGAME_PAYMENTS: MinigamePayment[] = [];
const NO_MINIGAME_REWARDS: RewardItem[] = [];

export type EventShopControllerInput = {
  stages: EventShopPlanContext["stages"];
  shopResources: EventShopPlanContext["shopResources"];
  ownedQuantities: EventShopPlanContext["ownedQuantities"];
  eventRewardBonus: EventShopPlanContext["eventRewardBonus"];
  recruitedStudentUids: string[];
  eventUid: string;
  shopStateUid: string;
  savedShopState: EventShopState | null;
  savedShopStateSource: SavedShopStateSource;
  availablePurchaseDays: number;
  signedIn: boolean;
  guestPlannerStatus: GuestPlannerStatus;
  minigameConfig: MinigameConfig | null;
  jankenStudentGrowthUid?: string | null;
  jankenEntry: JankenPlannerEntry;
  savedJankenEntry: JankenPlannerEntry | null;
  setJankenEntry: EventShopPlanContext["setJankenEntry"];
  jankenDefaultProgress: EventShopPlanContext["jankenDefaultProgress"];
  jankenPersistence: EventShopPlanContext["jankenPersistence"];
  cardGame: {
    plan: CardGamePlan;
    setPlan: (plan: CardGamePlan) => void;
    // What the shop calculator counts; null until the card game has a plan.
    calculationPlan: CardGamePlan | null;
    persistence: CardGamePlanPersistenceState;
  };
  eventLocation: {
    plan: EventLocationPlan;
    setPlan: (plan: EventLocationPlan) => void;
    // What the shop calculator counts; null until the event location has a plan.
    calculationPlan: EventLocationPlan | null;
    persistence: EventLocationPlanPersistenceState;
  };
};

export function useEventShopPlan(input: EventShopControllerInput) {
  const language = useSiteLanguage();
  const {
    stages,
    shopResources,
    ownedQuantities,
    eventRewardBonus,
    recruitedStudentUids,
    eventUid,
    shopStateUid,
    savedShopState,
    savedShopStateSource,
    availablePurchaseDays,
    signedIn,
    guestPlannerStatus,
    minigameConfig,
    jankenStudentGrowthUid,
    jankenEntry,
    savedJankenEntry,
    setJankenEntry,
    jankenDefaultProgress,
    jankenPersistence,
    cardGame,
    eventLocation,
  } = input;
  const clueSearchExchange = useMemo(
    () => resolveClueSearchExchange(minigameConfig, shopResources),
    [minigameConfig, shopResources],
  );
  const visibleShopResources = useMemo(
    () => filterClueSearchShopResources(shopResources, clueSearchExchange),
    [clueSearchExchange, shopResources],
  );
  const isTreasureHunt = minigameConfig?.minigameType === "treasure_hunt";
  const isRoadPuzzle = minigameConfig?.minigameType === "road_puzzle";
  const treasureHunt = isTreasureHunt ? (minigameConfig.treasureHunt ?? null) : null;
  const roadPuzzle = isRoadPuzzle ? (minigameConfig.roadPuzzle ?? null) : null;
  const roadPuzzlePaymentQuantity = isRoadPuzzle ? minigameConfig.payment.quantity : 0;

  const collectableResources = useMemo(
    () =>
      buildCollectableResources({
        shopResources: visibleShopResources,
        stages,
        minigameConfig,
        clueSearchExchange,
        language,
      }),
    [clueSearchExchange, language, minigameConfig, stages, visibleShopResources],
  );

  const { state, actions } = useShopState({
    savedShopState,
    recruitedStudentUids,
    shopResources: visibleShopResources,
    stages,
    signedIn,
  });
  const jankenConfig = (minigameConfig?.minigameType === "janken" ? minigameConfig.janken : null) ?? null;
  const jankenResourceRoles = useMemo(
    () =>
      jankenConfig?.status === "available"
        ? getJankenResourceRoles(
            jankenConfig,
            visibleShopResources.map(({ paymentResource }) => paymentResource.uid),
            jankenStudentGrowthUid ?? null,
          )
        : { entryUid: null, shopUid: null, studentUid: null, equipmentUid: null },
    [jankenConfig, jankenStudentGrowthUid, visibleShopResources],
  );
  const linkedJankenShopLedger = useMemo(
    () =>
      jankenConfig?.status === "available"
        ? calculateResourceLedger({
            shopResources: visibleShopResources,
            itemQuantities: state.itemQuantities,
            itemPurchaseDays: state.itemPurchaseDays,
            existingPaymentItemQuantities: state.existingPaymentItemQuantities,
            stages,
            includeFirstClear: state.includeFirstClear,
            minigameStartRound: state.minigameStartRound,
            minigamePlayCount: 0,
            jankenStagePlays: EMPTY_JANKEN_STAGE_PLAYS,
            jankenClearedStageUids: jankenEntry.progress.clearedStageUids,
            jankenScore: {
              currentScore: jankenEntry.progress.cumulativeScore,
              averageScore: jankenEntry.goals.averageScore,
            },
            minigameConfig,
            overriddenRequiredQuantities: state.overriddenRequiredQuantities,
          })
        : null,
    [
      jankenConfig,
      jankenEntry.goals.averageScore,
      jankenEntry.progress.clearedStageUids,
      jankenEntry.progress.cumulativeScore,
      minigameConfig,
      stages,
      state.existingPaymentItemQuantities,
      state.includeFirstClear,
      state.itemPurchaseDays,
      state.itemQuantities,
      state.minigameStartRound,
      state.overriddenRequiredQuantities,
      visibleShopResources,
    ],
  );
  const jankenPlan = useMemo(
    () =>
      deriveJankenPlan(jankenConfig, jankenEntry, jankenDefaultProgress, {
        shopCurrencyRequired: jankenResourceRoles.shopUid
          ? (linkedJankenShopLedger?.remainingToFarm[jankenResourceRoles.shopUid] ?? 0)
          : 0,
        shopCurrencyResourceUid: jankenResourceRoles.shopUid ?? undefined,
        studentGrowthResourceUid: jankenStudentGrowthUid,
      }),
    [
      jankenConfig,
      jankenDefaultProgress,
      jankenEntry,
      jankenResourceRoles.shopUid,
      jankenStudentGrowthUid,
      linkedJankenShopLedger,
    ],
  );
  const jankenShopCurrency = {
    uid: jankenResourceRoles.shopUid,
    required: jankenResourceRoles.shopUid
      ? (linkedJankenShopLedger?.remainingToFarm[jankenResourceRoles.shopUid] ?? 0)
      : 0,
    total: jankenResourceRoles.shopUid ? (linkedJankenShopLedger?.requiredTotals[jankenResourceRoles.shopUid] ?? 0) : 0,
    owned: jankenResourceRoles.shopUid ? (linkedJankenShopLedger?.existing[jankenResourceRoles.shopUid] ?? 0) : 0,
  };
  const jankenStagePlays = jankenPlan.status === "available" ? jankenPlan.stagePlays : EMPTY_JANKEN_STAGE_PLAYS;
  const cardFlipComparison = useMemo(() => {
    if (minigameConfig?.minigameType !== "card_flip" || minigameConfig.cardFlip?.status !== "available") return null;
    return calculateCardFlipStrategyComparison(minigameConfig.cardFlip, state.minigamePlayCount);
  }, [minigameConfig, state.minigamePlayCount]);
  const cardGameData = minigameConfig?.minigameType === "card_game" ? (minigameConfig.cardGame ?? null) : null;
  const cardGameConfig = cardGameData?.status === "available" ? cardGameData.config : null;
  const cardGameShopCurrency = useMemo(
    () =>
      cardGameConfig
        ? (deriveCardGameDisplay(
            cardGameConfig,
            visibleShopResources.flatMap(({ paymentResource, purchaseTiers }) => [
              paymentResource.uid,
              ...purchaseTiers.map((tier) => tier.paymentResource.uid),
            ]),
          ).shopCurrency ?? null)
        : null,
    [cardGameConfig, visibleShopResources],
  );
  // The shop's own need for the shop currency, before any card game run: what the card game screen compares against.
  const cardGameShopLedger = useMemo(
    () =>
      cardGameShopCurrency
        ? calculateResourceLedger({
            shopResources: visibleShopResources,
            itemQuantities: state.itemQuantities,
            itemPurchaseDays: state.itemPurchaseDays,
            existingPaymentItemQuantities: state.existingPaymentItemQuantities,
            stages,
            includeFirstClear: state.includeFirstClear,
            minigamePlayCount: 0,
            overriddenRequiredQuantities: state.overriddenRequiredQuantities,
          })
        : null,
    [
      cardGameShopCurrency,
      stages,
      state.existingPaymentItemQuantities,
      state.includeFirstClear,
      state.itemPurchaseDays,
      state.itemQuantities,
      state.overriddenRequiredQuantities,
      visibleShopResources,
    ],
  );
  const cardGameShop = useMemo(
    () =>
      cardGameShopCurrency && cardGameShopLedger
        ? {
            currency: cardGameShopCurrency,
            required: cardGameShopLedger.requiredTotals[cardGameShopCurrency.resourceUid] ?? 0,
            held: cardGameShopLedger.existing[cardGameShopCurrency.resourceUid] ?? 0,
          }
        : null,
    [cardGameShopCurrency, cardGameShopLedger],
  );
  // The shop calculator plans only the runs not marked settled; a run marked settled already is in the held quantities.
  const cardGameRemainingRuns = useMemo(
    () =>
      cardGameConfig && cardGame.calculationPlan ? cardGameRemaining(cardGameConfig, cardGame.calculationPlan) : null,
    [cardGame.calculationPlan, cardGameConfig],
  );
  const eventLocationData =
    minigameConfig?.minigameType === "event_location" ? (minigameConfig.eventLocation ?? null) : null;
  const eventLocationModel = useMemo(
    () => (eventLocationData?.status === "available" ? deriveEventLocationModel(eventLocationData.config) : null),
    [eventLocationData],
  );
  // The shop calculator plans only the remaining runs of the plan it counts; without a counted plan it plans none.
  const eventLocationRemainingRuns = useMemo(
    () =>
      eventLocationModel && eventLocation.calculationPlan
        ? eventLocationRemaining(eventLocationModel, eventLocation.calculationPlan)
        : null,
    [eventLocation.calculationPlan, eventLocationModel],
  );
  const selectedCardFlipResult =
    cardFlipComparison?.find(({ strategy }) => strategy === state.cardFlipStrategy) ?? null;
  const roadPuzzleCalculation = useRoadPuzzleStats(roadPuzzle?.maps ?? EMPTY_ROAD_PUZZLE_MAPS, Boolean(roadPuzzle));
  const roadPuzzleTotalCost = useMemo(() => {
    if (!roadPuzzle || state.minigamePlayCount <= 0 || roadPuzzleCalculation.status !== "ready") return null;
    return getRoadPuzzleTotalCost(
      roadPuzzle,
      roadPuzzleCalculation.resultsByUid,
      Math.max(1, state.minigameStartRound),
      state.minigamePlayCount,
      state.minigamePaymentQuantityMode,
      roadPuzzlePaymentQuantity,
    );
  }, [
    roadPuzzle,
    roadPuzzleCalculation.resultsByUid,
    roadPuzzleCalculation.status,
    roadPuzzlePaymentQuantity,
    state.minigamePaymentQuantityMode,
    state.minigamePlayCount,
    state.minigameStartRound,
  ]);
  const treasureHuntRoundSelection = useMemo(
    () =>
      getTreasureHuntRoundSelection(
        isTreasureHunt ? treasureHunt : null,
        state.minigameStartRound,
        state.minigamePlayCount,
      ),
    [isTreasureHunt, state.minigamePlayCount, state.minigameStartRound, treasureHunt],
  );
  const treasureHuntStats = useTreasureHuntStats(
    treasureHuntRoundSelection.workerItems,
    treasureHuntRoundSelection.workerItems.length > 0,
  );
  const treasureHuntCalculation = useMemo<TreasureHuntSectionState>(() => {
    let status: TreasureHuntSectionState["status"] = "empty";
    let estimate: TreasureHuntEstimate | null = null;
    if (treasureHuntRoundSelection.targetRoundOverLimit) status = "round-limit";
    else if (isTreasureHunt && !treasureHunt) status = "no-data";
    else if (
      isTreasureHunt &&
      treasureHuntRoundSelection.rows.length > 0 &&
      !treasureHuntRoundSelection.economicsCompatible
    )
      status = "incompatible";
    else if (isTreasureHunt && treasureHuntRoundSelection.rows.length > 0) {
      const signatures = treasureHuntRoundSelection.workerItems.map(({ signature }) => signature);
      const hasFailure = signatures.some((signature) => treasureHuntStats.statsBySignature[signature]?.failed);
      const hasHistogram = signatures.every((signature) => !!treasureHuntStats.statsBySignature[signature]?.histogram);
      const complete = signatures.every((signature) => {
        const stats = treasureHuntStats.statsBySignature[signature];
        return !!stats?.histogram && !stats.failed && stats.completedGames >= stats.targetGames;
      });
      status = hasFailure ? "failed" : !hasHistogram ? "pending" : complete ? "ready" : "provisional";
      if (hasHistogram && !hasFailure) {
        estimate = calculateTreasureHuntEstimate(
          treasureHuntRoundSelection.rows,
          treasureHuntStats.statsBySignature,
          state.minigamePaymentQuantityMode,
        );
      }
    }
    return {
      status,
      progress: treasureHuntStats.progress,
      rows: treasureHuntRoundSelection.rows,
      statsBySignature: treasureHuntStats.statsBySignature,
      estimate,
      retry: treasureHuntStats.retry,
    };
  }, [isTreasureHunt, state.minigamePaymentQuantityMode, treasureHunt, treasureHuntRoundSelection, treasureHuntStats]);

  const [isInitialLoad, setIsInitialLoad] = useState(() => !savedShopState);
  const hasSavedShopStateRef = useRef(savedShopState !== null);
  useEffect(() => {
    if (hasSavedShopStateRef.current) return;
    const timer = setTimeout(() => setIsInitialLoad(false), 100);
    return () => clearTimeout(timer);
  }, []);
  const { appliedBonusRatios, bonusSummary } = useBonusCalculation({
    eventRewardBonus,
    selectedStudentUids: state.selectedBonusStudentUids,
    selectedStudentUidsByItem:
      state.bonusStudentSelectionMode === "perItem" ? state.selectedBonusStudentUidsByItem : undefined,
  });
  const { isSaving, saveError, retrySave } = useAutoSave({
    state,
    signedIn,
    timelineUid: eventUid,
    shopStateUid,
    savedShopState,
    isInitialLoad,
    guestPlannerStatus,
  });

  const minigamePaymentCosts = useMemo(() => {
    if (!minigameConfig) return undefined;
    if (minigameConfig.minigameType === "road_puzzle") {
      if (state.minigamePlayCount <= 0 || roadPuzzleTotalCost === null) return [];
      return [{ ...minigameConfig.payment, quantity: roadPuzzleTotalCost }];
    }
    if (minigameConfig.minigameType === "treasure_hunt")
      return treasureHuntCalculation.estimate ? [treasureHuntCalculation.estimate.payment] : [];
    if (minigameConfig.minigameType === "card_flip") return selectedCardFlipResult?.costs ?? [];
    if (minigameConfig.minigameType === "card_game") {
      if (!cardGameRemainingRuns || cardGameRemainingRuns.runs === 0) return [];
      const { resource, quantity } = cardGameRemainingRuns.entry;
      return [{ ...resource, quantity }];
    }
    if (minigameConfig.minigameType === "event_location") {
      if (!eventLocationRemainingRuns || eventLocationRemainingRuns.runs === 0) return [];
      return [eventLocationRemainingRuns.cost];
    }
    const costs = calculateMinigamePaymentCosts(
      minigameConfig,
      state.minigamePlayCount,
      state.minigamePaymentQuantityMode,
      state.minigameStartRound,
    );
    return minigameConfig.minigameType === "clue_search"
      ? convertClueSearchCostsToPoints(costs, clueSearchExchange)
      : costs;
  }, [
    cardGameRemainingRuns,
    clueSearchExchange,
    eventLocationRemainingRuns,
    minigameConfig,
    roadPuzzleTotalCost,
    selectedCardFlipResult,
    state.minigamePaymentQuantityMode,
    state.minigamePlayCount,
    state.minigameStartRound,
    treasureHuntCalculation.estimate,
  ]);
  const minigameRewards = useMemo(() => {
    if (minigameConfig?.minigameType === "card_flip") return selectedCardFlipResult?.rewards ?? [];
    if (minigameConfig?.minigameType === "card_game") return cardGameRemainingRuns?.rewards ?? [];
    if (minigameConfig?.minigameType === "event_location") return eventLocationRemainingRuns?.rewards ?? [];
    if (minigameConfig?.minigameType === "road_puzzle") {
      return roadPuzzle
        ? getRoadPuzzleTotalRewards(roadPuzzle, Math.max(1, state.minigameStartRound), state.minigamePlayCount)
        : [];
    }
    if (!isTreasureHunt) return undefined;
    const estimate = treasureHuntCalculation.estimate;
    return estimate ? [...estimate.treasureRewards, ...estimate.openCellRewards] : [];
  }, [
    cardGameRemainingRuns,
    eventLocationRemainingRuns,
    isTreasureHunt,
    minigameConfig,
    roadPuzzle,
    selectedCardFlipResult,
    state.minigamePlayCount,
    state.minigameStartRound,
    treasureHuntCalculation.estimate,
  ]);
  const holdTreasureHuntCalculations =
    isTreasureHunt && shouldHoldTreasureHuntShopCalculations(treasureHuntCalculation.status);
  const holdRoadPuzzleCalculationInput =
    isRoadPuzzle &&
    state.minigamePlayCount > 0 &&
    (roadPuzzleCalculation.status !== "ready" || roadPuzzleTotalCost === null);
  const minigameConfigForCalculations =
    isTreasureHunt || holdTreasureHuntCalculations || holdRoadPuzzleCalculationInput ? null : minigameConfig;
  // The play count of the card game and the event location is not a shop input: the calculation counts the runs not done.
  const calculationState = useMemo(() => {
    const runs = cardGameRemainingRuns?.runs ?? eventLocationRemainingRuns?.runs;
    return runs === undefined ? state : { ...state, minigamePlayCount: runs };
  }, [cardGameRemainingRuns, eventLocationRemainingRuns, state]);
  // The AP the event location plan costs on top of the shop plan: the shop calculation with the remaining runs' event
  // points, less the same calculation without them. This one comes before the shop's own calculation, which stays the last
  // calculation of the hook, and it runs only while the event location has runs to count.
  const eventLocationHasRuns = (eventLocationRemainingRuns?.runs ?? 0) > 0;
  const baselineState = useMemo(() => ({ ...state, minigamePlayCount: 0 }), [state]);
  const baselineCalculations = useShopCalculations({
    state: baselineState,
    stages,
    shopResources: visibleShopResources,
    appliedBonusRatio: appliedBonusRatios,
    minigamePaymentCosts: NO_MINIGAME_PAYMENTS,
    minigameRewards: NO_MINIGAME_REWARDS,
    excludedShopResourceUids: clueSearchExchange?.hiddenShopResourceUids,
    minigameConfig: minigameConfigForCalculations,
    jankenClearedStageUids: jankenEntry.progress.clearedStageUids,
    jankenStagePlays,
    jankenScore: {
      currentScore: jankenEntry.progress.cumulativeScore,
      averageScore: jankenEntry.goals.averageScore,
    },
    holdCalculations: !eventLocationHasRuns,
  });
  const stageCalculations = useShopCalculations({
    state: calculationState,
    stages,
    shopResources: visibleShopResources,
    appliedBonusRatio: appliedBonusRatios,
    minigamePaymentCosts,
    minigameRewards,
    excludedShopResourceUids: clueSearchExchange?.hiddenShopResourceUids,
    minigameConfig: minigameConfigForCalculations,
    jankenClearedStageUids: jankenEntry.progress.clearedStageUids,
    jankenStagePlays,
    jankenScore: {
      currentScore: jankenEntry.progress.cumulativeScore,
      averageScore: jankenEntry.goals.averageScore,
    },
    holdCalculations: holdTreasureHuntCalculations || holdRoadPuzzleCalculationInput,
  });
  const eventLocationAp = useMemo<EventLocationApState | null>(() => {
    if (!eventLocationModel) return null;
    if (!eventLocationRemainingRuns || eventLocationRemainingRuns.runs === 0) return { status: "ready", ap: 0 };
    const costUid = eventLocationRemainingRuns.cost.resourceUid;
    // A required quantity the user typed in the shop calculator replaces what the plans add, so this plan adds no AP.
    if (state.overriddenRequiredQuantities[costUid] !== undefined) return { status: "manual" };
    if (stageCalculations.calculationFailed || baselineCalculations.calculationFailed) return { status: "failed" };
    if (!stageCalculations.isReady || !baselineCalculations.isReady) return { status: "pending" };
    if ((stageCalculations.unobtainableTargets[costUid] ?? 0) > 0) return { status: "unobtainable" };
    return {
      status: "ready",
      ap: Math.max(0, stageCalculations.totalApWithExtras - baselineCalculations.totalApWithExtras),
    };
  }, [
    baselineCalculations,
    eventLocationModel,
    eventLocationRemainingRuns,
    stageCalculations,
    state.overriddenRequiredQuantities,
  ]);
  const holdRoadPuzzleCalculations =
    isRoadPuzzle &&
    state.minigamePlayCount > 0 &&
    (holdRoadPuzzleCalculationInput || (!stageCalculations.isReady && !stageCalculations.calculationFailed));
  const roadPuzzlePlannerStatus: EventShopPlanContext["roadPuzzlePlannerStatus"] = holdRoadPuzzleCalculations
    ? !roadPuzzle
      ? "missing"
      : roadPuzzleCalculation.status === "failed" ||
          (roadPuzzleCalculation.status === "ready" && roadPuzzleTotalCost === null)
        ? "failed"
        : "pending"
    : undefined;
  const plan: EventShopPlanContext = {
    stages,
    shopResources: visibleShopResources,
    ownedQuantities,
    eventRewardBonus,
    appliedBonusRatio: appliedBonusRatios,
    bonusSummary,
    recruitedStudentUids,
    eventUid,
    shopStateUid,
    savedShopStateSource,
    availablePurchaseDays,
    signedIn,
    jankenEntry,
    setJankenEntry,
    savedJankenEntry,
    jankenDefaultProgress,
    jankenPlan,
    jankenShopCurrency,
    jankenPersistence,
    cardGamePlan: cardGame.plan,
    setCardGamePlan: cardGame.setPlan,
    cardGameCalculationPlan: cardGame.calculationPlan,
    cardGameShop,
    cardGamePersistence: cardGame.persistence,
    eventLocationPlan: eventLocation.plan,
    setEventLocationPlan: eventLocation.setPlan,
    eventLocationCalculationPlan: eventLocation.calculationPlan,
    eventLocationAp,
    eventLocationPersistence: eventLocation.persistence,
    state,
    actions,
    minigameConfig,
    jankenStudentGrowthUid,
    minigameConfigForCalculations,
    collectableResources,
    clueSearchExchange,
    treasureHuntCalculation,
    holdTreasureHuntCalculations,
    roadPuzzleCalculation,
    holdRoadPuzzleCalculations,
    roadPuzzlePlannerStatus,
    resultTreasureHuntStatus:
      isTreasureHunt && ["pending", "provisional", "failed", "round-limit"].includes(treasureHuntCalculation.status)
        ? (treasureHuntCalculation.status as EventShopPlanContext["resultTreasureHuntStatus"])
        : undefined,
    provisionalMinigameResourceUid: treasureHuntCalculation.rows[0]?.config.cellCost.resourceUid,
    minigamePaymentCosts,
    minigameRewards,
    cardFlipComparison,
    stageCalculations,
    isCalculating: stageCalculations.isCalculating,
    calculationFailed: stageCalculations.calculationFailed,
    hasCalculationResult: stageCalculations.hasResult,
    retryCalculation: stageCalculations.retryCalculation,
    isSaving,
    saveError,
    retrySave,
  };
  return { plan, isSaving, saveError, retrySave };
}
