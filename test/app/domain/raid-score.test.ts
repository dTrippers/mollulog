import { describe, expect, it } from "@jest/globals";
import {
  ALL_TOTAL_ASSUALT_BOSS,
  getFilterableRaidDifficulties,
  getRaidDifficultyScoreRange,
  isPossibleRaidScore,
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

  it("takes one clear's score in total assault, within the stated difficulty when there is one", () => {
    expect(isPossibleRaidScore("total_assault", "kaiten", null, 46123456)).toBe(true);
    expect(isPossibleRaidScore("total_assault", "kaiten-fx-mk0", "lunatic", 46123456)).toBe(true);
    expect(isPossibleRaidScore("total_assault", "kaiten", "insane", 46123456)).toBe(false);
    // Between kaiten's torment and lunatic ranges.
    expect(isPossibleRaidScore("total_assault", "kaiten", null, 41000000)).toBe(false);
    // An abbreviated score, an unlimit level and a damage total.
    expect(isPossibleRaidScore("total_assault", "kaiten", null, 3978)).toBe(false);
    expect(isPossibleRaidScore("total_assault", "kaiten", null, 100)).toBe(false);
    expect(isPossibleRaidScore("total_assault", "kaiten", null, 730000000)).toBe(false);
  });

  it("takes one armor's score or the three armors' total in elimination", () => {
    expect(isPossibleRaidScore("elimination", "binah", "torment", 39480562)).toBe(true);
    expect(isPossibleRaidScore("elimination", "binah", null, 108000000)).toBe(true);
    expect(isPossibleRaidScore("elimination", "binah", null, 230000000)).toBe(false);
    expect(isPossibleRaidScore("total_assault", "binah", null, 108000000)).toBe(false);
  });
});
