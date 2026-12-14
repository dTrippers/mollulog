import { describe, expect, it } from "@jest/globals";
import {
  averagePartyCount,
  bucketTierCounts,
  buildDisplayCutlines,
  buildPartyCountOptions,
  compareCutlines,
  compareDifficultyShares,
  compareStudentUsage,
  deriveCutlinesFromBands,
  difficultyLabel,
  findPreviousComparableRaid,
  formatClearTimeImpact,
  formatClearTimeMillisec,
  formatPartyCountDelta,
  formatPartyCountImpact,
  formatPartyCountParam,
  formatPercentPointDelta,
  formatScoreRangeLabel,
  formatSecondsDelta,
  formatShare,
  getSameBossComparableRaids,
  orderDifficulties,
  parsePartyCountParam,
  partyCountMatches,
  scoreToClearTime,
  seasonDifficulties,
  seasonScreenPath,
  studentImpactState,
  studentUsageRatio,
} from "~/domain/raid-season-detail";
import type { ClearTimeDifficultyBand } from "~/lib/ranks/clear-time-distribution";

function band(difficulty: string, minScore: number, maxScore: number, sampleCount: number): ClearTimeDifficultyBand {
  return {
    difficulty,
    scorePerSecond: 1000,
    floorScore: minScore,
    minSec: 0,
    maxSec: 240,
    minScore,
    maxScore,
    sampleCount,
  };
}

const BANDS = [
  band("insane", 20_000_000, 30_000_000, 9_000),
  band("lunatic", 44_000_000, 53_000_000, 3_030),
  band("torment", 31_000_000, 43_000_000, 7_970),
];

describe("dynamic difficulties", () => {
  it("orders difficulties by their band scores, highest first", () => {
    expect(orderDifficulties(["insane", "lunatic", "torment"], BANDS)).toEqual(["lunatic", "torment", "insane"]);
  });

  it("puts a difficulty the game adds later above the known ones and labels it by its key", () => {
    expect(orderDifficulties(["lunatic", "abyss", "insane"])).toEqual(["abyss", "lunatic", "insane"]);
    expect(difficultyLabel("abyss")).toBe("abyss");
    expect(difficultyLabel("torment")).toBe("토먼트");
  });

  it("takes the bands with samples, else the clear levels with counts", () => {
    expect(seasonDifficulties({ bands: [...BANDS, band("extreme", 0, 1, 0)], clearLevels: {} })).toEqual([
      "lunatic",
      "torment",
      "insane",
    ]);
    expect(seasonDifficulties({ bands: [], clearLevels: { torment: 5, insane: 10, extreme: 0 } })).toEqual([
      "torment",
      "insane",
    ]);
  });
});

describe("cutlines", () => {
  it("derives only the exact rows from the bands: 1위, each boundary and 플래티넘 컷", () => {
    expect(deriveCutlinesFromBands(BANDS)).toEqual([
      { kind: "rank", rank: 1, score: 53_000_000, difficulty: "lunatic" },
      { kind: "difficulty_boundary", rank: 3_030, score: 44_000_000, difficulty: "lunatic" },
      { kind: "difficulty_boundary", rank: 11_000, score: 31_000_000, difficulty: "torment" },
      { kind: "platinum_cut", rank: 20_000, score: 20_000_000, difficulty: "insane" },
    ]);
  });

  it("labels the rows and prefers the service's cutlines over the bands", () => {
    const fromBands = buildDisplayCutlines({ cutlines: [], bands: BANDS });
    expect(fromBands.map((row) => row.label)).toEqual(["1위", "루나틱 컷", "토먼트 컷", "플래티넘 컷"]);

    const fromService = buildDisplayCutlines({
      cutlines: [
        { kind: "rank", rank: 1000, score: 50_000_000, difficulty: "lunatic" },
        { kind: "rank", rank: 1, score: 53_000_000, difficulty: "lunatic" },
      ],
      bands: BANDS,
    });
    expect(fromService.map((row) => row.label)).toEqual(["1위", "1,000위"]);
  });

  it("omits 플래티넘 컷 when includePlatinumCut is false (elimination)", () => {
    expect(deriveCutlinesFromBands(BANDS, { includePlatinumCut: false }).map((row) => row.kind)).toEqual([
      "rank",
      "difficulty_boundary",
      "difficulty_boundary",
    ]);
  });

  it("collapses a checkpoint and boundary on the same rank in the table while keeping both for comparison", () => {
    const current = [
      { kind: "rank" as const, rank: 1, score: 53_000_000, difficulty: "lunatic" },
      { kind: "rank" as const, rank: 1000, score: 48_000_000, difficulty: "lunatic" },
      { kind: "difficulty_boundary" as const, rank: 1000, score: 48_000_000, difficulty: "lunatic" },
    ];
    const previous = [
      { kind: "rank" as const, rank: 1, score: 52_000_000, difficulty: "lunatic" },
      { kind: "rank" as const, rank: 1000, score: 47_000_000, difficulty: "torment" },
    ];
    expect(buildDisplayCutlines({ cutlines: current, bands: BANDS }).map((row) => row.label)).toEqual([
      "1위",
      "루나틱 컷",
    ]);
    expect(compareCutlines(current, previous).map((row) => row.label)).toEqual(["1위", "1,000위"]);
  });

  it("gives no rows without bands or cutlines", () => {
    expect(buildDisplayCutlines({ cutlines: [], bands: [] })).toEqual([]);
  });

  it("formats clear times as MM:SS.mmm", () => {
    expect(formatClearTimeMillisec(83_456)).toBe("01:23.456");
    expect(formatClearTimeMillisec(0)).toBe("00:00.000");
  });

  it("falls back to the bands for a boss the score table does not know", () => {
    expect(scoreToClearTime({ bossUid: "unknown-boss", score: 44_100_000, bands: BANDS, timeBudgetSec: 240 })).toEqual({
      difficulty: "lunatic",
      clearTimeMillisec: 140_000,
    });
    expect(scoreToClearTime({ bossUid: "unknown-boss", score: 1, bands: BANDS, timeBudgetSec: 240 })).toBeNull();
  });
});

describe("party count filter", () => {
  it("shows only the counts with entries and groups 4 and more", () => {
    const { primary, secondary } = buildPartyCountOptions([2, 1, 5, 4, 1, 7]);
    expect(primary.map((option) => option.label)).toEqual(["전체", "1", "2", "4+"]);
    expect(secondary.map((option) => option.label)).toEqual(["4+ 전체", "4파티", "5파티", "7파티"]);
    expect(secondary[0].filter).toEqual({ gte: 4 });
    expect(secondary[2].filter).toEqual({ eq: 5 });
  });

  it("has no 4+ options when no entry has 4 or more parties", () => {
    const { primary, secondary } = buildPartyCountOptions([1, 2, 3]);
    expect(primary.map((option) => option.label)).toEqual(["전체", "1", "2", "3"]);
    expect(secondary).toEqual([]);
  });

  it("round-trips the search param and matches counts", () => {
    expect(parsePartyCountParam("4+")).toEqual({ gte: 4 });
    expect(parsePartyCountParam("2")).toEqual({ eq: 2 });
    expect(parsePartyCountParam("x")).toBeNull();
    expect(formatPartyCountParam({ gte: 4 })).toBe("4+");
    expect(formatPartyCountParam(null)).toBeNull();
    expect(partyCountMatches({ gte: 4 }, 5)).toBe(true);
    expect(partyCountMatches({ eq: 2 }, 3)).toBe(false);
    expect(partyCountMatches(null, 9)).toBe(true);
  });
});

describe("tier buckets and impact", () => {
  it("buckets total tiers into the six bars", () => {
    expect(
      bucketTierCounts([
        { tier: 9, count: 3 },
        { tier: 6, count: 1 },
        { tier: 5, count: 2 },
        { tier: 4, count: 4 },
        { tier: 2, count: 1 },
        { tier: 1, count: 1 },
      ]),
    ).toEqual({ w4: 3, w3: 0, w2: 0, w1: 3, s4: 4, s3: 2 });
  });

  it("reports a comparison only when both sides have enough entries", () => {
    expect(studentImpactState(null)).toEqual({ kind: "unavailable" });
    expect(studentImpactState({ medianClearTimeDiffSec: -3, withCount: 5, withoutCount: 995 })).toEqual({
      kind: "insufficient",
    });
    expect(studentImpactState({ medianClearTimeDiffSec: -3, withCount: 980, withoutCount: 20 })).toEqual({
      kind: "insufficient",
    });
    expect(studentImpactState({ medianClearTimeDiffSec: -3, withCount: 500, withoutCount: 500 })).toEqual({
      kind: "value",
      diffSec: -3,
      partyCountDiff: 0,
    });
  });
});

describe("formatting", () => {
  it("writes shares with one decimal under 10%", () => {
    expect(formatShare(0.042)).toBe("4.2%");
    expect(formatShare(0.384)).toBe("38%");
    expect(formatShare(0)).toBe("0%");
    expect(formatShare(0.0003)).toBe("<0.1%");
    expect(formatShare(0.0005)).toBe("0.1%");
  });

  it("formats one-sided and two-sided score ranges", () => {
    expect(formatScoreRangeLabel(1000, 2000)).toBe("1,000점 ~ 2,000점");
    expect(formatScoreRangeLabel(1000, null)).toBe("1,000점 이상");
    expect(formatScoreRangeLabel(undefined, 2000)).toBe("2,000점 미만");
    expect(formatScoreRangeLabel(null, null)).toBe("");
  });

  it("writes signed differences", () => {
    expect(formatPercentPointDelta(0.032)).toBe("+3.2%p");
    expect(formatPercentPointDelta(-0.01)).toBe("−1.0%p");
    expect(formatPercentPointDelta(0.0001)).toBe("0%p");
    expect(formatSecondsDelta(-1.24)).toBe("−1.2초");
    expect(formatSecondsDelta(0.01)).toBe("0초");
    expect(formatPartyCountDelta(0.05)).toBe("+0.05");
    expect(formatPartyCountDelta(-0.2)).toBe("−0.20");
    expect(formatClearTimeImpact(-332.3)).toBe("5분 32초 빠름");
    expect(formatClearTimeImpact(-120)).toBe("2분 빠름");
    expect(formatClearTimeImpact(12.4)).toBe("12.4초 느림");
    expect(formatClearTimeImpact(0.01)).toBe("시간 비슷");
    expect(formatPartyCountImpact(-1.98)).toBe("평균 1.98파티 적음");
    expect(formatPartyCountImpact(0.45)).toBe("평균 0.45파티 많음");
    expect(formatPartyCountImpact(0.001)).toBe("파티 수 비슷");
  });

  it("counts own and assist entries in a student's share", () => {
    expect(studentUsageRatio({ ownCount: 30, assistCount: 10 }, 200)).toBe(0.2);
    expect(studentUsageRatio({ ownCount: 30, assistCount: 10 }, 0)).toBe(0);
  });
});

describe("season links", () => {
  it("keeps the defense type query and leaves out empty parameters", () => {
    expect(
      seasonScreenPath("/raids/total-assault/79/ranks", "defenseType=heavy", { scoreGte: 100, scoreLt: undefined }),
    ).toBe("/raids/total-assault/79/ranks?defenseType=heavy&scoreGte=100");
    expect(seasonScreenPath("/raids/total-assault/79/students", "")).toBe("/raids/total-assault/79/students");
  });

  it("finds the latest earlier hosting with the same defense type", () => {
    const raid = (uid: string, startAt: string, defenseType: string) => ({
      uid,
      startAt,
      defenseTypeSets: [{ primaryDefenseType: defenseType }],
    });
    const history = [
      raid("later", "2027-01-01", "heavy"),
      raid("light", "2026-06-01", "light"),
      raid("heavy", "2026-03-01", "heavy"),
      raid("older", "2025-03-01", "heavy"),
    ];
    expect(findPreviousComparableRaid(history, "2026-12-01", "heavy")?.uid).toBe("heavy");
    expect(findPreviousComparableRaid(history, "2026-12-01", "special")).toBeNull();
  });
});

describe("season comparison", () => {
  it("lists every other hosting of the boss with the same defense type, across content types, newest first", () => {
    const raid = (
      uid: string,
      startAt: string,
      { boss = "perorodzilla", terrain = "outdoor", defenseType = "special", jp = true } = {},
    ) => ({
      uid,
      startAt,
      terrain,
      raidBoss: { uid: boss },
      jpSchedule: jp ? { seasonIndex: 1 } : null,
      defenseTypeSets: [{ primaryDefenseType: defenseType }],
    });
    const current = raid("ta-89", "2026-12-01");
    const all = [
      current,
      raid("ta-65", "2024-01-01", { terrain: "indoor" }),
      raid("el-32", "2026-06-01", { terrain: "street" }),
      raid("ta-78", "2025-09-01"),
      raid("el-14", "2024-06-01", { defenseType: "heavy" }),
      raid("ta-90", "2027-03-01", { jp: false }),
      raid("other", "2026-01-01", { boss: "hod" }),
    ];
    expect(getSameBossComparableRaids(all, current, "special").map((item) => item.uid)).toEqual([
      "el-32",
      "ta-78",
      "ta-65",
    ]);
    expect(getSameBossComparableRaids(all, current, "heavy").map((item) => item.uid)).toEqual(["el-14"]);
  });

  it("averages the party count over entries", () => {
    expect(
      averagePartyCount([
        { partyCount: 1, entryCount: 3 },
        { partyCount: 2, entryCount: 1 },
      ]),
    ).toBeCloseTo(1.25);
    expect(averagePartyCount([])).toBeNull();
    expect(averagePartyCount([{ partyCount: 2, entryCount: 0 }])).toBeNull();
  });

  it("compares each difficulty's share of clears in percentage points", () => {
    const changes = compareDifficultyShares({ lunatic: 30, torment: 70 }, { torment: 50, insane: 50 });
    expect(changes.map((change) => change.difficulty)).toEqual(["lunatic", "torment", "insane"]);
    expect(changes[0]).toMatchObject({ previous: 0, current: 0.3 });
    expect(changes[1].delta).toBeCloseTo(0.2);
    expect(changes[2]).toMatchObject({ previous: 0.5, current: 0 });
  });

  it("matches cutlines by what they name and drops rows only one season has", () => {
    const changes = compareCutlines(
      [
        { kind: "rank", rank: 1, score: 50_000_000, difficulty: "lunatic" },
        { kind: "difficulty_boundary", rank: 3_000, score: 44_000_000, difficulty: "lunatic" },
        { kind: "rank", rank: 100, score: 49_000_000, difficulty: "lunatic" },
      ],
      [
        { kind: "rank", rank: 1, score: 45_000_000, difficulty: "torment" },
        { kind: "difficulty_boundary", rank: 1_000, score: 43_000_000, difficulty: "lunatic" },
      ],
    );
    expect(changes).toEqual([
      { key: "rank:1", label: "1위", previous: 45_000_000, current: 50_000_000 },
      { key: "boundary:lunatic", label: expect.stringContaining("컷"), previous: 43_000_000, current: 44_000_000 },
    ]);
  });

  it("compares students either season fielded", () => {
    const changes = compareStudentUsage(
      { sampleSize: 100, studentUsage: [{ studentUid: "a", ownCount: 50, assistCount: 0 }] },
      { sampleSize: 200, studentUsage: [{ studentUid: "b", ownCount: 20, assistCount: 20 }] },
    );
    expect(changes).toEqual([
      { studentUid: "a", previous: 0, current: 0.5, delta: 0.5 },
      { studentUid: "b", previous: 0.2, current: 0, delta: -0.2 },
    ]);
  });
});
