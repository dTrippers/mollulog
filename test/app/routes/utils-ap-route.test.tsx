import { beforeEach, describe, expect, it, jest } from "@jest/globals";

type CardProps = {
  event: { timelineUid: string; runType?: string | null };
  calculation: ApPlannerCalculation | null;
  calculationError: string | null;
  rewardDataPending: boolean;
  shopTargetExists: boolean;
};

const renderedCards: CardProps[] = [];
let mockGuestSnapshot: unknown = null;

jest.mock("react-router", () => {
  const actual = jest.requireActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: jest.fn(),
    useFetcher: () => ({ state: "idle", data: undefined, submit: jest.fn() }),
  };
});
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/components/features/futures", () => ({ useGuestPlanner: () => ({ snapshot: mockGuestSnapshot }) }));
jest.mock("~/components/features/layout/Page", () => ({
  __esModule: true,
  default: ({ children }: { children: unknown }) => children,
}));
jest.mock("~/routes/utils.ap._components/ApTimelineEvent", () => ({
  __esModule: true,
  default: (props: CardProps) => {
    renderedCards.push(props);
    return null;
  },
}));

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, useLoaderData } from "react-router";
import type { MinigameConfig, ShopResource, Stage } from "~/domain/event-shop";
import { calculateShopApRequirement } from "~/domain/event-shop/calculations/calculate-shop-ap";
import { cardGameRemaining, type CardGamePlan } from "~/domain/event-shop/card-game";
import { cardGameFixtureView } from "~/domain/event-shop/card-game-fixture";
import {
  deriveEventLocationModel,
  type EventLocationPlan,
  eventLocationRemaining,
} from "~/domain/event-shop/event-location";
import { transformEventLocation } from "~/models/event-location-content";
import { createDefaultEventShopState } from "~/domain/event-shop-state";
import { createDefaultJankenPlannerEntry, deriveJankenPlan } from "~/domain/event-shop/janken";
import { type ApPlannerCalculation, calculateApPlannerEvent } from "~/domain/ap-planner";
import { createEmptyGuestPlanner } from "~/domain/guest-planner";
import type { JankenPlannerEntry } from "~/domain/planner-state";
import { defaultPyroxenePlannerOptions } from "~/domain/pyroxene-planner";
import { ResourceTypeEnum } from "~/graphql/graphql";
import {
  eventLocationBaqlSource,
  eventLocationMissionsSource,
  eventLocationStageTotalRewardsSource,
} from "../domain/fixtures/event-location-862";
import { janken860Fixture } from "../domain/fixtures/janken-860";
import ApPlannerRoute from "~/routes/utils.ap";
import type { IntegratedPlannerShopEvent } from "~/views/integrated-planner";

const mockUseLoaderData = useLoaderData as unknown as jest.Mock;

const conditions = { accountLevel: 85, cafeRank: 8, comfort: 4_500 };
const previous = {
  uid: "previous",
  name: "앞 이벤트",
  contentType: "event",
  runType: "first",
  startAt: "2026-09-25T11:00:00+09:00",
  endAt: "2026-09-30T10:00:00+09:00",
};
const next = {
  uid: "next",
  name: "다음 이벤트",
  contentType: "event",
  runType: "rerun",
  startAt: "2026-09-30T11:00:00+09:00",
  endAt: "2026-10-01T11:00:00+09:00",
};
const nextAccessAt = "2026-09-30T12:00:00+09:00";
const now = "2026-09-30T10:30:00+09:00";
const stages: Stage[] = [{ uid: "story", index: "1", entryAp: 12, difficulty: 0, rewards: [] }];

function loaderData(overriddenRequiredQuantities: Record<string, number> = {}) {
  const shopState = { ...createDefaultEventShopState(stages, []), includeFirstClear: true, overriddenRequiredQuantities };
  return {
    signedIn: true,
    now,
    accountStateStatus: "available",
    timelineEventsStatus: "available",
    shopEventsStatus: "available",
    timelineEvents: [previous, next],
    accountState: {
      apPlanner: {
        ...conditions,
        eventPlans: { previous: { accessAt: previous.startAt }, next: { accessAt: nextAccessAt } },
      },
      options: defaultPyroxenePlannerOptions,
      timelineItems: [
        { uid: "ap-package", source: "package_ap", eventAt: "2026-09-30T04:00:00+09:00", autoRepurchase: false },
        { uid: "other-record", source: "buy", eventAt: "2026-09-30T04:00:00+09:00", autoRepurchase: false },
      ],
      jankenProgress: {},
      cardGameProgress: {},
      eventLocationProgress: {},
    },
    shopEvents: [previous, next].map((event) => ({
      timelineUid: event.uid,
      name: event.name,
      shopStateUid: event.uid,
      status: "available",
      accountStateStatus: "available",
      startAt: event.startAt,
      endAt: event.endAt,
      accountState: shopState,
      jankenStudentGrowthUid: null,
      jankenDefaultProgress: null,
      content: { stages, shopResources: [], eventRewardBonus: [], minigameConfig: null as MinigameConfig | null },
    })),
  };
}

function renderNextCard(data: ReturnType<typeof loaderData>): CardProps | undefined {
  renderedCards.length = 0;
  mockUseLoaderData.mockReturnValue(data);
  renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ApPlannerRoute)));
  return renderedCards.find((card) => card.event.timelineUid === "next");
}

describe("AP planner route", () => {
  beforeEach(() => {
    mockUseLoaderData.mockReset();
  });

  it("uses the renamed section title and passes runType from the timeline events", () => {
    mockUseLoaderData.mockReturnValue(loaderData());
    renderedCards.length = 0;
    const markup = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ApPlannerRoute)));

    expect(markup).toContain("이벤트 별 AP 계획");
    expect(markup).not.toContain("이벤트별 AP</h2>");
    expect(renderedCards.find((card) => card.event.timelineUid === "next")?.event.runType).toBe("rerun");
  });

  it("keeps a hidden, just-ended planned event as the owner of its AP period", () => {
    const card = renderNextCard(loaderData());

    expect(renderedCards.some((rendered) => rendered.event.timelineUid === "previous")).toBe(false);
    const expected = calculateApPlannerEvent({
      event: {
        timelineUid: next.uid,
        name: next.name,
        startAt: next.startAt,
        endAt: next.endAt,
        exchangeUntil: next.endAt,
        requiredAp: 12,
        requiredBreakdown: { firstClearAp: 12, questSweepAp: 0, extraSweepAp: 0 },
      },
      conditions,
      plan: { accessAt: nextAccessAt },
      currentAt: now,
      options: defaultPyroxenePlannerOptions,
      packageRecords: [{ eventAt: "2026-09-30T04:00:00+09:00", autoRepurchase: false }],
      previousPlannedEvents: [{ ...previous, timelineUid: previous.uid }],
    });
    expect(card?.calculation?.overlapEventName).toBe("앞 이벤트");
    expect(card?.calculation?.availableAp).toBe(expected.availableAp);
    expect(card?.calculation?.supplyBreakdown).toMatchObject({ stockpile: 70, dailyTasks: 150, apPackage: 150 });
  });

  it("reports a shop target with unobtainable currency instead of a partial AP verdict", () => {
    const card = renderNextCard(loaderData({ unobtainable: 1_000 }));

    expect(card?.calculation).toBeNull();
    expect(card?.shopTargetExists).toBe(true);
    expect(card?.rewardDataPending).toBe(true);
    expect(card?.calculationError).toBe("해당 이벤트의 퀘스트/미니게임 보상 데이터를 준비중이에요. 조금만 기다려주세요.");
  });

  it("uses the derived janken plan so AP matches the shop calculator", () => {
    const data = loaderData();
    const shop = data.shopEvents[1] as unknown as IntegratedPlannerShopEvent;
    const quest: Stage = {
      uid: "janken-entry-quest",
      entryAp: 12,
      index: "1-1",
      difficulty: 1,
      rewards: [
        {
          amount: 100_000,
          rewardRequirement: null,
          chance: null,
          item: {
            uid: "80860",
            name: "entry-token",
            category: "coin",
            rarity: 1,
            resourceType: ResourceTypeEnum.Item,
          },
        },
        {
          amount: 10_000,
          rewardRequirement: null,
          chance: null,
          item: {
            uid: "80863",
            name: "shop-currency",
            category: "coin",
            rarity: 1,
            resourceType: ResourceTypeEnum.Item,
          },
        },
      ],
    };
    const shopCurrency = { type: ResourceTypeEnum.Item, uid: "80863", name: "shop-currency" };
    const shopResource: ShopResource = {
      uid: "janken-shop-item",
      resource: { type: ResourceTypeEnum.Item, uid: "shop-item", name: "shop-item", rarity: 1 },
      resourceAmount: 1,
      paymentResource: shopCurrency,
      purchaseTiers: [{ tierIndex: 1, startQuantity: 0, quantity: 1, unitPrice: 100, paymentResource: shopCurrency }],
      shopAmount: 1,
    };
    const entry: JankenPlannerEntry = {
      ...createDefaultJankenPlannerEntry({ currentTier: 1, heldEleph: 0 }),
      goals: {
        ...createDefaultJankenPlannerEntry({ currentTier: 1, heldEleph: 0 }).goals,
        targetScore: 100_000,
        averageScore: 100_000,
      },
    };
    const minigameConfig: MinigameConfig = {
      minigameType: "janken",
      payment: { resourceType: ResourceTypeEnum.Item, resourceUid: "80860", quantity: 400 },
      payments: [],
      rewardGroups: [],
      janken: janken860Fixture,
    };
    const defaultProgress = { currentTier: 1, heldEleph: 0 };
    const shopState = shop.accountState;
    if (!shop || !shopState) throw new Error("Expected AP shop fixture.");
    shop.shopStateUid = "next-shop";
    shop.jankenStudentGrowthUid = "26016";
    shop.jankenDefaultProgress = defaultProgress;
    shop.content = {
      stages: [quest as never],
      shopResources: [shopResource],
      eventRewardBonus: [],
      minigameConfig,
    };
    const apShopState = {
      ...shopState,
      itemQuantities: { [shopResource.uid]: 1 },
      enabledStages: { [quest.uid]: true },
    };
    shop.accountState = apShopState;
    (data.accountState.jankenProgress as Record<string, JankenPlannerEntry>)["next-shop"] = entry;
    const plan = deriveJankenPlan(janken860Fixture, entry, defaultProgress, {
      shopCurrencyRequired: 100,
      shopCurrencyResourceUid: "80863",
      studentGrowthResourceUid: "26016",
    });
    const expected = calculateShopApRequirement({
      state: apShopState,
      stages: [quest],
      shopResources: [shopResource],
      appliedBonusRatio: {},
      jankenStagePlays: plan.stagePlays,
      jankenClearedStageUids: entry.progress.clearedStageUids,
      jankenScore: {
        currentScore: entry.progress.cumulativeScore,
        averageScore: entry.goals.averageScore,
      },
      minigameConfig,
    });
    const card = renderNextCard(data);

    expect(card?.calculation?.requiredAp).toBe(expected.totalApWithExtras);
    expect(card?.calculation?.requiredAp).toBeGreaterThan(0);
  });

  describe("a card game event", () => {
    const view = cardGameFixtureView();
    const armband = view.config.entryCost;
    const tea = { type: ResourceTypeEnum.Item, uid: "85433", name: "산해경 다원의 명차" };
    const minigameConfig: MinigameConfig = {
      minigameType: "card_game",
      payment: armband,
      payments: [armband],
      rewardGroups: [],
      cardGame: { status: "available", config: view.config },
    };
    // A quest that pays 100 armbands for 20 AP, so every armband the plan needs turns into AP.
    const quest: Stage = {
      uid: "armband-quest",
      entryAp: 20,
      index: "9-1",
      difficulty: 1,
      rewards: [
        {
          amount: 100,
          rewardRequirement: null,
          chance: null,
          item: {
            uid: armband.resourceUid,
            name: armband.resourceName ?? "armband",
            category: "coin",
            rarity: 1,
            resourceType: ResourceTypeEnum.Item,
          },
        },
      ],
    };
    // The shop sells one item for 90 tea, which no quest pays: only the card game can fill it.
    const shopResource: ShopResource = {
      uid: "tea-item",
      resource: { type: ResourceTypeEnum.Item, uid: "tea-item-resource", name: "tea-item-resource", rarity: 1 },
      resourceAmount: 1,
      paymentResource: tea,
      purchaseTiers: [{ tierIndex: 1, startQuantity: 0, quantity: 1, unitPrice: 90, paymentResource: tea }],
      shopAmount: 1,
    };
    // Nine runs that each reach the first stage, which pays 10 tea.
    const nine: CardGamePlan = {
      games: Array.from({ length: 9 }, () => ({ progress: 1, done: false })),
      sweeps: 0,
      sweepsDone: 0,
    };

    function cardGameData(plan: CardGamePlan | null) {
      const data = loaderData();
      const shop = data.shopEvents[1] as unknown as IntegratedPlannerShopEvent;
      const shopState = shop.accountState;
      if (!shopState) throw new Error("Expected AP shop fixture.");
      shop.shopStateUid = "next-shop";
      shop.content = { stages: [quest as never], shopResources: [shopResource], eventRewardBonus: [], minigameConfig };
      shop.accountState = {
        ...shopState,
        includeFirstClear: false,
        itemQuantities: { [shopResource.uid]: 1 },
        enabledStages: { [quest.uid]: true },
      };
      if (plan) (data.accountState.cardGameProgress as Record<string, CardGamePlan>)["next-shop"] = plan;
      return { data, shopState: shop.accountState };
    }

    // What the shop calculator asks of the same plan: the entry cost and the rewards of the runs not marked settled.
    function shopCalculatorAp(plan: CardGamePlan, shopState: NonNullable<IntegratedPlannerShopEvent["accountState"]>) {
      const remaining = cardGameRemaining(view.config, plan);
      return calculateShopApRequirement({
        state: { ...shopState, minigamePlayCount: remaining.runs },
        stages: [quest],
        shopResources: [shopResource],
        appliedBonusRatio: {},
        minigamePaymentCosts: [{ ...remaining.entry.resource, quantity: remaining.entry.quantity }],
        minigameRewards: remaining.rewards,
        minigameConfig,
      });
    }

    it("counts the saved plan's remaining runs, so the shop target the card game fills is not unobtainable", () => {
      const { data, shopState } = cardGameData(nine);
      const expected = shopCalculatorAp(nine, shopState);
      // 9 runs pay 90 tea; their 18,000 armbands cost 3,600 AP at 100 armbands per 20 AP.
      expect(expected.totalApWithExtras).toBe(3600);
      expect(Object.keys(expected.unobtainableTargets)).toEqual([]);

      const card = renderNextCard(data);

      expect(card?.rewardDataPending).toBe(false);
      expect(card?.calculationError).toBeNull();
      expect(card?.calculation?.requiredAp).toBe(expected.totalApWithExtras);
    });

    it("leaves a run marked settled out, as the shop calculator does", () => {
      const withOneDone: CardGamePlan = { ...nine, games: nine.games.map((game, index) => ({ ...game, done: index === 0 })) };
      const { data, shopState } = cardGameData(withOneDone);
      const expected = shopCalculatorAp(withOneDone, shopState);
      const card = renderNextCard(data);

      // 8 remaining runs pay 80 tea, which cannot fill the 90 tea the shop item needs.
      expect(Object.keys(expected.unobtainableTargets)).toEqual([tea.uid]);
      expect(card?.rewardDataPending).toBe(true);
      expect(expected.itemBreakdown.toPlayMinigame[armband.resourceUid]).toBe(16000);
    });

    it("plans no card game run without a saved plan, as the shop calculator does", () => {
      const { data } = cardGameData(null);
      const card = renderNextCard(data);

      expect(card?.calculation).toBeNull();
      expect(card?.rewardDataPending).toBe(true);
    });
  });

  describe("an event location event", () => {
    const eventLocation = transformEventLocation(
      eventLocationBaqlSource as never,
      eventLocationMissionsSource as never,
      eventLocationStageTotalRewardsSource as never,
    );
    if (eventLocation.status !== "available") throw new Error("the fixture must be available");
    const model = (() => {
      const derived = deriveEventLocationModel(eventLocation.config);
      if (!derived) throw new Error("the fixture must have a model");
      return derived;
    })();
    const points = eventLocation.config.runCost;
    const minigameConfig: MinigameConfig = {
      minigameType: "event_location",
      payment: points,
      payments: [],
      rewardGroups: [],
      eventLocation,
    };
    const pointsResource = { type: ResourceTypeEnum.Item, uid: points.resourceUid, name: "이벤트 포인트" };
    // A quest that pays 100 event points for 20 AP.
    const quest: Stage = {
      uid: "points-quest",
      entryAp: 20,
      index: "9-1",
      difficulty: 1,
      rewards: [
        {
          amount: 100,
          rewardRequirement: null,
          chance: null,
          item: { ...pointsResource, category: "coin", rarity: 1, resourceType: ResourceTypeEnum.Item },
        },
      ],
    };
    // A shop item that costs 10 event points, so the shop calculator has a target for the plan's points to add to.
    const shopResource: ShopResource = {
      uid: "points-item",
      resource: { type: ResourceTypeEnum.Item, uid: "points-item-resource", name: "points-item-resource", rarity: 1 },
      resourceAmount: 1,
      paymentResource: pointsResource,
      purchaseTiers: [{ tierIndex: 1, startQuantity: 0, quantity: 1, unitPrice: 10, paymentResource: pointsResource }],
      shopAmount: 1,
    };
    const plan = (targetRuns: number, doneRuns = 0): EventLocationPlan => ({ targetRuns, doneRuns, opartsUid: "110" });

    function eventLocationData(saved: EventLocationPlan | null) {
      const data = loaderData();
      const shop = data.shopEvents[1] as unknown as IntegratedPlannerShopEvent;
      const shopState = shop.accountState;
      if (!shopState) throw new Error("Expected AP shop fixture.");
      shop.shopStateUid = "next-shop";
      shop.content = { stages: [quest as never], shopResources: [shopResource], eventRewardBonus: [], minigameConfig };
      shop.accountState = {
        ...shopState,
        includeFirstClear: false,
        itemQuantities: { [shopResource.uid]: 1 },
        enabledStages: { [quest.uid]: true },
      };
      if (saved) (data.accountState.eventLocationProgress as Record<string, EventLocationPlan>)["next-shop"] = saved;
      return { data, shopState: shop.accountState };
    }

    // What the shop calculator asks of the same plan: the event points and the rewards of the runs not marked done.
    function shopCalculatorAp(saved: EventLocationPlan, shopState: NonNullable<IntegratedPlannerShopEvent["accountState"]>) {
      const remaining = eventLocationRemaining(model, saved);
      return calculateShopApRequirement({
        state: { ...shopState, minigamePlayCount: remaining.runs },
        stages: [quest],
        shopResources: [shopResource],
        appliedBonusRatio: {},
        minigamePaymentCosts: remaining.runs > 0 ? [remaining.cost] : [],
        minigameRewards: remaining.rewards,
        minigameConfig,
      });
    }

    it("counts the saved plan's remaining runs' event points, as the shop calculator does", () => {
      const { data, shopState } = eventLocationData(plan(28));
      const expected = shopCalculatorAp(plan(28), shopState);
      // The 10 points of the shop item and the 14,000 of the plan: 14,010 points are 141 quests of 20 AP.
      expect(expected.totalApWithExtras).toBe(2820);

      const card = renderNextCard(data);

      expect(card?.calculationError).toBeNull();
      expect(card?.calculation?.requiredAp).toBe(expected.totalApWithExtras);
    });

    it("leaves the runs marked done out", () => {
      const { data, shopState } = eventLocationData(plan(28, 8));
      const expected = shopCalculatorAp(plan(28, 8), shopState);
      // 20 runs remain, which are 10,000 points; with the shop item, 10,010 points are 101 quests of 20 AP.
      expect(expected.totalApWithExtras).toBe(2020);
      expect(renderNextCard(data)?.calculation?.requiredAp).toBe(expected.totalApWithExtras);
    });

    it("counts a signed-out plan on the shop defaults when the shop itself was never edited", () => {
      const { data } = eventLocationData(null);
      const envelope = createEmptyGuestPlanner();
      envelope.document.ap = data.accountState.apPlanner as never;
      envelope.document.eventLocationProgress = { "next-shop": plan(28) };
      mockGuestSnapshot = { status: "ready", envelope, legacySources: {} };
      try {
        const card = renderNextCard({ ...data, signedIn: false, accountState: null } as never);
        // 14,000 points are 140 quests of 20 AP; the shop default buys nothing.
        expect(card?.calculationError).toBeNull();
        expect(card?.calculation?.requiredAp).toBe(2800);
      } finally {
        mockGuestSnapshot = null;
      }
    });

    it("plans no event location run without a saved plan, as the shop calculator does", () => {
      const { data, shopState } = eventLocationData(null);
      const expected = shopCalculatorAp({ targetRuns: 0, doneRuns: 0, opartsUid: null }, shopState);
      expect(expected.totalApWithExtras).toBe(20);
      expect(renderNextCard(data)?.calculation?.requiredAp).toBe(20);
    });
  });

  it.each([false, true])("does not undercount a treasure-hunt plan with first-clear AP %s", (includeFirstClear) => {
    const data = loaderData();
    for (const shop of data.shopEvents) {
      shop.accountState.includeFirstClear = includeFirstClear;
      shop.accountState.minigamePlayCount = 6;
      shop.content.minigameConfig = {
        minigameType: "treasure_hunt",
        payment: { resourceType: ResourceTypeEnum.Item, resourceUid: "treasure-ticket", quantity: 1 },
        payments: [],
        rewardGroups: [],
      };
    }
    const card = renderNextCard(data);

    expect(card?.calculation).toBeNull();
    expect(card?.shopTargetExists).toBe(true);
    expect(card?.calculationError).toBe("보물찾기가 포함된 AP는 이벤트 상점 계산기에서 확인해주세요.");
  });
});
