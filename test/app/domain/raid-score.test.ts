import { describe, expect, it } from "@jest/globals";
import {
  ALL_TOTAL_ASSUALT_BOSS,
  getFilterableRaidDifficulties,
  getRaidDifficultyScoreRange,
  isPossibleEliminationTotalScore,
  isPossibleRaidClearScore,
  normalizeBossUid,
  parseDifficulty,
  raidClearScoreRange,
  timeToScore,
} from "~/domain/raid-score";

describe("raid score data", () => {
  it("uses BAQL raid boss uids", () => {
    expect(ALL_TOTAL_ASSUALT_BOSS).toContain("perorodzilla");
    expect(ALL_TOTAL_ASSUALT_BOSS).toContain("kaiten");
    expect(ALL_TOTAL_ASSUALT_BOSS).toContain("kurokage");
    expect(ALL_TOTAL_ASSUALT_BOSS).not.toContain("perorozilla");
    expect(ALL_TOTAL_ASSUALT_BOSS).not.toContain("kaiten-fx-mk0");
    expect(ALL_TOTAL_ASSUALT_BOSS).not.toContain("myouki-kurokage");
  });

  it("normalizes legacy raid score boss uids", () => {
    expect(normalizeBossUid("perorozilla")).toBe("perorodzilla");
    expect(normalizeBossUid("kaiten-fx-mk0")).toBe("kaiten");
    expect(normalizeBossUid("nightmare_train")).toBe("nightmare");
    expect(normalizeBossUid("nightmare")).toBe("nightmare");
    expect(normalizeBossUid("myouki-kurokage")).toBe("kurokage");
    expect(normalizeBossUid("binah")).toBe("binah");
    expect(normalizeBossUid("unknown")).toBeNull();
  });

  it("includes drumbarka as a 270-second boss", () => {
    expect(ALL_TOTAL_ASSUALT_BOSS).toContain("drumbarka");
    expect(timeToScore("drumbarka", "normal", 3600000)).toBe(554700);
  });

  it("supports the 180-second lunatic floor score", () => {
    expect(timeToScore("binah", "lunatic", 3600000)).toBe(43235000);
  });

  it("uses the same difficulty options and score ranges across raid screens", () => {
    expect(getFilterableRaidDifficulties("lunatic")).toEqual(["lunatic", "torment", "insane"]);
    expect(getFilterableRaidDifficulties("torment")).toEqual(["torment", "insane"]);
    expect(getFilterableRaidDifficulties("insane")).toEqual(["insane", "extreme"]);
    expect(getRaidDifficultyScoreRange("torment")).toEqual({ gte: 31076000, lt: 44025000 });
    expect(getRaidDifficultyScoreRange(null)).toBeUndefined();
  });

  it("parses only known raid difficulties", () => {
    expect(parseDifficulty("insane")).toBe("insane");
    expect(parseDifficulty("unknown")).toBeNull();
    expect(parseDifficulty(null)).toBeNull();
  });
});

describe("possible raid scores", () => {
  it("spans one clear from the 60-minute limit to an instant clear, over every boss time limit when the boss is unknown", () => {
    expect(raidClearScoreRange("lunatic", "kaiten")).toEqual({ min: 43235000, max: 53603000 });
    expect(raidClearScoreRange("torment", "yesod")).toEqual({ min: 32502000, max: 41142000 });
    expect(raidClearScoreRange("lunatic", null)).toEqual({ min: 43235000, max: 55032000 });
  });

  it("takes one clear's score, within the stated difficulty when there is one", () => {
    expect(isPossibleRaidClearScore("kaiten", null, 46123456)).toBe(true);
    expect(isPossibleRaidClearScore("kaiten-fx-mk0", "lunatic", 46123456)).toBe(true);
    expect(isPossibleRaidClearScore("kaiten", "insane", 46123456)).toBe(false);
    // Between kaiten's torment and lunatic ranges.
    expect(isPossibleRaidClearScore("kaiten", null, 41000000)).toBe(false);
    // An abbreviated score, an unlimit level and a damage total.
    expect(isPossibleRaidClearScore("kaiten", null, 3978)).toBe(false);
    expect(isPossibleRaidClearScore("kaiten", null, 100)).toBe(false);
    expect(isPossibleRaidClearScore("kaiten", null, 730000000)).toBe(false);
    // One elimination armor at Torment; the three armors' total is not one clear.
    expect(isPossibleRaidClearScore("hovercraft", "torment", 39865760)).toBe(true);
    expect(isPossibleRaidClearScore("binah", null, 108000000)).toBe(false);
  });

  it("takes the three armors' total of an elimination boss", () => {
    expect(isPossibleEliminationTotalScore("binah", 108000000)).toBe(true);
    expect(isPossibleEliminationTotalScore("binah", 230000000)).toBe(false);
  });
});

describe("raid score tables", () => {
  // The difficulty score, the boss HP score by battle time limit, and the time score per second left of the hour.
  it.each([
    ["normal", 250_000, 229_000, 277_000, 304_700, 120],
    ["hard", 500_000, 458_000, 554_000, 609_400, 240],
    ["very_hard", 1_000_000, 916_000, 1_108_000, 1_218_800, 480],
    ["hardcore", 2_000_000, 1_832_000, 2_216_000, 2_437_600, 960],
    ["extreme", 4_000_000, 5_392_000, 6_160_000, 6_578_880, 1_440],
    ["insane", 6_800_000, 12_449_600, 14_216_000, 14_941_016, 1_920],
    ["torment", 12_200_000, 18_876_000, 19_508_000, 20_302_000, 2_400],
    ["lunatic", 17_710_000, 25_525_000, 26_315_000, 26_954_000, 2_880],
  ] as const)("scores a %s clear", (difficulty, base, hp180, hp240, hp270, perSecond) => {
    for (const [boss, hp] of [
      ["binah", hp180],
      ["hod", hp240],
      ["yesod", hp270],
    ] as const) {
      expect(raidClearScoreRange(difficulty, boss)).toEqual({ min: base + hp, max: base + hp + 3_600 * perSecond });
    }
  });
});
