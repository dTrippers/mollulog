import { describe, expect, it } from "@jest/globals";
import { Defense } from "../../../app/graphql/graphql";
import {
  buildRaidYoutubeSearchUrl,
  getRaidVideoParties,
  raidVideoScoreLabel,
  raidVideoScoreRangeLabel,
} from "../../../app/models/raid-videos";

describe("getRaidVideoParties", () => {
  const exactParties = [{ partyIndex: 0, slots: [] }];
  const sourceParties = [
    { partyIndex: 0, slots: [] },
    { partyIndex: 1, slots: [] },
  ];

  it("prefers the official rank formation when an exact match exists", () => {
    expect(
      getRaidVideoParties({
        rankMatch: { rank: 123, finalRank: 120, parties: exactParties },
        sourceParties: [{ source: "tl_search", parties: sourceParties }],
      }),
    ).toBe(exactParties);
  });

  it("uses a complete source formation without an exact rank match", () => {
    expect(getRaidVideoParties({ sourceParties: [{ source: "tl_search", parties: sourceParties }] })).toBe(
      sourceParties,
    );
  });
});

describe("raidVideoScoreLabel", () => {
  it("shows an exact score in full", () => {
    expect(raidVideoScoreLabel({ score: 26097123, approximateScore: 26097000 })).toBe("26,097,123점");
  });

  it("shows an approximate score in 만, marked as approximate", () => {
    expect(raidVideoScoreLabel({ approximateScore: 26097000 })).toBe("약 2,609.7만 점");
    expect(raidVideoScoreLabel({ approximateScore: 40000000 })).toBe("약 4,000만 점");
    expect(raidVideoScoreLabel({ approximateScore: 40001000 })).toBe("약 4,000.1만 점");
  });

  it("shows nothing without a score", () => {
    expect(raidVideoScoreLabel({})).toBeNull();
  });
});

describe("raidVideoScoreRangeLabel", () => {
  const exact = (value: number) => ({ value, approximate: false });
  const approximate = (value: number) => ({ value, approximate: true });

  it("writes the lowest to the highest score with the unit once", () => {
    expect(raidVideoScoreRangeLabel({ min: exact(25912345), max: exact(26097123) })).toBe("25,912,345 ~ 26,097,123점");
  });

  it("marks an approximate end as the score label does", () => {
    expect(raidVideoScoreRangeLabel({ min: approximate(25912000), max: exact(26097123) })).toBe(
      "약 2,591.2만 ~ 26,097,123점",
    );
    expect(raidVideoScoreRangeLabel({ min: exact(25912345), max: approximate(26097000) })).toBe(
      "25,912,345 ~ 약 2,609.7만 점",
    );
  });

  it("writes one score when both ends are the same", () => {
    expect(raidVideoScoreRangeLabel({ min: exact(26097123), max: exact(26097123) })).toBe("26,097,123점");
    expect(raidVideoScoreRangeLabel({ min: approximate(26097000), max: approximate(26097000) })).toBe(
      "약 2,609.7만 점",
    );
  });
});

describe("buildRaidYoutubeSearchUrl", () => {
  it("builds a season search with official Japanese raid and defense type names", () => {
    const result = buildRaidYoutubeSearchUrl({
      raidType: "elimination",
      bossName: "ヒエロニムス",
      defenseType: Defense.Special,
      from: "2026-03-04",
      to: "2026-03-14",
    });

    expect(result).not.toBeNull();
    const url = new URL(result as string);
    expect(url.origin).toBe("https://www.youtube.com");
    expect(url.pathname).toBe("/results");
    expect(url.searchParams.get("search_query")).toBe(
      "大決戦 ヒエロニムス 特殊装甲 after:2026-03-04 before:2026-03-14",
    );
  });

  it("makes no search for a boss BAQL has no Japanese name for", () => {
    expect(
      buildRaidYoutubeSearchUrl({
        raidType: "elimination",
        bossName: null,
        defenseType: Defense.Special,
        from: "2026-03-04",
        to: "2026-03-14",
      }),
    ).toBeNull();
  });

  it("does not expose an incomplete search when required labels cannot be resolved", () => {
    expect(
      buildRaidYoutubeSearchUrl({
        raidType: "allied",
        bossName: "連合作戦",
        defenseType: Defense.Special,
        from: "2026-03-04",
        to: "2026-03-14",
      }),
    ).toBeNull();
  });
});
