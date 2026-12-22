/** @jest-environment jsdom */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { renderHook } from "@testing-library/react";
import type { MinigameConfig, ShopResource, Stage } from "~/domain/event-shop";
import type { CardGamePlan } from "~/domain/event-shop/card-game";
import { CARD_GAME_FIXTURE_PLANS, cardGameFixtureView } from "~/domain/event-shop/card-game-fixture";
import { ResourceTypeEnum } from "~/graphql/graphql";
import type { ShopState } from "~/lib/event-shop/hooks/useShopState";
import { type EventShopControllerInput, useEventShopPlan } from "~/lib/event-shop/useEventShopPlan";

type CalculationParams = {
  state: ShopState;
  minigamePaymentCosts?: { resourceUid: string; quantity: number }[];
  minigameRewards?: { resourceUid: string; quantity: number }[];
};

let mockLastCalculation: CalculationParams | null = null;
let mockShopState: ShopState;

jest.mock("~/lib/event-shop/hooks", () => ({
  useAutoSave: () => ({ isSaving: false, saveError: null, retrySave: jest.fn() }),
  useBonusCalculation: () => ({ appliedBonusRatios: {} }),
  useShopCalculations: (params: CalculationParams) => {
    mockLastCalculation = params;
    return {
      stageRuns: {},
      unobtainableTargets: {},
      totalAp: 0,
      totalApWithExtras: 0,
      firstClearAp: 0,
      questSweepAp: 0,
      extraSweepAp: 0,
      itemBreakdown: {
        fromFirstRun: {},
        fromRepeatedRuns: {},
        existing: {},
        fromShop: {},
        toPlayMinigame: {},
        toBuyShopItems: {},
        fromMinigame: {},
        remaining: {},
      },
      isCalculating: false,
      isReady: true,
      isUserCalculating: false,
      hasResult: true,
      calculationFailed: false,
      retryCalculation: jest.fn(),
    };
  },
  useShopState: () => ({ state: mockShopState, actions: {} }),
}));
jest.mock("~/lib/event-shop/hooks/useRoadPuzzleStats", () => ({
  useRoadPuzzleStats: () => ({ status: "idle", resultsByUid: {}, completedMaps: 0, totalMaps: 0, elapsedMs: null, retry: jest.fn() }),
}));
jest.mock("~/lib/event-shop/hooks/useTreasureHuntStats", () => ({
  useTreasureHuntStats: () => ({ statsBySignature: {}, progress: null, retry: jest.fn() }),
}));

const TEA = { type: ResourceTypeEnum.Item, uid: "85433", name: "산해경 다원의 명차" };
const ARMBAND_UID = "85430";

// One shop product that costs every 산해경 다원의 명차 the prototype's plans compare against (186).
const shopResources: ShopResource[] = [
  {
    uid: "product-1",
    resource: { type: ResourceTypeEnum.Item, uid: "product-item", name: "상품", rarity: 1 },
    resourceAmount: 1,
    paymentResource: TEA,
    purchaseTiers: [{ tierIndex: 1, startQuantity: 1, quantity: null, unitPrice: 186, paymentResource: TEA }],
    shopAmount: 1,
  },
];

const stages: Stage[] = [{ uid: "stage-1", index: "1-1", difficulty: 1, entryAp: 20, rewards: [] }];

const view = cardGameFixtureView();
const cardGameConfig: MinigameConfig = {
  minigameType: "card_game",
  payment: view.config.entryCost,
  payments: [view.config.entryCost],
  rewardGroups: [],
  cardGame: { status: "available", config: view.config },
};

function shopState(held: Record<string, number> = {}): ShopState {
  return {
    itemQuantities: { "product-1": 1 },
    itemPurchaseDays: {},
    selectedBonusStudentUids: [],
    bonusStudentSelectionMode: "shared",
    selectedBonusStudentUidsByItem: {},
    includeRecruitedStudents: true,
    enabledStages: { "stage-1": true },
    existingPaymentItemQuantities: held,
    includeFirstClear: false,
    extraStageRuns: {},
    minigameStartRound: 1,
    minigamePlayCount: 0,
    jankenStagePlays: {},
    minigamePaymentQuantityMode: "expected",
    cardFlipStrategy: "all-open",
    overriddenRequiredQuantities: {},
  } as ShopState;
}

function inputFor(calculationPlan: CardGamePlan | null): EventShopControllerInput {
  return {
    stages,
    shopResources,
    ownedQuantities: null,
    eventRewardBonus: [],
    recruitedStudentUids: [],
    eventUid: "natsuzora-no-yakusoku-rerun",
    shopStateUid: "natsuzora-no-yakusoku-rerun",
    savedShopState: null,
    savedShopStateSource: "none",
    availablePurchaseDays: 1,
    signedIn: false,
    guestPlannerStatus: "ready",
    minigameConfig: cardGameConfig,
    jankenEntry: {
      progress: { currentTier: 1, heldEleph: 0, cumulativeScore: 0, equipmentTier: 1, heldEquipmentCurrency: 0, clearedStageUids: [] },
      goals: { targetTier: null, shopCurrencyMode: "linked", manualShopCurrency: 0, targetScore: null, averageScore: null, targetEquipmentTier: null },
    },
    savedJankenEntry: null,
    setJankenEntry: () => undefined,
    jankenDefaultProgress: { currentTier: 1, heldEleph: 0 },
    jankenPersistence: {
      hasSavedEntry: false,
      isSaving: false,
      saveError: null,
      isConflict: false,
      conflictError: null,
      reloadLatest: () => undefined,
      overwrite: () => undefined,
      retrySave: () => undefined,
    },
    cardGame: {
      plan: calculationPlan ?? { games: [{ progress: 0, done: false }], sweeps: 0, sweepsDone: 0 },
      setPlan: () => undefined,
      calculationPlan,
      persistence: { isSaving: false, saveError: null, retrySave: () => undefined },
    },
    eventLocation: {
      plan: { targetRuns: 0, doneRuns: 0, opartsUid: null },
      setPlan: () => undefined,
      calculationPlan: null,
      persistence: { isSaving: false, saveError: null, retrySave: () => undefined },
    },
  };
}

const quantityOf = (rows: { resourceUid: string; quantity: number }[] | undefined, uid: string) =>
  rows?.find(({ resourceUid }) => resourceUid === uid)?.quantity ?? 0;

beforeEach(() => {
  mockLastCalculation = null;
  mockShopState = shopState();
});

describe("card game in the shop calculator", () => {
  it("counts nothing until the card game has a plan", () => {
    renderHook(() => useEventShopPlan(inputFor(null)));
    expect(mockLastCalculation?.state.minigamePlayCount).toBe(0);
    expect(mockLastCalculation?.minigamePaymentCosts).toEqual([]);
    expect(mockLastCalculation?.minigameRewards).toEqual([]);
  });

  it("counts every settlement and sweep of a plan that marks none as settled", () => {
    renderHook(() => useEventShopPlan(inputFor(CARD_GAME_FIXTURE_PLANS.A)));
    expect(mockLastCalculation?.state.minigamePlayCount).toBe(10);
    expect(quantityOf(mockLastCalculation?.minigamePaymentCosts, ARMBAND_UID)).toBe(20000);
    expect(quantityOf(mockLastCalculation?.minigameRewards, TEA.uid)).toBe(100);
  });

  it("leaves a game marked settled out of the runs, the armbands and the shop currency it pays", () => {
    renderHook(() => useEventShopPlan(inputFor(CARD_GAME_FIXTURE_PLANS["A-done"])));
    expect(mockLastCalculation?.state.minigamePlayCount).toBe(9);
    expect(quantityOf(mockLastCalculation?.minigamePaymentCosts, ARMBAND_UID)).toBe(18000);
    // The first game of plan A pays 10 of the shop currency; it is already in the held quantity.
    expect(quantityOf(mockLastCalculation?.minigameRewards, TEA.uid)).toBe(90);
  });

  it("leaves sweeps marked done out as well", () => {
    renderHook(() => useEventShopPlan(inputFor({ ...CARD_GAME_FIXTURE_PLANS.A, sweepsDone: 3 })));
    expect(mockLastCalculation?.state.minigamePlayCount).toBe(7);
    expect(quantityOf(mockLastCalculation?.minigamePaymentCosts, ARMBAND_UID)).toBe(14000);
  });

  it("takes the shop currency the shop needs and the held quantity from the shop calculator's values", () => {
    mockShopState = shopState({ [TEA.uid]: 10 });
    const { result } = renderHook(() => useEventShopPlan(inputFor(CARD_GAME_FIXTURE_PLANS["A-done"])));
    expect(result.current.plan.cardGameShop).toMatchObject({ required: 186, held: 10 });
    expect(result.current.plan.cardGameShop?.currency.resourceUid).toBe(TEA.uid);
  });

  it("does not change the shop currency shortfall when game 1 is marked settled and its currency is already held", () => {
    // required 186, nothing held, plan A: 100 more come from the runs, so 86 are short.
    mockShopState = shopState({});
    const open = renderHook(() => useEventShopPlan(inputFor(CARD_GAME_FIXTURE_PLANS.A))).result.current.plan;
    const shortOf = (plan: typeof open, rewardTea: number) =>
      Math.max(0, (plan.cardGameShop?.required ?? 0) - (plan.cardGameShop?.held ?? 0) - rewardTea);
    expect(shortOf(open, quantityOf(mockLastCalculation?.minigameRewards, TEA.uid))).toBe(86);

    // Game 1 settled with its 10 already held: the shortfall stays 86.
    mockShopState = shopState({ [TEA.uid]: 10 });
    const done = renderHook(() => useEventShopPlan(inputFor(CARD_GAME_FIXTURE_PLANS["A-done"]))).result.current.plan;
    expect(shortOf(done, quantityOf(mockLastCalculation?.minigameRewards, TEA.uid))).toBe(86);
  });
});
