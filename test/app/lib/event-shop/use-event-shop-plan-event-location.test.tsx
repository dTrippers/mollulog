/** @jest-environment jsdom */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { renderHook } from "@testing-library/react";
import type { MinigameConfig, ShopResource, Stage } from "~/domain/event-shop";
import type { EventLocationPlan } from "~/domain/event-shop/event-location";
import { ResourceTypeEnum } from "~/graphql/graphql";
import type { ShopState } from "~/lib/event-shop/hooks/useShopState";
import { type EventShopControllerInput, useEventShopPlan } from "~/lib/event-shop/useEventShopPlan";
import { transformEventLocation } from "~/models/event-location-content";
import {
  eventLocationBaqlSource,
  eventLocationMissionsSource,
  eventLocationStageTotalRewardsSource,
} from "../../domain/fixtures/event-location-862";

type CalculationParams = {
  state: ShopState;
  minigamePaymentCosts?: { resourceUid: string; quantity: number }[];
  minigameRewards?: { resourceUid: string; quantity: number }[];
};

let mockCalculations: CalculationParams[] = [];
let mockShopState: ShopState;
// What the mocked calculation reports: the AP grows with the event points it is asked to pay, and it can fail, wait, or
// find the event points unobtainable.
let mockMode: "ready" | "failed" | "pending" | "unobtainable" = "ready";

jest.mock("~/lib/event-shop/hooks", () => ({
  useAutoSave: () => ({ isSaving: false, saveError: null, retrySave: jest.fn() }),
  useBonusCalculation: () => ({ appliedBonusRatios: {} }),
  useShopCalculations: (params: CalculationParams) => {
    mockCalculations.push(params);
    const paid = (params.minigamePaymentCosts ?? []).reduce((sum, { quantity }) => sum + quantity, 0);
    return {
      stageRuns: {},
      unobtainableTargets: mockMode === "unobtainable" && paid > 0 ? { "80880": 1 } : {},
      totalAp: 0,
      totalApWithExtras: 100 + paid / 100,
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
      isReady: mockMode !== "pending",
      isUserCalculating: false,
      hasResult: true,
      calculationFailed: mockMode === "failed",
      retryCalculation: jest.fn(),
    };
  },
  useShopState: () => ({ state: mockShopState, actions: {} }),
}));
jest.mock("~/lib/event-shop/hooks/useRoadPuzzleStats", () => ({
  useRoadPuzzleStats: () => ({
    status: "idle",
    resultsByUid: {},
    completedMaps: 0,
    totalMaps: 0,
    elapsedMs: null,
    retry: jest.fn(),
  }),
}));
jest.mock("~/lib/event-shop/hooks/useTreasureHuntStats", () => ({
  useTreasureHuntStats: () => ({ statsBySignature: {}, progress: null, retry: jest.fn() }),
}));

const EVENT_POINTS_UID = "80880";
const CREDIT_UID = "1";

const eventLocation = transformEventLocation(
  eventLocationBaqlSource as never,
  eventLocationMissionsSource as never,
  eventLocationStageTotalRewardsSource as never,
);
if (eventLocation.status !== "available") throw new Error("the fixture must be available");

const minigameConfig: MinigameConfig = {
  minigameType: "event_location",
  payment: eventLocation.config.runCost,
  payments: [eventLocation.config.runCost],
  rewardGroups: [],
  eventLocation,
};

const eventPoints = eventLocation.config.runCost;
const shopResources: ShopResource[] = [
  {
    uid: "product-1",
    resource: { type: ResourceTypeEnum.Item, uid: "product-item", name: "상품", rarity: 1 },
    resourceAmount: 1,
    paymentResource: { type: ResourceTypeEnum.Item, uid: "tea", name: "재화" },
    purchaseTiers: [
      {
        tierIndex: 1,
        startQuantity: 1,
        quantity: null,
        unitPrice: 10,
        paymentResource: { type: ResourceTypeEnum.Item, uid: "tea", name: "재화" },
      },
    ],
    shopAmount: 1,
  },
];
const stages: Stage[] = [{ uid: "stage-1", index: "1-1", difficulty: 1, entryAp: 20, rewards: [] }];

function shopState(overrides: Partial<ShopState> = {}): ShopState {
  return {
    itemQuantities: { "product-1": 1 },
    itemPurchaseDays: {},
    selectedBonusStudentUids: [],
    bonusStudentSelectionMode: "shared",
    selectedBonusStudentUidsByItem: {},
    includeRecruitedStudents: true,
    enabledStages: { "stage-1": true },
    existingPaymentItemQuantities: {},
    includeFirstClear: false,
    extraStageRuns: {},
    minigameStartRound: 1,
    minigamePlayCount: 0,
    jankenStagePlays: {},
    minigamePaymentQuantityMode: "expected",
    cardFlipStrategy: "all-open",
    overriddenRequiredQuantities: {},
    ...overrides,
  } as ShopState;
}

const noPlan = { targetRuns: 0, doneRuns: 0, opartsUid: null };
const persistence = { isSaving: false, saveError: null, retrySave: () => undefined };

function inputFor(calculationPlan: EventLocationPlan | null): EventShopControllerInput {
  return {
    stages,
    shopResources,
    ownedQuantities: null,
    eventRewardBonus: [],
    recruitedStudentUids: [],
    eventUid: "event-862",
    shopStateUid: "event-862",
    savedShopState: null,
    savedShopStateSource: "none",
    availablePurchaseDays: 1,
    signedIn: false,
    guestPlannerStatus: "ready",
    minigameConfig,
    jankenEntry: {
      progress: {
        currentTier: 1,
        heldEleph: 0,
        cumulativeScore: 0,
        equipmentTier: 1,
        heldEquipmentCurrency: 0,
        clearedStageUids: [],
      },
      goals: {
        targetTier: null,
        shopCurrencyMode: "linked",
        manualShopCurrency: 0,
        targetScore: null,
        averageScore: null,
        targetEquipmentTier: null,
      },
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
    },
    cardGame: {
      plan: { games: [{ progress: 0, done: false }], sweeps: 0, sweepsDone: 0 },
      setPlan: () => undefined,
      calculationPlan: null,
      persistence,
    },
    eventLocation: {
      plan: calculationPlan ?? noPlan,
      setPlan: () => undefined,
      calculationPlan,
      persistence,
    },
  } as unknown as EventShopControllerInput;
}

const quantityOf = (rows: { resourceUid: string; quantity: number }[] | undefined, uid: string) =>
  rows?.find(({ resourceUid }) => resourceUid === uid)?.quantity ?? 0;
// The calculation of the shop is the one that is given the minigame's payments.
const shopCalculation = () => mockCalculations.filter(({ minigamePaymentCosts }) => (minigamePaymentCosts?.length ?? 0) > 0);

beforeEach(() => {
  mockCalculations = [];
  mockShopState = shopState();
  mockMode = "ready";
});

describe("event location in the shop calculator", () => {
  it("counts nothing until the event location has a plan", () => {
    const { result } = renderHook(() => useEventShopPlan(inputFor(null)));
    const last = mockCalculations[0];
    expect(last.state.minigamePlayCount).toBe(0);
    expect(last.minigamePaymentCosts).toEqual([]);
    expect(last.minigameRewards).toEqual([]);
    expect(result.current.plan.eventLocationAp).toEqual({ status: "ready", ap: 0 });
  });

  it("pays the event points of every run of a plan that marks none as done: 28 runs are 14,000 points", () => {
    renderHook(() => useEventShopPlan(inputFor({ targetRuns: 28, doneRuns: 0, opartsUid: "110" })));
    const calculation = shopCalculation()[0];
    expect(calculation.state.minigamePlayCount).toBe(28);
    expect(quantityOf(calculation.minigamePaymentCosts, EVENT_POINTS_UID)).toBe(14000);
    expect(quantityOf(calculation.minigameRewards, CREDIT_UID)).toBe(16950000);
  });

  it("leaves the runs marked done out of the points and the rewards", () => {
    renderHook(() => useEventShopPlan(inputFor({ targetRuns: 33, doneRuns: 12, opartsUid: "110" })));
    const calculation = shopCalculation()[0];
    expect(calculation.state.minigamePlayCount).toBe(21);
    expect(quantityOf(calculation.minigamePaymentCosts, EVENT_POINTS_UID)).toBe(10500);
    // The 12 runs done paid at ranks 1 to 5 and are already in the held quantities.
    expect(quantityOf(calculation.minigameRewards, CREDIT_UID)).toBeGreaterThan(0);
    expect(quantityOf(calculation.minigameRewards, CREDIT_UID)).toBeLessThan(16950000);
  });

  it("does not change the shop's own play count", () => {
    const { result } = renderHook(() => useEventShopPlan(inputFor({ targetRuns: 28, doneRuns: 0, opartsUid: "110" })));
    expect(result.current.plan.state.minigamePlayCount).toBe(0);
    expect(eventPoints.resourceUid).toBe(EVENT_POINTS_UID);
  });

  describe("the AP the plan adds", () => {
    const plan = { targetRuns: 28, doneRuns: 0, opartsUid: "110" };

    it("is the shop calculation's AP less the same calculation without the event points", () => {
      const { result } = renderHook(() => useEventShopPlan(inputFor(plan)));
      // 100 + 14000 / 100 for the shop calculation, 100 for the one without the event points.
      expect(result.current.plan.eventLocationAp).toEqual({ status: "ready", ap: 140 });
    });

    it("says it is calculating while a calculation is not ready, never 0", () => {
      mockMode = "pending";
      const { result } = renderHook(() => useEventShopPlan(inputFor(plan)));
      expect(result.current.plan.eventLocationAp).toEqual({ status: "pending" });
    });

    it("says the calculation failed, never 0", () => {
      mockMode = "failed";
      const { result } = renderHook(() => useEventShopPlan(inputFor(plan)));
      expect(result.current.plan.eventLocationAp).toEqual({ status: "failed" });
    });

    it("says the event points cannot be obtained when no quest gives them", () => {
      mockMode = "unobtainable";
      const { result } = renderHook(() => useEventShopPlan(inputFor(plan)));
      expect(result.current.plan.eventLocationAp).toEqual({ status: "unobtainable" });
    });

    it("says so when the shop calculator holds a quantity typed by hand, which replaces what the plans add", () => {
      mockShopState = shopState({ overriddenRequiredQuantities: { [EVENT_POINTS_UID]: 5000 } });
      const { result } = renderHook(() => useEventShopPlan(inputFor(plan)));
      expect(result.current.plan.eventLocationAp).toEqual({ status: "manual" });
    });

    it("adds nothing when every run is marked done", () => {
      const { result } = renderHook(() => useEventShopPlan(inputFor({ ...plan, doneRuns: 28 })));
      expect(result.current.plan.eventLocationAp).toEqual({ status: "ready", ap: 0 });
    });
  });
});
