import { beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("~/db/postgres/raid-videos", () => ({
  addRaidVideoChannels: jest.fn(),
  createRaidVideoCollectionRun: jest.fn(),
  findOpenRaidVideoCollectionRun: jest.fn(),
  findStoredRaidVideoIds: jest.fn(),
  listRaidVideoChannels: jest.fn(),
  listRaidVideoSearchQueries: jest.fn(),
  listRaidVideosForDescriptionParties: jest.fn(),
  listRaidVideosToClassify: jest.fn(),
  listRaidVideosToRankMatch: jest.fn(),
  markRaidVideoSearchQuerySearched: jest.fn(),
  saveRaidVideoClassifications: jest.fn(),
  saveRaidVideoCollectionProgress: jest.fn(),
  saveRaidVideoDescriptionParties: jest.fn(),
  saveRaidVideoRankMatches: jest.fn(),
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

jest.mock("~/lib/observability.server", () => ({
  getLogger: jest.fn(() => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() })),
}));

import {
  createRaidVideoCollectionRun,
  findOpenRaidVideoCollectionRun,
  listRaidVideosToRankMatch,
  type RaidVideoToRankMatch,
  saveRaidVideoCollectionProgress,
  saveRaidVideoRankMatches,
} from "~/db/postgres/raid-videos";
import type { RaidVideoCollectionProgress } from "~/domain/raid-video";
import { isKvCacheWindowFresh, markKvCacheWindow } from "~/lib/cache";
import { requestRankMatches } from "~/lib/raid-videos/rank-match.server";
import { fetchTlSearchVariant, TlSearchError } from "~/lib/raid-videos/tl-search.server";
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

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(isKvCacheWindowFresh).mockResolvedValue(false);
  jest.mocked(saveRaidVideoCollectionProgress).mockResolvedValue();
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
    expect(createRaidVideoCollectionRun).not.toHaveBeenCalled();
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
      expect.objectContaining({ step: "done" }),
      "2026-12-10T00:00:00.000Z",
      expect.anything(),
    );
    expect(markKvCacheWindow).toHaveBeenCalledWith(env, "marker");
  });

  it("leaves the run open and the day unmarked when ranks fails", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "rank_match" }));
    jest.mocked(listRaidVideosToRankMatch).mockResolvedValue([storedVideo]);
    jest.mocked(requestRankMatches).mockRejectedValue(new Error("ranks video rank match returned HTTP 503"));

    await expect(collectRaidVideos(env, { now: () => NOW })).rejects.toThrow("HTTP 503");
    expect(saveRaidVideoRankMatches).not.toHaveBeenCalled();
    expect(markKvCacheWindow).not.toHaveBeenCalled();
  });

  it("stops TL Search for the run on 429 and fails the tick without retrying", async () => {
    jest.mocked(findOpenRaidVideoCollectionRun).mockResolvedValue(run({ step: "tl_search" }));
    jest
      .mocked(getAllRaidSchedules)
      .mockResolvedValue([schedule("kaiten", "total_assault", "2026-11-01T02:00:00Z", "2026-11-08T02:00:00Z")]);
    jest.mocked(fetchTlSearchVariant).mockRejectedValue(new TlSearchError("TL Search returned status 429", 429));

    await expect(collectRaidVideos(env, { now: () => NOW })).rejects.toThrow("HTTP 429");

    expect(fetchTlSearchVariant).toHaveBeenCalledTimes(1);
    expect(saveRaidVideoCollectionProgress).toHaveBeenLastCalledWith(
      env,
      7,
      expect.objectContaining({
        step: "classify",
        tlSearchDone: ["kaiten:4"],
        tlSearchBlocked: { status: 429, at: "2026-12-10T00:00:00.000Z" },
      }),
      null,
      expect.anything(),
    );
    expect(markKvCacheWindow).not.toHaveBeenCalled();
  });
});
