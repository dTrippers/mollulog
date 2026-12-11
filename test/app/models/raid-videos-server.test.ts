import { afterEach, describe, expect, it, jest } from "@jest/globals";
import type { StoredRaidVideo } from "~/db/postgres/raid-videos";
import { fetchRaidVideos } from "~/lib/ranks/videos";
import { toRaidVideoItem } from "~/models/raid-videos.server";

afterEach(() => {
  jest.restoreAllMocks();
});

const stored: StoredRaidVideo = {
  youtubeId: "abc123",
  title: "총력전 비나 경장갑 토먼트 39480562",
  channelTitle: "Example Channel",
  thumbnailUrl: "https://i.ytimg.com/vi/abc123/hqdefault.jpg",
  publishedAt: "2026-04-12T09:00:00Z",
  raidType: "total_assault",
  boss: "binah",
  defenseType: "light",
  terrain: "street",
  score: 39480562,
  approximateScore: null,
  isMock: false,
  sourceParties: [
    { source: "description", parties: [["1", "2", "3", "4", "5", "6"]] },
    { source: "tl_search", parties: [["10085", "10123"], ["10086"]] },
  ],
  rankMatch: {
    raidType: "total_assault",
    season: 80,
    defenseType: "light",
    rank: 123,
    finalRank: 120,
    parties: [
      {
        students: [{ uid: "10085", level: 90, tier: 5, weaponTier: 4, isAssist: false }, null, null, null, null, null],
      },
    ],
  },
  rankHint: null,
};

/** The same video as ranks' GET /v1/videos returned it. */
function asRanksJson(video: StoredRaidVideo) {
  return {
    youtubeId: video.youtubeId,
    title: video.title,
    channelTitle: video.channelTitle,
    thumbnailUrl: video.thumbnailUrl,
    publishedAt: video.publishedAt,
    raidType: video.raidType,
    boss: video.boss,
    defenseType: video.defenseType,
    ...(video.score === null ? {} : { score: video.score }),
    // ranks left sourceParties out of a video without any.
    ...(video.sourceParties.length === 0
      ? {}
      : {
          sourceParties: video.sourceParties.map(({ source, parties }) => ({
            source,
            parties: parties.map((party) => ({ students: party.map((uid) => ({ uid })) })),
          })),
        }),
    ...(video.rankMatch ? { rankMatch: video.rankMatch } : {}),
    ...(video.rankHint ? { rankHint: video.rankHint } : {}),
  };
}

async function viaRanks(video: StoredRaidVideo) {
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(JSON.stringify({ videos: [asRanksJson(video)], total: 1, hasMore: false })));
  const { videos } = await fetchRaidVideos({ raidType: video.raidType, boss: video.boss });
  return videos[0];
}

describe("toRaidVideoItem", () => {
  it.each([
    ["an exact match", stored],
    ["a hint without a match", { ...stored, rankMatch: null, rankHint: { rank: 55 } }],
    [
      "no score, unknown defense type and no parties",
      { ...stored, score: null, defenseType: "unknown", sourceParties: [], rankMatch: null },
    ],
  ])("gives the item ranks' mapper gave for %s", async (_name, video) => {
    expect(toRaidVideoItem(video)).toEqual(await viaRanks(video));
  });

  it("gives an approximate score apart from the exact one", () => {
    expect(toRaidVideoItem({ ...stored, score: null, approximateScore: 26097000 })).toMatchObject({
      score: undefined,
      approximateScore: 26097000,
    });
    expect(toRaidVideoItem(stored).approximateScore).toBeUndefined();
  });

  it("keeps a party's number when an earlier description party was dropped", () => {
    const item = toRaidVideoItem({
      ...stored,
      sourceParties: [
        { source: "description", parties: [["1", "2", "3", "4", "5", "6"], [], ["7", "8", "9", "10", "11", "12"]] },
      ],
    });
    expect(item.sourceParties?.[0].parties.map(({ partyIndex }) => partyIndex)).toEqual([0, 2]);
  });
});
