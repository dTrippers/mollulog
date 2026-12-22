import { afterEach, describe, expect, it, jest } from "@jest/globals";
import {
  isRankMatchRequestable,
  RaidVideoRankMatchError,
  type RankMatchRequestVideo,
  requestRankMatches,
} from "~/lib/raid-videos/rank-match.server";

const video: RankMatchRequestVideo = {
  youtubeId: "abc123",
  raidType: "elimination",
  boss: "binah",
  defenseType: "light",
  publishedAt: "2026-04-12T09:00:00.000Z",
  title: "대결전 비나 경장갑 39,480,562",
  description: null,
  parties: [["10085", "10123", "10089", "10000", "20052", "20027"]],
};

const answer = {
  youtubeId: "abc123",
  matchRaidType: "elimination",
  matchSeason: 80,
  ranksLoaded: true,
  rankMatch: {
    raidType: "elimination",
    season: 80,
    defenseType: "light",
    rank: 123,
    finalRank: 120,
    parties: [{ students: [{ uid: "10085", level: 90, tier: 5, weaponTier: 4, isAssist: false }, null] }],
  },
  rankHint: null,
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe("ranks video rank match", () => {
  it("sends only rows ranks accepts", () => {
    expect(isRankMatchRequestable(video)).toBe(true);
    expect(isRankMatchRequestable({ ...video, parties: [] })).toBe(false);
    expect(isRankMatchRequestable({ ...video, parties: [["10085"], []] })).toBe(false);
    expect(isRankMatchRequestable({ ...video, parties: [["10085", "unknown"]] })).toBe(false);
    expect(isRankMatchRequestable({ ...video, boss: "" })).toBe(false);
    expect(isRankMatchRequestable({ ...video, publishedAt: "" })).toBe(false);
    expect(isRankMatchRequestable({ ...video, raidType: "joint_firing" })).toBe(false);
  });

  it("posts the videos and returns ranks' answers in order", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ videos: [answer] }), { status: 200 }));

    await expect(requestRankMatches([video])).resolves.toEqual([answer]);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/v1\/video-rank-matches$/);
    expect(JSON.parse(String(init?.body))).toEqual({
      videos: [
        {
          youtubeId: "abc123",
          raidType: "elimination",
          boss: "binah",
          defenseType: "light",
          publishedAt: "2026-04-12T09:00:00Z",
          title: "대결전 비나 경장갑 39,480,562",
          description: "",
          parties: video.parties,
        },
      ],
    });
  });

  it("leaves an unknown defense type out so ranks matches across defense types", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ videos: [{ ...answer, rankMatch: null }] }), { status: 200 }));
    await requestRankMatches([{ ...video, defenseType: "unknown" }]);
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body)) as { videos: Array<Record<string, unknown>> };
    expect(body.videos[0]).not.toHaveProperty("defenseType");
  });

  it.each([400, 500, 503, 504])("fails on HTTP %i instead of returning no match", async (status) => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response("Failed to match video ranks", { status }));
    const error = await requestRankMatches([video]).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RaidVideoRankMatchError);
    expect((error as RaidVideoRankMatchError).status).toBe(status);
  });

  it("refuses more than 20 videos in one request", async () => {
    const fetchMock = jest.spyOn(globalThis, "fetch");
    await expect(requestRankMatches(Array.from({ length: 21 }, () => video))).rejects.toThrow("At most 20");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails on an answer that does not match the request", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ videos: [{ ...answer, youtubeId: "other" }] }), { status: 200 }),
      );
    await expect(requestRankMatches([video])).rejects.toThrow("out of request order");
  });

  it("keeps a null ranksLoaded, which means never retry", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          videos: [{ ...answer, matchRaidType: "unlimit", matchSeason: 12, ranksLoaded: null, rankMatch: null }],
        }),
        { status: 200 },
      ),
    );
    const [result] = await requestRankMatches([video]);
    expect(result).toMatchObject({ matchRaidType: "unlimit", matchSeason: 12, ranksLoaded: null, rankMatch: null });
  });
});
