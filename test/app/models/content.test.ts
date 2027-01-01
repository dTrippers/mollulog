import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fetchRouteCached } from "~/lib/cache";
import { getAllCoupons } from "~/models/coupon";
import { getPersonalNavigationState } from "~/models/personal-navigation";
import { getLatestPostTime } from "~/models/post";
import { getAllRaidSchedules } from "~/models/raid";
import { getTimelineContentsByContentTypes } from "~/models/timeline-dates.server";

jest.mock("~/lib/cache", () => ({
  cacheKey: (category: string, domain: string, version: number, query: string) =>
    `${category}::${domain}::v${version}::${query}`,
  cacheQuery: (params: Record<string, string | number | boolean | null | undefined>) =>
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== null)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${String(value)}`)
      .join("::") || "all",
  // Bypass cache by executing fn() directly.
  fetchRouteCached: jest.fn((_env: unknown, _ctx: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
  fetchSourceCached: jest.fn((_env: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
}));

jest.mock("~/models/coupon", () => ({
  getAllCoupons: jest.fn(),
}));

jest.mock("~/models/personal-navigation", () => ({
  getPersonalNavigationState: jest.fn(),
}));

jest.mock("~/models/post", () => ({
  getLatestPostTime: jest.fn(),
}));

jest.mock("~/models/raid", () => ({
  getAllRaidSchedules: jest.fn(),
}));

jest.mock("~/models/timeline-dates.server", () => ({
  getTimelineContentsByContentTypes: jest.fn(),
}));
jest.mock("~/models/timeline-content.server", () => ({
  // No raid row has a forecast season, so the Korean-server season list is BAQL's gl list.
  getAllRaidRows: jest.fn(async () => []),
}));

// Stub to block cascading imports.
jest.mock("~/lib/baql", () => ({
  runQuery: jest.fn(),
}));
jest.mock("~/models/recruitment", () => ({
  getAllRecruitmentGroups: jest.fn(),
  getRecruitmentGroupByUid: jest.fn(),
  getRecruitmentGroupsByUids: jest.fn(),
}));

import { getNavigationBarContents } from "../../../app/views/navigation";

const mockedFetchRouteCached = fetchRouteCached as jest.MockedFunction<typeof fetchRouteCached>;
const mockedGetAllCoupons = getAllCoupons as jest.MockedFunction<typeof getAllCoupons>;
const mockedGetPersonalNavigationState = getPersonalNavigationState as jest.MockedFunction<
  typeof getPersonalNavigationState
>;
const mockedGetLatestPostTime = getLatestPostTime as jest.MockedFunction<typeof getLatestPostTime>;
const mockedGetAllRaidSchedules = getAllRaidSchedules as jest.MockedFunction<typeof getAllRaidSchedules>;
const mockedGetTimelineContentsByContentTypes = getTimelineContentsByContentTypes as jest.MockedFunction<
  typeof getTimelineContentsByContentTypes
>;

const env = {} as Env;

function event(uid: string, startAt: string, endAt: string | null, runType: "first" | "rerun" | "permanent" = "first") {
  return {
    uid,
    name: uid,
    nameI18n: {},
    startAt,
    endAt,
    endless: false,
    imageUrl: null,
    imageBlurhash: null,
    videos: [],
    contentType: "event" as const,
    runType,
    occurrence: null,
    contentUid: null,
    shopContentUid: null,
    recruitmentGroupUid: null,
    recruitmentGroupStudentUids: null,
    confirmed: true,
    isSpoiler: false,
    tags: [],
    earnablePyroxene: null,
    featuredUntil: null,
  };
}

describe("getNavigationBarContents (raw + request-time filter)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // The module mock defines fetchRouteCached as an fn() passthrough, so no separate
    // implementation is needed. clearAllMocks resets it, so reapply the mock behavior.
    mockedFetchRouteCached.mockImplementation(
      <T>(_env: Env, _ctx: ExecutionContext | undefined, _key: string, fn: () => Promise<T>) => fn(),
    );
    mockedGetLatestPostTime.mockResolvedValue(null);
    mockedGetAllRaidSchedules.mockResolvedValue([]);
    mockedGetAllCoupons.mockResolvedValue([]);
    mockedGetPersonalNavigationState.mockResolvedValue({
      hasUnconsumedCoupons: false,
      hasUnreadFeedbackReplies: false,
      unreadNotificationCount: 0,
      canUseChat: false,
      canUseTimelineExtractor: false,
    });
  });

  it("picks the upcomingEvent against the request-time clock, not the cached snapshot time", async () => {
    mockedGetTimelineContentsByContentTypes.mockResolvedValue([
      event("event-a", "2026-05-11T10:00:00.000Z", "2026-05-11T11:00:00.000Z"),
      event("event-b", "2026-05-11T12:00:00.000Z", "2026-05-11T13:00:00.000Z"),
    ]);

    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date("2026-05-11T10:30:00.000Z").getTime());
      let result = await getNavigationBarContents(env);
      expect(result.upcomingEvent?.uid).toBe("event-a");

      // Once event-a expires over time, event-b becomes the next upcoming event even with the same cache input.
      jest.setSystemTime(new Date("2026-05-11T11:30:00.000Z").getTime());
      result = await getNavigationBarContents(env);
      expect(result.upcomingEvent?.uid).toBe("event-b");
    } finally {
      jest.useRealTimers();
    }
  });

  it("computes hasRecentNews against the request-time threshold", async () => {
    mockedGetTimelineContentsByContentTypes.mockResolvedValue([]);
    mockedGetLatestPostTime.mockResolvedValue(new Date("2026-05-10T00:00:00.000Z"));

    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date("2026-05-12T00:00:00.000Z").getTime()); // 2 days ago -> recent.
      let result = await getNavigationBarContents(env);
      expect(result.hasRecentNews).toBe(true);

      jest.setSystemTime(new Date("2026-05-14T00:00:00.000Z").getTime()); // 4 days ago -> old.
      result = await getNavigationBarContents(env);
      expect(result.hasRecentNews).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it("treats coupons as inactive once their endAt has passed in real time", async () => {
    mockedGetTimelineContentsByContentTypes.mockResolvedValue([]);
    mockedGetAllCoupons.mockResolvedValue([
      {
        id: 1,
        uid: "coupon-a",
        name: "coupon-a",
        code: "CODE",
        imageUrl: null,
        rewards: [],
        linkUrl: null,
        linkLabel: null,
        expiresAt: "2026-05-11T12:00:00.000Z",
      },
    ]);

    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date("2026-05-11T11:00:00.000Z").getTime());
      let result = await getNavigationBarContents(env);
      expect(result.hasActiveCoupons).toBe(true);

      jest.setSystemTime(new Date("2026-05-11T13:00:00.000Z").getTime());
      result = await getNavigationBarContents(env);
      expect(result.hasActiveCoupons).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it("computes ongoing total and grand assault raids against the request-time clock", async () => {
    mockedGetTimelineContentsByContentTypes.mockResolvedValue([]);
    mockedGetAllRaidSchedules.mockResolvedValue([
      {
        uid: "gl_total_assault_1",
        raidType: "total_assault",
        jpSchedule: null,
        startAt: "2026-05-11T10:00:00.000Z",
        endAt: "2026-05-11T12:00:00.000Z",
      },
      {
        uid: "gl_unlimit_1",
        raidType: "unlimit",
        jpSchedule: null,
        startAt: "2026-05-11T10:00:00.000Z",
        endAt: "2026-05-11T14:00:00.000Z",
      },
    ] as unknown as Awaited<ReturnType<typeof getAllRaidSchedules>>);

    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date("2026-05-11T11:00:00.000Z").getTime());
      let result = await getNavigationBarContents(env);
      expect(result.hasOngoingRaid).toBe(true);

      jest.setSystemTime(new Date("2026-05-11T13:00:00.000Z").getTime());
      result = await getNavigationBarContents(env);
      expect(result.hasOngoingRaid).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it("selects the rows not ended by the request time, by their dates by the rule", async () => {
    mockedGetTimelineContentsByContentTypes.mockResolvedValue([]);

    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date("2026-05-11T00:00:00.000Z").getTime());
      await getNavigationBarContents(env);
      expect(mockedGetTimelineContentsByContentTypes).toHaveBeenCalledWith(
        env,
        ["event", "main_story"],
        { endAtOrAfter: "2026-05-11T00:00:00.000Z" },
        { forceRefresh: false, ctx: undefined },
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it("selects an ongoing shop-linked main story before an upcoming event", async () => {
    mockedGetTimelineContentsByContentTypes.mockResolvedValue([
      {
        ...event("lore-tracking", "2026-05-11T10:00:00.000Z", "2026-05-25T11:00:00.000Z", "permanent"),
        contentType: "main_story",
        shopContentUid: "lore-tracking-shop",
      },
      event("pray-ball", "2026-05-12T10:00:00.000Z", "2026-05-26T11:00:00.000Z"),
    ]);

    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date("2026-05-11T12:00:00.000Z").getTime());
      await expect(getNavigationBarContents(env)).resolves.toMatchObject({
        upcomingEvent: { uid: "lore-tracking" },
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it("keeps an ongoing event ahead of an ongoing shop-linked main story", async () => {
    mockedGetTimelineContentsByContentTypes.mockResolvedValue([
      event("ongoing-event", "2026-05-11T09:00:00.000Z", "2026-05-25T11:00:00.000Z"),
      {
        ...event("lore-tracking", "2026-05-11T10:00:00.000Z", "2026-05-25T11:00:00.000Z"),
        contentType: "main_story",
        shopContentUid: "lore-tracking-shop",
      },
    ]);

    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date("2026-05-11T12:00:00.000Z").getTime());
      await expect(getNavigationBarContents(env)).resolves.toMatchObject({
        upcomingEvent: { uid: "ongoing-event" },
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it("adds personal red dots only for authenticated navigation requests", async () => {
    mockedGetTimelineContentsByContentTypes.mockResolvedValue([]);
    mockedGetPersonalNavigationState.mockResolvedValue({
      hasUnconsumedCoupons: true,
      hasUnreadFeedbackReplies: true,
      unreadNotificationCount: 4,
      canUseChat: false,
      canUseTimelineExtractor: false,
    });

    const anonymousResult = await getNavigationBarContents(env);
    expect(anonymousResult.hasUnconsumedCoupons).toBe(false);
    expect(anonymousResult.hasUnreadFeedbackReplies).toBe(false);
    expect(anonymousResult.unreadNotificationCount).toBe(0);
    expect(mockedGetPersonalNavigationState).not.toHaveBeenCalled();

    const authenticatedResult = await getNavigationBarContents(env, false, 42);
    expect(authenticatedResult.hasUnconsumedCoupons).toBe(true);
    expect(authenticatedResult.hasUnreadFeedbackReplies).toBe(true);
    expect(authenticatedResult.unreadNotificationCount).toBe(4);
    expect(mockedGetPersonalNavigationState).toHaveBeenCalledWith(env, 42, { ctx: undefined });
  });
});
