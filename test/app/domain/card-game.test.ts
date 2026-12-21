import { describe, expect, it } from "@jest/globals";
import {
  buildPerkTree,
  buildStageRewardTable,
  cardGameResourceKey,
  cardGameRuns,
  cardGameStageOf,
  cardGameTotalProgress,
  cumulativeStageRewards,
  evaluateCardGamePlan,
  placeAxisMarkers,
  placeAxisNumbers,
} from "~/domain/event-shop/card-game";
import {
  CARD_GAME_FIXTURE_EXPECTED,
  CARD_GAME_FIXTURE_PLANS,
  CARD_GAME_FIXTURE_SHOP_REQUIRED,
  cardGameFixtureView,
} from "~/domain/event-shop/card-game-fixture";

type CaseId = keyof typeof CARD_GAME_FIXTURE_EXPECTED;
const caseIds = Object.keys(CARD_GAME_FIXTURE_EXPECTED) as CaseId[];
// A-done is example A with game 1 settled and its 10 teas owned; A-nomission is A without mission data.
const planOf = (id: CaseId) => CARD_GAME_FIXTURE_PLANS[id === "A-nomission" ? "A" : id];

function totalsByName(totals: { resource: { resourceName?: string }; quantity: number }[]) {
  return Object.fromEntries(totals.map(({ resource, quantity }) => [resource.resourceName, quantity]));
}

describe("card game plan evaluation", () => {
  it.each(caseIds)("matches the prototype data for plan %s", (id) => {
    const expected = CARD_GAME_FIXTURE_EXPECTED[id];
    const view = cardGameFixtureView({ held: expected.held, withMissions: expected.withMissions });
    const result = evaluateCardGamePlan(view, planOf(id));

    expect(result.runs).toBe(expected.runs);
    expect(result.entry.quantity).toBe(expected.armbands);
    expect(result.shopShort).toBe(expected.shopShort);
    expect(totalsByName(result.rewards)).toEqual(
      Object.fromEntries(Object.entries(expected.rewards).filter(([, quantity]) => quantity > 0)),
    );
    expect(totalsByName(result.growth.flat())).toEqual(
      Object.fromEntries(Object.entries(expected.growth).filter(([, quantity]) => quantity > 0)),
    );
    expect({
      missionRunCounts: result.milestones.missionRunCounts.length
        ? result.milestones.missionRunCounts.map(({ count }) => count)
        : null,
      firstFullClearAt: result.milestones.firstFullClearAt,
      allPerksAt: result.milestones.allPerksAt,
      shopFilledAt: result.milestones.shopFilledAt,
    }).toEqual(expected.milestones);
  });

  it("lists the rewards in display order and the growth materials in their groups", () => {
    const result = evaluateCardGamePlan(cardGameFixtureView(), CARD_GAME_FIXTURE_PLANS.A);
    expect(result.rewards.map(({ resource }) => resource.resourceName)).toEqual([
      "산해경 다원의 명차",
      "이치카(수영복)의 엘레프",
      "청휘석",
      "프라이빗 비치 팸플릿",
      "크레딧",
      "만능 설계도 추첨 상자",
      "상급 활동 보고서",
    ]);
    expect(result.growth.map((group) => group.length)).toEqual([4, 4]);
  });

  it("shows no mission reward without mission data, and no rewards for a settlement without a clear", () => {
    const view = cardGameFixtureView({ withMissions: false });
    const result = evaluateCardGamePlan(view, CARD_GAME_FIXTURE_PLANS.min);
    expect(result.rewards).toEqual([]);
    expect(result.runs).toBe(1);
    expect(result.milestones.missionRunCounts).toEqual([]);
  });

  it("does not change the shop shortage when game 1 is marked settled while its tea is owned", () => {
    const withoutMark = evaluateCardGamePlan(cardGameFixtureView({ held: 0 }), CARD_GAME_FIXTURE_PLANS.A);
    const marked = evaluateCardGamePlan(cardGameFixtureView({ held: 10 }), CARD_GAME_FIXTURE_PLANS["A-done"]);
    expect(marked.shopShort).toBe(withoutMark.shopShort);
    expect(marked.rewards).toEqual(withoutMark.rewards);
  });

  it("reports an unknown shop shortage as null instead of zero", () => {
    const view = { ...cardGameFixtureView(), shop: null };
    const result = evaluateCardGamePlan(view, CARD_GAME_FIXTURE_PLANS.A);
    expect(result.shopShort).toBeNull();
    expect(result.milestones.shopFilledAt).toBeNull();
  });

  it("settles the games after the first full clear at the maximum and keeps sweeps out before it", () => {
    const view = cardGameFixtureView();
    const runs = cardGameRuns(view.config, {
      games: [
        { progress: 21, done: false },
        { progress: 3, done: false },
      ],
      sweeps: 2,
      sweepsDone: 5,
    });
    expect(runs.map(({ progress, sweep, done }) => [progress, sweep, done])).toEqual([
      [21, false, false],
      [21, false, false],
      [21, true, true],
      [21, true, true],
    ]);
    const unfinished = cardGameRuns(view.config, { games: [{ progress: 20, done: false }], sweeps: 9, sweepsDone: 0 });
    expect(unfinished).toHaveLength(1);
  });

  it("uses the tea requirement of the shop calculator", () => {
    expect(CARD_GAME_FIXTURE_SHOP_REQUIRED).toBe(186);
  });
});

describe("card game stage rewards", () => {
  const view = cardGameFixtureView();

  it("sums every tier up to the progress", () => {
    const perProgress = cumulativeStageRewards(view.config);
    expect(perProgress).toHaveLength(cardGameTotalProgress(view.config.floors) + 1);
    expect(perProgress[0].size).toBe(0);
    const at = (progress: number, name: string) =>
      [...perProgress[progress].values()].find(({ resource }) => resource.resourceName === name)?.quantity;
    expect(at(1, "프라이빗 비치 팸플릿")).toBe(10);
    expect(at(21, "프라이빗 비치 팸플릿")).toBe(420);
    expect(at(8, "이치카(수영복)의 엘레프")).toBe(4);
    expect(at(15, "온전한 토템폴")).toBe(1);
  });

  it("names the stage a progress has cleared up to", () => {
    const { floors } = view.config;
    expect(cardGameStageOf(floors, 0)).toBeNull();
    expect(cardGameStageOf(floors, 5)).toEqual({ floor: 1, stage: 5 });
    expect(cardGameStageOf(floors, 8)).toEqual({ floor: 2, stage: 1 });
    expect(cardGameStageOf(floors, 21)).toEqual({ floor: 3, stage: 7 });
  });

  it("splits the table into stage columns and floor bundles that sum to the full run", () => {
    const table = buildStageRewardTable(view.config, view.display);
    expect(table.columns.map(({ resourceName }) => resourceName)).toEqual([
      "프라이빗 비치 팸플릿",
      "크레딧",
      "상급 활동 보고서",
      "만능 설계도 추첨 상자",
    ]);
    expect(table.rows).toHaveLength(21);
    expect(table.rows[0]).toMatchObject({ progress: 1, floor: 1, stage: 1 });
    expect(table.rows[20]).toMatchObject({ progress: 21, floor: 3, stage: 7 });
    expect(table.rows[20].values).toEqual([420, 2_500_000, 40, 200]);
    const bundleTotal = (name: string) =>
      table.bundles
        .flatMap(({ rewards }) => rewards)
        .filter(({ resource }) => resource.resourceName === name)
        .reduce((sum, { quantity }) => sum + quantity, 0);
    expect(bundleTotal("산해경 다원의 명차")).toBe(10);
    expect(bundleTotal("이치카(수영복)의 엘레프")).toBe(5);
    expect(table.bundles.map(({ rewards }) => rewards.map(({ resource }) => resource.resourceName))[0]).toContain(
      "토템폴 조각",
    );
    expect(table.bundles[2].rewards.map(({ resource }) => resource.resourceName)).toContain(
      "온전한 머리가 자라는 인형",
    );
  });
});

describe("card game perk tree", () => {
  const tree = buildPerkTree(cardGameFixtureView().config.perks);

  it("puts the 26 perks in levels by their prerequisites", () => {
    expect(tree.levels.flat()).toHaveLength(26);
    expect(tree.columns).toBe(3);
    expect(tree.levels.map((level) => level.length)).toEqual([1, 3, 3, 1, 1, 3, 3, 1, 3, 3, 1, 1, 1, 1]);
  });

  it("marks the single perks of a level as gates carrying the cumulative cost", () => {
    const gates = tree.levels.flat().filter(({ gate }) => gate);
    expect(gates[0]).toMatchObject({ cumulativeCost: 1 });
    expect(tree.levels.flat().find(({ perk }) => perk.shopOrder === 26)?.cumulativeCost).toBe(1811);
    expect(tree.levels[1].map(({ lane }) => lane)).toEqual([0, 1, 2]);
    expect(tree.levels[0][0].lane).toBe(1);
  });
});

describe("goal axis marker placement", () => {
  it("keeps a lone marker centered on its run and inside the axis", () => {
    const [placement] = placeAxisMarkers([{ id: "a", x: 5, width: 40, height: 40 }], 400);
    expect(placement.lane).toBe(0);
    expect(placement.left).toBeGreaterThanOrEqual(0);
    expect(placement.left + 40).toBeLessThanOrEqual(400);
  });

  it("stacks markers that would overlap into higher lanes and never overlaps within a lane", () => {
    const boxes = [10, 14, 18, 22].map((x, index) => ({ id: `m${index}`, x, width: 44, height: 40 }));
    const placements = placeAxisMarkers(boxes, 600);
    expect(placements).toHaveLength(4);
    for (const lane of new Set(placements.map(({ lane }) => lane))) {
      const row = placements.filter((placement) => placement.lane === lane).sort((a, b) => a.left - b.left);
      row.slice(1).forEach((placement, index) => {
        expect(placement.left).toBeGreaterThanOrEqual(row[index].left + 44);
      });
    }
  });
});

describe("goal axis numbers", () => {
  it("keeps numbers inside the axis and moves a colliding one to the next row", () => {
    const placements = placeAxisNumbers(
      [
        { id: "1", x: 2, width: 12 },
        { id: "3", x: 10, width: 12 },
        { id: "10", x: 200, width: 30 },
      ],
      220,
    );
    expect(placements.find(({ id }) => id === "1")).toEqual({ id: "1", left: 0, row: 0 });
    expect(placements.find(({ id }) => id === "3")?.row).toBe(1);
    const last = placements.find(({ id }) => id === "10");
    expect(last).toEqual({ id: "10", left: 185, row: 0 });
  });
});

describe("resource keys", () => {
  it("separate a currency from an item with the same uid", () => {
    expect(cardGameResourceKey({ resourceType: "item" as never, resourceUid: "1" })).not.toBe(
      cardGameResourceKey({ resourceType: "currency" as never, resourceUid: "1" }),
    );
  });
});
