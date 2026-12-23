import { describe, expect, it } from "@jest/globals";
import { raidPartyCopyText } from "~/domain/chat-conversation";
import {
  type RaidPartyBlock,
  raidPartyButtonPaths,
  raidPartyDifficultyAndTime,
  raidPartySlots,
  raidRanksPath,
} from "~/domain/chat-raid-party";
import type { AnswerPartyLookup, AnswerPartyPage } from "~/models/al1s-question-contract";

function page(lookup: AnswerPartyLookup, overrides: Partial<AnswerPartyPage> = {}): AnswerPartyPage {
  return { raidType: "total_assault", seasonIndex: 92, defenseType: "light", lookup, ...overrides };
}

function card(overrides: Partial<RaidPartyBlock> = {}): RaidPartyBlock {
  return {
    type: "raid_party",
    sourceId: "s1",
    rank: 38_392,
    score: 39_352_561,
    parties: [
      [
        { uid: "10059", name: "미카", studentTier: 5, weaponTier: 2, isAssist: false },
        null,
        { uid: "10000", name: "아로나", studentTier: 3, weaponTier: 0, isAssist: true },
      ],
      [{ uid: "10001", name: "플라나", studentTier: 4, weaponTier: 0, isAssist: false }],
    ],
    page: page({ type: "rank" }),
    ...overrides,
  };
}

describe("raidRanksPath", () => {
  it("opens the page of a rank, and omits the first page", () => {
    expect(raidRanksPath(page({ type: "rank" }), 38_392)).toBe(
      "/raids/total-assault/92/ranks?defenseType=light&page=3840",
    );
    expect(raidRanksPath(page({ type: "rank" }, { seasonIndex: 89 }), 20_000)).toBe(
      "/raids/total-assault/89/ranks?defenseType=light&page=2000",
    );
    expect(raidRanksPath(page({ type: "rank" }), 10)).toBe("/raids/total-assault/92/ranks?defenseType=light");
    expect(raidRanksPath(page({ type: "rank" }), 11)).toBe("/raids/total-assault/92/ranks?defenseType=light&page=2");
  });

  it("opens the bounds of a score range", () => {
    expect(raidRanksPath(page({ type: "score_range", scoreGte: 60_000_000, scoreLt: 70_000_000 }), 5)).toBe(
      "/raids/total-assault/92/ranks?defenseType=light&scoreGte=60000000&scoreLt=70000000",
    );
  });

  it("opens every student of a student filter with its total tier", () => {
    expect(
      raidRanksPath(
        page({
          type: "student_filter",
          include: [
            { uid: "10000", studentTier: null, weaponTier: null },
            { uid: "10001", studentTier: 4, weaponTier: null },
            { uid: "10002", studentTier: 5, weaponTier: null },
            { uid: "10003", studentTier: 5, weaponTier: 2 },
            { uid: "10004", studentTier: null, weaponTier: 1 },
          ],
          exclude: [{ uid: "10059", studentTier: null, weaponTier: null }],
        }),
        1,
      ),
    ).toBe(
      "/raids/total-assault/92/ranks?defenseType=light&include=10000&include=10001%3A4&include=10002%3A5&include=10003%3A7&include=10004%3A6&exclude=10059",
    );
  });

  it("names the season page of the raid type, and has none for a raid type without one", () => {
    expect(
      raidRanksPath(page({ type: "rank" }, { raidType: "elimination", seasonIndex: 38, defenseType: "heavy" }), 1),
    ).toBe("/raids/grand-assault/38/ranks?defenseType=heavy");
    expect(raidRanksPath(page({ type: "rank" }, { raidType: "allied" }), 1)).toBeNull();
  });
});

describe("raidPartyButtonPaths", () => {
  it("keeps the button of the last card among cards that lead to the same address", () => {
    const first = card({ rank: 38_392 });
    const second = card({ rank: 38_395 });
    const other = card({ rank: 20_000, page: page({ type: "rank" }, { seasonIndex: 89 }) });
    expect(raidPartyButtonPaths([first, { type: "markdown", text: "중간" }, second, other])).toEqual([
      null,
      null,
      "/raids/total-assault/92/ranks?defenseType=light&page=3840",
      "/raids/total-assault/89/ranks?defenseType=light&page=2000",
    ]);
  });

  it("leaves a card without a page, and a page without a season page, with no button", () => {
    const { page: _page, ...withoutPage } = card();
    expect(
      raidPartyButtonPaths([
        withoutPage as RaidPartyBlock,
        card({ page: page({ type: "rank" }, { raidType: "allied" }) }),
      ]),
    ).toEqual([null, null]);
  });
});

describe("raidPartySlots", () => {
  it("sums the student and weapon tiers and keeps empty slots", () => {
    expect(raidPartySlots(card())).toEqual([
      [
        { uid: "10059", name: "미카", tier: 7, isAssist: false, unrecruited: false },
        { uid: null, name: null, tier: null, isAssist: false, unrecruited: false },
        { uid: "10000", name: "아로나", tier: 3, isAssist: true, unrecruited: false },
      ],
      [{ uid: "10001", name: "플라나", tier: 4, isAssist: false, unrecruited: false }],
    ]);
  });
});

describe("raidPartyDifficultyAndTime", () => {
  it("places the score on the boss's table", () => {
    const placed = raidPartyDifficultyAndTime(card({ boss: "hod" }));
    expect(placed).not.toBeNull();
    expect(placed?.difficulty).toEqual(expect.any(String));
    expect(placed?.time).toMatch(/^\d+:\d{2}/);
  });

  it("is null without a boss, and for a score or boss the table cannot place", () => {
    expect(raidPartyDifficultyAndTime(card())).toBeNull();
    expect(raidPartyDifficultyAndTime(card({ boss: "unknown-boss" }))).toBeNull();
    expect(raidPartyDifficultyAndTime(card({ boss: "hod", score: 1 }))).toBeNull();
  });
});

describe("raidPartyCopyText", () => {
  it("writes the rank, the score and each party's students", () => {
    expect(raidPartyCopyText(card())).toBe(
      [
        "38,392위 기록 (점수 39,352,561점)",
        "- 1파티: 미카 5성·전용무기 2성, 아로나 3성(조력)",
        "- 2파티: 플라나 4성",
      ].join("\n"),
    );
  });
});
