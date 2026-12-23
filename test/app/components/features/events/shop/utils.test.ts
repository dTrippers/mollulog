import { describe, expect, it } from "@jest/globals";
import {
  calculateDiceMinigameStats,
  calculateMinigamePaymentCosts,
  calculateMinigameRewards,
  hasVariableMinigamePayment,
} from "~/domain/event-shop/utils";
import type { MinigameConfig } from "../../../../../../app/domain/event-shop";
import { ResourceTypeEnum } from "../../../../../../app/graphql/graphql";

function createMinigameConfig(overrides: Partial<MinigameConfig> = {}): MinigameConfig {
  return {
    minigameType: "box_gacha",
    payment: {
      resourceType: ResourceTypeEnum.Item,
      resourceUid: "event-coin",
      resourceName: "이벤트 재화",
      quantity: 100,
    },
    payments: [],
    rewardGroups: [
      {
        rounds: [1, 2],
        payments: [
          {
            resourceType: ResourceTypeEnum.Item,
            resourceUid: "event-coin",
            resourceName: "이벤트 재화",
            quantityMin: 80,
            quantityExpected: 100,
            quantityMax: 120,
            quantityVariable: true,
          },
        ],
        rewards: [],
      },
      {
        rounds: { gte: 3 },
        payments: [
          {
            resourceType: ResourceTypeEnum.Item,
            resourceUid: "event-coin",
            resourceName: "이벤트 재화",
            quantityMin: 160,
            quantityExpected: 200,
            quantityMax: 240,
            quantityVariable: true,
          },
        ],
        rewards: [],
      },
    ],
    ...overrides,
  };
}

describe("minigame payment calculations", () => {
  it("does not estimate treasure-hunt costs or rewards from legacy generic fields", () => {
    const config = createMinigameConfig({ minigameType: "treasure_hunt" });

    expect(calculateMinigamePaymentCosts(config, 6, "expected")).toEqual([]);
    expect(calculateMinigamePaymentCosts(config, 6, "min")).toEqual([]);
    expect(calculateMinigamePaymentCosts(config, 6, "max")).toEqual([]);
    expect(calculateMinigameRewards(config, 6)).toEqual([]);
  });

  it("calculates round-based payment costs using expected quantity by default", () => {
    const costs = calculateMinigamePaymentCosts(createMinigameConfig(), 4);

    expect(costs).toEqual([
      {
        resourceType: ResourceTypeEnum.Item,
        resourceUid: "event-coin",
        resourceName: "이벤트 재화",
        quantity: 600,
      },
    ]);
  });

  it("keeps the treasure-hunt-only target limit from affecting other minigames", () => {
    const costs = calculateMinigamePaymentCosts(createMinigameConfig(), 101);

    expect(costs[0]?.quantity).toBe(20_000);
  });

  it("calculates round-based payment costs using selected min and max quantity modes", () => {
    const config = createMinigameConfig();

    expect(calculateMinigamePaymentCosts(config, 4, "min")[0].quantity).toBe(480);
    expect(calculateMinigamePaymentCosts(config, 4, "max")[0].quantity).toBe(720);
  });

  it("uses the first matching payment group per box gacha round", () => {
    const config = createMinigameConfig({
      rewardGroups: [
        {
          rounds: [2],
          payments: [
            {
              resourceType: ResourceTypeEnum.Item,
              resourceUid: "event-coin",
              resourceName: "이벤트 재화",
              quantityMin: 10,
              quantityExpected: 10,
              quantityMax: 10,
              quantityVariable: false,
            },
          ],
          rewards: [],
        },
        {
          rounds: { gte: 2 },
          payments: [
            {
              resourceType: ResourceTypeEnum.Item,
              resourceUid: "event-coin",
              resourceName: "이벤트 재화",
              quantityMin: 100,
              quantityExpected: 100,
              quantityMax: 100,
              quantityVariable: false,
            },
          ],
          rewards: [],
        },
      ],
    });

    expect(calculateMinigamePaymentCosts(config, 3)[0].quantity).toBe(110);
  });

  it("falls back to legacy config payments when reward groups have no payment ranges", () => {
    const config = createMinigameConfig({
      payments: [
        {
          resourceType: ResourceTypeEnum.Item,
          resourceUid: "event-coin",
          resourceName: "이벤트 재화",
          quantity: 150,
        },
      ],
      rewardGroups: [],
    });

    expect(calculateMinigamePaymentCosts(config, 3)).toEqual([
      {
        resourceType: ResourceTypeEnum.Item,
        resourceUid: "event-coin",
        resourceName: "이벤트 재화",
        quantity: 450,
      },
    ]);
  });

  it("detects variable payment ranges", () => {
    expect(hasVariableMinigamePayment(createMinigameConfig())).toBe(true);
    expect(hasVariableMinigamePayment(createMinigameConfig({ rewardGroups: [] }))).toBe(false);
  });

  it("calculates clue search costs and rewards for an inclusive selected range", () => {
    const config = createMinigameConfig({
      minigameType: "clue_search",
      rewardGroups: [
        {
          rounds: [1],
          payments: [
            {
              resourceType: ResourceTypeEnum.Item,
              resourceUid: "clue",
              resourceName: "단서",
              quantityMin: 2,
              quantityExpected: 2,
              quantityMax: 2,
              quantityVariable: false,
            },
          ],
          rewards: [
            {
              resourceType: ResourceTypeEnum.Currency,
              resourceUid: "credits",
              resourceName: "크레딧",
              quantity: 10,
            },
          ],
        },
        {
          rounds: { gte: 2 },
          payments: [
            {
              resourceType: ResourceTypeEnum.Item,
              resourceUid: "clue",
              resourceName: "단서",
              quantityMin: 3,
              quantityExpected: 3,
              quantityMax: 3,
              quantityVariable: false,
            },
          ],
          rewards: [
            {
              resourceType: ResourceTypeEnum.Currency,
              resourceUid: "credits",
              resourceName: "크레딧",
              quantity: 4,
            },
          ],
        },
      ],
    });

    expect(calculateMinigamePaymentCosts(config, 3, "expected", 2)[0].quantity).toBe(6);
    expect(calculateMinigameRewards(config, 3, 2)).toEqual([
      {
        resourceType: ResourceTypeEnum.Currency,
        resourceUid: "credits",
        resourceName: "크레딧",
        quantity: 8,
      },
    ]);
  });
});

describe("calculateDiceMinigameStats", () => {
  // 18 tiles and an average roll of 3: six rolls a lap, five while a lap still grants a guaranteed-roll ticket.
  const config = { tiles: 18, diceMin: 1, diceMax: 5, bonusRollUntilLap: 3 };

  it.each([
    [10, 2],
    [15, 3],
    [27, 5],
  ])("estimates %i rolls as %i laps", (rollCount, laps) => {
    expect(calculateDiceMinigameStats(config, rollCount)).toEqual({
      totalCost: rollCount,
      estimatedLaps: laps,
      rollsPerLap: 6,
      rollsPerLapWithBonus: 5,
    });
  });
});
