import type { EventScheduleRow } from "@dtrippers/mollulog-sdk";
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { print } from "graphql";
import { RunTypeEnum } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { fetchLazySourceCached, fetchRouteCached, fetchSourceCached } from "~/lib/cache";
import { readPageRecruitments } from "~/models/recruitment-pages.server";
import { getAllTimelineContentsMeta, getEventScheduleRows } from "~/models/timeline-content.server";
import { getTimelineContent, getTimelineContents } from "~/models/timeline-dates.server";
import {
  getEventContentSchedule,
  getEventMetadata,
  getEventMinigameType,
  getEventShopContent,
  getEventShopContentForMetadata,
  getShopAvailableEvents,
} from "../../../app/models/event-content";
import { getEventList } from "../../../app/views/events";
import { fakeReadPageRecruitments } from "../../helpers/recruitment-pages";
import { cardGameBaqlSource } from "../domain/fixtures/card-game-baql-response";
import {
  eventLocationBaqlSource,
  eventLocationMissionsSource,
  eventLocationStageTotalRewardsSource,
} from "../domain/fixtures/event-location-862";
import { janken860Fixture } from "../domain/fixtures/janken-860";

jest.mock("~/models/timeline-content.server", () => ({
  getAllTimelineContentsMeta: jest.fn(),
  getEventScheduleRows: jest.fn(),
}));

// The rows these tests pass carry the dates the rule would give them.
jest.mock("~/models/timeline-dates.server", () => ({
  applyTimelineDateRule: jest.fn(async (_env: unknown, contents: unknown[]) => contents),
  getTimelineContent: jest.fn(),
  getTimelineContents: jest.fn(),
}));

jest.mock("~/lib/cache", () => ({
  cacheKey: (category: string, domain: string, version: number, query: string) =>
    `${category}::${domain}::v${version}::${query}`,
  cacheQuery: (params: Record<string, string | number | boolean | null | undefined>) =>
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== null)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${String(value)}`)
      .join("::") || "all",
  fetchLazySourceCached: jest.fn((_env: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
  fetchSourceCached: jest.fn((_env: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
  fetchRouteCached: jest.fn((_env: unknown, _ctx: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
}));

jest.mock("~/lib/baql", () => ({
  runQuery: jest.fn(),
}));

// The pages module imports this one, so its actual functions are read when called, not while the mock is made.
jest.mock("~/models/recruitment-pages.server", () => ({
  pageRecruitmentList: (...args: Parameters<typeof import("~/models/recruitment-pages.server").pageRecruitmentList>) =>
    jest
      .requireActual<typeof import("~/models/recruitment-pages.server")>("~/models/recruitment-pages.server")
      .pageRecruitmentList(...args),
  readPageRecruitments: jest.fn((...args: Parameters<ReturnType<typeof fakeReadPageRecruitments>>) =>
    fakeReadPageRecruitments()(...args),
  ),
}));

const mockedGetTimelineContent = getTimelineContent as jest.MockedFunction<typeof getTimelineContent>;
const mockedGetTimelineContents = getTimelineContents as jest.MockedFunction<typeof getTimelineContents>;
const mockedGetAllTimelineContentsMeta = getAllTimelineContentsMeta as jest.MockedFunction<
  typeof getAllTimelineContentsMeta
>;
const mockedGetEventScheduleRows = getEventScheduleRows as jest.MockedFunction<typeof getEventScheduleRows>;
const mockedRunQuery = runQuery as jest.MockedFunction<typeof runQuery>;
const mockedFetchLazySourceCached = fetchLazySourceCached as jest.MockedFunction<typeof fetchLazySourceCached>;
const mockedFetchSourceCached = fetchSourceCached as jest.MockedFunction<typeof fetchSourceCached>;
const mockedFetchRouteCached = fetchRouteCached as jest.MockedFunction<typeof fetchRouteCached>;

const env = {} as Env;

type EventMetadata = NonNullable<Awaited<ReturnType<typeof getEventMetadata>>>;

function createEventMetadata(overrides: Partial<EventMetadata> = {}): EventMetadata {
  return {
    uid: "event-timeline",
    name: "이벤트",
    contentType: "event",
    runType: "first",
    since: "2026-01-01T00:00:00.000Z",
    until: null,
    contentUid: "event-content",
    shopContentUid: "shop-content",
    recruitmentGroupUid: null,
    isSpoiler: false,
    shopAvailable: true,
    ...overrides,
  };
}

function queryResult(data: unknown, error?: unknown) {
  return {
    data,
    error,
    extensions: undefined,
    operation: {} as never,
    stale: false,
    hasNext: false,
  };
}

function createTimelineContent(overrides: Partial<NonNullable<Awaited<ReturnType<typeof getTimelineContent>>>> = {}) {
  return {
    uid: "main-story-timeline",
    name: "메인 스토리",
    startAt: new Date("2026-04-24T02:00:00.000Z"),
    endAt: new Date("2026-05-08T02:00:00.000Z"),
    endless: false,
    imageUrl: null,
    videos: [],
    contentType: "main_story",
    runType: "permanent",
    occurrence: null,
    contentUid: "main-story-part",
    shopContentUid: "linked-event",
    recruitmentGroupUid: null,
    confirmed: true,
    isSpoiler: false,
    tags: ["shop"],
    earnablePyroxene: null,
    featuredUntil: null,
    ...overrides,
  } as NonNullable<Awaited<ReturnType<typeof getTimelineContent>>>;
}

function createCardFlipSource(
  cardFlip: unknown,
  paymentResource: unknown = {
    type: "item",
    uid: "legacy-cost",
    name: "기존 비용",
  },
) {
  return queryResult({
    eventContent: {
      stages: [],
      shopResources: [],
      bonuses: [],
      minigameConfigs: [
        {
          minigameType: "card_flip",
          payment: { quantity: 5, resource: paymentResource },
          payments: [],
          rewardGroups: [],
          treasureHunt: null,
          cardFlip,
        },
      ],
    },
  }) as never;
}

async function loadCardFlipContent(cardFlip: unknown, paymentResource?: unknown) {
  mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
  mockedRunQuery.mockResolvedValue(createCardFlipSource(cardFlip, paymentResource));
  return getEventShopContent(env, "main-story-timeline");
}

function createJankenSource(janken: unknown) {
  return queryResult({
    eventContent: {
      stages: [],
      shopResources: [],
      bonuses: [],
      minigameConfigs: [
        {
          minigameType: "janken",
          payment: { quantity: 5, resource: { type: "item", uid: "legacy-cost", name: "기존 비용" } },
          payments: [],
          rewardGroups: [],
          treasureHunt: null,
          cardFlip: null,
          janken,
        },
      ],
    },
  }) as never;
}

function createJanken860SourceFixture() {
  const resource = (uid: string, type: string) => ({ type, uid, name: uid });
  return {
    challengeMultipleUnlockScore: janken860Fixture.challengeMultipleUnlockScore,
    multipleMax: janken860Fixture.multipleMax,
    stages: janken860Fixture.stages.map((stage) => ({
      uid: stage.uid,
      stageType: stage.stageType,
      stageNumber: stage.stageNumber,
      previousStageUid: stage.previousStageUid,
      entryCost: {
        quantity: stage.entryCost.quantity,
        resource: resource(stage.entryCost.resourceUid, stage.entryCost.resourceType),
      },
      rewards: stage.rewards.map((reward) => ({
        amount: reward.quantity,
        probability: reward.probability,
        tag: reward.tag,
        resource: resource(reward.resourceUid, reward.resourceType),
      })),
    })),
    scoreRewards: janken860Fixture.scoreRewards.map((reward) => ({
      tier: reward.tier,
      score: reward.score,
      rewards: reward.rewards.map((item) => ({
        quantity: item.quantity,
        resource: resource(item.resourceUid, item.resourceType),
      })),
    })),
    equipmentUpgrade: {
      maxTier: janken860Fixture.equipmentUpgrade.maxTier,
      costResource: resource(
        janken860Fixture.equipmentUpgrade.costResource?.resourceUid ?? "",
        janken860Fixture.equipmentUpgrade.costResource?.resourceType ?? "item",
      ),
      tierCosts: janken860Fixture.equipmentUpgrade.tierCosts,
    },
    equipments: janken860Fixture.equipments,
  };
}

async function loadJankenContent(janken: unknown) {
  mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
  mockedRunQuery.mockResolvedValue(createJankenSource(janken));
  return getEventShopContent(env, "main-story-timeline");
}

function createBoxGachaSource(boxGacha: unknown) {
  const ticket = { type: "item", uid: "85420", name: "파르페 교환권" };
  return queryResult({
    eventContent: {
      stages: [],
      shopResources: [
        {
          uid: "offer",
          resourceAmount: 1,
          shopAmount: 1,
          resource: { type: "item", uid: "10", name: "초급 활동 보고서", rarity: 1 },
          paymentResource: ticket,
          purchaseTiers: [],
        },
      ],
      bonuses: [],
      minigameConfigs: [
        {
          minigameType: "box_gacha",
          payment: { quantity: 1800, resource: ticket },
          payments: [{ quantity: 1800, resource: ticket }],
          rewardGroups: [],
          boxGacha,
        },
      ],
    },
  }) as never;
}

function createBoxGachaFixture() {
  const ticket = { type: "item", uid: "85420", name: "파르페 교환권" };
  return {
    loopRound: 2,
    rounds: [
      {
        round: 1,
        drawCost: { quantity: 6, resource: ticket },
        drawCount: 300,
        items: [
          {
            groupId: 1,
            displayOrder: 1,
            count: 1,
            isPrize: true,
            rewards: [{ quantity: 150, resource: { type: "currency", uid: "3", name: "청휘석", rarity: 1 } }],
          },
          {
            groupId: 2,
            displayOrder: 2,
            count: 299,
            isPrize: false,
            rewards: [{ quantity: 3, resource: { type: "item", uid: "10", name: "초급 활동 보고서", rarity: 1 } }],
          },
        ],
      },
      {
        round: 2,
        drawCost: { quantity: 6, resource: ticket },
        drawCount: 300,
        items: [
          {
            groupId: 1,
            displayOrder: 1,
            count: 300,
            isPrize: false,
            rewards: [{ quantity: 2, resource: { type: "item", uid: "10", name: "초급 활동 보고서", rarity: 1 } }],
          },
        ],
      },
    ],
  };
}

async function loadBoxGachaContent(boxGacha: unknown) {
  mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
  mockedRunQuery.mockResolvedValue(createBoxGachaSource(boxGacha));
  return getEventShopContent(env, "main-story-timeline");
}

function createRoadPuzzleSource(roadPuzzle: unknown) {
  return queryResult({
    eventContent: {
      stages: [],
      shopResources: [],
      bonuses: [],
      minigameConfigs: [
        {
          minigameType: "road_puzzle",
          payment: { quantity: 150, resource: { type: "item", uid: "85410", name: "하이랜더 기념 스티커" } },
          payments: [{ quantity: 150, resource: { type: "item", uid: "85410", name: "하이랜더 기념 스티커" } }],
          rewardGroups: [],
          roadPuzzle,
        },
      ],
    },
  }) as never;
}

function createRoadPuzzleFixture(overrides: Record<string, unknown> = {}) {
  return {
    instantClearRound: 7,
    maps: [
      {
        uid: "map-1",
        name: "RoadPuzzle_1",
        deck: { straight: 7, longCurve: 12, shortCurve: 11 },
        tiles: [
          { x: 0, y: 0, z: 0, type: 1, rotation: 0 },
          { x: 1, y: -1, z: 0, type: 3, rotation: 1 },
          { x: 2, y: -2, z: 0, type: 2, rotation: 2 },
        ],
        fixedRails: [
          { x: 0, y: 0, z: 0, entranceIndex: 0, exitIndex: 1, rotation: 0 },
          { x: 1, y: -1, z: 0, entranceIndex: 0, exitIndex: 3, rotation: 1 },
          { x: 2, y: -2, z: 0, entranceIndex: 0, exitIndex: 1, rotation: 2 },
        ],
      },
    ],
    railSetReward: [{ quantity: 7_500, resource: { type: "currency", uid: "1", name: "크레딧" } }],
    rounds: [
      {
        round: 1,
        isLoop: false,
        mapUids: ["map-1"],
        rewards: [{ quantity: 40, resource: { type: "item", uid: "wrench", name: "파이프 렌치", rarity: 1 } }],
        additionalRewards: [{ quantity: 2, resource: { type: "item", uid: "eleph", name: "엘레프", rarity: 1 } }],
      },
    ],
    ...overrides,
  };
}

function createCardFlipFixture(overrides: Record<string, unknown> = {}) {
  return {
    slotCount: 4,
    flipCosts: [200, 210, 220, 230].map((quantity, index) => ({
      flip: index + 1,
      payments: [{ quantity, resource: { type: "item", uid: "photo-card", name: "포토 카드" } }],
    })),
    drawRules: {
      model: "low_rarity_count_v1",
      initialGroup: 1,
      maxDrawCount: 4,
      advanceOnRarities: [1, 2],
      resetOnShuffle: true,
      withReplacement: true,
    },
    cards: [
      {
        uid: "card-1",
        cardGroupUid: null,
        name: null,
        rarity: 1,
        slots: [1, 2, 3, 4].map((slot) => ({ slot, weight: 1 })),
        rewards: [{ quantity: 4, resource: { type: "item", uid: "gift", name: "선물용 특산 계화과" } }],
      },
    ],
    ...overrides,
  };
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("getEventList", () => {
  it("builds GL event catalog rows and omits events without timeline detail pages", async () => {
    mockedRunQuery.mockResolvedValue({
      data: {
        eventContents: [
          {
            uid: "10",
            name: "열 번째 이벤트",
            schedules: [
              {
                region: "jp",
                runType: "first",
                startAt: "2024-01-01T02:00:00.000Z",
                endAt: "2024-01-15T01:59:59.000Z",
              },
              {
                region: "gl",
                runType: "first",
                startAt: "2025-01-01T02:00:00.000Z",
                endAt: "2025-01-15T01:59:59.000Z",
              },
              {
                region: "gl",
                runType: "rerun",
                startAt: "2026-06-10T02:00:00.000Z",
                endAt: "2026-06-20T01:59:59.000Z",
              },
              {
                region: "gl",
                runType: "permanent",
                startAt: "2026-07-01T02:00:00.000Z",
                endAt: null,
              },
            ],
          },
          {
            uid: "2",
            name: "두 번째 이벤트",
            schedules: [
              {
                region: "gl",
                runType: "first",
                startAt: "2024-01-01T02:00:00.000Z",
                endAt: "2024-01-15T01:59:59.000Z",
              },
            ],
          },
        ],
      },
      error: undefined,
      extensions: undefined,
      operation: {} as never,
      stale: false,
      hasNext: false,
    });
    mockedGetAllTimelineContentsMeta.mockResolvedValue([
      createTimelineContent({
        uid: "event-10-first",
        name: "열 번째 이벤트",
        startAt: "2025-01-01T02:00:00.000Z",
        endAt: "2025-01-15T01:59:59.000Z",
        contentType: "event",
        runType: "first",
        contentUid: "10",
        imageUrl: "https://assets.example/events/10-first.webp",
      }),
      createTimelineContent({
        uid: "event-10-rerun",
        name: "열 번째 이벤트 복각",
        startAt: "2026-06-10T02:00:00.000Z",
        endAt: "2026-06-20T01:59:59.000Z",
        contentType: "event",
        runType: "rerun",
        contentUid: "10",
        imageUrl: "https://assets.example/events/10-rerun.webp",
      }),
      createTimelineContent({
        uid: "mini-event-10",
        name: "열 번째 이벤트 미니",
        startAt: "2026-08-01T02:00:00.000Z",
        endAt: "2026-08-10T01:59:59.000Z",
        contentType: "mini_event",
        runType: "first",
        contentUid: "10",
        imageUrl: "https://assets.example/events/10-mini.webp",
      }),
    ]);

    await expect(getEventList(env, "2026-06-13T00:00:00.000Z")).resolves.toEqual([
      {
        uid: "10",
        name: "열 번째 이벤트",
        imageUrl: "https://assets.baql.net/images/events/logo/10_kr.webp",
        fallbackImageUrl: "https://assets.baql.net/images/events/logo/10_jp.webp",
        timelineImageUrl: "https://assets.example/events/10-rerun.webp",
        timelineImageBlurhash: null,
        latestTimelineUid: "event-10-rerun",
        schedules: {
          first: {
            runType: "first",
            since: "2025-01-01T02:00:00.000Z",
            until: "2025-01-15T01:59:59.000Z",
            status: "past",
          },
          rerun: {
            runType: "rerun",
            since: "2026-06-10T02:00:00.000Z",
            until: "2026-06-20T01:59:59.000Z",
            status: "current",
          },
          permanent: {
            runType: "permanent",
            since: "2026-07-01T02:00:00.000Z",
            until: null,
            status: "upcoming",
          },
        },
      },
    ]);
    expect(mockedFetchRouteCached).toHaveBeenCalledWith(
      env,
      undefined,
      "route::events::v7::list",
      expect.any(Function),
      false,
    );
    expect(mockedFetchSourceCached).toHaveBeenCalledWith(
      env,
      "source::event-content::v2::list",
      expect.any(Function),
      false,
    );
  });

  it("lists a forecast run from its timeline row next to BAQL's confirmed runs, BAQL winning over a row", async () => {
    mockedRunQuery.mockResolvedValue(
      queryResult({
        eventContents: [
          {
            uid: "850",
            name: "BAQL 이벤트",
            schedules: [
              {
                region: "gl",
                runType: "first",
                startAt: "2026-02-10T02:00:00.000Z",
                endAt: "2026-03-03T02:00:00.000Z",
              },
              {
                region: "jp",
                runType: "rerun",
                startAt: "2025-10-01T02:00:00.000Z",
                endAt: "2025-10-15T02:00:00.000Z",
              },
            ],
          },
        ],
      }) as never,
    );
    mockedGetAllTimelineContentsMeta.mockResolvedValue([
      createTimelineContent({
        uid: "art-for-someone",
        name: "누군가를 위한 예술",
        startAt: "2026-02-03T02:00:00.000Z",
        endAt: "2026-02-24T02:00:00.000Z",
        contentType: "event",
        runType: "first",
        contentUid: "850",
        shopContentUid: null,
      }),
      createTimelineContent({
        uid: "art-for-someone-rerun",
        name: "누군가를 위한 예술 복각",
        startAt: "2027-02-23T02:00:00.000Z",
        endAt: "2027-03-09T02:00:00.000Z",
        contentType: "event",
        runType: "rerun",
        contentUid: "850",
        shopContentUid: null,
      }),
      createTimelineContent({
        uid: "art-for-someone-permanent",
        name: "누군가를 위한 예술 상설",
        startAt: "2027-04-06T02:00:00.000Z",
        endAt: "2027-04-13T02:00:00.000Z",
        endless: true,
        contentType: "event",
        runType: "permanent",
        contentUid: "850",
        shopContentUid: null,
      }),
    ]);

    await expect(getEventList(env, "2026-11-30T00:00:00.000Z")).resolves.toEqual([
      expect.objectContaining({
        uid: "850",
        latestTimelineUid: "art-for-someone-permanent",
        schedules: {
          first: {
            runType: "first",
            since: "2026-02-10T02:00:00.000Z",
            until: "2026-03-03T02:00:00.000Z",
            status: "past",
          },
          rerun: {
            runType: "rerun",
            since: "2027-02-23T02:00:00.000Z",
            until: "2027-03-09T02:00:00.000Z",
            status: "upcoming",
          },
          permanent: {
            runType: "permanent",
            since: "2027-04-06T02:00:00.000Z",
            until: null,
            status: "upcoming",
          },
        },
      }),
    ]);
  });

  it("fails the event list when the timeline rows cannot be read", async () => {
    mockedRunQuery.mockResolvedValue(queryResult({ eventContents: [] }) as never);
    mockedGetAllTimelineContentsMeta.mockRejectedValue(new Error("database unavailable"));

    await expect(getEventList(env, "2026-11-30T00:00:00.000Z")).rejects.toThrow("database unavailable");
  });

  it("refreshes the full event list cache and recalculates schedule status per request", async () => {
    const cachedEvents = [
      {
        uid: "20",
        name: "스무 번째 이벤트",
        timelineImageUrl: null,
        timelineImageBlurhash: null,
        latestTimelineUid: "event-20",
        schedules: {
          first: {
            runType: "first",
            since: "2026-06-10T02:00:00.000Z",
            until: "2026-06-20T01:59:59.000Z",
          },
        },
      },
      {
        uid: "21",
        name: "스물한 번째 이벤트",
        timelineImageUrl: null,
        timelineImageBlurhash: null,
        latestTimelineUid: "event-21",
        schedules: {
          first: {
            runType: "first",
            since: "2026-06-20T02:00:00.000Z",
            until: "2026-06-30T01:59:59.000Z",
          },
        },
      },
    ];
    mockedFetchRouteCached.mockImplementationOnce(async () => cachedEvents as never);

    await expect(getEventList(env, "2026-06-13T00:00:00.000Z", true)).resolves.toEqual([
      {
        uid: "20",
        name: "스무 번째 이벤트",
        imageUrl: "https://assets.baql.net/images/events/logo/20_kr.webp",
        fallbackImageUrl: "https://assets.baql.net/images/events/logo/20_jp.webp",
        timelineImageUrl: null,
        timelineImageBlurhash: null,
        latestTimelineUid: "event-20",
        schedules: {
          first: {
            runType: "first",
            since: "2026-06-10T02:00:00.000Z",
            until: "2026-06-20T01:59:59.000Z",
            status: "current",
          },
        },
      },
      {
        // BAQL publishes the Korean logo only after a Korean run starts, so an event whose runs are all upcoming
        // requests the Japanese logo alone.
        uid: "21",
        name: "스물한 번째 이벤트",
        imageUrl: "https://assets.baql.net/images/events/logo/21_jp.webp",
        fallbackImageUrl: null,
        timelineImageUrl: null,
        timelineImageBlurhash: null,
        latestTimelineUid: "event-21",
        schedules: {
          first: {
            runType: "first",
            since: "2026-06-20T02:00:00.000Z",
            until: "2026-06-30T01:59:59.000Z",
            status: "upcoming",
          },
        },
      },
    ]);
    expect(mockedFetchRouteCached).toHaveBeenCalledWith(
      env,
      undefined,
      "route::events::v7::list",
      expect.any(Function),
      true,
    );
    expect(mockedRunQuery).not.toHaveBeenCalled();
  });
});

describe("getShopAvailableEvents", () => {
  it("keeps the timeline date for shared-shop events in the selector", async () => {
    mockedGetTimelineContents.mockResolvedValue([
      createTimelineContent({
        uid: "steel-continent-malkuth",
        name: "강철대륙 공략전 ~말쿠트전~",
        startAt: "2026-06-09T02:00:00.000Z",
        endAt: "2026-06-23T01:59:59.000Z",
        contentType: "raid",
        runType: "first",
        contentUid: "gl_allied_21",
        shopContentUid: "854",
      }),
    ]);
    mockedRunQuery.mockResolvedValue({
      data: {
        eventContent: {
          schedules: [
            {
              region: "gl",
              runType: "first",
              startAt: "2026-05-26T02:00:00.000Z",
              endAt: "2026-07-08T02:00:00.000Z",
            },
          ],
        },
      },
      error: undefined,
      extensions: undefined,
      operation: {} as never,
      stale: false,
      hasNext: false,
    });

    await expect(getShopAvailableEvents(env)).resolves.toEqual([
      {
        uid: "steel-continent-malkuth",
        name: "강철대륙 공략전 ~말쿠트전~",
        since: "2026-06-09T02:00:00.000Z",
        until: "2026-06-23T01:59:59.000Z",
        isSpoiler: false,
      },
    ]);
    expect(mockedRunQuery).not.toHaveBeenCalled();
  });

  it("includes only event-specific pickup names for shop event search", async () => {
    mockedGetTimelineContents.mockResolvedValue([
      createTimelineContent({
        uid: "shop-event",
        name: "이벤트 상점",
        contentType: "event",
        runType: "first",
        contentUid: "event-content",
        shopContentUid: "shop-content",
        recruitmentGroupUid: "banner-1",
        recruitmentGroupStudentUids: ["pickup-student"],
      }),
    ]);
    mockedRunQuery.mockResolvedValue(
      queryResult({
        recruitmentGroups: [
          {
            uid: "banner-1",
            recruitmentBanners: [
              {
                uid: "gl_1",
                recruitmentType: "limited",
                startAt: "2026-06-09T02:00:00.000Z",
                endAt: "2026-06-23T02:00:00.000Z",
                featuredStudentNames: [],
                students: [
                  { studentUid: "pickup-student", rerun: false, student: { uid: "pickup-student", name: "키사키" } },
                  { studentUid: "other-student", rerun: false, student: { uid: "other-student", name: "다른 학생" } },
                ],
              },
            ],
          },
        ],
      }) as never,
    );

    await expect(getShopAvailableEvents(env)).resolves.toMatchObject([
      {
        uid: "shop-event",
        recruitments: [{ pickup: true, student: { uid: "pickup-student", name: "키사키" } }],
      },
    ]);
  });

  it("lists the featured students of a forecast period on a shop event without a BAQL group", async () => {
    mockedGetTimelineContents.mockResolvedValue([
      createTimelineContent({
        uid: "art-on-strings",
        name: "예정 이벤트",
        contentType: "event",
        runType: "first",
        contentUid: "870",
        recruitmentGroupUid: null,
      }),
    ]);
    mockedRunQuery.mockResolvedValue(queryResult({ recruitmentGroups: [] }) as never);
    jest.mocked(readPageRecruitments).mockImplementationOnce(
      fakeReadPageRecruitments({
        periods: {
          "art-on-strings": [
            {
              kind: "forecast",
              rowId: 40,
              period: { startAt: "2027-03-09T02:00:00.000Z", endAt: null },
              recruitments: [
                {
                  recruitmentType: "limited",
                  pickup: true,
                  rerun: false,
                  since: "2027-03-09T02:00:00.000Z",
                  until: null,
                  studentName: "마코토(수영복)",
                  student: { uid: "10146", name: "마코토(수영복)" },
                } as never,
                {
                  recruitmentType: "limited",
                  pickup: false,
                  rerun: true,
                  since: "2027-03-09T02:00:00.000Z",
                  until: null,
                  studentName: "목록 학생",
                  student: { uid: "10155", name: "목록 학생" },
                } as never,
              ],
            },
          ],
        },
      }),
    );

    await expect(getShopAvailableEvents(env)).resolves.toMatchObject([
      { uid: "art-on-strings", recruitments: [{ pickup: true, student: { uid: "10146", name: "마코토(수영복)" } }] },
    ]);
  });
});

describe("event rows that name their event only by shop_content_uid", () => {
  it("reads the shop of the shop event for a row without content_uid", async () => {
    mockedGetTimelineContent.mockResolvedValue(
      createTimelineContent({
        uid: "steel-continent-malkuth",
        contentType: "event",
        runType: "first",
        contentUid: null,
        shopContentUid: "854",
      }),
    );
    mockedRunQuery.mockResolvedValue(
      queryResult({ eventContent: { stages: [], shopResources: [], bonuses: [], minigameConfigs: [] } }) as never,
    );

    const metadata = await getEventMetadata(env, "steel-continent-malkuth");
    expect(metadata).toMatchObject({
      uid: "steel-continent-malkuth",
      contentUid: null,
      shopContentUid: "854",
      shopAvailable: true,
    });
    await getEventShopContentForMetadata(env, metadata as EventMetadata);

    expect(mockedRunQuery).toHaveBeenCalledWith(expect.anything(), {
      eventUid: "854",
      runType: RunTypeEnum.First,
      translated: false,
      languages: [],
    });
  });
});

describe("getEventMetadata", () => {
  it("marks content with shopContentUid as shop-available regardless of run type", async () => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());

    await expect(getEventMetadata(env, "main-story-timeline")).resolves.toMatchObject({
      contentType: "main_story",
      contentUid: "main-story-part",
      shopContentUid: "linked-event",
      shopAvailable: true,
      runType: "permanent",
    });
  });

  it("keeps the previous event-only shop availability fallback", async () => {
    mockedGetTimelineContent.mockResolvedValue(
      createTimelineContent({
        contentType: "event",
        runType: "permanent",
        contentUid: "event-content",
        shopContentUid: null,
      }),
    );

    await expect(getEventMetadata(env, "event-timeline")).resolves.toMatchObject({
      shopAvailable: false,
    });
  });
});

describe("getEventShopContent", () => {
  it("converts the event 860 payload into an available janken config", async () => {
    const shopContent = await loadJankenContent(createJanken860SourceFixture());
    const janken = shopContent?.minigameConfig?.janken;

    expect(janken?.status).toBe("available");
    if (janken?.status !== "available") throw new Error("Expected event 860 janken config to be available");
    expect(janken.stages.map(({ uid }) => uid)).toEqual([
      "100860101",
      "100860102",
      "100860103",
      "100860104",
      "100860105",
      "100860201",
      "100860202",
      "100860203",
      "100860204",
      "100860301",
    ]);
    expect(janken.stages.map(({ stageType }) => stageType)).toEqual([
      "story",
      "story",
      "story",
      "story",
      "story",
      "normal",
      "normal",
      "normal",
      "normal",
      "challenge",
    ]);
    expect(janken.stages.map(({ entryCost }) => entryCost.quantity)).toEqual([
      100, 100, 100, 100, 100, 325, 350, 375, 400, 400,
    ]);
    expect(janken.stages.map(({ previousStageUid }) => previousStageUid)).toEqual([
      null,
      "100860101",
      "100860102",
      "100860103",
      "100860104",
      "100860105",
      "100860201",
      "100860202",
      "100860203",
      "100860204",
    ]);
    expect(janken.scoreRewards.map(({ tier, score }) => [tier, score])).toEqual([
      [5, 500_000],
      [10, 1_000_000],
      [15, 1_750_000],
      [20, 2_500_000],
      [25, 3_250_000],
      [30, 4_000_000],
      [31, 4_150_000],
      [50, 7_000_000],
    ]);
    expect(janken.equipmentUpgrade).toMatchObject({
      maxTier: 5,
      costResource: { resourceUid: "80864" },
      tierCosts: [
        { tier: 2, quantity: 100 },
        { tier: 3, quantity: 150 },
        { tier: 4, quantity: 200 },
        { tier: 5, quantity: 250 },
      ],
    });
    expect(janken.multipleMax).toBe(99);
    expect(janken.challengeMultipleUnlockScore).toBe(2_000_000);
  });

  it("converts box gacha rounds, draw costs, and prize groups", async () => {
    const shopContent = await loadBoxGachaContent(createBoxGachaFixture());
    const boxGacha = shopContent?.minigameConfig?.boxGacha;

    expect(boxGacha?.status).toBe("available");
    if (boxGacha?.status !== "available") throw new Error("Expected the box gacha config to be available");
    expect(boxGacha.loopRound).toBe(2);
    expect(boxGacha.rounds[0]).toMatchObject({
      round: 1,
      drawCost: { resourceUid: "85420", quantity: 6 },
      drawCount: 300,
      items: [
        { groupId: 1, count: 1, isPrize: true, rewards: [{ resourceUid: "3", quantity: 150, rarity: 1 }] },
        { groupId: 2, count: 299, isPrize: false, rewards: [{ resourceUid: "10", quantity: 3 }] },
      ],
    });
  });

  it("marks box gacha details that BAQL has not filled yet unavailable and rechecks them soon", async () => {
    const shopContent = await loadBoxGachaContent(null);

    expect(shopContent?.minigameConfig?.boxGacha).toEqual({ status: "unavailable" });
    const ttl = mockedFetchLazySourceCached.mock.calls.at(-1)?.[3] as (data: unknown) => number;
    expect(ttl(shopContent)).toBe(10 * 60);
    const filled = await loadBoxGachaContent(createBoxGachaFixture());
    expect(ttl(filled)).toBe(7 * 24 * 60 * 60);
  });

  it.each([
    ["a draw count that differs from the item counts", { drawCount: 299 }],
    ["a draw cost without a resource", { drawCost: { quantity: 6, resource: null } }],
    ["an empty item list", { items: [], drawCount: 0 }],
  ])("marks box gacha details with %s invalid", async (_label, override) => {
    const fixture = createBoxGachaFixture();
    fixture.rounds[0] = { ...fixture.rounds[0], ...override } as (typeof fixture.rounds)[number];
    const shopContent = await loadBoxGachaContent(fixture);

    expect(shopContent?.minigameConfig?.boxGacha).toEqual({ status: "invalid" });
  });

  it("marks box gacha details whose loop round is not configured invalid", async () => {
    const shopContent = await loadBoxGachaContent({ ...createBoxGachaFixture(), loopRound: 9 });

    expect(shopContent?.minigameConfig?.boxGacha).toEqual({ status: "invalid" });
  });

  it("marks a missing janken payload unavailable", async () => {
    const shopContent = await loadJankenContent(null);

    expect(shopContent?.minigameConfig?.janken).toEqual({ status: "unavailable" });
  });

  it("marks a malformed janken payload invalid", async () => {
    const shopContent = await loadJankenContent({ ...createJanken860SourceFixture(), stages: null });

    expect(shopContent?.minigameConfig?.janken).toEqual({ status: "invalid" });
  });

  it.each([
    [[{ uid: "student-1", name: " 학생 " }], [{ uid: "student-1", name: "학생" }]],
    [[], []],
  ])("preserves furniture interaction students from BAQL: %j", async (interactionStudents, expectedStudents) => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue(
      queryResult({
        eventContent: {
          stages: [],
          shopResources: [
            {
              uid: "furniture-offer",
              resourceAmount: 1,
              shopAmount: 1,
              resource: { type: "furniture", uid: "furniture-1", name: "가구", rarity: 4, interactionStudents },
              paymentResource: { type: "currency", uid: "4", name: "청휘석" },
              purchaseTiers: [],
            },
          ],
          bonuses: [],
          minigameConfigs: [],
        },
      }) as never,
    );

    await expect(getEventShopContent(env, "main-story-timeline")).resolves.toMatchObject({
      shopResources: [{ resource: { interactionStudents: expectedStudents } }],
    });
    expect(print(mockedRunQuery.mock.calls[0][0])).toContain("interactionStudents");
  });

  it("rejects furniture shop data that is missing interaction students", async () => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue(
      queryResult({
        eventContent: {
          stages: [],
          shopResources: [
            {
              uid: "furniture-offer",
              resourceAmount: 1,
              shopAmount: 1,
              resource: { type: "furniture", uid: "furniture-1", name: "가구", rarity: 4 },
              paymentResource: { type: "currency", uid: "4", name: "청휘석" },
              purchaseTiers: [],
            },
          ],
          bonuses: [],
          minigameConfigs: [],
        },
      }) as never,
    );

    await expect(getEventShopContent(env, "main-story-timeline")).rejects.toThrow(
      "BAQL shop furniture response is missing interaction students",
    );
  });

  it.each([
    ["an invalid loop round", { loopRound: 0, rounds: [] }, "Treasure hunt loop round is invalid."],
    ["a missing loop round number", { loopRound: undefined, rounds: [] }, "Treasure hunt loop round is invalid."],
    ["an empty round list", { loopRound: 1, rounds: [] }, "Treasure hunt round configuration is incomplete."],
    [
      "a missing loop round entry",
      { loopRound: 3, rounds: [{ round: 1 }, { round: 2 }] },
      "Treasure hunt round configuration is incomplete.",
    ],
    [
      "a missing intermediate round",
      { loopRound: 3, rounds: [{ round: 1 }, { round: 1 }, { round: 3 }] },
      "Treasure hunt round 2 is missing its configuration.",
    ],
  ])("rejects treasure hunt data with %s", async (_description, treasureHunt, message) => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue({
      data: {
        eventContent: {
          stages: [],
          shopResources: [],
          bonuses: [],
          minigameConfigs: [
            {
              minigameType: "treasure_hunt",
              payment: { quantity: 1, resource: { type: "currency", uid: "payment", name: "칸 비용" } },
              payments: [],
              rewardGroups: [],
              treasureHunt,
            },
          ],
        },
      },
      error: undefined,
      extensions: undefined,
      operation: {} as never,
      stale: false,
      hasNext: false,
    } as never);

    await expect(getEventShopContent(env, "main-story-timeline")).rejects.toThrow(message);
  });

  it("uses shopContentUid for the BAQL eventContent lookup when present", async () => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue({
      data: {
        eventContent: {
          stages: [],
          shopResources: [],
          bonuses: [],
          minigameConfigs: [],
        },
      },
      error: undefined,
      extensions: undefined,
      operation: {} as never,
      stale: false,
      hasNext: false,
    });

    await getEventShopContent(env, "main-story-timeline");

    expect(mockedFetchLazySourceCached).toHaveBeenCalledWith(
      env,
      "source::event-shop::v11::contentUid=linked-event::runType=permanent",
      expect.any(Function),
      expect.any(Function),
      false,
      { rejectOnForcedRefresh: false },
    );
    expect(mockedRunQuery).toHaveBeenCalledWith(expect.any(Object), {
      eventUid: "linked-event",
      runType: "permanent",
      translated: false,
      languages: [],
    });
  });

  it("passes force refresh through to the event shop source cache", async () => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue({
      data: {
        eventContent: {
          stages: [],
          shopResources: [],
          bonuses: [],
          minigameConfigs: [],
        },
      },
      error: undefined,
      extensions: undefined,
      operation: {} as never,
      stale: false,
      hasNext: false,
    });

    await getEventShopContent(env, "main-story-timeline", true);

    expect(mockedFetchLazySourceCached).toHaveBeenCalledWith(
      env,
      "source::event-shop::v11::contentUid=linked-event::runType=permanent",
      expect.any(Function),
      expect.any(Function),
      true,
      { rejectOnForcedRefresh: false },
    );

    // The hourly English refresh has its own snapshot and must see a failed read.
    await getEventShopContent(env, "main-story-timeline", true, undefined, "en");
    expect(mockedFetchLazySourceCached).toHaveBeenLastCalledWith(
      env,
      "source::event-shop::v11::contentUid=linked-event::language=en::runType=permanent",
      expect.any(Function),
      expect.any(Function),
      true,
      { rejectOnForcedRefresh: true },
    );
  });

  it("propagates shop lookup errors instead of caching an empty result", async () => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    const failure = new Error("shop query failed");
    mockedRunQuery.mockResolvedValue(queryResult(undefined, failure) as never);

    await expect(getEventShopContent(env, "main-story-timeline")).rejects.toThrow("shop query failed");
    expect(mockedFetchLazySourceCached).toHaveBeenCalledWith(
      env,
      "source::event-shop::v11::contentUid=linked-event::runType=permanent",
      expect.any(Function),
      expect.any(Function),
      false,
      { rejectOnForcedRefresh: false },
    );
  });

  it("maps shop purchase tiers from BAQL", async () => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue({
      data: {
        eventContent: {
          stages: [],
          shopResources: [
            {
              uid: "8540000",
              resourceAmount: 1,
              shopAmount: 60,
              resource: {
                type: "currency",
                uid: "19",
                name: "연합 작전 티켓",
                rarity: 1,
              },
              paymentResource: {
                type: "currency",
                uid: "4",
                name: "청휘석",
              },
              purchaseTiers: [
                {
                  tierIndex: 0,
                  startQuantity: 1,
                  quantity: 10,
                  unitPrice: 5,
                  paymentResource: {
                    type: "currency",
                    uid: "4",
                    name: "청휘석",
                  },
                },
                {
                  tierIndex: 1,
                  startQuantity: 11,
                  quantity: 10,
                  unitPrice: 10,
                  paymentResource: {
                    type: "currency",
                    uid: "4",
                    name: "청휘석",
                  },
                },
              ],
            },
          ],
          bonuses: [],
          minigameConfigs: [],
        },
      },
      error: undefined,
      extensions: undefined,
      operation: {} as never,
      stale: false,
      hasNext: false,
    });

    await expect(getEventShopContent(env, "main-story-timeline")).resolves.toMatchObject({
      shopResources: [
        {
          uid: "8540000",
          purchaseTiers: [
            { startQuantity: 1, quantity: 10, unitPrice: 5 },
            { startQuantity: 11, quantity: 10, unitPrice: 10 },
          ],
        },
      ],
    });
  });

  it("preserves BAQL localized emblem URLs for shop resources and payment resources", async () => {
    const emblemImageUrl = "https://assets.baql.net/images/resources/emblems/3000845/background/ko.webp";
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue({
      data: {
        eventContent: {
          stages: [],
          shopResources: [
            {
              uid: "emblem-offer",
              resourceAmount: 1,
              shopAmount: 1,
              resource: {
                type: "emblem",
                uid: "3000845",
                name: "이벤트 문양",
                rarity: 1,
                imageUrl: emblemImageUrl,
              },
              paymentResource: {
                type: "emblem",
                uid: "3000845",
                name: "이벤트 문양",
                imageUrl: emblemImageUrl,
              },
              purchaseTiers: [
                {
                  tierIndex: 0,
                  startQuantity: 1,
                  quantity: 1,
                  unitPrice: 1,
                  paymentResource: {
                    type: "emblem",
                    uid: "3000845",
                    name: "이벤트 문양",
                    imageUrl: emblemImageUrl,
                  },
                },
              ],
            },
          ],
          bonuses: [],
          minigameConfigs: [
            {
              minigameType: "prize_exchange",
              payment: {
                quantity: 1,
                resource: {
                  type: "emblem",
                  uid: "3000845",
                  name: "이벤트 문양",
                  imageUrl: emblemImageUrl,
                },
              },
              payments: [
                {
                  quantity: 2,
                  resource: {
                    type: "emblem",
                    uid: "3000845",
                    name: "이벤트 문양",
                    imageUrl: emblemImageUrl,
                  },
                },
              ],
              rewardGroups: [],
            },
          ],
        },
      },
      error: undefined,
      extensions: undefined,
      operation: {} as never,
      stale: false,
      hasNext: false,
    });

    await expect(getEventShopContent(env, "main-story-timeline")).resolves.toMatchObject({
      shopResources: [
        {
          resource: { type: "emblem", uid: "3000845", imageUrl: emblemImageUrl },
          paymentResource: { type: "emblem", uid: "3000845", imageUrl: emblemImageUrl },
          purchaseTiers: [{ paymentResource: { type: "emblem", uid: "3000845", imageUrl: emblemImageUrl } }],
        },
      ],
      minigameConfig: {
        payment: { resourceType: "emblem", resourceUid: "3000845", imageUrl: emblemImageUrl },
        payments: [{ resourceType: "emblem", resourceUid: "3000845", imageUrl: emblemImageUrl }],
      },
    });
  });

  it("normalizes per-flip costs, draw rules, card slots and rewards", async () => {
    const cardUids = Array.from({ length: 10 }, (_, index) => `card-${index + 1}`);
    const shopContent = await loadCardFlipContent(
      createCardFlipFixture({
        flipCosts: [200, 210, 220, 230].map((quantity, index) => ({
          flip: index + 1,
          payments: [
            {
              quantity,
              resource: { type: "item", uid: "photo-card", name: "즉석 기념 포토 카드 컬렉션" },
            },
          ],
        })),
        cards: cardUids.map((uid, index) => ({
          uid,
          cardGroupUid: null,
          name: null,
          rarity: (index % 4) + 1,
          slots: [{ slot: 1, weight: index + 1 }],
          rewards: [{ quantity: 4, resource: { type: "item", uid: "gift", name: "선물용 특산 계화과" } }],
        })),
      }),
    );

    const cardFlip = shopContent?.minigameConfig?.cardFlip;
    expect(cardFlip?.status).toBe("available");
    if (cardFlip?.status !== "available") throw new Error("Expected card-flip data to be available");
    expect(cardFlip.slotCount).toBe(4);
    expect(cardFlip.flipCosts.map(({ flip, payments }) => [flip, payments[0]?.quantity])).toEqual([
      [1, 200],
      [2, 210],
      [3, 220],
      [4, 230],
    ]);
    expect(cardFlip.flipCosts[0]?.payments[0]).toMatchObject({
      resourceUid: "photo-card",
      resourceName: "즉석 기념 포토 카드 컬렉션",
    });
    expect(cardFlip.drawRules).toEqual({ initialGroup: 1, maxDrawCount: 4, advanceOnRarities: [1, 2] });
    expect(cardFlip.cards).toHaveLength(10);
    expect(cardFlip.cards.map(({ uid }) => uid)).toEqual(cardUids);
    expect(cardFlip.cards[0]).toMatchObject({
      slots: [{ slot: 1, weight: 1 }],
      rewards: [{ resourceUid: "gift", quantity: 4 }],
    });
    expect(shopContent?.minigameConfig).toMatchObject({
      payment: { resourceUid: "photo-card", quantity: 200 },
      payments: [{ resourceUid: "photo-card", quantity: 200 }],
    });
  });

  it("normalizes card reward identity fields and rejects a card with unknown rarity", async () => {
    const giftImageUrl = "https://assets.baql.net/images/resources/items/gift.webp";
    const shopContent = await loadCardFlipContent(
      createCardFlipFixture({
        cards: [
          {
            uid: "card-1",
            cardGroupUid: "group/1",
            name: "  축제의 추억  ",
            rarity: 4,
            slots: [{ slot: 1, weight: 1 }],
            rewards: [
              {
                quantity: 2,
                resource: {
                  type: "item",
                  uid: "gift",
                  name: "선물용 특산 계화과",
                  rarity: 2,
                  imageUrl: giftImageUrl,
                },
              },
            ],
          },
        ],
      }),
    );

    expect(shopContent?.minigameConfig).toMatchObject({
      minigameType: "card_flip",
      payment: { resourceUid: "photo-card", resourceName: "포토 카드", quantity: 200 },
      payments: [{ resourceUid: "photo-card", quantity: 200 }],
      cardFlip: {
        status: "available",
        cards: [
          {
            uid: "card-1",
            name: "축제의 추억",
            rarity: 4,
            slots: [{ slot: 1, weight: 1 }],
            imageUrl: "https://assets.baql.net/images/events/cards/group%2F1.webp",
            rewards: [
              {
                resourceUid: "gift",
                resourceName: "선물용 특산 계화과",
                quantity: 2,
                rarity: 2,
                imageUrl: giftImageUrl,
              },
            ],
          },
        ],
      },
    });
    expect(print(mockedRunQuery.mock.calls[0]?.[0] as never)).toContain("slots");

    await expect(
      loadCardFlipContent(createCardFlipFixture({ cards: [{ ...createCardFlipFixture().cards[0], rarity: null }] })),
    ).resolves.toMatchObject({ minigameConfig: { cardFlip: { status: "invalid" } } });
  });

  it("keeps the generic payment when card-flip data is unavailable or invalid", async () => {
    await expect(loadCardFlipContent(null)).resolves.toMatchObject({
      minigameConfig: {
        minigameType: "card_flip",
        payment: { resourceUid: "legacy-cost", quantity: 5 },
        cardFlip: { status: "unavailable" },
      },
    });

    await expect(
      loadCardFlipContent(
        createCardFlipFixture({
          cards: [{ ...createCardFlipFixture().cards[0], rewards: [{ quantity: 1, resource: null }] }],
        }),
      ),
    ).resolves.toMatchObject({
      minigameConfig: {
        payment: { resourceUid: "legacy-cost", quantity: 5 },
        cardFlip: { status: "invalid" },
      },
    });
  });

  it.each([
    ["null flip costs", { flipCosts: null }],
    ["null draw rules", { drawRules: null }],
    ["an unsupported draw model", { drawRules: { ...createCardFlipFixture().drawRules, model: "unknown" } }],
    ["shuffle without reset", { drawRules: { ...createCardFlipFixture().drawRules, resetOnShuffle: false } }],
    ["draws without replacement", { drawRules: { ...createCardFlipFixture().drawRules, withReplacement: false } }],
    ["nonsequential flip costs", { flipCosts: [{ ...createCardFlipFixture().flipCosts[0], flip: 2 }] }],
    [
      "multiple payments for a flip",
      {
        flipCosts: [
          {
            ...createCardFlipFixture().flipCosts[0],
            payments: [
              createCardFlipFixture().flipCosts[0].payments[0],
              createCardFlipFixture().flipCosts[0].payments[0],
            ],
          },
        ],
      },
    ],
    [
      "different payment resources",
      {
        flipCosts: createCardFlipFixture().flipCosts.map((cost, index) =>
          index === 1
            ? {
                ...cost,
                payments: [{ ...cost.payments[0], resource: { type: "item", uid: "other", name: "다른 재화" } }],
              }
            : cost,
        ),
      },
    ],
    ["an initial group outside the slots", { drawRules: { ...createCardFlipFixture().drawRules, initialGroup: 5 } }],
    ["invalid card slots", { cards: [{ ...createCardFlipFixture().cards[0], slots: [{ slot: 5, weight: 1 }] }] }],
    ["cards with no rewards", { cards: [{ ...createCardFlipFixture().cards[0], rewards: [] }] }],
  ])("marks %s as invalid without throwing", async (_description, overrides) => {
    await expect(loadCardFlipContent(createCardFlipFixture(overrides))).resolves.toMatchObject({
      minigameConfig: { cardFlip: { status: "invalid" } },
    });
  });

  it("preserves Emblem resource type and image URL from stage rewards", async () => {
    const emblemImageUrl = "https://assets.baql.net/images/resources/emblems/3000845/background/ko.webp";
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue({
      data: {
        eventContent: {
          stages: [
            {
              uid: "event-stage-1",
              stageNumber: "1",
              stageIndex: 0,
              stageType: "stage",
              enterCostAmount: 10,
              rewards: [
                {
                  amount: 1,
                  probability: "1.0",
                  tag: "Default",
                  resource: {
                    __typename: "Emblem",
                    uid: "3000845",
                    name: "이벤트 문양",
                    rarity: 1,
                    imageUrl: emblemImageUrl,
                  },
                },
                {
                  amount: 1_000,
                  probability: "1.0",
                  tag: "Default",
                  resource: {
                    __typename: "Item",
                    uid: "100000",
                    name: "크레딧",
                    rarity: 1,
                    category: "coin",
                  },
                },
              ],
            },
          ],
          shopResources: [],
          bonuses: [],
          minigameConfigs: [],
        },
      },
      error: undefined,
      extensions: undefined,
      operation: {} as never,
      stale: false,
      hasNext: false,
    });

    await expect(getEventShopContent(env, "main-story-timeline")).resolves.toMatchObject({
      stages: [
        {
          uid: "event-stage-1",
          rewards: [
            {
              item: {
                uid: "3000845",
                resourceType: "emblem",
                imageUrl: emblemImageUrl,
              },
            },
            {
              item: {
                uid: "100000",
                resourceType: "item",
                category: "coin",
              },
            },
          ],
        },
      ],
    });
  });
});

function eventScheduleRow(overrides: Partial<EventScheduleRow> = {}): EventScheduleRow {
  return {
    uid: "event-timeline",
    contentType: "event",
    runType: "first",
    contentUid: "861",
    shopContentUid: null,
    startAt: "2026-12-08T02:00:00.000Z",
    endAt: "2026-12-22T02:00:00.000Z",
    endless: false,
    ...overrides,
  };
}

function eventScheduleResult(schedules: unknown[] | null) {
  return queryResult({ eventContent: schedules === null ? null : { schedules } }) as never;
}

describe("getEventContentSchedule", () => {
  it("caches BAQL's gl schedules of the event under their own key and passes force refresh through", async () => {
    mockedRunQuery.mockResolvedValue(
      eventScheduleResult([
        { region: "jp", runType: "rerun", startAt: "2025-06-10T02:00:00.000Z", endAt: "2025-06-20T01:59:59.000Z" },
        { region: "gl", runType: "rerun", startAt: "2026-06-10T02:00:00.000Z", endAt: "2026-06-20T01:59:59.000Z" },
      ]),
    );
    mockedGetEventScheduleRows.mockResolvedValue([]);

    await expect(
      getEventContentSchedule(env, "10", "rerun", "event-10-rerun", { forceRefresh: true }),
    ).resolves.toEqual({
      startAt: "2026-06-10T02:00:00.000Z",
      endAt: "2026-06-20T01:59:59.000Z",
    });

    expect(mockedFetchLazySourceCached).toHaveBeenCalledWith(
      env,
      "source::event-content-schedule::v3::eventUid=10::region=gl",
      expect.any(Function),
      7 * 24 * 60 * 60,
      true,
    );
    expect(mockedGetEventScheduleRows).toHaveBeenCalledWith(env, ["10"], { ctx: undefined });
  });

  it("propagates schedule lookup errors instead of treating them as a missing schedule", async () => {
    mockedRunQuery.mockResolvedValue(queryResult(undefined, new Error("schedule query failed")) as never);
    mockedGetEventScheduleRows.mockResolvedValue([]);

    await expect(getEventContentSchedule(env, "10", "rerun", "event-10-rerun")).rejects.toThrow(
      "schedule query failed",
    );
  });

  it("surfaces a failure to read the timeline rows instead of returning BAQL's schedule alone", async () => {
    mockedRunQuery.mockResolvedValue(
      eventScheduleResult([
        { region: "gl", runType: "first", startAt: "2026-06-10T02:00:00.000Z", endAt: "2026-06-20T01:59:59.000Z" },
      ]),
    );
    mockedGetEventScheduleRows.mockRejectedValue(new Error("database unavailable"));

    await expect(getEventContentSchedule(env, "10", "first", "event-10")).rejects.toThrow("database unavailable");
  });

  it("keeps BAQL's gl schedule over a timeline row of the same run", async () => {
    mockedRunQuery.mockResolvedValue(
      eventScheduleResult([
        { region: "gl", runType: "first", startAt: "2026-12-08T02:00:00.000Z", endAt: "2026-12-22T01:59:59.000Z" },
      ]),
    );
    mockedGetEventScheduleRows.mockResolvedValue([
      eventScheduleRow({ startAt: "2026-12-01T02:00:00.000Z", endAt: "2026-12-15T02:00:00.000Z" }),
    ]);

    await expect(getEventContentSchedule(env, "861", "first", "event-timeline")).resolves.toEqual({
      startAt: "2026-12-08T02:00:00.000Z",
      endAt: "2026-12-22T01:59:59.000Z",
    });
  });

  it("gives a run BAQL has not confirmed the page row's forecast schedule", async () => {
    mockedRunQuery.mockResolvedValue(
      eventScheduleResult([
        { region: "jp", runType: "first", startAt: "2026-02-10T02:00:00.000Z", endAt: "2026-02-24T01:59:59.000Z" },
      ]),
    );
    mockedGetEventScheduleRows.mockResolvedValue([eventScheduleRow()]);

    await expect(getEventContentSchedule(env, "861", "first", "event-timeline")).resolves.toEqual({
      startAt: "2026-12-08T02:00:00.000Z",
      endAt: "2026-12-22T02:00:00.000Z",
    });
  });

  it("gives an event named only by a main story row's shop_content_uid that row's forecast schedule", async () => {
    // Event 863 has no event row: the main story row mainstory-s2-ex-3-1 carries its shop.
    mockedRunQuery.mockResolvedValue(eventScheduleResult([]));
    mockedGetEventScheduleRows.mockResolvedValue([
      eventScheduleRow({
        uid: "mainstory-s2-ex-3-1",
        contentType: "main_story",
        contentUid: "2-ex-3-1",
        shopContentUid: "863",
        startAt: "2027-02-02T02:00:00.000Z",
        endAt: "2027-02-09T02:00:00.000Z",
        endless: true,
      }),
    ]);

    await expect(getEventContentSchedule(env, "863", "first", "mainstory-s2-ex-3-1")).resolves.toEqual({
      startAt: "2027-02-02T02:00:00.000Z",
      endAt: "2027-02-09T02:00:00.000Z",
    });
  });

  it("returns null when neither BAQL nor a timeline row gives the run a schedule", async () => {
    mockedRunQuery.mockResolvedValue(eventScheduleResult(null));
    mockedGetEventScheduleRows.mockResolvedValue([eventScheduleRow({ runType: "rerun" })]);

    await expect(getEventContentSchedule(env, "861", "first", "event-timeline")).resolves.toBeNull();
  });
});

describe("getEventMinigameType", () => {
  it("uses a focused query, its own source key, and the first run-specific config", async () => {
    mockedRunQuery.mockResolvedValue(
      queryResult({
        eventContent: {
          minigameConfigs: [{ minigameType: "dice" }, { minigameType: "treasure_hunt" }],
          stages: [],
          shopResources: [],
        },
      }) as never,
    );

    await expect(
      getEventMinigameType(
        env,
        createEventMetadata({ runType: "rerun", contentUid: "timeline-content", shopContentUid: "shop-content" }),
        true,
      ),
    ).resolves.toBe("dice");

    expect(mockedFetchLazySourceCached).toHaveBeenCalledWith(
      env,
      "source::event-minigame-type::v6::contentUid=shop-content::runType=rerun",
      expect.any(Function),
      expect.any(Function),
      true,
    );
    expect(mockedRunQuery).toHaveBeenCalledWith(expect.anything(), {
      eventUid: "shop-content",
      runType: RunTypeEnum.Rerun,
    });
    const queryCall = mockedRunQuery.mock.calls[0];
    if (!queryCall) throw new Error("Expected the focused minigame type query to run.");
    const queryText = print(queryCall[0]);
    expect(queryText).toContain("minigameConfigs(runType: $runType)");
    expect(queryText).toMatch(/stages\(runType: \$runType\) \{\s+uid\s+\}/);
    expect(queryText).toMatch(/shopResources\(runType: \$runType\) \{\s+uid\s+\}/);
    expect(queryText).toContain("minigameType");
    // Stages and shop items are read only as uids, to tell a run with nothing entered yet from one without a minigame.
    expect(queryText).not.toContain("rewards");
    expect(queryText).not.toContain("purchaseTiers");
    expect(queryText).not.toContain("bonuses(");
  });

  it("falls back to contentUid and caches successful absence by run type", async () => {
    mockedRunQuery.mockResolvedValue(
      queryResult({ eventContent: { minigameConfigs: [], stages: [{ uid: "stage-1" }], shopResources: [] } }) as never,
    );

    await expect(
      getEventMinigameType(
        env,
        createEventMetadata({ contentUid: "base-content", shopContentUid: null, runType: "permanent" }),
      ),
    ).resolves.toBeNull();

    expect(mockedFetchLazySourceCached).toHaveBeenCalledWith(
      env,
      "source::event-minigame-type::v6::contentUid=base-content::runType=permanent",
      expect.any(Function),
      expect.any(Function),
      false,
    );
    expect(mockedRunQuery).toHaveBeenCalledWith(expect.anything(), {
      eventUid: "base-content",
      runType: RunTypeEnum.Permanent,
    });
  });

  it("returns null when BAQL successfully reports no event content", async () => {
    mockedRunQuery.mockResolvedValue(queryResult({ eventContent: null }) as never);

    await expect(getEventMinigameType(env, createEventMetadata())).resolves.toBeNull();
  });

  it("preserves GraphQL and transport failures instead of converting them to absence", async () => {
    const graphQLError = new Error("upstream GraphQL failure");
    mockedRunQuery.mockResolvedValue(queryResult(null, graphQLError) as never);
    await expect(getEventMinigameType(env, createEventMetadata())).rejects.toBe(graphQLError);

    const transportError = new Error("upstream transport failure");
    mockedRunQuery.mockRejectedValue(transportError);
    await expect(getEventMinigameType(env, createEventMetadata())).rejects.toBe(transportError);
  });

  it("normalizes typed road puzzle data and bumps the event source cache key", async () => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue(createRoadPuzzleSource(createRoadPuzzleFixture()));

    const content = await getEventShopContent(env, "main-story-timeline");
    expect(content?.minigameConfig).toMatchObject({
      minigameType: "road_puzzle",
      payment: { resourceUid: "85410", quantity: 150 },
      payments: [{ resourceUid: "85410", quantity: 150 }],
      rewardGroups: [],
      roadPuzzle: {
        instantClearRound: 7,
        maps: [
          {
            uid: "map-1",
            deck: { straight: 7, longCurve: 12, shortCurve: 11 },
            fixedRails: [
              { x: 0, y: 0, z: 0, entranceIndex: 0, exitIndex: 1, rotation: 0 },
              { x: 1, y: -1, z: 0, entranceIndex: 0, exitIndex: 3, rotation: 1 },
              { x: 2, y: -2, z: 0, entranceIndex: 0, exitIndex: 1, rotation: 2 },
            ],
          },
        ],
        rounds: [{ round: 1, mapUids: ["map-1"], additionalRewards: [{ resourceUid: "eleph", quantity: 2 }] }],
      },
    });
    expect(mockedFetchLazySourceCached).toHaveBeenCalledWith(
      env,
      "source::event-shop::v11::contentUid=linked-event::runType=permanent",
      expect.any(Function),
      expect.any(Function),
      false,
      { rejectOnForcedRefresh: false },
    );

    const queryCall = mockedRunQuery.mock.calls[0];
    if (!queryCall) throw new Error("Expected the road puzzle shop query to run.");
    const queryText = print(queryCall[0]);
    expect(queryText).toContain("roadPuzzle");
    expect(queryText).toContain("fixedRails");
    expect(queryText).toContain("additionalRewards");
  });

  it("keeps missing road puzzle data explicit instead of choosing the generic minigame section", async () => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue(createRoadPuzzleSource(null));

    await expect(getEventShopContent(env, "main-story-timeline")).resolves.toMatchObject({
      minigameConfig: { minigameType: "road_puzzle", roadPuzzle: null },
    });
  });

  it("rejects road puzzle rounds that reference a missing map", async () => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue(
      createRoadPuzzleSource(
        createRoadPuzzleFixture({
          rounds: [
            {
              round: 1,
              isLoop: false,
              mapUids: ["missing-map"],
              rewards: [],
              additionalRewards: [],
            },
          ],
        }),
      ),
    );

    await expect(getEventShopContent(env, "main-story-timeline")).rejects.toThrow(
      "Road puzzle round 1 references a missing map.",
    );
  });

  it("does not query or cache when neither content UID is available", async () => {
    await expect(
      getEventMinigameType(env, createEventMetadata({ contentUid: null, shopContentUid: null })),
    ).resolves.toBeNull();

    expect(mockedFetchLazySourceCached).not.toHaveBeenCalled();
    expect(mockedRunQuery).not.toHaveBeenCalled();
  });
});

describe("event snapshots that BAQL has not filled yet", () => {
  const staticTtl = 7 * 24 * 60 * 60;
  const unregisteredTtl = 10 * 60;

  function lastFreshTtl(): (data: unknown) => number {
    const call = mockedFetchLazySourceCached.mock.calls.at(-1);
    if (!call || typeof call[3] !== "function") throw new Error("Expected a data-dependent fresh TTL.");
    return call[3] as (data: unknown) => number;
  }

  it("rechecks a missing or itemless shop soon and keeps a filled shop for the static TTL", async () => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    mockedRunQuery.mockResolvedValue(queryResult({ eventContent: null }) as never);

    await expect(getEventShopContent(env, "main-story-timeline")).resolves.toBeNull();
    const ttl = lastFreshTtl();

    expect(ttl(null)).toBe(unregisteredTtl);
    expect(ttl({ stages: [{}], shopResources: [], eventRewardBonus: [], minigameConfig: null })).toBe(unregisteredTtl);
    expect(ttl({ stages: [], shopResources: [{}], eventRewardBonus: [], minigameConfig: null })).toBe(staticTtl);
  });

  const cardGameMissions = [
    {
      uid: "mission-1",
      displayOrder: 1,
      condition: { type: "reset_ccg_result_count", count: 1 },
      reward: { amount: 30, resource: { type: "item", uid: "85433", name: "산해경 다원의 명차" } },
    },
  ];

  it("rechecks a shop that has the card game's missions and not its configuration soon, and keeps one without them", async () => {
    mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
    // A shop with an item keeps the run from counting as empty, so the TTL changes only with the card game's data.
    const shopResources = [
      {
        uid: "r",
        resourceAmount: 1,
        shopAmount: 1,
        purchaseTiers: [],
        resource: { type: "item", uid: "85433", name: "산해경 다원의 명차" },
        paymentResource: { type: "item", uid: "85430", name: "정의실현부 완장" },
      },
    ];
    const load = async (eventContent: Record<string, unknown>) => {
      mockedRunQuery.mockResolvedValue(
        queryResult({
          eventContent: { stages: [], shopResources, bonuses: [], missions: [], minigameConfigs: [], ...eventContent },
        }) as never,
      );
      const shop = await getEventShopContent(env, "main-story-timeline", true);
      const call = mockedFetchLazySourceCached.mock.calls.at(-1);
      const fetched = await (call?.[2] as () => Promise<unknown>)();
      return { shop, ttl: lastFreshTtl()(fetched) };
    };

    // BAQL has the missions and the shop, and `minigameConfigs` is still empty.
    expect((await load({ missions: cardGameMissions })).ttl).toBe(unregisteredTtl);
    // The run has no card game missions: an event without a minigame stays for the static TTL.
    expect((await load({})).ttl).toBe(staticTtl);
    expect(
      (await load({ missions: [{ ...cardGameMissions[0], condition: { type: "clear_stage_count", count: 1 } }] })).ttl,
    ).toBe(staticTtl);
    // Once the card game configuration is entered, the snapshot is kept again.
    const config = {
      minigameType: "card_game",
      payment: { quantity: 2000, resource: cardGameBaqlSource.entryCost.resource },
      payments: [cardGameBaqlSource.entryCost],
      rewardGroups: [],
      cardGame: cardGameBaqlSource,
    };
    expect((await load({ missions: cardGameMissions, minigameConfigs: [config] })).ttl).toBe(staticTtl);
    // A configuration of the card game that has no details yet is rechecked soon too.
    expect((await load({ missions: cardGameMissions, minigameConfigs: [{ ...config, cardGame: null }] })).ttl).toBe(
      unregisteredTtl,
    );
  });

  describe("the event location", () => {
    const shopResources = [
      {
        uid: "r",
        resourceAmount: 1,
        shopAmount: 1,
        purchaseTiers: [],
        resource: { type: "item", uid: "85433", name: "산해경 다원의 명차" },
        paymentResource: { type: "item", uid: "85430", name: "정의실현부 완장" },
      },
    ];
    const config = {
      minigameType: "event_location",
      payment: { quantity: 1, resource: eventLocationBaqlSource.runCost.resource },
      payments: [],
      rewardGroups: [],
      eventLocation: eventLocationBaqlSource,
    };
    const load = async (minigameConfigs: unknown[]) => {
      mockedGetTimelineContent.mockResolvedValue(createTimelineContent());
      mockedRunQuery.mockResolvedValue(
        queryResult({
          eventContent: {
            stages: [],
            shopResources,
            bonuses: [],
            missions: eventLocationMissionsSource,
            stageTotalRewards: eventLocationStageTotalRewardsSource,
            minigameConfigs,
          },
        }) as never,
      );
      const shop = await getEventShopContent(env, "main-story-timeline", true);
      const call = mockedFetchLazySourceCached.mock.calls.at(-1);
      const fetched = await (call?.[2] as () => Promise<unknown>)();
      return { shop, ttl: lastFreshTtl()(fetched) };
    };

    it("asks BAQL for the location, its missions' parameters and the rewards for points, with the run type", async () => {
      await load([config]);
      const query = print(mockedRunQuery.mock.calls.at(-1)?.[0] as never);
      expect(query).toContain("eventLocation");
      expect(query).toContain("rankUpPoints");
      expect(query).toContain("stageTotalRewards");
      expect(query).toContain("parameters");
    });

    it("takes the cost of a run as the minigame's payment and carries the location with its missions and rewards", async () => {
      const { shop } = await load([config]);
      const minigame = shop?.minigameConfig;
      expect(minigame?.minigameType).toBe("event_location");
      expect(minigame?.payment).toMatchObject({ resourceUid: "80880", resourceName: "이벤트 포인트", quantity: 500 });
      // The shop counts the runs with the same reward groups as every other minigame: one per rank.
      expect(minigame?.rewardGroups).toHaveLength(8);
      expect(minigame?.eventLocation?.status).toBe("available");
      if (minigame?.eventLocation?.status === "available") {
        expect(minigame.eventLocation.config.missions?.completion?.count).toBe(7);
        expect(minigame.eventLocation.config.totalRewards).toHaveLength(45);
      }
    });

    it("keeps the snapshot for the static TTL, and rechecks soon a location BAQL has no detail for", async () => {
      expect((await load([config])).ttl).toBe(staticTtl);
      const { shop, ttl } = await load([{ ...config, eventLocation: null }]);
      expect(shop?.minigameConfig?.eventLocation).toEqual({ status: "unavailable" });
      expect(ttl).toBe(unregisteredTtl);
    });

    it("caches the minigame type under a key that holds the location's type", async () => {
      mockedRunQuery.mockResolvedValue(
        queryResult({
          eventContent: {
            stages: [],
            shopResources: [{ uid: "r" }],
            minigameConfigs: [{ minigameType: "event_location" }],
          },
        }) as never,
      );
      await expect(getEventMinigameType(env, createEventMetadata({ runType: "rerun" }))).resolves.toBe(
        "event_location",
      );
    });
  });

  it.each([
    [
      "card game missions without a configuration",
      { missions: cardGameMissions, minigameConfigs: [] },
      null,
      unregisteredTtl,
    ],
    [
      "card game missions with the card game configuration",
      { missions: cardGameMissions, minigameConfigs: [{ minigameType: "card_game" }] },
      "card_game",
      staticTtl,
    ],
    [
      "other missions and a shop",
      { missions: [{ condition: { type: "clear_stage_count" } }], minigameConfigs: [] },
      null,
      staticTtl,
    ],
  ])("caches the minigame type for %s with the matching fresh TTL", async (_label, extra, type, expectedTtl) => {
    mockedRunQuery.mockResolvedValue(
      queryResult({ eventContent: { stages: [{ uid: "s" }], shopResources: [{ uid: "r" }], ...extra } }) as never,
    );

    await expect(getEventMinigameType(env, createEventMetadata({ runType: "rerun" }))).resolves.toBe(type);

    const call = mockedFetchLazySourceCached.mock.calls.at(-1);
    const cached = await (call?.[2] as () => Promise<unknown>)();
    expect(lastFreshTtl()(cached)).toBe(expectedTtl);
  });

  it.each([
    ["no event content", null, null, unregisteredTtl],
    ["nothing entered for the run", { minigameConfigs: [], stages: [], shopResources: [] }, null, unregisteredTtl],
    ["stages without a minigame", { minigameConfigs: [], stages: [{ uid: "s" }], shopResources: [] }, null, staticTtl],
    [
      "shop items without a minigame",
      { minigameConfigs: [], stages: [], shopResources: [{ uid: "r" }] },
      null,
      staticTtl,
    ],
    [
      "a minigame",
      { minigameConfigs: [{ minigameType: "card_flip" }], stages: [], shopResources: [] },
      "card_flip",
      staticTtl,
    ],
  ])("caches the minigame type for %s with the matching fresh TTL", async (_label, eventContent, type, expectedTtl) => {
    mockedRunQuery.mockResolvedValue(queryResult({ eventContent }) as never);

    await expect(getEventMinigameType(env, createEventMetadata({ runType: "rerun" }))).resolves.toBe(type);

    const call = mockedFetchLazySourceCached.mock.calls.at(-1);
    const cached = await (call?.[2] as () => Promise<unknown>)();
    expect(lastFreshTtl()(cached)).toBe(expectedTtl);
  });
});
