import { describe, expect, it } from "@jest/globals";
import {
  getAvailableOwnedGiftQuantities,
  getOwnedGiftPlanQuantities,
  getRelationshipGiftQuantityBreakdown,
  getRelationshipRequiredGifts,
  getRelationshipShortfallSummary,
} from "~/domain/relationship-gifts";

describe("relationship gift calculations", () => {
  describe("worked example: rank 34 to 50 with 10 gifts of 240 EXP and 5 of 180 EXP", () => {
    // 20,145 EXP from rank 34 to rank 50, minus the 3,300 EXP of the entered gifts.
    const summary = getRelationshipShortfallSummary({
      currentLevel: 34,
      currentExp: null,
      targetLevel: 50,
      giftExp: 10 * 240 + 5 * 180,
    });

    it("reports the reached rank, the next rank and the EXP still missing from one result", () => {
      expect(summary).toMatchObject({
        expectedLevel: 37,
        nextRankExp: 325,
        remainingExp: 16_845,
        reached: false,
        coveredExp: 3_300,
        totalExp: 20_145,
      });
    });

    it("fills the eight fixed cells from the EXP still missing, rounded up", () => {
      const cells = getRelationshipRequiredGifts(summary?.remainingExp ?? 0);

      expect(cells.map(({ exp, quantity }) => [exp, quantity])).toEqual([
        [40, 422],
        [60, 281],
        [80, 211],
        [120, 141],
        [180, 94],
        [240, 71],
        [15, 1_123],
        [25, 674],
      ]);
      expect(cells.map(({ type }) => type)).toEqual([
        "item",
        "item",
        "item",
        "item",
        "item",
        "item",
        "cafe",
        "schedule",
      ]);
    });
  });

  it("uses the same post-gift result for reached rank, next rank, and remaining target EXP", () => {
    expect(
      getRelationshipShortfallSummary({
        currentLevel: 20,
        currentExp: null,
        targetLevel: 50,
        giftExp: 12 * 180 + 10 * 60 + 5 * 60,
      }),
    ).toMatchObject({ expectedLevel: 27, nextRankExp: 115, remainingExp: 24_270, reached: false });
  });

  it("reports a reached target with the exceeding EXP and zero in every cell", () => {
    const summary = getRelationshipShortfallSummary({
      currentLevel: 49,
      currentExp: null,
      targetLevel: 50,
      giftExp: 2_000,
    });

    expect(summary).toMatchObject({ reached: true, remainingExp: 0, excessExp: 260 });
    expect(getRelationshipRequiredGifts(summary?.remainingExp ?? 0).map(({ quantity }) => quantity)).toEqual([
      0, 0, 0, 0, 0, 0, 0, 0,
    ]);
  });

  it("clamps the covered EXP at what the target needs", () => {
    const summary = getRelationshipShortfallSummary({
      currentLevel: 49,
      currentExp: null,
      targetLevel: 50,
      giftExp: 2_000,
    });

    expect(summary?.coveredExp).toBe(summary?.totalExp);
  });

  it("reaches no next rank at the highest rank", () => {
    expect(
      getRelationshipShortfallSummary({ currentLevel: 100, currentExp: null, targetLevel: 100, giftExp: 0 }),
    ).toMatchObject({ expectedLevel: 100, nextRankExp: null, reached: true });
  });

  it("holds the calculation instead of reporting a zero when a rank is not entered", () => {
    expect(
      getRelationshipShortfallSummary({ currentLevel: null, currentExp: null, targetLevel: 50, giftExp: 0 }),
    ).toBeNull();
    expect(
      getRelationshipShortfallSummary({ currentLevel: 34, currentExp: null, targetLevel: null, giftExp: 0 }),
    ).toBeNull();
  });

  it("takes the entered EXP over the EXP a rank starts with", () => {
    const fromRank = getRelationshipShortfallSummary({
      currentLevel: 34,
      currentExp: null,
      targetLevel: 50,
      giftExp: 0,
    });
    const withExp = getRelationshipShortfallSummary({
      currentLevel: 34,
      currentExp: (fromRank?.expectedExp ?? 0) + 100,
      targetLevel: 50,
      giftExp: 0,
    });

    expect(withExp?.remainingExp).toBe((fromRank?.remainingExp ?? 0) - 100);
  });

  it("subtracts only other students' allocations and clamps available gifts at zero", () => {
    const breakdowns = {
      "gift-a": [
        { studentUid: "current", name: "Current", quantity: 2 },
        { studentUid: "other", name: "Other", quantity: 3 },
      ],
      "gift-b": [{ studentUid: "other", name: "Other", quantity: 5 }],
    };

    expect(
      getAvailableOwnedGiftQuantities({ "gift-a": 4, "gift-b": 2, "gift-c": 1 }, breakdowns, "current", true),
    ).toEqual({
      "gift-a": 1,
      "gift-b": 0,
      "gift-c": 1,
    });
    expect(getAvailableOwnedGiftQuantities({ "gift-a": 4 }, breakdowns, "current", false)).toEqual({ "gift-a": 4 });
  });

  it("only plans positive inventory for gifts the selected student can receive", () => {
    expect(
      getOwnedGiftPlanQuantities(
        [
          { item: { uid: "gift-a", name: "Gift A", rarity: 3 } },
          { item: { uid: "gift-b", name: "Gift B", rarity: 3 } },
        ],
        {
          "gift-a": 3,
          "gift-b": 0,
          "other-resource": 99,
        },
      ),
    ).toEqual({ "gift-a": 3 });
    expect(getOwnedGiftPlanQuantities(undefined, { "gift-a": 3 })).toEqual({});
    expect(getOwnedGiftPlanQuantities([{ item: { uid: "gift-a", name: "Gift A", rarity: 3 } }], null)).toEqual({});
  });

  it("totals all student plans and sorts each student's breakdown", () => {
    expect(
      getRelationshipGiftQuantityBreakdown([
        { uid: "b", name: "B", items: { "gift-a": 2, "gift-b": 1 } },
        { uid: "a", name: "A", items: { "gift-a": 2 } },
      ]),
    ).toEqual({
      requiredQuantities: { "gift-a": 4, "gift-b": 1 },
      breakdowns: {
        "gift-a": [
          { studentUid: "a", name: "A", quantity: 2 },
          { studentUid: "b", name: "B", quantity: 2 },
        ],
        "gift-b": [{ studentUid: "b", name: "B", quantity: 1 }],
      },
    });
  });
});
