import { describe, expect, it } from "@jest/globals";
import type { MinigameConfig, Stage } from "~/domain/event-shop";
import { calculateShopApRequirement } from "~/domain/event-shop/calculations/calculate-shop-ap";
import { type CardGamePlan, cardGameRemaining } from "~/domain/event-shop/card-game";
import { CARD_GAME_FIXTURE_PLANS, cardGameFixtureView } from "~/domain/event-shop/card-game-fixture";
import { createDefaultEventShopState } from "~/domain/event-shop-state";
import { ResourceTypeEnum } from "~/graphql/graphql";

const view = cardGameFixtureView();
const armbandUid = view.config.entryCost.resourceUid;
const minigameConfig: MinigameConfig = {
  minigameType: "card_game",
  payment: view.config.entryCost,
  payments: [view.config.entryCost],
  rewardGroups: [],
  cardGame: { status: "available", config: view.config },
};

// A quest that pays 100 armbands for 20 AP, so every armband the plan needs turns into AP.
const stages: Stage[] = [
  {
    uid: "quest",
    index: "9",
    difficulty: 1,
    entryAp: 20,
    rewards: [
      {
        amount: 100,
        rewardRequirement: null,
        chance: null,
        item: { uid: armbandUid, name: "정의실현부 완장", category: "coin", rarity: 1 },
      },
    ],
  },
];

function apFor(plan: CardGamePlan) {
  const remaining = cardGameRemaining(view.config, plan);
  const state = { ...createDefaultEventShopState(stages, []), minigamePlayCount: remaining.runs };
  return calculateShopApRequirement({
    state,
    stages,
    shopResources: [],
    appliedBonusRatio: {},
    minigameConfig,
    minigamePaymentCosts: [
      {
        resourceType: ResourceTypeEnum.Item,
        resourceUid: armbandUid,
        resourceName: view.config.entryCost.resourceName,
        quantity: remaining.entry.quantity,
      },
    ],
    minigameRewards: remaining.rewards,
  });
}

describe("shop calculator AP for the card game", () => {
  it("plans the armbands of every settlement and sweep when none is marked settled", () => {
    const result = apFor(CARD_GAME_FIXTURE_PLANS.A);
    expect(result.itemBreakdown.toPlayMinigame[armbandUid]).toBe(20000);
  });

  it("leaves the armbands and the AP of a game marked settled out", () => {
    const all = apFor(CARD_GAME_FIXTURE_PLANS.A);
    const withDone = apFor(CARD_GAME_FIXTURE_PLANS["A-done"]);
    expect(withDone.itemBreakdown.toPlayMinigame[armbandUid]).toBe(18000);
    // 100 armbands per 20 AP.
    expect(all.totalAp).toBe(4000);
    expect(withDone.totalAp).toBe(3600);
  });

  it("needs no AP once every run is marked settled", () => {
    const allDone: CardGamePlan = {
      games: CARD_GAME_FIXTURE_PLANS.A.games.map((game) => ({ ...game, done: true })),
      sweeps: 7,
      sweepsDone: 7,
    };
    const result = apFor(allDone);
    expect(result.itemBreakdown.toPlayMinigame[armbandUid] ?? 0).toBe(0);
    expect(result.totalAp).toBe(0);
  });
});
