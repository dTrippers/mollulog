import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fetchLazySourceCachedBatch, fetchSourceCached } from "~/lib/cache";
import { syncEventContentsList } from "~/models/event-content";
import { getFurnitureCatalogSource, getTranslatedFurnitureCatalogSource } from "~/models/furniture-catalog";
import { getStudentGearData, getStudentSkillCosts } from "~/models/growth-resource";
import { getItemCatalogResources } from "~/models/item-catalog";
import { getMainStories, getTranslatedMainStories } from "~/models/main-story";
import { publishPendingOcrOutbox, reconcileOcrJobs } from "~/models/ocr-job";
import { migrateProvisionalFavorites } from "~/models/provisional-favorite-migration.server";
import { warmKoreanRaidCache } from "~/models/raid-season.server";
import { collectRaidVideos } from "~/models/raid-video-collection.server";
import { getRecruitTicketSource } from "~/models/recruit-ticket";
import { warmRecruitmentPagesCache } from "~/models/recruitment-pages.server";
import { getAllStudentsFavoriteItems } from "~/models/resource";
import { getCampaignFarmingStages } from "~/models/stage";
import { getAllStudents, getStudentSkillItemsBatch, syncRawStudents } from "~/models/student";
import { syncStudentDirectory } from "~/models/student-directory";
import { syncTimelineContentsFromSources } from "~/models/timeline-auto-sync.server";
import { syncAllTimelineContentsMeta } from "~/models/timeline-content.server";
import { syncYoutubeCommunityPosts } from "~/models/youtube";
import { warmActiveUpcomingEventContent } from "~/views/events";

jest.mock("~/models/main-story", () => ({
  getMainStories: jest.fn(),
  getTranslatedMainStories: jest.fn(),
}));

jest.mock("~/models/ocr-job", () => ({
  publishPendingOcrOutbox: jest.fn(),
  reconcileOcrJobs: jest.fn(),
}));

jest.mock("~/models/resource", () => ({
  getAllStudentsFavoriteItems: jest.fn(),
}));

jest.mock("~/models/student", () => ({
  getAllStudents: jest.fn(),
  getStudentSkillItemsBatch: jest.fn(),
  syncRawStudents: jest.fn(),
}));

jest.mock("~/models/student-directory", () => ({
  syncStudentDirectory: jest.fn(),
}));

jest.mock("~/models/timeline-content.server", () => ({
  syncAllTimelineContentsMeta: jest.fn(),
}));

jest.mock("~/models/timeline-auto-sync.server", () => ({
  syncTimelineContentsFromSources: jest.fn(),
}));

jest.mock("~/models/youtube", () => ({
  syncYoutubeCommunityPosts: jest.fn(),
}));

jest.mock("~/models/event-content", () => ({
  syncEventContentsList: jest.fn(),
}));

jest.mock("~/views/events", () => ({
  refreshTranslatedEventShopContent: jest.fn(),
  warmActiveUpcomingEventContent: jest.fn(),
}));

jest.mock("~/models/item-catalog", () => ({
  getItemCatalogResources: jest.fn(),
  getTranslatedItemCatalogNames: jest.fn(),
}));

jest.mock("~/models/furniture-catalog", () => ({
  getFurnitureCatalogSource: jest.fn(),
  getTranslatedFurnitureCatalogSource: jest.fn(),
}));

jest.mock("~/models/raid", () => ({
  getTranslatedRaidBossNames: jest.fn(),
}));

jest.mock("~/models/timeline-content-names", () => ({
  getTranslatedTimelineContentNames: jest.fn(),
}));

jest.mock("~/models/stage", () => ({
  getCampaignFarmingStages: jest.fn(),
  getTranslatedCampaignStageNames: jest.fn(),
}));

jest.mock("~/models/recruit-ticket", () => ({
  getRecruitTicketSource: jest.fn(),
}));

jest.mock("~/models/growth-resource", () => ({
  getStudentGearData: jest.fn(),
  getStudentSkillCosts: jest.fn(),
}));

jest.mock("~/models/recruitment-pages.server", () => ({
  warmRecruitmentPagesCache: jest.fn(),
}));

jest.mock("~/models/provisional-favorite-migration.server", () => ({
  migrateProvisionalFavorites: jest.fn(),
}));

jest.mock("~/models/raid-video-collection.server", () => ({
  collectRaidVideos: jest.fn(),
}));

jest.mock("~/models/raid-season.server", () => ({
  warmKoreanRaidCache: jest.fn(),
}));

const mockLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

jest.mock("~/lib/observability.server", () => ({
  getLogger: jest.fn(() => mockLogger),
}));

import { runScheduledJobs } from "~/jobs/scheduled";

const SOURCE_WARM_MARKER_KEY = "source::cron-source-warm::v1::name=students-events";
const SOURCE_FORCED_REFRESH_MARKER_KEY = "source::cron-source-refresh::v1::name=baql-sources";
const TRANSLATED_SOURCE_REFRESH_MARKER_KEY = "source::cron-source-refresh::v3::language=en::name=baql-sources";

const TIMELINE_AUTO_SYNC_MARKER_KEY = "source::cron-timeline-auto-sync::v1::name=timeline-contents";
const YOUTUBE_SYNC_MARKER_KEY = "source::cron-youtube-sync::v1::name=youtube-community-posts";

const mockedSyncTimelineContentsFromSources = syncTimelineContentsFromSources as jest.MockedFunction<
  typeof syncTimelineContentsFromSources
>;
const mockedSyncYoutubeCommunityPosts = syncYoutubeCommunityPosts as jest.MockedFunction<
  typeof syncYoutubeCommunityPosts
>;
const mockedSyncRawStudents = syncRawStudents as jest.MockedFunction<typeof syncRawStudents>;
const mockedSyncStudentDirectory = syncStudentDirectory as jest.MockedFunction<typeof syncStudentDirectory>;
const mockedGetAllStudents = getAllStudents as jest.MockedFunction<typeof getAllStudents>;
const mockedGetStudentSkillItemsBatch = getStudentSkillItemsBatch as jest.MockedFunction<
  typeof getStudentSkillItemsBatch
>;
const mockedSyncAllTimelineContentsMeta = syncAllTimelineContentsMeta as jest.MockedFunction<
  typeof syncAllTimelineContentsMeta
>;
const mockedGetMainStories = getMainStories as jest.MockedFunction<typeof getMainStories>;
const mockedPublishPendingOcrOutbox = publishPendingOcrOutbox as jest.MockedFunction<typeof publishPendingOcrOutbox>;
const mockedReconcileOcrJobs = reconcileOcrJobs as jest.MockedFunction<typeof reconcileOcrJobs>;
const mockedGetAllStudentsFavoriteItems = getAllStudentsFavoriteItems as jest.MockedFunction<
  typeof getAllStudentsFavoriteItems
>;
const mockedSyncEventContentsList = syncEventContentsList as jest.MockedFunction<typeof syncEventContentsList>;
const mockedWarmActiveUpcomingEventContent = warmActiveUpcomingEventContent as jest.MockedFunction<
  typeof warmActiveUpcomingEventContent
>;
const mockedGetItemCatalogResources = getItemCatalogResources as jest.MockedFunction<typeof getItemCatalogResources>;
const mockedGetFurnitureCatalogSource = getFurnitureCatalogSource as jest.MockedFunction<
  typeof getFurnitureCatalogSource
>;
const mockedGetCampaignFarmingStages = getCampaignFarmingStages as jest.MockedFunction<typeof getCampaignFarmingStages>;
const mockedGetRecruitTicketSource = getRecruitTicketSource as jest.MockedFunction<typeof getRecruitTicketSource>;
const mockedGetStudentGearData = getStudentGearData as jest.MockedFunction<typeof getStudentGearData>;
const mockedGetStudentSkillCosts = getStudentSkillCosts as jest.MockedFunction<typeof getStudentSkillCosts>;
const mockedWarmRecruitmentPagesCache = warmRecruitmentPagesCache as jest.MockedFunction<
  typeof warmRecruitmentPagesCache
>;
const mockedWarmRaidCache = warmKoreanRaidCache as jest.MockedFunction<typeof warmKoreanRaidCache>;
const mockedMigrateProvisionalFavorites = migrateProvisionalFavorites as jest.MockedFunction<
  typeof migrateProvisionalFavorites
>;
const mockedCollectRaidVideos = collectRaidVideos as jest.MockedFunction<typeof collectRaidVideos>;

function createEnv(markers: Record<string, string | null> = {}) {
  const kv = {
    get: jest.fn(async (key: string) => markers[key] ?? null),
    put: jest.fn(async (_key: string, _value: string, _opts?: { expirationTtl?: number }) => undefined),
    delete: jest.fn(async (_key: string) => undefined),
    list: jest.fn(async (_opts?: { prefix?: string; cursor?: string }) => ({ keys: [], list_complete: true })),
  };

  return {
    env: { KV_CACHE: kv } as unknown as Env,
    kv,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedSyncTimelineContentsFromSources.mockResolvedValue();
  mockedSyncYoutubeCommunityPosts.mockResolvedValue({ synced: 0 });
  mockedSyncRawStudents.mockResolvedValue([]);
  mockedSyncStudentDirectory.mockResolvedValue([]);
  mockedGetAllStudents.mockResolvedValue([{ uid: "10000" }, { uid: "10001" }] as Awaited<
    ReturnType<typeof getAllStudents>
  >);
  mockedGetStudentSkillItemsBatch.mockResolvedValue(new Map());
  mockedGetStudentGearData.mockResolvedValue(new Map());
  mockedGetStudentSkillCosts.mockResolvedValue(new Map());
  mockedWarmRecruitmentPagesCache.mockResolvedValue(undefined);
  mockedWarmRaidCache.mockResolvedValue([]);
  mockedGetMainStories.mockResolvedValue([]);
  mockedGetAllStudentsFavoriteItems.mockResolvedValue([]);
  mockedSyncAllTimelineContentsMeta.mockResolvedValue([]);
  mockedSyncEventContentsList.mockResolvedValue([]);
  mockedWarmActiveUpcomingEventContent.mockResolvedValue();
  mockedGetItemCatalogResources.mockResolvedValue([]);
  mockedGetFurnitureCatalogSource.mockResolvedValue({ furnitures: [], themes: [] });
  mockedGetCampaignFarmingStages.mockResolvedValue([]);
  mockedGetRecruitTicketSource.mockResolvedValue({ products: [], pools: [], items: {}, productItemUids: [] });
  mockedReconcileOcrJobs.mockResolvedValue();
  mockedPublishPendingOcrOutbox.mockResolvedValue(0);
  mockedMigrateProvisionalFavorites.mockResolvedValue();
  mockedCollectRaidVideos.mockResolvedValue({ status: "skipped" });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("runScheduledJobs", () => {
  it("runs only OCR maintenance for the per-minute cron", async () => {
    const { env } = createEnv();
    const ctx = {} as ExecutionContext;

    await runScheduledJobs(env, ctx, { cron: "* * * * *" });

    expect(mockedReconcileOcrJobs).toHaveBeenCalledWith(env, { ctx });
    expect(mockedPublishPendingOcrOutbox).toHaveBeenCalledWith(env, 50, { ctx });
    expect(mockedReconcileOcrJobs.mock.invocationCallOrder[0]).toBeLessThan(
      mockedPublishPendingOcrOutbox.mock.invocationCallOrder[0],
    );
    expect(mockedSyncYoutubeCommunityPosts).not.toHaveBeenCalled();
    expect(mockedSyncRawStudents).not.toHaveBeenCalled();
    expect(mockedMigrateProvisionalFavorites).not.toHaveBeenCalled();
    expect(mockedCollectRaidVideos).not.toHaveBeenCalled();
  });

  it("runs scheduled sync jobs", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env, kv } = createEnv();
    const ctx = {} as ExecutionContext;

    await runScheduledJobs(env, ctx);

    expect(mockedSyncRawStudents).toHaveBeenCalledWith(env, true);
    expect(mockedSyncStudentDirectory).toHaveBeenCalledWith(env, true);
    expect(mockedSyncStudentDirectory).toHaveBeenCalledWith(env, true, "en");
    expect(mockedWarmRecruitmentPagesCache).toHaveBeenCalledWith(env, true);
    expect(mockedWarmRaidCache).toHaveBeenCalledWith(env, true, ctx);
    expect(mockedGetMainStories).toHaveBeenCalledWith(env, true);
    expect(mockedGetAllStudentsFavoriteItems).toHaveBeenCalledWith(env, true);
    expect(mockedSyncAllTimelineContentsMeta).toHaveBeenCalledWith(env, true, { ctx });
    expect(mockedSyncEventContentsList).toHaveBeenCalledWith(env, true);
    expect(mockedGetAllStudents).toHaveBeenCalledWith(env, true);
    expect(mockedGetStudentSkillItemsBatch).toHaveBeenCalledWith(env, ["10000", "10001"], false);
    expect(mockedGetStudentGearData).toHaveBeenCalledWith(env, ["10000", "10001"], false);
    expect(mockedGetStudentSkillCosts).toHaveBeenCalledWith(env, ["10000", "10001"], false);
    expect(mockedWarmActiveUpcomingEventContent).toHaveBeenCalledWith(env, false, expect.anything());
    expect(mockedGetItemCatalogResources).toHaveBeenCalledWith(env, true);
    expect(mockedGetFurnitureCatalogSource).toHaveBeenCalledWith(env, true);
    expect(mockedGetCampaignFarmingStages).toHaveBeenCalledWith(env, true);
    expect(mockedGetRecruitTicketSource).toHaveBeenCalledWith(env, true);
    expect(mockedMigrateProvisionalFavorites).toHaveBeenCalledWith(env, ctx);
    expect(mockedCollectRaidVideos).toHaveBeenCalledWith(env, { ctx });
    expect(kv.put).toHaveBeenCalledWith(
      SOURCE_WARM_MARKER_KEY,
      JSON.stringify({ _ver: 2, data: true, cachedAt: now }),
      { expirationTtl: 30 * 24 * 60 * 60 },
    );
    expect(kv.put).toHaveBeenCalledWith(
      SOURCE_FORCED_REFRESH_MARKER_KEY,
      JSON.stringify({ _ver: 2, data: true, cachedAt: now }),
      { expirationTtl: 30 * 24 * 60 * 60 },
    );
    expect(kv.put).toHaveBeenCalledWith(
      TRANSLATED_SOURCE_REFRESH_MARKER_KEY,
      JSON.stringify({ _ver: 2, data: true, cachedAt: now }),
      { expirationTtl: 30 * 24 * 60 * 60 },
    );
  });

  it("keeps the Korean source refresh complete when an English source fails, and retries only the English ones", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.mocked(getTranslatedFurnitureCatalogSource).mockRejectedValueOnce(new Error("BAQL failed"));
    const { env, kv } = createEnv();

    await expect(runScheduledJobs(env, {} as ExecutionContext)).rejects.toThrow();

    const markers = kv.put.mock.calls.map(([key]) => key);
    expect(markers).toContain(SOURCE_FORCED_REFRESH_MARKER_KEY);
    expect(markers).not.toContain(TRANSLATED_SOURCE_REFRESH_MARKER_KEY);
  });

  describe("when KV is too slow to save a cache value", () => {
    const gearKeys = ["10000", "10001"].map((uid) => `source::student-gear-data::v1::uid=${uid}`);
    const storiesKey = "source::main-story::v2::all";

    /** An env whose KV stores values, and whose operations on the keys in `slow` never answer. */
    function createStoringEnv() {
      const { env, kv } = createEnv();
      const store = new Map<string, string>();
      const slow = { get: new Set<string>(), put: new Set<string>() };
      kv.get.mockImplementation((key) =>
        slow.get.has(key) ? new Promise<string | null>(() => undefined) : Promise.resolve(store.get(key) ?? null),
      );
      kv.put.mockImplementation((key, value) => {
        if (slow.put.has(key)) return new Promise<undefined>(() => undefined);
        store.set(key, value);
        return Promise.resolve(undefined);
      });
      return { env, store, slow };
    }

    async function runTick(env: Env) {
      const run = runScheduledJobs(env, {} as ExecutionContext);
      await jest.advanceTimersByTimeAsync(30_000);
      await run;
    }

    beforeEach(() => {
      jest.useFakeTimers();
      jest.spyOn(console, "error").mockImplementation(() => undefined);
      mockedGetStudentGearData.mockImplementation(
        (env, _uids, forceRefresh) =>
          fetchLazySourceCachedBatch(
            env,
            gearKeys.map((dataKey) => ({ key: dataKey, dataKey })),
            async (keys) => new Map(keys.map((key) => [key, {}])),
            60 * 60 * 24,
            forceRefresh,
          ) as unknown as ReturnType<typeof getStudentGearData>,
      );
      mockedGetMainStories.mockImplementation((env, forceRefresh) =>
        fetchSourceCached(env, storiesKey, async () => [], forceRefresh),
      );
    });

    it("warms again on the next cron after a read timeout left a key unsaved", async () => {
      const { env, store, slow } = createStoringEnv();
      slow.get.add(gearKeys[0]);

      await runTick(env);
      expect(store.has(gearKeys[0])).toBe(false);
      expect(store.has(SOURCE_WARM_MARKER_KEY)).toBe(false);
      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.stringContaining("Cache values were not saved"),
        expect.objectContaining({ marker: SOURCE_WARM_MARKER_KEY, lostWrites: 1 }),
      );

      slow.get.clear();
      await jest.advanceTimersByTimeAsync(10 * 60 * 1000);
      await runTick(env);
      expect(store.has(gearKeys[0])).toBe(true);
      expect(store.has(SOURCE_WARM_MARKER_KEY)).toBe(true);

      // The window is recorded now, so the third cron skips the work.
      await jest.advanceTimersByTimeAsync(10 * 60 * 1000);
      await runTick(env);
      expect(mockedGetStudentGearData).toHaveBeenCalledTimes(2);
    });

    it("refreshes again on the next cron after a forced write timed out", async () => {
      const { env, store, slow } = createStoringEnv();
      slow.put.add(storiesKey);

      await runTick(env);
      expect(store.has(SOURCE_FORCED_REFRESH_MARKER_KEY)).toBe(false);

      slow.put.clear();
      await jest.advanceTimersByTimeAsync(10 * 60 * 1000);
      await runTick(env);
      expect(store.has(storiesKey)).toBe(true);
      expect(store.has(SOURCE_FORCED_REFRESH_MARKER_KEY)).toBe(true);
    });

    it.each([
      "en",
      "ja",
    ] as const)("refreshes the %s sources again after one of their writes timed out", async (language) => {
      const markerKey = `source::cron-source-refresh::v3::language=${language}::name=baql-sources`;
      const translatedKey = `source::main-story::v2::all:${language}`;
      jest
        .mocked(getTranslatedMainStories)
        .mockImplementation((env, language, forceRefresh) =>
          fetchSourceCached(env, `source::main-story::v2::all:${language}`, async () => [], forceRefresh),
        );
      const { env, store, slow } = createStoringEnv();
      slow.put.add(translatedKey);

      await runTick(env);
      expect(store.has(markerKey)).toBe(false);

      slow.put.clear();
      await jest.advanceTimersByTimeAsync(10 * 60 * 1000);
      await runTick(env);
      expect(store.has(translatedKey)).toBe(true);
      expect(store.has(markerKey)).toBe(true);
    });
  });

  it("skips per-uid source warming when its marker is fresh but still forces the hourly BAQL refresh", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env, kv } = createEnv({
      [SOURCE_WARM_MARKER_KEY]: JSON.stringify({ _ver: 2, data: true, cachedAt: now - 30 * 60 * 1000 }),
    });

    await runScheduledJobs(env, {} as ExecutionContext);

    expect(kv.get).toHaveBeenCalledWith(SOURCE_WARM_MARKER_KEY);
    expect(kv.put).not.toHaveBeenCalledWith(SOURCE_WARM_MARKER_KEY, expect.anything(), expect.anything());
    expect(mockedGetAllStudents).not.toHaveBeenCalled();
    expect(mockedGetStudentSkillItemsBatch).not.toHaveBeenCalled();
    expect(mockedGetStudentGearData).not.toHaveBeenCalled();
    expect(mockedGetStudentSkillCosts).not.toHaveBeenCalled();
    expect(mockedWarmActiveUpcomingEventContent).not.toHaveBeenCalled();
    expect(mockedSyncRawStudents).toHaveBeenCalledWith(env, true);
    expect(mockedSyncEventContentsList).toHaveBeenCalledWith(env, true);
  });

  it("skips the hourly forced BAQL refresh when its marker is fresh but still runs per-uid source warming", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env } = createEnv({
      [SOURCE_FORCED_REFRESH_MARKER_KEY]: JSON.stringify({ _ver: 2, data: true, cachedAt: now - 30 * 60 * 1000 }),
    });

    await runScheduledJobs(env, {} as ExecutionContext);

    expect(mockedSyncRawStudents).not.toHaveBeenCalled();
    expect(mockedSyncStudentDirectory).not.toHaveBeenCalledWith(env, true);
    expect(mockedWarmRecruitmentPagesCache).not.toHaveBeenCalled();
    expect(mockedWarmRaidCache).not.toHaveBeenCalled();
    expect(mockedGetMainStories).not.toHaveBeenCalled();
    expect(mockedGetAllStudentsFavoriteItems).not.toHaveBeenCalled();
    expect(mockedSyncAllTimelineContentsMeta).not.toHaveBeenCalled();
    expect(mockedSyncEventContentsList).not.toHaveBeenCalled();
    expect(mockedGetItemCatalogResources).not.toHaveBeenCalled();
    expect(mockedGetFurnitureCatalogSource).not.toHaveBeenCalled();
    expect(mockedGetCampaignFarmingStages).not.toHaveBeenCalled();
    expect(mockedGetRecruitTicketSource).not.toHaveBeenCalled();
    expect(mockedGetAllStudents).toHaveBeenCalledWith(env, true);
    expect(mockedGetStudentSkillItemsBatch).toHaveBeenCalledWith(env, ["10000", "10001"], false);
    expect(mockedGetStudentSkillCosts).toHaveBeenCalledWith(env, ["10000", "10001"], false);
  });

  it("runs per-uid source warming and updates the cron marker when the marker is stale", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env, kv } = createEnv({
      [SOURCE_WARM_MARKER_KEY]: JSON.stringify({ _ver: 2, data: true, cachedAt: now - 61 * 60 * 1000 }),
    });

    await runScheduledJobs(env, {} as ExecutionContext);

    expect(kv.put).toHaveBeenCalledWith(
      SOURCE_WARM_MARKER_KEY,
      JSON.stringify({ _ver: 2, data: true, cachedAt: now }),
      { expirationTtl: 30 * 24 * 60 * 60 },
    );
    expect(mockedGetAllStudents).toHaveBeenCalledWith(env, true);
    expect(mockedGetStudentSkillItemsBatch).toHaveBeenCalledWith(env, ["10000", "10001"], false);
    expect(mockedGetStudentGearData).toHaveBeenCalledWith(env, ["10000", "10001"], false);
    expect(mockedGetStudentSkillCosts).toHaveBeenCalledWith(env, ["10000", "10001"], false);
    expect(mockedWarmActiveUpcomingEventContent).toHaveBeenCalledWith(env, false, expect.anything());
  });

  it("does not record the warm marker when the periodic warm fails", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    mockedGetStudentGearData.mockRejectedValue(new Error("gear warm failed"));
    const { env, kv } = createEnv();

    await expect(runScheduledJobs(env, {} as ExecutionContext)).rejects.toThrow("One or more scheduled jobs failed");

    // Warm was attempted but failed, so the window marker must not be written —
    // the next cron retries instead of skipping for the full window.
    expect(mockedGetStudentGearData).toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalledWith(SOURCE_WARM_MARKER_KEY, expect.anything(), expect.anything());
  });

  it("syncs timeline contents once an hour and records the marker", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env, kv } = createEnv();

    await runScheduledJobs(env);

    expect(mockedSyncTimelineContentsFromSources).toHaveBeenCalledTimes(1);
    expect(kv.put).toHaveBeenCalledWith(
      TIMELINE_AUTO_SYNC_MARKER_KEY,
      JSON.stringify({ _ver: 2, data: true, cachedAt: now }),
      { expirationTtl: 30 * 24 * 60 * 60 },
    );
  });

  it("skips the timeline sync while its marker is fresh", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env } = createEnv({
      [TIMELINE_AUTO_SYNC_MARKER_KEY]: JSON.stringify({ _ver: 2, data: true, cachedAt: now }),
    });

    await runScheduledJobs(env);

    expect(mockedSyncTimelineContentsFromSources).not.toHaveBeenCalled();
  });

  it("does not record the marker when the timeline sync fails, so the next cron retries", async () => {
    const { env, kv } = createEnv();
    mockedSyncTimelineContentsFromSources.mockRejectedValue(new Error("sync failed"));

    await expect(runScheduledJobs(env)).rejects.toThrow("One or more scheduled jobs failed");

    expect(kv.put).not.toHaveBeenCalledWith(TIMELINE_AUTO_SYNC_MARKER_KEY, expect.anything(), expect.anything());
  });

  it("does not run the timeline sync on the per-minute cron", async () => {
    const { env } = createEnv();

    await runScheduledJobs(env, undefined, { cron: "* * * * *" });

    expect(mockedSyncTimelineContentsFromSources).not.toHaveBeenCalled();
  });

  it("syncs YouTube posts and records the hourly marker when the marker is missing", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env, kv } = createEnv();
    const ctx = {} as ExecutionContext;

    await runScheduledJobs(env, ctx);

    expect(mockedSyncYoutubeCommunityPosts).toHaveBeenCalledWith(env, ctx);
    expect(kv.put).toHaveBeenCalledWith(
      YOUTUBE_SYNC_MARKER_KEY,
      JSON.stringify({ _ver: 2, data: true, cachedAt: now }),
      { expirationTtl: 30 * 24 * 60 * 60 },
    );
  });

  it("skips the YouTube sync while its marker is fresh", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env, kv } = createEnv({
      [YOUTUBE_SYNC_MARKER_KEY]: JSON.stringify({ _ver: 2, data: true, cachedAt: now - 59 * 60 * 1000 }),
    });

    await runScheduledJobs(env, {} as ExecutionContext);

    expect(mockedSyncYoutubeCommunityPosts).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalledWith(YOUTUBE_SYNC_MARKER_KEY, expect.anything(), expect.anything());
  });

  it("runs the YouTube sync once its marker is older than an hour", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env, kv } = createEnv({
      [YOUTUBE_SYNC_MARKER_KEY]: JSON.stringify({ _ver: 2, data: true, cachedAt: now - 61 * 60 * 1000 }),
    });

    await runScheduledJobs(env, {} as ExecutionContext);

    expect(mockedSyncYoutubeCommunityPosts).toHaveBeenCalledTimes(1);
    expect(kv.put).toHaveBeenCalledWith(
      YOUTUBE_SYNC_MARKER_KEY,
      JSON.stringify({ _ver: 2, data: true, cachedAt: now }),
      { expirationTtl: 30 * 24 * 60 * 60 },
    );
  });

  it("records the YouTube marker on failure and reports the failure as a warning without failing the run", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    mockedSyncYoutubeCommunityPosts.mockRejectedValue(new Error("youtube failed"));
    const { env, kv } = createEnv();

    await expect(runScheduledJobs(env, {} as ExecutionContext)).resolves.toBeUndefined();

    expect(mockedSyncYoutubeCommunityPosts).toHaveBeenCalledTimes(1);
    // The failed attempt still holds the window, so the next 10-minute cron does not retry it.
    expect(kv.put).toHaveBeenCalledWith(
      YOUTUBE_SYNC_MARKER_KEY,
      JSON.stringify({ _ver: 2, data: true, cachedAt: now }),
      { expirationTtl: 30 * 24 * 60 * 60 },
    );
    expect(mockLogger.error).not.toHaveBeenCalled();
    expect(mockLogger.warn).toHaveBeenCalledWith(
      "Scheduled job failed softly",
      expect.objectContaining({
        scheduledJob: "syncYoutubeCommunityPosts",
        error: expect.objectContaining({ message: "youtube failed" }),
      }),
    );
    expect(mockedSyncAllTimelineContentsMeta).toHaveBeenCalledTimes(1);
    expect(mockedSyncRawStudents).toHaveBeenCalledTimes(1);
  });

  it("does not retry the YouTube sync on the next cron after a failed attempt", async () => {
    const firstTick = 1_800_000_000_000;
    const dateNow = jest.spyOn(Date, "now").mockReturnValue(firstTick);
    mockedSyncYoutubeCommunityPosts.mockRejectedValue(new Error("youtube failed"));
    const store = new Map<string, string>();
    const { env, kv } = createEnv();
    kv.get.mockImplementation(async (key: string) => store.get(key) ?? null);
    kv.put.mockImplementation(async (key: string, value: string) => {
      store.set(key, value);
    });

    await runScheduledJobs(env, {} as ExecutionContext);
    dateNow.mockReturnValue(firstTick + 10 * 60 * 1000);
    await runScheduledJobs(env, {} as ExecutionContext);

    expect(mockedSyncYoutubeCommunityPosts).toHaveBeenCalledTimes(1);
  });

  it("reports other scheduled job failures as errors and fails the run", async () => {
    mockedSyncTimelineContentsFromSources.mockRejectedValue(new Error("timeline failed"));
    const { env } = createEnv();

    await expect(runScheduledJobs(env, {} as ExecutionContext)).rejects.toThrow("One or more scheduled jobs failed");
    expect(mockLogger.error).toHaveBeenCalledWith("Scheduled job failed", expect.any(Error), {
      scheduledJob: "syncTimelineContents",
    });
    expect(mockLogger.warn).not.toHaveBeenCalled();
  });

  it("raises a scheduled job failure when the student directory refresh fails", async () => {
    mockedSyncStudentDirectory.mockRejectedValue(new Error("student directory failed"));
    const { env } = createEnv();

    await expect(runScheduledJobs(env, {} as ExecutionContext)).rejects.toThrow("One or more scheduled jobs failed");
    expect(mockedSyncStudentDirectory).toHaveBeenCalledWith(env, true);
  });
});
