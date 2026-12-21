import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { buildCardGameView, evaluateCardGamePlan } from "~/domain/event-shop/card-game";
import { runQuery } from "~/lib/baql";
import { transformCardGame, transformCardGameMissions } from "~/models/card-game-content";
import { getEventShopContentForMetadata } from "~/models/event-content";
import {
  CARD_GAME_PROTOTYPE_SHOP_TEA_NEED,
  cardGameBaqlMissions,
  cardGameBaqlSource,
  cardGamePrototypePlans,
} from "../domain/fixtures/card-game-baql-response";

jest.mock("~/models/timeline-content.server", () => ({
  getAllTimelineContentsMeta: jest.fn(),
  getEventScheduleRows: jest.fn(),
}));
jest.mock("~/models/timeline-dates.server", () => ({
  applyTimelineDateRule: jest.fn(),
  getTimelineContent: jest.fn(),
  getTimelineContents: jest.fn(),
}));
jest.mock("~/lib/cache", () => ({
  cacheKey: (category: string, domain: string, version: number, query: string) =>
    `${category}::${domain}::v${version}::${query}`,
  cacheQuery: () => "query",
  fetchLazySourceCached: jest.fn((_env: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
  fetchSourceCached: jest.fn((_env: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
  fetchRouteCached: jest.fn((_env: unknown, _ctx: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
}));
jest.mock("~/lib/baql", () => ({ runQuery: jest.fn() }));
jest.mock("~/models/recruitment-pages.server", () => ({
  pageRecruitmentList: jest.fn(),
  readPageRecruitments: jest.fn(),
}));

const mockedRunQuery = runQuery as jest.MockedFunction<typeof runQuery>;

const TEA_UID = "85433";
const server = cardGameBaqlSource as never;
const serverMissions = cardGameBaqlMissions as never;

function available() {
  const data = transformCardGame(server);
  if (data.status !== "available") throw new Error("the PR-shaped response maps to an available card game");
  return data.config;
}

describe("card game BAQL mapping", () => {
  it("maps the response shaped like BAQL PR #210 into the card game config", () => {
    const config = available();
    expect(config.entryCost).toMatchObject({ resourceUid: "85430", resourceName: "정의실현부 완장", quantity: 2000 });
    expect(config.perkCostResource).toMatchObject({ resourceUid: "85434", resourceName: "프라이빗 비치 팸플릿" });
    expect(config.floors).toEqual([
      { floor: 1, mapCount: 1, nodesPerPath: 7 },
      { floor: 2, mapCount: 10, nodesPerPath: 7 },
      { floor: 3, mapCount: 10, nodesPerPath: 7 },
    ]);
    expect(config.rewardTiers).toHaveLength(21);
    expect(config.perks).toHaveLength(26);
    expect(config.perks[7].requiredPerkUids).toEqual(["perk-5", "perk-6", "perk-7"]);
    expect(config.missions).toBeNull();
  });

  it("keeps the item category the screen reads to tell growth materials from currencies", () => {
    const firstTier = available().rewardTiers[0];
    const categoryOf = (name: string) => firstTier.rewards.find(({ resourceName }) => resourceName === name)?.category;
    expect(categoryOf("이치카(수영복)의 엘레프")).toBe("secret_stone");
    expect(categoryOf("토템폴 조각")).toBe("material");
    expect(categoryOf("크레딧")).toBeUndefined();
  });

  it("reads the card game missions: settle-or-sweep counts and the first full clear feed the totals, perk activation does not", () => {
    const missions = transformCardGameMissions(serverMissions);
    expect(missions?.runCounts.map(({ count, reward }) => [count, reward.quantity, reward.resourceName])).toEqual([
      [1, 30, "청휘석"],
      [3, 30, "청휘석"],
      [5, 30, "청휘석"],
      [7, 30, "청휘석"],
      [10, 30, "청휘석"],
    ]);
    expect(missions?.firstFullClear.map(({ resourceName, quantity }) => [resourceName, quantity])).toEqual([
      ["이치카(수영복)의 엘레프", 20],
    ]);
    expect(missions?.perkActivation.map(({ count }) => count)).toEqual([1, 3, 5, 7, 10, 13, 16, 19, 22, 26]);
  });

  it("returns no missions when BAQL has none of the card game's rows, so the screen says the information is missing", () => {
    expect(transformCardGameMissions([])).toBeNull();
    expect(transformCardGameMissions(undefined)).toBeNull();
    const unrelated = (cardGameBaqlMissions as readonly { condition: { type: string } }[]).filter(
      ({ condition }) => !condition.type.startsWith("reset_ccg"),
    );
    expect(transformCardGameMissions(unrelated as never)).toBeNull();
  });

  it("separates a card game BAQL has no detail for from one that misses a required value", () => {
    expect(transformCardGame(null)).toEqual({ status: "unavailable" });
    expect(transformCardGame({ ...cardGameBaqlSource, floors: [] } as never)).toEqual({ status: "invalid" });
    expect(transformCardGame({ ...cardGameBaqlSource, entryCost: { quantity: 0, resource: null } } as never)).toEqual({
      status: "invalid",
    });
    expect(
      transformCardGame({
        ...cardGameBaqlSource,
        perks: cardGameBaqlSource.perks.map((perk, index) => (index === 0 ? { ...perk, name: null } : perk)),
      } as never),
    ).toEqual({ status: "invalid" });
    expect(
      transformCardGame({
        ...cardGameBaqlSource,
        perks: cardGameBaqlSource.perks.map((perk, index) =>
          index === 1 ? { ...perk, requiredPerkUids: ["perk-404"] } : perk,
        ),
      } as never),
    ).toEqual({ status: "invalid" });
    expect(
      transformCardGame({
        ...cardGameBaqlSource,
        rewardTiers: [...cardGameBaqlSource.rewardTiers].reverse(),
      } as never),
    ).toEqual({ status: "invalid" });
  });

  it("derives how the rewards are arranged from what they are, not from fixed ids", () => {
    const view = buildCardGameView(available(), [TEA_UID], { required: CARD_GAME_PROTOTYPE_SHOP_TEA_NEED, held: 0 });
    const names = (resources: readonly { resourceName?: string }[]) =>
      resources.map(({ resourceName }) => resourceName);
    expect(view.shop?.currency.resourceName).toBe("산해경 다원의 명차");
    expect(view.display.studentGrowth?.resourceName).toBe("이치카(수영복)의 엘레프");
    expect(view.display.growthGroups.map((group) => group.map(({ resourceUid }) => resourceUid))).toEqual([
      ["200", "201", "202", "203"],
      ["230", "231", "232", "233"],
    ]);
    expect(names(view.display.rewardOrder)).toEqual([
      "산해경 다원의 명차",
      "이치카(수영복)의 엘레프",
      "프라이빗 비치 팸플릿",
      "크레딧",
      "만능 설계도 추첨 상자",
      "상급 활동 보고서",
    ]);
    expect(names(view.display.stageColumnOrder)).toEqual([
      "산해경 다원의 명차",
      "이치카(수영복)의 엘레프",
      "프라이빗 비치 팸플릿",
      "크레딧",
      "상급 활동 보고서",
      "만능 설계도 추첨 상자",
    ]);
  });

  it("lists the mission currency third in every plan's rewards, as the prototype does", () => {
    const missions = transformCardGameMissions(serverMissions);
    const view = buildCardGameView({ ...available(), missions }, [TEA_UID], {
      required: CARD_GAME_PROTOTYPE_SHOP_TEA_NEED,
      held: 0,
    });
    expect(view.display.rewardOrder.map(({ resourceName }) => resourceName)).toEqual([
      "산해경 다원의 명차",
      "이치카(수영복)의 엘레프",
      "청휘석",
      "프라이빗 비치 팸플릿",
      "크레딧",
      "만능 설계도 추첨 상자",
      "상급 활동 보고서",
    ]);
    for (const prototype of cardGamePrototypePlans) {
      if (!prototype.missionDataAvailable) continue;
      const evaluation = evaluateCardGamePlan(view, {
        games: prototype.games.map(({ progress, done }) => ({ progress, done })),
        sweeps: prototype.sweeps ?? 0,
        sweepsDone: prototype.sweepsDone,
      });
      const names = evaluation.rewards.map(({ resource }) => resource.resourceName);
      const expected = view.display.rewardOrder
        .map(({ resourceName }) => resourceName)
        .filter((name) => names.includes(name));
      expect(names).toEqual(expected);
      if (names.includes("청휘석"))
        expect(names.indexOf("청휘석")).toBeLessThan(
          names.indexOf("프라이빗 비치 팸플릿") === -1 ? 99 : names.indexOf("프라이빗 비치 팸플릿"),
        );
    }
  });

  it("hides the shop comparison when no reward is paid in the shop's currency", () => {
    const view = buildCardGameView(available(), ["99999"], { required: 10, held: 0 });
    expect(view.shop).toBeNull();
    expect(view.display.stageColumnOrder[0].resourceName).not.toBe("산해경 다원의 명차");
  });

  describe.each(cardGamePrototypePlans)("prototype plan $id", (prototype) => {
    it("matches the prototype's rewards, armbands, shop shortfall and milestones", () => {
      const config = available();
      const missions = prototype.missionDataAvailable ? transformCardGameMissions(serverMissions) : null;
      const view = buildCardGameView({ ...config, missions }, [TEA_UID], {
        required: CARD_GAME_PROTOTYPE_SHOP_TEA_NEED,
        held: prototype.heldTea,
      });
      const evaluation = evaluateCardGamePlan(view, {
        games: prototype.games.map(({ progress, done }) => ({ progress, done })),
        sweeps: prototype.sweeps ?? 0,
        sweepsDone: prototype.sweepsDone,
      });
      const byName = (totals: readonly { resource: { resourceName?: string }; quantity: number }[]) =>
        Object.fromEntries(totals.map(({ resource, quantity }) => [resource.resourceName, quantity]));
      // The prototype lists a reward it pays nothing of as 0; the screen leaves it out.
      const paid = (quantities: Record<string, number>) =>
        Object.fromEntries(Object.entries(quantities).filter(([, quantity]) => quantity > 0));
      expect(byName(evaluation.rewards)).toEqual(paid(prototype.rewards));
      expect(byName(evaluation.growth.flat())).toEqual(paid(prototype.growthMaterials));
      expect(evaluation.entry.quantity).toBe(prototype.armbands);
      expect(evaluation.shopShort).toBe(prototype.shopTeaShort);
      expect(evaluation.milestones.firstFullClearAt).toBe(prototype.milestones.firstClearElephAt);
      expect(evaluation.milestones.allPerksAt).toBe(prototype.milestones.allPerksAt);
      expect(evaluation.milestones.shopFilledAt).toBe(prototype.milestones.shopFilledAt);
      expect(
        prototype.milestones.missionPyroxeneAt === null
          ? null
          : evaluation.milestones.missionRunCounts.map(({ count }) => count),
      ).toEqual(prototype.milestones.missionPyroxeneAt);
    });
  });
});

describe("card game in the event shop snapshot", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  const metadata = {
    uid: "natsuzora-no-yakusoku-rerun",
    name: "여름 하늘의 프로미스",
    contentType: "event",
    runType: "rerun",
    since: "2026-12-22T00:00:00.000Z",
    until: "2027-01-05T00:00:00.000Z",
    contentUid: "848",
    shopContentUid: "848",
    recruitmentGroupUid: null,
    isSpoiler: false,
    shopAvailable: true,
  } as never;

  function queryResult(eventContent: unknown) {
    return {
      data: { eventContent },
      error: undefined,
      extensions: undefined,
      operation: {} as never,
      stale: false,
      hasNext: false,
    };
  }

  const minigameConfig = {
    minigameType: "card_game",
    payment: { quantity: 2000, resource: cardGameBaqlSource.entryCost.resource },
    payments: [cardGameBaqlSource.entryCost],
    rewardGroups: [],
    cardGame: cardGameBaqlSource,
  };

  it("maps the card game and its missions, and pays the minigame in the entry cost", async () => {
    mockedRunQuery.mockResolvedValue(
      queryResult({
        stages: [],
        shopResources: [],
        bonuses: [],
        missions: cardGameBaqlMissions,
        minigameConfigs: [minigameConfig],
      }) as never,
    );
    const content = await getEventShopContentForMetadata({} as Env, metadata);
    const config = content?.minigameConfig;
    expect(config?.minigameType).toBe("card_game");
    expect(config?.payment).toMatchObject({ resourceUid: "85430", quantity: 2000 });
    expect(config?.payments).toHaveLength(1);
    expect(config?.cardGame?.status).toBe("available");
    if (config?.cardGame?.status !== "available") throw new Error("available");
    expect(config.cardGame.config.missions?.runCounts).toHaveLength(5);
  });

  it("keeps the card game available without missions and marks them missing", async () => {
    mockedRunQuery.mockResolvedValue(
      queryResult({
        stages: [],
        shopResources: [],
        bonuses: [],
        missions: [],
        minigameConfigs: [minigameConfig],
      }) as never,
    );
    const config = (await getEventShopContentForMetadata({} as Env, metadata))?.minigameConfig;
    if (config?.cardGame?.status !== "available") throw new Error("available");
    expect(config.cardGame.config.missions).toBeNull();
  });

  it("reports a card game minigame BAQL has no detail for as unavailable", async () => {
    mockedRunQuery.mockResolvedValue(
      queryResult({
        stages: [],
        shopResources: [],
        bonuses: [],
        missions: [],
        minigameConfigs: [{ ...minigameConfig, cardGame: null }],
      }) as never,
    );
    const config = (await getEventShopContentForMetadata({} as Env, metadata))?.minigameConfig;
    expect(config?.cardGame).toEqual({ status: "unavailable" });
  });
});
