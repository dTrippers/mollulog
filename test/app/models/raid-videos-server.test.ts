import { describe, expect, it } from "@jest/globals";
import type { StoredRaidVideo } from "~/db/postgres/raid-videos";
import { toRaidVideoItem } from "~/models/raid-videos.server";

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

const sourceSlot = (studentUid: string, slotIndex: number) => ({
  slotIndex,
  tier: null,
  level: null,
  isAssist: null,
  studentUid,
});

const emptySlot = (slotIndex: number) => ({ slotIndex, tier: null, level: null, isAssist: null, studentUid: null });

/** The item of `stored`, in the shape ranks' GET /v1/videos gave the screen. */
const storedItem = {
  title: stored.title,
  channelTitle: stored.channelTitle,
  score: 39480562,
  youtubeId: "abc123",
  thumbnailUrl: stored.thumbnailUrl,
  publishedAt: stored.publishedAt,
  defenseType: "light",
  sourceParties: [
    { source: "description", parties: [{ partyIndex: 0, slots: ["1", "2", "3", "4", "5", "6"].map(sourceSlot) }] },
    {
      source: "tl_search",
      parties: [
        { partyIndex: 0, slots: ["10085", "10123"].map(sourceSlot) },
        { partyIndex: 1, slots: ["10086"].map(sourceSlot) },
      ],
    },
  ],
  rankMatch: {
    rank: 123,
    finalRank: 120,
    parties: [
      {
        partyIndex: 0,
        slots: [
          // 5 stars and exclusive weapon level 4 make the total tier 9.
          { slotIndex: 0, tier: 9, level: 90, isAssist: false, studentUid: "10085" },
          ...[1, 2, 3, 4, 5].map(emptySlot),
        ],
      },
    ],
  },
};

describe("toRaidVideoItem", () => {
  it("maps an exact match with its parties", () => {
    expect(toRaidVideoItem(stored)).toEqual(storedItem);
  });

  it("maps a hint without a match", () => {
    expect(toRaidVideoItem({ ...stored, rankMatch: null, rankHint: { rank: 55 } })).toEqual({
      ...storedItem,
      rankMatch: undefined,
      rankHint: { rank: 55 },
    });
  });

  it("leaves out a missing score, an unknown defense type and missing parties", () => {
    const item = toRaidVideoItem({
      ...stored,
      score: null,
      defenseType: "unknown",
      sourceParties: [],
      rankMatch: null,
    });

    expect(item).toEqual({
      title: stored.title,
      channelTitle: stored.channelTitle,
      youtubeId: "abc123",
      thumbnailUrl: stored.thumbnailUrl,
      publishedAt: stored.publishedAt,
    });
    expect(item).not.toHaveProperty("defenseType");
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
