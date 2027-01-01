import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { composeContentName } from "~/domain/content-name";
import { fetchRouteCached } from "~/lib/cache";
import { captureServerError, getLogger } from "~/lib/observability.server";
import { getAllCoupons } from "~/models/coupon";
import { getNavigationMenuBadges } from "~/models/navigation-menu-badges";
import { getPersonalNavigationState } from "~/models/personal-navigation";
import { getLatestPostTime } from "~/models/post";
import { getAllRaidSchedules, getTranslatedRaidBossNames } from "~/models/raid";
import { getEventNamer } from "~/models/timeline-content-names";
import { getTimelineContentsByContentTypes } from "~/models/timeline-dates.server";
import { getNavigationBarContents } from "~/views/navigation";
import { getNavigationNowEventCandidates, getNavigationNowRaidCandidates } from "~/views/navigation-now";

jest.mock("~/lib/cache", () => ({
  cacheKey: jest.fn((...parts: unknown[]) => parts.join("::")),
  fetchRouteCached: jest.fn(),
}));
jest.mock("~/lib/observability.server", () => ({
  captureServerError: jest.fn(),
  getLogger: jest.fn(),
}));
jest.mock("~/views/navigation-now", () => ({
  getNavigationNowEventCandidates: jest.fn(),
  getNavigationNowRaidCandidates: jest.fn(),
}));
jest.mock("~/models/coupon", () => ({ getAllCoupons: jest.fn() }));
jest.mock("~/models/personal-navigation", () => ({ getPersonalNavigationState: jest.fn() }));
jest.mock("~/models/post", () => ({ getLatestPostTime: jest.fn() }));
jest.mock("~/models/raid", () => ({ getAllRaidSchedules: jest.fn(), getTranslatedRaidBossNames: jest.fn() }));
jest.mock("~/models/navigation-menu-badges", () => ({ getNavigationMenuBadges: jest.fn() }));
jest.mock("~/models/timeline-dates.server", () => ({
  getTimelineContentsByContentTypes: jest.fn(),
}));
jest.mock("~/models/timeline-content-names", () => ({ getEventNamer: jest.fn() }));
jest.mock("~/models/timeline-content.server", () => ({
  // No raid row has a forecast season, so the Korean-server season list is BAQL's gl list.
  getAllRaidRows: jest.fn(async () => []),
}));

const mockedNowEvents = getNavigationNowEventCandidates as jest.MockedFunction<typeof getNavigationNowEventCandidates>;
const mockedNowRaids = getNavigationNowRaidCandidates as jest.MockedFunction<typeof getNavigationNowRaidCandidates>;

const env = {} as Env;
const ctx = {} as ExecutionContext;
const mockedFetchRouteCached = fetchRouteCached as jest.MockedFunction<typeof fetchRouteCached>;
const mockedGetPersonalNavigationState = getPersonalNavigationState as jest.MockedFunction<
  typeof getPersonalNavigationState
>;
const mockedGetNavigationMenuBadges = getNavigationMenuBadges as jest.MockedFunction<typeof getNavigationMenuBadges>;
const mockedGetLatestPostTime = getLatestPostTime as jest.MockedFunction<typeof getLatestPostTime>;
const mockedGetAllRaidSchedules = getAllRaidSchedules as jest.MockedFunction<typeof getAllRaidSchedules>;
const mockedGetTranslatedRaidBossNames = getTranslatedRaidBossNames as jest.MockedFunction<
  typeof getTranslatedRaidBossNames
>;
const mockedGetAllCoupons = getAllCoupons as jest.MockedFunction<typeof getAllCoupons>;
const mockedGetTimelineContents = getTimelineContentsByContentTypes as jest.MockedFunction<
  typeof getTimelineContentsByContentTypes
>;
const mockedCaptureServerError = captureServerError as jest.MockedFunction<typeof captureServerError>;
const mockedGetLogger = getLogger as jest.MockedFunction<typeof getLogger>;
const logger = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

beforeEach(() => {
  jest.clearAllMocks();
  mockedGetLogger.mockReturnValue(logger);
  mockedFetchRouteCached.mockImplementation(async (_env, _ctx, _key, loader) => loader());
  mockedGetPersonalNavigationState.mockImplementation(async (_env, userId) =>
    userId === 1
      ? {
          hasUnconsumedCoupons: true,
          hasUnreadFeedbackReplies: false,
          unreadNotificationCount: 2,
          canUseChat: true,
          canUseTimelineExtractor: true,
        }
      : {
          hasUnconsumedCoupons: false,
          hasUnreadFeedbackReplies: true,
          unreadNotificationCount: 7,
          canUseChat: false,
          canUseTimelineExtractor: false,
        },
  );
  mockedGetNavigationMenuBadges.mockResolvedValue([]);
  mockedGetLatestPostTime.mockResolvedValue(null);
  mockedGetAllRaidSchedules.mockResolvedValue([]);
  mockedGetAllCoupons.mockResolvedValue([]);
  mockedGetTimelineContents.mockResolvedValue([]);
  mockedNowEvents.mockResolvedValue([]);
  mockedNowRaids.mockResolvedValue([]);
  mockedGetTranslatedRaidBossNames.mockResolvedValue([]);
});

describe("navigation now card", () => {
  it("chooses the raid season and the event by the request time, not the time of the cached candidates", async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date("2026-12-22T03:00:00.000Z"));
      mockedNowRaids.mockResolvedValue([
        {
          uid: "r1",
          raidType: "total_assault",
          seasonIndex: 89,
          bossUid: "boss",
          bossName: "보스",
          startAt: "2026-12-20T03:00:00.000Z",
          endAt: "2026-12-27T03:00:00.000Z",
        },
      ]);

      const contents = await getNavigationBarContents(env, false, undefined, ctx);

      expect(contents.nowCard.now).toBe("2026-12-22T03:00:00.000Z");
      expect(contents.nowCard.event).toEqual({ status: "success", data: null });
      expect(contents.nowCard.raid).toMatchObject({
        status: "success",
        data: { raidType: "total_assault", seasonIndex: 89, bossName: "보스", ongoing: true },
      });

      jest.setSystemTime(new Date("2026-12-28T03:00:00.000Z"));
      const later = await getNavigationBarContents(env, false, undefined, ctx);
      expect(later.nowCard.raid).toEqual({ status: "success", data: null });
    } finally {
      jest.useRealTimers();
    }
  });

  it("names the raid boss in English for an English page only, and fails the raid part when the names fail", async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date("2026-12-22T03:00:00.000Z"));
      mockedNowRaids.mockResolvedValue([
        {
          uid: "r1",
          raidType: "total_assault",
          seasonIndex: 89,
          bossUid: "boss",
          bossName: "보스",
          startAt: "2026-12-20T03:00:00.000Z",
          endAt: "2026-12-27T03:00:00.000Z",
        },
      ]);
      mockedGetTranslatedRaidBossNames.mockResolvedValue([{ uid: "boss", name: "Boss", japaneseName: null }]);

      const korean = await getNavigationBarContents(env, false, undefined, ctx);
      expect(korean.nowCard.raid).toMatchObject({ data: { bossName: "보스" } });
      expect(korean.nowCard.raid).not.toHaveProperty("data.translatedBossName");
      expect(mockedGetTranslatedRaidBossNames).not.toHaveBeenCalled();

      const translation = await getNavigationBarContents(env, false, undefined, ctx, env, "en");
      expect(translation.nowCard.raid).toMatchObject({ data: { bossName: "보스", translatedBossName: "Boss" } });

      const error = new Error("names unavailable");
      mockedGetTranslatedRaidBossNames.mockRejectedValue(error);
      const failed = await getNavigationBarContents(env, false, undefined, ctx, env, "en");
      expect(failed.nowCard.raid).toEqual({ status: "error" });
      expect(failed.nowCard.event).toEqual({ status: "success", data: null });
      expect(mockedCaptureServerError).toHaveBeenCalledWith(error, {
        view: "navigation_now_card",
        part: "raid",
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it("reports a failed source as a failure of its own part and keeps the rest of the navigation", async () => {
    const error = new Error("timeline unavailable");
    mockedNowEvents.mockRejectedValue(error);

    const contents = await getNavigationBarContents(env, false, 1, ctx);

    expect(contents.nowCard.event).toEqual({ status: "error" });
    expect(contents.nowCard.raid).toEqual({ status: "success", data: null });
    expect(contents.hasUnconsumedCoupons).toBe(true);
    expect(logger.error).toHaveBeenCalledWith("Failed to load navigation now card", error, { part: "event" });
    expect(mockedCaptureServerError).toHaveBeenCalledWith(error, { view: "navigation_now_card", part: "event" });
  });
});

describe("navigation now card on an English page", () => {
  const event = {
    uid: "e1",
    contentType: "event",
    contentUid: "700",
    runType: "first",
    name: "여름의 약속",
    nameI18n: { ko: "여름의 약속" },
    imageUrl: null,
    imageBlurhash: null,
    startAt: "2000-01-01T00:00:00.000Z",
    endAt: "2999-01-01T00:00:00.000Z",
  };
  const mockedNamer = getEventNamer as jest.MockedFunction<typeof getEventNamer>;
  const readTranslated = () => getNavigationBarContents(env, false, 1, ctx, env, "en");

  beforeEach(() => {
    mockedNowEvents.mockResolvedValue([event] as never);
  });

  it("fails the event part, not the Korean name, when the English names cannot be read", async () => {
    const error = new Error("names unavailable");
    mockedNamer.mockRejectedValue(error);

    const contents = await readTranslated();

    expect(contents.nowCard.event).toEqual({ status: "error" });
    expect(contents.nowCard.raid).toEqual({ status: "success", data: null });
    expect(contents.hasUnconsumedCoupons).toBe(true);
    expect(mockedCaptureServerError).toHaveBeenCalledWith(error, { view: "navigation_now_card", part: "event" });
  });

  it("shows an event without an English or Japanese name as unnamed", async () => {
    mockedNamer.mockResolvedValue((row) =>
      composeContentName(
        row,
        {
          events: new Map(),
          miniEvents: new Map(),
          miniStories: new Map(),
          mainStoryParts: new Map(),
          campaigns: new Map(),
          drills: new Map(),
          raidBosses: new Map(),
          raidScheduleBosses: new Map(),
        },
        "en",
      ),
    );

    const contents = await readTranslated();

    expect(contents.nowCard.event).toMatchObject({ status: "success", data: { translatedName: "Name unavailable" } });
  });
});

describe("navigation view composition", () => {
  it("keeps user-specific status outside the shared navigation cache", async () => {
    const [userA, userB] = await Promise.all([
      getNavigationBarContents(env, false, 1, ctx),
      getNavigationBarContents(env, false, 2, ctx),
    ]);

    expect(userA).toMatchObject({
      hasUnconsumedCoupons: true,
      hasUnreadFeedbackReplies: false,
      unreadNotificationCount: 2,
      canUseChat: true,
      canUseTimelineExtractor: true,
    });
    expect(userB).toMatchObject({
      hasUnconsumedCoupons: false,
      hasUnreadFeedbackReplies: true,
      unreadNotificationCount: 7,
      canUseChat: false,
      canUseTimelineExtractor: false,
    });
    expect(mockedGetPersonalNavigationState).toHaveBeenNthCalledWith(1, env, 1, { ctx });
    expect(mockedGetPersonalNavigationState).toHaveBeenNthCalledWith(2, env, 2, { ctx });
  });

  it("does not query or reuse personal state for a signed-out viewer", async () => {
    const guest = await getNavigationBarContents(env, false, undefined, ctx);

    expect(guest).toMatchObject({
      hasUnconsumedCoupons: false,
      hasUnreadFeedbackReplies: false,
      unreadNotificationCount: 0,
      canUseChat: false,
      canUseTimelineExtractor: false,
    });
    expect(mockedGetPersonalNavigationState).not.toHaveBeenCalled();
  });

  it("uses automatic menu states and reports badge lookup failures without exposing the error", async () => {
    const error = new Error("badge table unavailable");
    mockedFetchRouteCached.mockImplementation(async (_env, _ctx, key, loader) => {
      if (key === "route::navigation-menu-badges::1::all") throw error;
      return loader();
    });

    const contents = await getNavigationBarContents(env, false, 1, ctx);

    expect(contents.menuBadgeOverrides).toEqual({});
    expect(contents.hasUnconsumedCoupons).toBe(true);
    expect(contents.unreadNotificationCount).toBe(2);
    expect(logger.error).toHaveBeenCalledWith("Failed to load navigation menu badges", error, {
      operation: "list",
    });
    expect(mockedCaptureServerError).toHaveBeenCalledWith(error, {
      view: "navigation_menu_badges",
      operation: "list",
    });
  });

  it("drops an over-length stored label, keeps the dot override, and logs a warning", async () => {
    mockedGetNavigationMenuBadges.mockResolvedValue([
      {
        menuId: "raids",
        labelMode: "custom",
        label: "열두글자라벨테스트문자예!",
        redDotMode: "show",
        startsAt: null,
        endsAt: null,
      },
    ]);

    const contents = await getNavigationBarContents(env, false, 1, ctx);

    expect(contents.menuBadgeOverrides.raids).toMatchObject({
      labelMode: "auto",
      label: null,
      redDotMode: "show",
    });
    expect(logger.warn).toHaveBeenCalledWith("Ignored invalid navigation menu badge data", {
      operation: "resolve",
      menuId: "raids",
      reason: "invalid-label",
    });
  });

  it("logs invalid badge fields and uses automatic values without applying unsafe settings", async () => {
    mockedGetNavigationMenuBadges.mockResolvedValue([
      {
        menuId: "raids",
        labelMode: "hidden",
        label: "stale label",
        redDotMode: "show",
        startsAt: null,
        endsAt: null,
      },
      {
        menuId: "students",
        labelMode: "custom",
        label: "정상 라벨",
        redDotMode: "future-mode" as "auto",
        startsAt: "2026-10-01T00:00:00.000Z",
        endsAt: null,
      },
    ]);
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date("2026-09-27T00:00:00.000Z"));
      const contents = await getNavigationBarContents(env, false, 1, ctx);

      expect(contents.menuBadgeOverrides.raids).toMatchObject({
        labelMode: "auto",
        label: null,
        redDotMode: "show",
      });
      expect(contents.menuBadgeOverrides.students).toBeUndefined();
      expect(logger.warn).toHaveBeenCalledWith("Ignored invalid navigation menu badge data", {
        operation: "resolve",
        menuId: "raids",
        reason: "invalid-label",
      });
      expect(logger.warn).toHaveBeenCalledWith("Ignored invalid navigation menu badge data", {
        operation: "resolve",
        menuId: "students",
        reason: "invalid-mode",
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it("reevaluates a cached badge against the current time after its end", async () => {
    const cachedBadge = {
      menuId: "raids",
      labelMode: "custom" as const,
      label: "새 시즌",
      redDotMode: "show" as const,
      startsAt: null,
      endsAt: "2026-09-28T00:00:00.000Z",
    };
    mockedFetchRouteCached.mockImplementation(async (_env, _ctx, key, loader) => {
      if (key === "route::navigation-menu-badges::1::all") {
        return [cachedBadge] as Awaited<ReturnType<typeof loader>>;
      }
      return loader();
    });
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date("2026-09-27T23:59:59.999Z"));
      const beforeEnd = await getNavigationBarContents(env, false, 1, ctx);
      jest.setSystemTime(new Date("2026-09-28T00:00:00.000Z"));
      const afterEnd = await getNavigationBarContents(env, false, 1, ctx);

      expect(beforeEnd.menuBadgeOverrides.raids).toMatchObject({ labelMode: "custom", label: "새 시즌" });
      expect(afterEnd.menuBadgeOverrides).toEqual({});
    } finally {
      jest.useRealTimers();
    }
  });
});
