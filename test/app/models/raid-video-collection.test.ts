import { beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("~/db/postgres/raid-videos", () => ({
  addRaidVideoChannels: jest.fn(),
  fillRaidVideoDetails: jest.fn(),
  findOpenRaidVideoCollectionRun: jest.fn(),
  findRaidVideoTexts: jest.fn(),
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

jest.mock("~/lib/raid-videos/anthropic.server", () => {
  const actual = jest.requireActual<typeof import("~/lib/raid-videos/anthropic.server")>(
    "~/lib/raid-videos/anthropic.server",
  );
  return {
    ...actual,
    createMessageBatch: jest.fn(),
    retrieveMessageBatch: jest.fn(),
    fetchMessageBatchResults: jest.fn(),
  };
});

jest.mock("~/lib/observability.server", () => ({
  getLogger: jest.fn(),
}));

import {
  addRaidVideoChannels,
  fillRaidVideoDetails,
  findOpenRaidVideoCollectionRun,
  findRaidVideoTexts,
  findStoredRaidVideos,
  listRaidVideoChannels,
  listRaidVideosForDescriptionParties,
  listRaidVideosToClassify,
  listRaidVideosToRankMatch,
  type RaidVideoToRankMatch,
  saveRaidVideoClassifications,
  saveRaidVideoCollectionProgress,
  saveRaidVideoDescriptionParties,
  saveRaidVideoRankMatches,
  saveRaidVideoTlSearchBlock,
  startRaidVideoCollectionRun,
  upsertRaidVideos,
} from "~/db/postgres/raid-videos";
import {
  RAID_VIDEO_SEARCH_QUERIES,
  type RaidVideoBatchProgress,
  type RaidVideoCollectionProgress,
  type RaidVideoMessageBatch,
} from "~/domain/raid-video";
import { cacheKey, cacheQuery, isKvCacheWindowFresh, markKvCacheWindow } from "~/lib/cache";
import { getLogger } from "~/lib/observability.server";
import {
  createMessageBatch,
  fetchMessageBatchResults,
  type MessageBatchResult,
  RAID_VIDEO_MODEL,
  retrieveMessageBatch,
} from "~/lib/raid-videos/anthropic.server";
import { fetchRaidVideoStudentNames } from "~/lib/raid-videos/baql.server";
import { isRankMatchRequestable, requestRankMatches } from "~/lib/raid-videos/rank-match.server";
import {
  CLASSIFICATION_PROMPT_VERSION,
  CLASSIFICATION_VERSIONS_CURRENT_WITHOUT_AUTO,
} from "~/lib/raid-videos/title-classifier.server";
import { fetchTlSearchVariant, TlSearchError, tlSearchVariantsFor } from "~/lib/raid-videos/tl-search.server";
import { fetchYoutubeVideoDetails, RaidVideoYoutubeError, searchYoutubeVideos } from "~/lib/raid-videos/youtube.server";
import { getAllRaidSchedules, type RaidScheduleListItem } from "~/models/raid";
import {
  collectRaidVideos,
  initialRaidVideoCollectionProgress,
  jpSeasonRaidType,
  MESSAGE_BATCH_MAX_ATTEMPTS,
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
    await expect(collectRaidVideos({ ...env, ANTHROPIC_API_KEY: "" } as Env)).rejects.toThrow("Anthropic credentials");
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
    jest
      .mocked(fetchYoutubeVideoDetails)
      .mockImplementation(async (_key, ids) => new Map(ids.map((id) => [id, youtubeDetail(id)])));
    jest
      .mocked(createMessageBatch)
      .mockResolvedValue({ id: "msgbatch_1", processingStatus: "in_progress", resultsUrl: null });
    emptyLaterSteps();

    // The new video waits in a classification batch; the run stays open until the batch is read back.
    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "classify",
    });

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
    // Classified once, from the title and the description YouTube gave.
    const requests = jest.mocked(createMessageBatch).mock.calls[0]![1];
    expect(requests).toHaveLength(1);
    expect(requests[0]!.params.messages[0]!.content).toContain(
      '{"i":0,"title":"title new","description":"description new"}',
    );
    // The details read for the batch are kept with it, so storing the video asks YouTube nothing more.
    expect(lastSavedProgress().classifyCandidates).toEqual([
      expect.objectContaining({
        youtubeId: "new",
        source: "youtube_search",
        searchQuery: query,
        details: {
          title: "title new",
          description: "description new",
          channelId: "channel-new",
          channelTitle: "channel new",
          thumbnailUrl: "https://i.ytimg.com/new.jpg",
          publishedAt: "2026-11-02T00:00:00Z",
        },
      }),
    ]);
    expect(lastSavedProgress().batches!.inFlight).toEqual([
      {
        id: "msgbatch_1",
        task: "classify",
        submittedAt: "2026-12-10T00:00:00.000Z",
        requests: [{ customId: "c0", youtubeIds: ["new"], attempt: 1, youtubeMissing: [] }],
        promptVersion: CLASSIFICATION_PROMPT_VERSION,
      },
    ]);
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

describe("collectRaidVideos message batches", () => {
  const usage = { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 10 };

  function classificationItem(i: number, extra: Record<string, unknown> = {}) {
    return {
      i,
      kind: "run",
      raid_type: "total_assault",
      mock: false,
      boss: "kaiten",
      armors: [],
      difficulty: null,
      score: null,
      terrain: null,
      region: null,
      auto: null,
      ...extra,
    };
  }

  function message(items: Array<Record<string, unknown>>) {
    return {
      model: RAID_VIDEO_MODEL,
      stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify({ items }) }],
      usage,
    };
  }

  function succeeded(items: Array<Record<string, unknown>>): MessageBatchResult {
    return { type: "succeeded", message: message(items) };
  }

  function batch(
    task: RaidVideoMessageBatch["task"],
    requests: Array<{ customId: string; youtubeIds: string[]; attempt?: number; youtubeMissing?: string[] }>,
    id = "msgbatch_old",
  ): RaidVideoMessageBatch {
    return {
      id,
      task,
      submittedAt: "2026-12-09T23:30:00.000Z",
      requests: requests.map((request) => ({ attempt: 1, youtubeMissing: [], ...request })),
      ...(task === "classify" ? { promptVersion: CLASSIFICATION_PROMPT_VERSION } : {}),
    };
  }

  function batchRun(
    step: RaidVideoCollectionProgress["step"],
    batches: Partial<RaidVideoBatchProgress>,
    progress: Partial<RaidVideoCollectionProgress> = {},
  ) {
    return run({
      step,
      ...progress,
      batches: {
        ...initialRaidVideoCollectionProgress().batches!,
        classifyListed: true,
        descriptionPartiesListed: true,
        ...batches,
      },
    });
  }

  function endBatch(results: Array<[string, MessageBatchResult]>) {
    jest.mocked(retrieveMessageBatch).mockResolvedValue({
      id: "msgbatch_old",
      processingStatus: "ended",
      resultsUrl: "https://api.anthropic.com/v1/messages/batches/msgbatch_old/results",
    });
    jest.mocked(fetchMessageBatchResults).mockResolvedValue(new Map(results));
  }

  beforeEach(() => {
    jest.mocked(getAllRaidSchedules).mockResolvedValue([kaiten]);
    jest.mocked(findRaidVideoTexts).mockResolvedValue([]);
    jest
      .mocked(createMessageBatch)
      .mockResolvedValue({ id: "msgbatch_new", processingStatus: "in_progress", resultsUrl: null });
  });

  it("stores a classify batch sent before batches recorded their prompt version as v2, so the next run takes it again", async () => {
    const { promptVersion: _, ...legacy } = batch("classify", [{ customId: "c0", youtubeIds: ["a"] }]);
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(batchRun("classify", { inFlight: [legacy] }));
    endBatch([["c0", succeeded([classificationItem(0, { auto: true })])]]);
    jest
      .mocked(findRaidVideoTexts)
      .mockResolvedValue([{ id: 1, youtubeId: "a", title: "カイテン LUNATIC", description: "AUTO カヨコ" }]);
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });

    const updates = jest.mocked(saveRaidVideoClassifications).mock.calls[0]![1];
    expect(updates[0]!.classification).toEqual(
      expect.objectContaining({ auto: true, promptVersion: "title-description-2026-12-v2" }),
    );
  });

  it("matches results to videos by custom_id whatever their order, marks missing videos and adds up usage", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(
      batchRun("classify", {
        inFlight: [
          batch("classify", [
            { customId: "c0", youtubeIds: ["a", "b"] },
            { customId: "c1", youtubeIds: ["gone"], youtubeMissing: ["gone"] },
          ]),
        ],
      }),
    );
    endBatch([
      ["c1", succeeded([classificationItem(0, { score: 20261025, auto: false })])],
      [
        "c0",
        succeeded([classificationItem(1, { score: 39780000 }), classificationItem(0, { score: 46123456, auto: true })]),
      ],
    ]);
    const titles: Record<string, string> = {
      a: "カイテン LUNATIC 46,123,456",
      b: "카이텐 TOR 3978",
      gone: "20261025 カイテン INSANE",
    };
    jest
      .mocked(findRaidVideoTexts)
      .mockImplementation(async (_env, ids) =>
        ids.map((youtubeId, index) => ({ id: index + 1, youtubeId, title: titles[youtubeId]!, description: "" })),
      );
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });

    expect(fetchMessageBatchResults).toHaveBeenCalledWith(
      env,
      "https://api.anthropic.com/v1/messages/batches/msgbatch_old/results",
    );
    const updates = jest.mocked(saveRaidVideoClassifications).mock.calls[0]![1];
    expect(
      updates.map((update) => [
        update.youtubeId,
        update.score,
        update.classification.auto,
        update.classification.youtubeMissing,
      ]),
    ).toEqual([
      ["a", 46123456, true, undefined],
      // Not written in full, and a date: the classifier's score stays in its classification only.
      ["b", null, null, undefined],
      ["gone", null, false, true],
    ]);
    expect(updates.map((update) => update.classification.score)).toEqual([46123456, 39780000, 20261025]);
    expect(logger.info).toHaveBeenCalledWith("Raid video classifier scores not taken", { runId: 7, count: 2 });
    expect(updates[0]!.classification.promptVersion).toBe(CLASSIFICATION_PROMPT_VERSION);
    expect(updates[0]!.raidType).toBe("total_assault");
    expect(createMessageBatch).not.toHaveBeenCalled();
    const total = {
      requests: 2,
      inputTokens: 2000,
      outputTokens: 200,
      cacheReadInputTokens: 20,
      cacheCreationInputTokens: 0,
    };
    expect(lastSavedProgress().batches).toEqual(expect.objectContaining({ inFlight: [], resubmit: [], usage: total }));
    expect(logger.info).toHaveBeenCalledWith(
      "Raid video collection run completed",
      expect.objectContaining({ anthropicUsage: total }),
    );
  });

  it("stores an abbreviated score the classifier chose as the approximate score, scaled by the code", async () => {
    jest
      .mocked(findOpenRaidVideoCollectionRun)
      .mockResolvedValue(
        batchRun("classify", { inFlight: [batch("classify", [{ customId: "c0", youtubeIds: ["a", "b", "c"] }])] }),
      );
    endBatch([
      [
        "c0",
        succeeded([
          // Scaled wrongly by the classifier: the code reads "5292+" in 万.
          classificationItem(0, { score: 5292000 }),
          classificationItem(1, { score: 47500000 }),
          classificationItem(2, { score: 46123456 }),
        ]),
      ],
    ]);
    const titles: Record<string, string> = {
      a: "カイテン LUNATIC 5292+",
      b: "カイテン LUNATIC 4750万↑削り",
      c: "カイテン LUNATIC 46,123,456",
    };
    jest
      .mocked(findRaidVideoTexts)
      .mockImplementation(async (_env, ids) =>
        ids.map((youtubeId, index) => ({ id: index + 1, youtubeId, title: titles[youtubeId]!, description: null })),
      );
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });

    const updates = jest.mocked(saveRaidVideoClassifications).mock.calls[0]![1];
    expect(updates.map(({ youtubeId, score, approximateScore }) => [youtubeId, score, approximateScore])).toEqual([
      ["a", null, 52920000],
      // Damage dealt, not a score.
      ["b", null, null],
      ["c", 46123456, null],
    ]);
    // Only the score taken as neither exact nor approximate.
    expect(logger.info).toHaveBeenCalledWith("Raid video classifier scores not taken", { runId: 7, count: 1 });
  });

  it("sends errored and expired requests again with the next attempt, and stores the ones that succeeded", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(
      batchRun("classify", {
        inFlight: [
          batch("classify", [
            { customId: "c0", youtubeIds: ["a"] },
            { customId: "c1", youtubeIds: ["b"] },
            { customId: "c2", youtubeIds: ["c"], attempt: 2 },
          ]),
        ],
      }),
    );
    endBatch([
      ["c0", succeeded([classificationItem(0)])],
      ["c1", { type: "errored", errorType: "overloaded_error", errorMessage: "Overloaded" }],
      ["c2", { type: "expired" }],
    ]);
    jest
      .mocked(findRaidVideoTexts)
      .mockImplementation(async (_env, ids) =>
        ids.map((youtubeId, index) => ({ id: index + 1, youtubeId, title: `title ${youtubeId}`, description: "d" })),
      );

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "classify",
    });

    expect(jest.mocked(saveRaidVideoClassifications).mock.calls[0]![1].map((update) => update.youtubeId)).toEqual([
      "a",
    ]);
    const sent = jest.mocked(createMessageBatch).mock.calls[0]![1];
    expect(sent.map((request) => request.customId)).toEqual(["c0", "c1"]);
    expect(sent[0]!.params.messages[0]!.content).toContain('"title":"title b"');
    expect(sent[1]!.params.messages[0]!.content).toContain('"title":"title c"');
    const batches = lastSavedProgress().batches!;
    expect(batches.resubmit).toEqual([]);
    expect(batches.inFlight).toEqual([
      {
        id: "msgbatch_new",
        task: "classify",
        submittedAt: "2026-12-10T00:00:00.000Z",
        promptVersion: CLASSIFICATION_PROMPT_VERSION,
        requests: [
          { customId: "c0", youtubeIds: ["b"], attempt: 2, youtubeMissing: [] },
          { customId: "c1", youtubeIds: ["c"], attempt: 3, youtubeMissing: [] },
        ],
      },
    ]);
    expect(batches.usage.requests).toBe(1);
  });

  /** The run's progress at each save, copied, since the model keeps changing the saved object. */
  function recordSaves() {
    const saves: Array<{ progress: RaidVideoCollectionProgress; completedAt: string | null }> = [];
    jest
      .mocked(saveRaidVideoCollectionProgress)
      .mockImplementation(async (_env, _id, _stored, progress, completedAt) => {
        saves.push({ progress: structuredClone(progress), completedAt });
        return true;
      });
    return saves;
  }

  function expectFailedRun(saves: ReturnType<typeof recordSaves>) {
    const last = saves[saves.length - 1]!;
    expect(last.completedAt).toBe("2026-12-10T00:00:00.000Z");
    expect(last.progress.step).toBe("failed");
    expect(last.progress.batches!.inFlight).toEqual([]);
    expect(createMessageBatch).not.toHaveBeenCalled();
    // The later steps still run; only the failed videos wait for the next day's run.
    expect(saves.map((save) => save.progress.step)).toEqual(
      expect.arrayContaining(["description_parties", "rank_match"]),
    );
    expect(listRaidVideosToRankMatch).toHaveBeenCalled();
    expect(markKvCacheWindow).toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(
      "Raid video collection run ended as failed",
      expect.objectContaining({ runId: 7, failures: last.progress.batches!.failures }),
    );
    expect(logger.info).not.toHaveBeenCalledWith("Raid video collection run completed", expect.anything());
    return last.progress;
  }

  it("records a request rejected as invalid, stores the batch's other results and ends the run as failed", async () => {
    const saves = recordSaves();
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(
      batchRun("classify", {
        inFlight: [
          batch("classify", [
            { customId: "c0", youtubeIds: ["a"] },
            { customId: "c1", youtubeIds: ["b", "c"] },
          ]),
        ],
      }),
    );
    endBatch([
      ["c0", succeeded([classificationItem(0)])],
      [
        "c1",
        { type: "errored", errorType: "invalid_request_error", errorMessage: "output_config: unsupported in batches" },
      ],
    ]);
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).rejects.toThrow(
      "Raid video collection run 7 ended as failed: 1 message batch request(s) failed for good (invalid_request_error)",
    );

    expect(jest.mocked(saveRaidVideoClassifications).mock.calls[0]![1].map((update) => update.youtubeId)).toEqual([
      "a",
    ]);
    const progress = expectFailedRun(saves);
    expect(progress.batches!.failures).toEqual([
      {
        batchId: "msgbatch_old",
        task: "classify",
        customId: "c1",
        youtubeIds: ["b", "c"],
        errorType: "invalid_request_error",
        message:
          "Anthropic rejected message batch msgbatch_old request c1 as invalid: output_config: unsupported in batches",
        attempt: 1,
      },
    ]);
    expect(progress.batches!.resubmit).toEqual([]);
    expect(progress.batches!.usage.requests).toBe(1);
  });

  it("records a request that failed on its last attempt, one without a result and one that does not parse", async () => {
    const saves = recordSaves();
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(
      batchRun("classify", {
        inFlight: [
          batch("classify", [
            { customId: "c0", youtubeIds: ["a"], attempt: MESSAGE_BATCH_MAX_ATTEMPTS },
            { customId: "c1", youtubeIds: ["b"] },
            { customId: "c2", youtubeIds: ["c"], attempt: MESSAGE_BATCH_MAX_ATTEMPTS },
            { customId: "c3", youtubeIds: ["d"] },
          ]),
        ],
      }),
    );
    endBatch([
      ["c0", { type: "errored", errorType: "api_error", errorMessage: "Internal" }],
      ["c2", succeeded([{ i: 0, kind: "run" }])],
      ["c3", succeeded([classificationItem(0)])],
    ]);
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).rejects.toThrow(
      "3 message batch request(s) failed for good (api_error, missing_result, invalid_output)",
    );

    expect(jest.mocked(saveRaidVideoClassifications).mock.calls[0]![1].map((update) => update.youtubeId)).toEqual([
      "d",
    ]);
    const progress = expectFailedRun(saves);
    expect(
      progress.batches!.failures!.map((failure) => [failure.customId, failure.errorType, failure.attempt]),
    ).toEqual([
      ["c0", "api_error", MESSAGE_BATCH_MAX_ATTEMPTS],
      ["c1", "missing_result", 1],
      ["c2", "invalid_output", MESSAGE_BATCH_MAX_ATTEMPTS],
    ]);
    expect(progress.batches!.failures![0]!.message).toBe(
      `Anthropic message batch msgbatch_old request c0 Internal after ${MESSAGE_BATCH_MAX_ATTEMPTS} attempts`,
    );
    expect(progress.batches!.failures![1]!.message).toBe(
      "Anthropic returned no result for message batch msgbatch_old request c1",
    );
    expect(progress.batches!.failures![2]!.message).toBe(
      `Anthropic returned a malformed classification item (message batch msgbatch_old request c2) after ${MESSAGE_BATCH_MAX_ATTEMPTS} attempts`,
    );
  });

  it("sends a request whose output does not parse again with the next attempt", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(
      batchRun("classify", {
        inFlight: [
          batch("classify", [
            { customId: "c0", youtubeIds: ["a", "b"] },
            { customId: "c1", youtubeIds: ["c"], attempt: 2 },
          ]),
        ],
      }),
    );
    endBatch([
      // The production failure: a classification missing one of the request's items.
      ["c0", succeeded([classificationItem(0)])],
      ["c1", succeeded([classificationItem(0)])],
    ]);
    jest
      .mocked(findRaidVideoTexts)
      .mockImplementation(async (_env, ids) =>
        ids.map((youtubeId, index) => ({ id: index + 1, youtubeId, title: `title ${youtubeId}`, description: "d" })),
      );

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "classify",
    });

    expect(jest.mocked(saveRaidVideoClassifications).mock.calls[0]![1].map((update) => update.youtubeId)).toEqual([
      "c",
    ]);
    const batches = lastSavedProgress().batches!;
    expect(batches.failures).toBeUndefined();
    expect(batches.inFlight[0]!.requests).toEqual([
      { customId: "c0", youtubeIds: ["a", "b"], attempt: 2, youtubeMissing: [] },
    ]);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("after a failure goes on with the other videos, never sending the failed ones again in the run", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(
      batchRun(
        "classify",
        {
          classifyListed: false,
          inFlight: [
            batch("classify", [{ customId: "c0", youtubeIds: ["a", "failed-new"] }]),
            batch("classify", [{ customId: "c0", youtubeIds: ["b"] }], "msgbatch_other"),
          ],
        },
        {
          classifyCandidates: [
            searchCandidate("failed-new", { title: "title failed-new", description: "d" }),
            searchCandidate("waiting", { title: "title waiting", description: "d" }),
          ],
        },
      ),
    );
    jest
      .mocked(retrieveMessageBatch)
      .mockImplementation(async (_env, id) =>
        id === "msgbatch_old"
          ? { id, processingStatus: "ended", resultsUrl: "https://api.anthropic.com/results" }
          : { id, processingStatus: "in_progress", resultsUrl: null },
      );
    jest
      .mocked(fetchMessageBatchResults)
      .mockResolvedValue(
        new Map([["c0", { type: "errored", errorType: "invalid_request_error", errorMessage: "bad" }]]),
      );

    jest.mocked(findStoredRaidVideos).mockResolvedValue(new Map());
    jest
      .mocked(listRaidVideosToClassify)
      .mockResolvedValueOnce([{ id: 4, youtubeId: "stored", title: "title stored", description: "d" }])
      .mockResolvedValue([]);

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "classify",
    });

    // The waiting candidate and the stored backlog are sent; the failed candidate stays queued for the next run.
    expect(createMessageBatch).toHaveBeenCalledTimes(1);
    const sent = jest
      .mocked(createMessageBatch)
      .mock.calls[0]![1].map((request) => request.params.messages[0]!.content)
      .join("\n");
    expect(sent).toContain('"title":"title waiting"');
    expect(sent).toContain('"title":"title stored"');
    expect(sent).not.toContain("failed-new");
    const saved = lastSavedProgress();
    expect(saved.batches!.inFlight.map((b) => b.id)).toEqual(["msgbatch_other", "msgbatch_new"]);
    expect(saved.batches!).toEqual(expect.objectContaining({ classifyAfterId: 4, classifyListed: true }));
    expect(saved.batches!.failures).toHaveLength(1);
    expect(saved.classifyCandidates!.map((candidate) => candidate.youtubeId)).toEqual(["failed-new", "waiting"]);
    expect(logger.error).toHaveBeenCalledWith(
      "Raid video message batch requests failed for good; their videos wait for the next run",
      expect.objectContaining({ batchId: "msgbatch_old" }),
    );
  });

  it("runs description parties and rank match after a classify failure, then ends the run as failed", async () => {
    const saves = recordSaves();
    const failure = {
      batchId: "msgbatch_old",
      task: "classify" as const,
      customId: "c0",
      youtubeIds: ["a"],
      errorType: "invalid_output",
      message: "Anthropic classification is missing item 1",
      attempt: MESSAGE_BATCH_MAX_ATTEMPTS,
    };
    jest
      .mocked(findOpenRaidVideoCollectionRun)
      .mockResolvedValue(
        batchRun(
          "classify",
          { descriptionPartiesListed: false, failures: [failure] },
          { classifyCandidates: [searchCandidate("a", { title: "title a", description: "d" })] },
        ),
      );
    emptyLaterSteps();
    jest
      .mocked(listRaidVideosForDescriptionParties)
      .mockResolvedValueOnce([{ id: 1, youtubeId: "p", title: "title p", description: "description p" }])
      .mockResolvedValue([]);

    // The description parties batch is in flight: the run waits on that step, not on the failure.
    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "description_parties",
    });
    expect(jest.mocked(createMessageBatch).mock.calls[0]![1].map((request) => request.customId)).toEqual(["d0"]);

    // Once it has ended, rank match runs and the run ends as failed, keeping the failed candidate for the next run.
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run(saves[saves.length - 1]!.progress));
    jest.mocked(retrieveMessageBatch).mockResolvedValue({
      id: "msgbatch_new",
      processingStatus: "ended",
      resultsUrl: "https://api.anthropic.com/results",
    });
    jest
      .mocked(fetchMessageBatchResults)
      .mockResolvedValue(new Map([["d0", succeeded([{ n: 0, has_parties: false, parties: [] }])]]));
    jest.mocked(createMessageBatch).mockClear();

    await expect(collectRaidVideos(env, { now: () => NOW })).rejects.toThrow(
      "Raid video collection run 7 ended as failed: 1 message batch request(s) failed for good (invalid_output)",
    );
    expect(saveRaidVideoDescriptionParties).toHaveBeenCalledWith(
      env,
      ["p"],
      [],
      "2026-12-10T00:00:00.000Z",
      expect.anything(),
    );
    const progress = expectFailedRun(saves);
    expect(progress.batches!.failures).toEqual([failure]);
    expect(progress.classifyCandidates!.map((candidate) => candidate.youtubeId)).toEqual(["a"]);
    expect(logger.warn).toHaveBeenCalledWith("Raid video collection run ended with candidates left unclassified", {
      runId: 7,
      count: 1,
      youtubeDetailsBlocked: null,
    });
  });

  it("keeps the run open on its step while a batch is in flight, and goes on once it has ended", async () => {
    const pending = batch("classify", [{ customId: "c0", youtubeIds: ["a"] }]);
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(batchRun("classify", { inFlight: [pending] }));
    jest
      .mocked(retrieveMessageBatch)
      .mockResolvedValue({ id: "msgbatch_old", processingStatus: "in_progress", resultsUrl: null });
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "classify",
    });
    expect(fetchMessageBatchResults).not.toHaveBeenCalled();
    expect(createMessageBatch).not.toHaveBeenCalled();
    expect(markKvCacheWindow).not.toHaveBeenCalled();
    const saved = lastSavedProgress();
    expect(saved.step).toBe("classify");
    expect(saved.batches!.inFlight).toEqual([pending]);

    // The next tick reads the same batch back and the run completes.
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run(saved));
    endBatch([["c0", succeeded([classificationItem(0)])]]);

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });
    expect(retrieveMessageBatch).toHaveBeenLastCalledWith(env, "msgbatch_old");
    expect(jest.mocked(saveRaidVideoClassifications).mock.calls[0]![1].map((update) => update.youtubeId)).toEqual([
      "a",
    ]);
    expect(lastSavedProgress().batches!.inFlight).toEqual([]);
  });

  it("classifies stored videos in id order, a video YouTube no longer returns from its title", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(batchRun("classify", { classifyListed: false }));
    jest.mocked(listRaidVideosToClassify).mockResolvedValueOnce([
      { id: 3, youtubeId: "copied", title: "title copied", description: null },
      { id: 5, youtubeId: "gone", title: "title gone", description: null },
      { id: 9, youtubeId: "described", title: "title described", description: "  old\n\ndescription " },
    ]);
    jest.mocked(listRaidVideosToClassify).mockResolvedValueOnce([]);
    jest.mocked(fetchYoutubeVideoDetails).mockResolvedValue(new Map([["copied", youtubeDetail("copied")]]));

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "classify",
    });

    expect(jest.mocked(listRaidVideosToClassify).mock.calls.map(([, options]) => options)).toEqual([
      {
        afterId: 0,
        promptVersion: CLASSIFICATION_PROMPT_VERSION,
        currentWithoutAuto: CLASSIFICATION_VERSIONS_CURRENT_WITHOUT_AUTO,
        limit: 500,
      },
      {
        afterId: 9,
        promptVersion: CLASSIFICATION_PROMPT_VERSION,
        currentWithoutAuto: CLASSIFICATION_VERSIONS_CURRENT_WITHOUT_AUTO,
        limit: 500,
      },
    ]);
    expect(fetchYoutubeVideoDetails).toHaveBeenCalledWith("test-youtube", ["copied", "gone"]);
    expect(fillRaidVideoDetails).toHaveBeenCalledWith(
      env,
      [expect.objectContaining({ youtubeId: "copied", description: "description copied" })],
      expect.anything(),
    );
    const [request] = jest.mocked(createMessageBatch).mock.calls[0]![1];
    expect(request!.params.messages[0]!.content).toContain(
      [
        '{"i":0,"title":"title copied","description":"description copied"}',
        '{"i":1,"title":"title gone","description":""}',
        '{"i":2,"title":"title described","description":"old description"}',
      ].join("\n"),
    );
    const batches = lastSavedProgress().batches!;
    expect(batches.inFlight[0]!.requests).toEqual([
      { customId: "c0", youtubeIds: ["copied", "gone", "described"], attempt: 1, youtubeMissing: ["gone"] },
    ]);
    expect(batches).toEqual(expect.objectContaining({ classifyAfterId: 9, classifyListed: true }));
  });

  const searchCandidate = (youtubeId: string, details?: Record<string, string>) => ({
    youtubeId,
    title: `title ${youtubeId}`,
    channelId: `channel-${youtubeId}`,
    channelTitle: `channel ${youtubeId}`,
    thumbnailUrl: `https://i.ytimg.com/${youtubeId}.jpg`,
    publishedAt: "2026-11-02T00:00:00Z",
    source: "youtube_search" as const,
    searchQuery: "総力戦",
    ...(details ? { details: details as never } : {}),
  });

  it("after videos.list 403/429 saves only the block, keeps new candidates to the run's end and logs them", async () => {
    const saves = recordSaves();
    const resubmit = { task: "classify" as const, youtubeIds: ["again"], attempt: 2, youtubeMissing: [] };
    jest
      .mocked(findOpenRaidVideoCollectionRun)
      .mockResolvedValue(
        batchRun(
          "classify",
          { classifyListed: false, classifyAfterId: 2, resubmit: [resubmit] },
          { classifyCandidates: [searchCandidate("new")] },
        ),
      );
    jest.mocked(findStoredRaidVideos).mockResolvedValue(new Map());
    jest
      .mocked(findRaidVideoTexts)
      .mockResolvedValue([{ id: 1, youtubeId: "again", title: "title again", description: null }]);
    jest
      .mocked(fetchYoutubeVideoDetails)
      .mockRejectedValue(new RaidVideoYoutubeError("YouTube videos.list returned status 403", 403));
    jest.mocked(listRaidVideosToClassify).mockResolvedValueOnce([
      { id: 3, youtubeId: "undescribed", title: "title undescribed", description: null },
      { id: 4, youtubeId: "described", title: "title described", description: "description" },
    ]);
    jest.mocked(listRaidVideosToClassify).mockResolvedValueOnce([]);

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "classify",
    });

    expect(fetchYoutubeVideoDetails).toHaveBeenCalledTimes(1);
    // The block is saved alone: the cursor and the resubmit queue move only with the batch.
    const blockSave = saves[0]!.progress.batches!;
    expect(blockSave.youtubeDetailsBlocked).toEqual({
      status: 403,
      message: "YouTube videos.list returned status 403",
      at: "2026-12-10T00:00:00.000Z",
    });
    expect(blockSave.classifyAfterId).toBe(2);
    expect(blockSave.resubmit).toEqual([resubmit]);
    expect(blockSave.inFlight).toEqual([]);
    expect(createMessageBatch).toHaveBeenCalledTimes(1);
    const batchSave = saves[1]!.progress;
    expect(batchSave.batches!.inFlight[0]!.requests.map((request) => request.youtubeIds)).toEqual([["described"]]);
    expect(batchSave.batches!.classifyAfterId).toBe(4);
    expect(batchSave.batches!.resubmit).toEqual([]);
    // The new video waits for the block to end, without details.
    expect(batchSave.classifyCandidates).toEqual([searchCandidate("new")]);
    expect(lastSavedProgress().classifyCandidates).toEqual([searchCandidate("new")]);

    // Once the batch has ended the run completes, logging the candidate it could not classify.
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run(saves[saves.length - 1]!.progress));
    jest
      .mocked(retrieveMessageBatch)
      .mockResolvedValue({ id: "msgbatch_new", processingStatus: "ended", resultsUrl: "https://api.anthropic.com/r" });
    jest.mocked(fetchMessageBatchResults).mockResolvedValue(new Map([["c0", succeeded([classificationItem(0)])]]));
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });
    expect(fetchYoutubeVideoDetails).toHaveBeenCalledTimes(1);
    expect(createMessageBatch).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      "Raid video collection run ended with candidates left unclassified",
      expect.objectContaining({ runId: 7, count: 1 }),
    );
  });

  it("sends a candidate read before the block first, from the details it was submitted with", async () => {
    const details = { ...youtubeDetail("read"), description: "description at submission" };
    const { youtubeId: _, ...readDetails } = details;
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(
      batchRun(
        "classify",
        {
          youtubeDetailsBlocked: { status: 403, message: "quota", at: "2026-12-09T23:50:00.000Z" },
        },
        { classifyCandidates: [searchCandidate("unread"), searchCandidate("read", readDetails)] },
      ),
    );
    jest.mocked(findStoredRaidVideos).mockResolvedValue(new Map());

    await collectRaidVideos(env, { now: () => NOW });

    expect(fetchYoutubeVideoDetails).not.toHaveBeenCalled();
    const [request] = jest.mocked(createMessageBatch).mock.calls[0]![1];
    expect(request!.params.messages[0]!.content).toContain(
      '{"i":0,"title":"title read","description":"description at submission"}',
    );
    expect(lastSavedProgress().batches!.inFlight[0]!.requests[0]!.youtubeIds).toEqual(["read"]);
  });

  it("stores a classified candidate once its batch has ended, from its details, with its search channel", async () => {
    const { youtubeId: _, ...details } = {
      ...youtubeDetail("new"),
      description: "description at submission\nScore: 46,123,456",
    };
    jest
      .mocked(findOpenRaidVideoCollectionRun)
      .mockResolvedValue(
        batchRun(
          "classify",
          { inFlight: [batch("classify", [{ customId: "c0", youtubeIds: ["new", "off"] }])] },
          { classifyCandidates: [searchCandidate("new", details), searchCandidate("off", details)] },
        ),
      );
    jest.mocked(findStoredRaidVideos).mockResolvedValue(new Map());
    endBatch([
      [
        "c0",
        succeeded([
          classificationItem(0, { auto: true, score: 46123456 }),
          classificationItem(1, { kind: "not_raid" }),
        ]),
      ],
    ]);
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });

    // Stored from the details read at submission: YouTube is not asked again.
    expect(fetchYoutubeVideoDetails).not.toHaveBeenCalled();
    expect(upsertRaidVideos).toHaveBeenCalledWith(
      env,
      [
        expect.objectContaining({
          youtubeId: "new",
          description: "description at submission\nScore: 46,123,456",
          // Taken as it is written in the description read at submission.
          score: 46123456,
          approximateScore: null,
          channelId: "channel-new",
          publishedAt: "2026-11-02T00:00:00Z",
          source: "youtube_search",
          searchQuery: "総力戦",
          boss: "kaiten",
          classification: expect.objectContaining({ auto: true, promptVersion: CLASSIFICATION_PROMPT_VERSION }),
        }),
      ],
      expect.anything(),
    );
    expect(addRaidVideoChannels).toHaveBeenCalledWith(
      env,
      [expect.objectContaining({ channelId: "channel-new", foundBy: "search", foundByYoutubeId: "new" })],
      expect.anything(),
    );
    // Classified once: not saved again as a stored video, and gone from the queue.
    expect(jest.mocked(saveRaidVideoClassifications).mock.calls[0]![1]).toEqual([]);
    expect(lastSavedProgress().classifyCandidates).toEqual([]);
  });

  it("classifies a candidate TL Search stored meanwhile as a stored video and adds its search channel", async () => {
    jest
      .mocked(findOpenRaidVideoCollectionRun)
      .mockResolvedValue(batchRun("classify", {}, { classifyCandidates: [searchCandidate("tl")] }));
    jest.mocked(findStoredRaidVideos).mockResolvedValue(new Map([["tl", { hasDescription: true }]]));
    jest
      .mocked(findRaidVideoTexts)
      .mockResolvedValue([{ id: 8, youtubeId: "tl", title: "stored title", description: "stored description" }]);

    await collectRaidVideos(env, { now: () => NOW });

    expect(fetchYoutubeVideoDetails).not.toHaveBeenCalled();
    const [request] = jest.mocked(createMessageBatch).mock.calls[0]![1];
    expect(request!.params.messages[0]!.content).toContain(
      '{"i":0,"title":"stored title","description":"stored description"}',
    );
    const saved = lastSavedProgress();
    expect(saved.classifyCandidates).toEqual([searchCandidate("tl")]);

    // The batch ends: the stored row is updated, not inserted, and the query that found it adds the channel.
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run(saved));
    endBatch([["c0", succeeded([classificationItem(0)])]]);
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });
    expect(jest.mocked(saveRaidVideoClassifications).mock.calls[0]![1].map((update) => update.youtubeId)).toEqual([
      "tl",
    ]);
    expect(upsertRaidVideos).toHaveBeenCalledWith(env, [], expect.anything());
    expect(addRaidVideoChannels).toHaveBeenCalledWith(
      env,
      [
        expect.objectContaining({
          channelId: "channel-tl",
          foundBy: "search",
          foundByQuery: "総力戦",
          foundByYoutubeId: "tl",
        }),
      ],
      expect.anything(),
    );
    expect(lastSavedProgress().classifyCandidates).toEqual([]);
  });

  it("reads new candidates' details a videos.list page at a time, leaving the rest queued for the next tick", async () => {
    let clock = NOW;
    const candidates = Array.from({ length: 120 }, (_, index) => searchCandidate(`n${index + 1}`));
    jest
      .mocked(findOpenRaidVideoCollectionRun)
      .mockResolvedValue(batchRun("classify", {}, { classifyCandidates: candidates }));
    jest.mocked(findStoredRaidVideos).mockResolvedValue(new Map());
    jest.mocked(fetchYoutubeVideoDetails).mockImplementation(async (_key, ids) => {
      clock += 20_000;
      return new Map(ids.map((id) => [id, youtubeDetail(id)]));
    });

    await expect(collectRaidVideos(env, { now: () => clock })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "classify",
    });

    expect(fetchYoutubeVideoDetails).toHaveBeenCalledTimes(1);
    expect(jest.mocked(fetchYoutubeVideoDetails).mock.calls[0]![1]).toEqual(
      candidates.slice(0, 50).map((candidate) => candidate.youtubeId),
    );
    expect(createMessageBatch).toHaveBeenCalledTimes(1);
    const saved = lastSavedProgress();
    expect(saved.batches!.inFlight[0]!.requests.flatMap((request) => request.youtubeIds)).toEqual(
      candidates.slice(0, 50).map((candidate) => candidate.youtubeId),
    );
    // Details only for the submitted ones; the other 70 wait, unread, for the next tick.
    expect(saved.classifyCandidates).toHaveLength(120);
    expect(saved.classifyCandidates!.filter((candidate) => candidate.details)).toHaveLength(50);
    expect(saved.classifyCandidates!.slice(50)).toEqual(candidates.slice(50));
  });

  it("logs the candidates a new run carried over from the previous one", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(null);
    jest.mocked(startRaidVideoCollectionRun).mockResolvedValue(
      run({
        step: "rank_match",
        classifyCandidates: [
          { ...searchCandidate("left"), carriedFromRunId: 6 },
          { ...searchCandidate("found today") },
        ],
      }),
    );
    emptyLaterSteps();

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({ status: "completed", runId: 7 });
    expect(logger.info).toHaveBeenCalledWith("Raid video candidates carried over from the previous run", {
      runId: 7,
      fromRunId: 6,
      count: 1,
    });
  });

  it("reads stored videos a videos.list page at a time and moves the cursor only past the pages read", async () => {
    let clock = NOW;
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(batchRun("classify", { classifyListed: false }));
    jest.mocked(listRaidVideosToClassify).mockResolvedValue(
      Array.from({ length: 120 }, (_, index) => ({
        id: index + 1,
        youtubeId: `v${index + 1}`,
        title: `title v${index + 1}`,
        description: null,
      })),
    );
    jest.mocked(fetchYoutubeVideoDetails).mockImplementation(async (_key, ids) => {
      clock += 20_000;
      return new Map(ids.map((id) => [id, youtubeDetail(id)]));
    });

    await expect(collectRaidVideos(env, { now: () => clock })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "classify",
    });

    expect(fetchYoutubeVideoDetails).toHaveBeenCalledTimes(1);
    expect(jest.mocked(fetchYoutubeVideoDetails).mock.calls[0]![1]).toHaveLength(50);
    expect(fillRaidVideoDetails).toHaveBeenCalledTimes(1);
    expect(jest.mocked(createMessageBatch).mock.calls[0]![1]).toHaveLength(2);
    const batches = lastSavedProgress().batches!;
    expect(batches.inFlight[0]!.requests.flatMap((request) => request.youtubeIds)).toHaveLength(50);
    expect(batches).toEqual(expect.objectContaining({ classifyAfterId: 50, classifyListed: false }));
  });

  it("reads description parties results by custom_id and saves the videos of the requests that succeeded", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(
      batchRun("description_parties", {
        inFlight: [
          batch("description_parties", [
            { customId: "d0", youtubeIds: ["a", "b"] },
            { customId: "d1", youtubeIds: ["c"] },
          ]),
        ],
      }),
    );
    endBatch([
      ["d1", { type: "canceled" }],
      [
        "d0",
        succeeded([
          { n: 1, has_parties: false, parties: [] },
          { n: 0, has_parties: false, parties: [] },
        ]),
      ],
    ]);
    jest
      .mocked(findRaidVideoTexts)
      .mockResolvedValue([{ id: 1, youtubeId: "c", title: "title c", description: "description c" }]);

    await expect(collectRaidVideos(env, { now: () => NOW })).resolves.toEqual({
      status: "in_progress",
      runId: 7,
      step: "description_parties",
    });

    expect(saveRaidVideoDescriptionParties).toHaveBeenCalledWith(
      env,
      ["a", "b"],
      [],
      "2026-12-10T00:00:00.000Z",
      expect.anything(),
    );
    expect(jest.mocked(createMessageBatch).mock.calls[0]![1].map((request) => request.customId)).toEqual(["d0"]);
    expect(lastSavedProgress().batches!.inFlight[0]!.requests).toEqual([
      { customId: "d0", youtubeIds: ["c"], attempt: 2, youtubeMissing: [] },
    ]);
  });

  it("keeps the description parties a response answered and sends only the videos it left out again", async () => {
    jest
      .mocked(fetchRaidVideoStudentNames)
      .mockResolvedValue(
        ["1", "2", "3", "4", "5", "6"].map((uid) => ({ uid, name: `학생${uid}`, nameJa: `生徒${uid}` })),
      );
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(
      batchRun("description_parties", {
        inFlight: [
          batch("description_parties", [
            { customId: "d0", youtubeIds: ["a", "b", "c"] },
            { customId: "d1", youtubeIds: ["d", "e"], attempt: MESSAGE_BATCH_MAX_ATTEMPTS },
          ]),
        ],
      }),
    );
    endBatch([
      [
        "d0",
        succeeded([
          {
            n: 0,
            has_parties: true,
            parties: [{ students: ["生徒1", "生徒2", "生徒3", "生徒4", "生徒5", "生徒6"] }],
          },
          { n: 2, has_parties: false, parties: [] },
        ]),
      ],
      // The last attempt answers nothing: both videos fail for good and nothing is sent again.
      ["d1", succeeded([])],
    ]);
    jest
      .mocked(findRaidVideoTexts)
      .mockResolvedValue([{ id: 2, youtubeId: "b", title: "title b", description: "description b" }]);

    await collectRaidVideos(env, { now: () => NOW });

    expect(saveRaidVideoDescriptionParties).toHaveBeenCalledWith(
      env,
      ["a", "c"],
      [{ youtubeId: "a", parties: [["1", "2", "3", "4", "5", "6"]] }],
      "2026-12-10T00:00:00.000Z",
      expect.anything(),
    );
    expect(jest.mocked(findRaidVideoTexts).mock.calls[0]![1]).toEqual(["b"]);
    const batches = lastSavedProgress().batches!;
    expect(batches.inFlight[0]!.requests).toEqual([
      { customId: "d0", youtubeIds: ["b"], attempt: 2, youtubeMissing: [] },
    ]);
    expect(batches.failures).toEqual([
      expect.objectContaining({
        customId: "d1",
        youtubeIds: ["d", "e"],
        errorType: "invalid_output",
        attempt: MESSAGE_BATCH_MAX_ATTEMPTS,
        message: expect.stringContaining("missing d, e "),
      }),
    ]);
  });
});
