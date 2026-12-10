import { beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("~/db/postgres/raid-videos", () => ({
  addRaidVideoChannels: jest.fn(),
  fillRaidVideoDetails: jest.fn(),
  findOpenRaidVideoCollectionRun: jest.fn(),
  findStoredRaidVideos: jest.fn(),
  listRaidVideoChannels: jest.fn(),
  listRaidVideosForDescriptionParties: jest.fn(),
  listRaidVideosToClassify: jest.fn(),
  listRaidVideosToRankMatch: jest.fn(),
  saveRaidVideoClassifications: jest.fn(),
  saveRaidVideoCollectionProgress: jest.fn(),
  saveRaidVideoDescriptionParties: jest.fn(),
  saveRaidVideoRankMatches: jest.fn(),
  saveRaidVideoTlSearchBlock: jest.fn(),
  startRaidVideoCollectionRun: jest.fn(),
  updateRaidVideoChannelUploads: jest.fn(),
  upsertRaidVideos: jest.fn(),
}));

jest.mock("~/lib/cache", () => ({
  cacheKey: jest.fn(() => "marker"),
  cacheQuery: jest.fn(() => ""),
  isKvCacheWindowFresh: jest.fn(),
  markKvCacheWindow: jest.fn(),
}));

jest.mock("~/models/raid", () => ({
  getAllRaidSchedules: jest.fn(),
}));

jest.mock("~/lib/raid-videos/baql.server", () => ({
  fetchRaidVideoStudentNames: jest.fn(),
}));

jest.mock("~/lib/raid-videos/rank-match.server", () => {
  const actual = jest.requireActual<typeof import("~/lib/raid-videos/rank-match.server")>(
    "~/lib/raid-videos/rank-match.server",
  );
  return { ...actual, requestRankMatches: jest.fn() };
});

jest.mock("~/lib/raid-videos/tl-search.server", () => {
  const actual = jest.requireActual<typeof import("~/lib/raid-videos/tl-search.server")>(
    "~/lib/raid-videos/tl-search.server",
  );
  return { ...actual, fetchTlSearchVariant: jest.fn() };
});

jest.mock("~/lib/raid-videos/youtube.server", () => {
  const actual = jest.requireActual<typeof import("~/lib/raid-videos/youtube.server")>(
    "~/lib/raid-videos/youtube.server",
  );
  return { ...actual, searchYoutubeVideos: jest.fn(), fetchYoutubeVideoDetails: jest.fn() };
});

jest.mock("~/lib/raid-videos/title-classifier.server", () => {
  const actual = jest.requireActual<typeof import("~/lib/raid-videos/title-classifier.server")>(
    "~/lib/raid-videos/title-classifier.server",
  );
  return { ...actual, classifyRaidVideoTitles: jest.fn() };
});

jest.mock("~/lib/observability.server", () => ({
  getLogger: jest.fn(),
}));

import {
  fillRaidVideoDetails,
  findOpenRaidVideoCollectionRun,
  findStoredRaidVideos,
  listRaidVideoChannels,
  listRaidVideosForDescriptionParties,
  listRaidVideosToClassify,
  listRaidVideosToRankMatch,
  type RaidVideoToRankMatch,
  saveRaidVideoCollectionProgress,
  saveRaidVideoRankMatches,
  saveRaidVideoTlSearchBlock,
  startRaidVideoCollectionRun,
  upsertRaidVideos,
} from "~/db/postgres/raid-videos";
import { RAID_VIDEO_SEARCH_QUERIES, type RaidVideoCollectionProgress } from "~/domain/raid-video";
import { cacheKey, cacheQuery, isKvCacheWindowFresh, markKvCacheWindow } from "~/lib/cache";
import { getLogger } from "~/lib/observability.server";
import { fetchRaidVideoStudentNames } from "~/lib/raid-videos/baql.server";
import { isRankMatchRequestable, requestRankMatches } from "~/lib/raid-videos/rank-match.server";
import { classifyRaidVideoTitles } from "~/lib/raid-videos/title-classifier.server";
import { fetchTlSearchVariant, TlSearchError, tlSearchVariantsFor } from "~/lib/raid-videos/tl-search.server";
import { fetchYoutubeVideoDetails, searchYoutubeVideos } from "~/lib/raid-videos/youtube.server";
import { getAllRaidSchedules, type RaidScheduleListItem } from "~/models/raid";
import {
  collectRaidVideos,
  initialRaidVideoCollectionProgress,
  jpSeasonRaidType,
  rankMatchRequestVideo,
  tlSearchBossesFromSchedules,
} from "~/models/raid-video-collection.server";

const NOW = Date.parse("2026-12-10T00:00:00Z");
const env = { YOUTUBE_API_KEY: "test-youtube", ANTHROPIC_API_KEY: "test-anthropic" } as unknown as Env;

function schedule(
  bossUid: string,
  raidType: string,
  startAt: string,
  endAt: string,
  nameJa: string | null = `${bossUid}-ja`,
): RaidScheduleListItem {
  return {
    raidType,
    startAt,
    endAt,
    raidBoss: { uid: bossUid, name: bossUid, nameJa },
  } as unknown as RaidScheduleListItem;
}

function run(progress: Partial<RaidVideoCollectionProgress>) {
  return {
    id: 7,
    startedAt: "2026-12-09T23:00:00.000Z",
    progress: { ...initialRaidVideoCollectionProgress(), ...progress },
  };
}

const kaiten = schedule("kaiten", "total_assault", "2026-11-01T02:00:00Z", "2026-11-08T02:00:00Z");
const firstVariantKey = `kaiten:${tlSearchVariantsFor("total_assault")[0]!.armorId}`;

const storedVideo: RaidVideoToRankMatch = {
  youtubeId: "v1",
  raidType: "total_assault",
  boss: "binah",
  defenseType: "unknown",
  publishedAt: "2026-11-01T00:00:00.000Z",
  title: "総力戦 ビナー 39,480,562",
  description: null,
  sourceParties: [
    { source: "description", parties: [["1", "2", "3", "4", "5", "6"]] },
    { source: "tl_search", parties: [["10085", "10123"]] },
  ],
};

const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

/** Every step after the one under test finds nothing to do, so a run reaches done. */
function emptyLaterSteps() {
  jest.mocked(listRaidVideoChannels).mockResolvedValue([]);
  jest.mocked(listRaidVideosToClassify).mockResolvedValue([]);
  jest.mocked(listRaidVideosForDescriptionParties).mockResolvedValue([]);
  jest.mocked(listRaidVideosToRankMatch).mockResolvedValue([]);
}

function lastSavedProgress(): RaidVideoCollectionProgress {
  return jest.mocked(saveRaidVideoCollectionProgress).mock.lastCall![3];
}

function youtubeDetail(youtubeId: string) {
  return {
    youtubeId,
    title: `title ${youtubeId}`,
    description: `description ${youtubeId}`,
    channelId: `channel-${youtubeId}`,
    channelTitle: `channel ${youtubeId}`,
    thumbnailUrl: `https://i.ytimg.com/${youtubeId}.jpg`,
    publishedAt: "2026-11-02T00:00:00Z",
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(cacheKey).mockReturnValue("marker");
  jest.mocked(cacheQuery).mockReturnValue("");
  jest.mocked(getLogger).mockReturnValue(logger as unknown as ReturnType<typeof getLogger>);
  jest.mocked(isKvCacheWindowFresh).mockResolvedValue(false);
  jest.mocked(markKvCacheWindow).mockResolvedValue(undefined as never);
  jest.mocked(saveRaidVideoCollectionProgress).mockResolvedValue(true);
  jest.mocked(fetchRaidVideoStudentNames).mockResolvedValue([]);
  jest.mocked(getAllRaidSchedules).mockResolvedValue([]);
});

describe("TL Search scope", () => {
  it("takes bosses of the last six months that have started, once each with the earliest start", () => {
    const bosses = tlSearchBossesFromSchedules(
      [
        schedule("binah", "total_assault", "2026-08-01T02:00:00Z", "2026-08-08T02:00:00Z"),
        schedule("binah", "elimination", "2026-10-01T02:00:00Z", "2026-10-08T02:00:00Z"),
        schedule("kaiten", "total_assault", "2026-11-01T02:00:00Z", "2026-11-08T02:00:00Z"),
        schedule("old", "total_assault", "2026-01-01T02:00:00Z", "2026-01-08T02:00:00Z"),
        schedule("future", "total_assault", "2026-12-20T02:00:00Z", "2026-12-27T02:00:00Z"),
        schedule("ally", "allied", "2026-11-01T02:00:00Z", "2026-11-08T02:00:00Z"),
        schedule("nameless", "total_assault", "2026-11-01T02:00:00Z", "2026-11-08T02:00:00Z", null),
        schedule("goz", "unlimit", "2026-11-01T02:00:00Z", "2026-11-08T02:00:00Z"),
      ],
      NOW,
    );
    expect(bosses).toEqual([
      { uid: "binah", nameJa: "binah-ja", raidType: "", terrain: null, startsAt: "2026-08-01T02:00:00Z" },
      {
        uid: "kaiten",
        nameJa: "kaiten-ja",
        raidType: "total_assault",
        terrain: null,
        startsAt: "2026-11-01T02:00:00Z",
      },
    ]);
  });

  it("finds the raid type of the JP season a video falls in", () => {
    const jp = [
      schedule("binah", "total_assault", "2026-08-01T02:00:00Z", "2026-08-08T02:00:00Z"),
      schedule("binah", "elimination", "2026-10-01T02:00:00Z", "2026-10-08T02:00:00Z"),
    ];
    expect(jpSeasonRaidType(jp, "binah", "2026-08-20T00:00:00Z")).toBe("total_assault");
    expect(jpSeasonRaidType(jp, "binah", "2026-10-02T00:00:00Z")).toBe("elimination");
    expect(jpSeasonRaidType(jp, "binah", "2026-09-05T00:00:00Z")).toBeNull();
    expect(jpSeasonRaidType(jp, "kaiten", "2026-08-20T00:00:00Z")).toBeNull();
  });
});

describe("rank match request", () => {
  it("sends TL Search's formation when there is one, else the description's", () => {
    expect(rankMatchRequestVideo(storedVideo).parties).toEqual([["10085", "10123"]]);
    expect(
      rankMatchRequestVideo({ ...storedVideo, sourceParties: storedVideo.sourceParties.slice(0, 1) }).parties,
    ).toEqual([["1", "2", "3", "4", "5", "6"]]);
  });

  it("sends no description formation that lost a party, since the rest would match another clear", () => {
    const parties = [["1", "2", "3", "4", "5", "6"], [], ["7", "8", "9", "10", "11", "12"]];
    const video = { ...storedVideo, sourceParties: [{ source: "description" as const, parties }] };
    expect(rankMatchRequestVideo(video).parties).toEqual([]);
    expect(isRankMatchRequestable(rankMatchRequestVideo(video))).toBe(false);
  });
});

describe("collectRaidVideos", () => {
  it("fails loudly without its API keys", async () => {
    await expect(collectRaidVideos({ ...env, YOUTUBE_API_KEY: undefined } as Env)).rejects.toThrow("YOUTUBE_API_KEY");
    await expect(collectRaidVideos({ ...env, ANTHROPIC_API_KEY: "" } as Env)).rejects.toThrow("ANTHROPIC_API_KEY");
    expect(findOpenRaidVideoCollectionRun).not.toHaveBeenCalled();
  });

  it("starts no run while the daily marker is fresh", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(null);
    jest.mocked(isKvCacheWindowFresh).mockResolvedValue(true);
    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "skipped" });
    expect(startRaidVideoCollectionRun).not.toHaveBeenCalled();
  });

  it("starts no run when the database has one from the last day, whatever KV says", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(null);
    jest.mocked(startRaidVideoCollectionRun).mockResolvedValue(null);
    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "skipped" });
    expect(startRaidVideoCollectionRun).toHaveBeenCalledWith(
      env,
      "2026-12-10T00:00:00.000Z",
      24 * 60 * 60,
      initialRaidVideoCollectionProgress(),
      expect.anything(),
    );
  });

  it("asks the database when the KV marker cannot be read", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(null);
    jest.mocked(isKvCacheWindowFresh).mockRejectedValue(new Error("KV unavailable"));
    jest.mocked(startRaidVideoCollectionRun).mockResolvedValue(null);
    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "skipped" });
    expect(startRaidVideoCollectionRun).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("could not be read"), expect.anything());
  });

  it("completes the run when the KV marker cannot be written", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "rank_match" }));
    jest.mocked(listRaidVideosToRankMatch).mockResolvedValue([]);
    jest.mocked(markKvCacheWindow).mockRejectedValue(new Error("KV unavailable"));
    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });
    expect(saveRaidVideoCollectionProgress).toHaveBeenLastCalledWith(
      env,
      7,
      expect.any(String),
      expect.objectContaining({ step: "done" }),
      "2026-12-10T00:00:00.000Z",
      expect.anything(),
    );
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("could not be written"), expect.anything());
  });

  it("matches ranks, stores a video ranks would reject as final, completes the run and marks the day", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "rank_match" }));
    const rejected = {
      ...storedVideo,
      youtubeId: "v2",
      sourceParties: [{ source: "description" as const, parties: [["x"]] }],
    };
    jest.mocked(listRaidVideosToRankMatch).mockResolvedValueOnce([storedVideo, rejected]).mockResolvedValueOnce([]);
    jest.mocked(requestRankMatches).mockResolvedValue([
      {
        youtubeId: "v1",
        matchRaidType: "total_assault",
        matchSeason: 80,
        ranksLoaded: false,
        rankMatch: null,
        rankHint: null,
      },
    ]);

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });

    expect(jest.mocked(requestRankMatches).mock.calls[0]![0].map((video) => video.youtubeId)).toEqual(["v1"]);
    expect(saveRaidVideoRankMatches).toHaveBeenCalledWith(
      env,
      [
        expect.objectContaining({ youtubeId: "v1", ranksLoaded: false }),
        { youtubeId: "v2", matchRaidType: null, matchSeason: null, ranksLoaded: null, rankMatch: null, rankHint: null },
      ],
      "2026-12-10T00:00:00.000Z",
      expect.anything(),
    );
    expect(saveRaidVideoCollectionProgress).toHaveBeenLastCalledWith(
      env,
      7,
      expect.any(String),
      expect.objectContaining({ step: "done" }),
      "2026-12-10T00:00:00.000Z",
      expect.anything(),
    );
    // Dated by the run's start (23:00), not its completion (00:00), as PostgreSQL's one-a-day check is.
    expect(markKvCacheWindow).toHaveBeenCalledWith(env, "marker", Date.parse("2026-12-09T23:00:00.000Z"));
  });

  it("leaves the run open and the day unmarked when ranks fails", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "rank_match" }));
    jest.mocked(listRaidVideosToRankMatch).mockResolvedValue([storedVideo]);
    jest.mocked(requestRankMatches).mockRejectedValue(new Error("ranks video rank match returned HTTP 503"));

    await expect(collectRaidVideos(env, { now: () => NOW })).rejects.toThrow("HTTP 503");
    expect(saveRaidVideoRankMatches).not.toHaveBeenCalled();
    expect(markKvCacheWindow).not.toHaveBeenCalled();
  });

  it("stops TL Search for the rest of the run on 429 without retrying, and runs the other steps", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "tl_search" }));
    jest.mocked(getAllRaidSchedules).mockResolvedValue([kaiten]);
    jest.mocked(fetchTlSearchVariant).mockRejectedValue(new TlSearchError("TL Search returned status 429", 429));
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });

    expect(fetchTlSearchVariant).toHaveBeenCalledTimes(1);
    expect(lastSavedProgress()).toEqual(
      expect.objectContaining({
        step: "done",
        tlSearchDone: [firstVariantKey],
        tlSearchBlocked: {
          status: 429,
          message: "TL Search returned status 429",
          at: "2026-12-10T00:00:00.000Z",
        },
      }),
    );
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining("403/429"),
      expect.objectContaining({ runId: 7, status: 429 }),
    );
    expect(listRaidVideosToClassify).toHaveBeenCalled();
  });

  it("sends TL Search nothing in a later tick of a run it blocked", async () => {
    const blocked = { status: 403, message: "TL Search returned status 403", at: "2026-12-09T23:30:00.000Z" };
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "tl_search", tlSearchBlocked: blocked }));
    jest.mocked(getAllRaidSchedules).mockResolvedValue([kaiten]);
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });

    expect(fetchTlSearchVariant).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining("403/429"),
      expect.objectContaining({ status: 403 }),
    );
    expect(listRaidVideosToClassify).toHaveBeenCalled();
  });

  it("keeps a block whose save lost to an overlapping tick, and stops this tick", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "tl_search" }));
    jest.mocked(getAllRaidSchedules).mockResolvedValue([kaiten]);
    jest.mocked(fetchTlSearchVariant).mockRejectedValue(new TlSearchError("TL Search returned status 429", 429));
    jest.mocked(saveRaidVideoCollectionProgress).mockResolvedValue(false);
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "superseded", runId: 7 });

    expect(saveRaidVideoTlSearchBlock).toHaveBeenCalledWith(
      env,
      7,
      { status: 429, message: "TL Search returned status 429", at: "2026-12-10T00:00:00.000Z" },
      expect.anything(),
    );
    expect(fetchTlSearchVariant).toHaveBeenCalledTimes(1);
    expect(listRaidVideosToClassify).not.toHaveBeenCalled();
  });

  it("saves each tick's progress only over what it read, and stops when another tick saved first", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "rank_match" }));
    jest.mocked(listRaidVideosToRankMatch).mockResolvedValue([]);
    jest.mocked(saveRaidVideoCollectionProgress).mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "superseded", runId: 7 });

    const [first, second] = jest.mocked(saveRaidVideoCollectionProgress).mock.calls;
    expect(JSON.parse(first![2]).step).toBe("rank_match");
    // The second save expects what the first one stored.
    expect(JSON.parse(second![2]).step).toBe("done");
    expect(markKvCacheWindow).not.toHaveBeenCalled();
  });

  it("starts a new run with TL Search unblocked", () => {
    expect(initialRaidVideoCollectionProgress().tlSearchBlocked).toBeNull();
  });

  it("keeps TL Search results read before a failed videos.list call and never requests them again", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "tl_search" }));
    jest.mocked(getAllRaidSchedules).mockResolvedValue([kaiten]);
    const found = {
      youtubeId: "tl1",
      title: "総力戦 KAITEN",
      thumbnailUrl: "https://i.ytimg.com/tl1.jpg",
      defenseType: "heavy",
      searchQuery: "KAITEN",
      formations: [],
    };
    jest.mocked(fetchTlSearchVariant).mockResolvedValueOnce([found]).mockResolvedValue([]);
    jest.mocked(fetchYoutubeVideoDetails).mockRejectedValueOnce(new Error("YouTube videos.list returned HTTP 500"));

    await expect(collectRaidVideos(env, { now: () => NOW })).rejects.toThrow("HTTP 500");
    const saved = lastSavedProgress();
    expect(saved.tlSearchDone).toEqual([firstVariantKey]);
    expect(saved.tlSearchPending).toEqual([
      {
        boss: {
          uid: "kaiten",
          nameJa: "kaiten-ja",
          raidType: "total_assault",
          terrain: null,
          startsAt: kaiten.startAt,
        },
        videos: [found],
      },
    ]);

    // The next tick stores the kept results first and asks TL Search only for the variants it has not read.
    jest
      .mocked(findOpenRaidVideoCollectionRun)
      .mockResolvedValue(
        run({ step: "tl_search", tlSearchDone: saved.tlSearchDone, tlSearchPending: saved.tlSearchPending }),
      );
    jest.mocked(fetchTlSearchVariant).mockClear();
    jest.mocked(fetchYoutubeVideoDetails).mockResolvedValue(new Map([["tl1", youtubeDetail("tl1")]]));
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });
    expect(fetchTlSearchVariant).toHaveBeenCalledTimes(tlSearchVariantsFor("total_assault").length - 1);
    expect(jest.mocked(fetchTlSearchVariant).mock.calls.map(([, variant]) => variant.armorId)).not.toContain(
      tlSearchVariantsFor("total_assault")[0]!.armorId,
    );
    expect(upsertRaidVideos).toHaveBeenCalledWith(
      env,
      [expect.objectContaining({ youtubeId: "tl1", source: "tl_search" })],
      expect.anything(),
    );
    expect(lastSavedProgress().tlSearchPending).toEqual([]);
  });
});

describe("collectRaidVideos search", () => {
  const query = "総力戦";
  const candidate = (youtubeId: string) => ({
    youtubeId,
    title: `title ${youtubeId}`,
    channelId: `channel-${youtubeId}`,
    channelTitle: `channel ${youtubeId}`,
    thumbnailUrl: `https://i.ytimg.com/${youtubeId}.jpg`,
    publishedAt: "2026-11-02T00:00:00Z",
  });

  it("fills details into stored videos found again without a description, keeping their classification", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "search" }));
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(
      run({
        step: "search",
        searchedUntil: { [query]: "2026-12-08T23:00:00.000Z", 旧検索語: "2026-12-01T00:00:00.000Z" },
      }),
    );
    jest.mocked(searchYoutubeVideos).mockImplementation(
      async (_key, request) =>
        ({
          candidates: request.query === query ? [candidate("copied"), candidate("described"), candidate("new")] : [],
          nextPageToken: null,
        }) as Awaited<ReturnType<typeof searchYoutubeVideos>>,
    );
    jest.mocked(findStoredRaidVideos).mockResolvedValue(
      new Map([
        ["copied", { hasDescription: false }],
        ["described", { hasDescription: true }],
      ]),
    );
    jest.mocked(fetchYoutubeVideoDetails).mockResolvedValue(new Map([["copied", youtubeDetail("copied")]]));
    jest
      .mocked(classifyRaidVideoTitles)
      .mockResolvedValue([
        { kind: "other", raidType: null, boss: "unknown" } as unknown as Awaited<
          ReturnType<typeof classifyRaidVideoTitles>
        >[number],
      ]);
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });

    expect(fetchYoutubeVideoDetails).toHaveBeenCalledWith("test-youtube", ["copied"]);
    expect(fillRaidVideoDetails).toHaveBeenCalledWith(
      env,
      [
        {
          youtubeId: "copied",
          description: "description copied",
          channelId: "channel-copied",
          channelTitle: "channel copied",
        },
      ],
      expect.anything(),
    );
    expect(jest.mocked(classifyRaidVideoTitles).mock.calls.map(([, , titles]) => titles)).toEqual([["title new"]]);
    expect(jest.mocked(searchYoutubeVideos).mock.calls.map(([, request]) => request.query)).toEqual([
      ...RAID_VIDEO_SEARCH_QUERIES,
    ]);
    // A query searched before looks back from that run's start (less a 2-day overlap); the others look back 7 days.
    expect(searchYoutubeVideos).toHaveBeenCalledWith(
      "test-youtube",
      expect.objectContaining({ query, publishedAfter: "2026-12-06T23:00:00Z" }),
    );
    expect(searchYoutubeVideos).toHaveBeenCalledWith(
      "test-youtube",
      expect.objectContaining({ query: "大決戦", publishedAfter: "2026-12-02T23:00:00Z" }),
    );
    const saved = lastSavedProgress();
    expect(saved.searchedQueries).toEqual([...RAID_VIDEO_SEARCH_QUERIES]);
    expect(saved.searchedUntil).toEqual({
      ...Object.fromEntries(RAID_VIDEO_SEARCH_QUERIES.map((q) => [q, "2026-12-09T23:00:00.000Z"])),
      旧検索語: "2026-12-01T00:00:00.000Z",
    });
  });

  it("hands a query cut short by the tick's time to the next tick at the page it stopped on", async () => {
    let clock = NOW;
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "search" }));
    jest.mocked(findStoredRaidVideos).mockResolvedValue(new Map());
    jest.mocked(searchYoutubeVideos).mockImplementation(async () => {
      clock += 20_000;
      return { candidates: [], nextPageToken: "page-2" } as Awaited<ReturnType<typeof searchYoutubeVideos>>;
    });

    await expect(collectRaidVideos(env, { now: () => clock })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "search",
    });
    expect(searchYoutubeVideos).toHaveBeenCalledTimes(1);
    const saved = lastSavedProgress();
    expect(saved).toEqual(
      expect.objectContaining({
        searchUnits: 100,
        searchedQueries: [],
        searchResume: { query: RAID_VIDEO_SEARCH_QUERIES[0], pageToken: "page-2" },
        searchedUntil: {},
      }),
    );

    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run(saved));
    jest.mocked(searchYoutubeVideos).mockReset();
    jest
      .mocked(searchYoutubeVideos)
      .mockResolvedValue({ candidates: [], nextPageToken: null } as Awaited<ReturnType<typeof searchYoutubeVideos>>);
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });
    expect(searchYoutubeVideos).toHaveBeenCalledWith(
      "test-youtube",
      expect.objectContaining({ query: RAID_VIDEO_SEARCH_QUERIES[0], pageToken: "page-2" }),
    );
    expect(lastSavedProgress().searchedUntil[RAID_VIDEO_SEARCH_QUERIES[0]]).toBe("2026-12-09T23:00:00.000Z");
  });
});
