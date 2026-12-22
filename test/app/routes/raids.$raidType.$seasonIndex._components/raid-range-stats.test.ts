import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { Defense } from "~/graphql/graphql";
import { fetchRangeStats } from "~/lib/ranks/range-stats";
import {
  fetchSelectedRangeStats,
  getRangeStatsCacheKey,
  isSameSelectedRange,
  type SelectedRange,
} from "~/routes/raids.$raidType.$seasonIndex._components/raid-range-stats";

jest.mock("~/lib/ranks/range-stats", () => ({
  fetchRangeStats: jest.fn(),
}));

const fetchRangeStatsMock = fetchRangeStats as jest.MockedFunction<typeof fetchRangeStats>;

const SEASON = { raidType: "total_assault" as const, season: 85, defenseType: Defense.Heavy };

// A difficulty chosen with the 난이도 control, and a drag over the same scores.
const lunaticBand: SelectedRange = { difficulty: "lunatic", scoreRanges: [{ gte: 10_300, lt: 10_600 }] };
const tormentBand: SelectedRange = { difficulty: "torment", scoreRanges: [{ gte: 5_000, lt: 5_300 }] };
const lunaticDrag: SelectedRange = { scoreRanges: [{ gte: 10_300, lt: 10_600 }] };
const twoDifficultyDrag: SelectedRange = {
  scoreRanges: [
    { gte: 5_200, lt: 5_300 },
    { gte: 10_300, lt: 10_400 },
  ],
};

describe("range selection keys", () => {
  it("keeps a drag across a whole difficulty apart from the difficulty itself", () => {
    expect(isSameSelectedRange(lunaticDrag, lunaticBand)).toBe(false);
    expect(getRangeStatsCacheKey({ ...SEASON, range: lunaticDrag })).not.toBe(
      getRangeStatsCacheKey({ ...SEASON, range: lunaticBand }),
    );
  });

  it("gives the whole season, a difficulty, and a score range separate cache keys", () => {
    const keys = [
      getRangeStatsCacheKey({ ...SEASON, range: null }),
      getRangeStatsCacheKey({ ...SEASON, range: lunaticBand }),
      getRangeStatsCacheKey({ ...SEASON, range: tormentBand }),
      getRangeStatsCacheKey({ ...SEASON, range: lunaticDrag }),
      getRangeStatsCacheKey({ ...SEASON, range: twoDifficultyDrag }),
    ];

    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("fetchSelectedRangeStats", () => {
  beforeEach(() => {
    fetchRangeStatsMock.mockReset();
    fetchRangeStatsMock.mockResolvedValue({
      sampleSize: 0,
      partyCounts: [],
      studentUsage: [],
      oftenUsedParties: [],
    } as unknown as Awaited<ReturnType<typeof fetchRangeStats>>);
  });

  it("requests the whole season without difficulty or score bounds", async () => {
    await fetchSelectedRangeStats({ ...SEASON, range: null });

    expect(fetchRangeStatsMock).toHaveBeenCalledTimes(1);
    expect(fetchRangeStatsMock.mock.calls[0][0]).toEqual({ ...SEASON, topParties: 5 });
  });

  it("requests a difficulty by name without score bounds", async () => {
    await fetchSelectedRangeStats({ ...SEASON, range: lunaticBand });

    expect(fetchRangeStatsMock).toHaveBeenCalledTimes(1);
    expect(fetchRangeStatsMock.mock.calls[0][0]).toEqual({ ...SEASON, difficulty: "lunatic", topParties: 5 });
  });

  it("requests a dragged range by score bounds without difficulty, one request per difficulty", async () => {
    await fetchSelectedRangeStats({ ...SEASON, range: twoDifficultyDrag });

    expect(fetchRangeStatsMock).toHaveBeenCalledTimes(2);
    expect(fetchRangeStatsMock.mock.calls.map(([params]) => params)).toEqual([
      { ...SEASON, scoreGte: 5_200, scoreLt: 5_300, topParties: 20 },
      { ...SEASON, scoreGte: 10_300, scoreLt: 10_400, topParties: 20 },
    ]);
  });
});
