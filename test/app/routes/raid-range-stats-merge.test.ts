import { describe, expect, it } from "@jest/globals";
import type { RangeStats } from "~/lib/ranks/range-stats";
import { mergeRangeStats } from "~/routes/raids.$raidType.$seasonIndex._components/raid-range-stats";

type Formation = RangeStats["oftenUsedParties"][number];

function party(...uids: string[]): Formation["parties"][number] {
  return {
    students: uids.map((uid) =>
      uid === "" ? { slot: "empty", empty: {} } : { slot: "student", student: { uid, level: 0, tier: 0 } },
    ),
  };
}

function range(sampleSize: number, oftenUsedParties: Formation[]): RangeStats {
  return { sampleSize, partyCounts: [], studentUsage: [], oftenUsedParties };
}

describe("mergeRangeStats", () => {
  it("adds up a formation shown in another party order and keeps the best ranked entry's order", () => {
    const merged = mergeRangeStats([
      range(5, [
        { count: 2, maxRank: 220, maxScore: 40_051_598, parties: [party("10045", "10123"), party("10140", "10134")] },
      ]),
      range(5, [
        {
          count: 3,
          maxRank: 219,
          maxScore: 40_052_320,
          parties: [party("10134", "", "10140"), party("10123", "10045")],
        },
        { count: 4, maxRank: 300, maxScore: 40_040_000, parties: [party("10001")] },
      ]),
    ]);

    expect(merged.oftenUsedParties).toEqual([
      { count: 5, maxRank: 219, maxScore: 40_052_320, parties: [party("10134", "", "10140"), party("10123", "10045")] },
      { count: 4, maxRank: 300, maxScore: 40_040_000, parties: [party("10001")] },
    ]);
  });
});
