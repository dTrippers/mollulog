import { describe, expect, it } from "@jest/globals";
import {
  isFeaturedRecruitRecommendation,
  type RecruitVerdict,
  recruitDistribution,
  recruitTileBossThreshold,
} from "~/domain/recruit-recommendation";

function student(
  studentUid: string,
  verdict: RecruitVerdict,
  newbie: { group: "limited_support" | "limited" | "usual" } | null = null,
) {
  return { studentUid, recommendation: { verdict, newbie } };
}

const top: RecruitVerdict = { kind: "general", level: 2, evidence: "window" };
const special: RecruitVerdict = { kind: "boss", level: 2, evidence: "past" };
const optional: RecruitVerdict = { kind: "general", level: 1, evidence: "community" };
const niche: RecruitVerdict = { kind: "boss", level: 1, evidence: "window" };
const none: RecruitVerdict = { kind: null, level: 0, evidence: null };

describe("recruitTileBossThreshold", () => {
  it("is 70 when every tile boss reaches 70%, and 30 otherwise", () => {
    expect(recruitTileBossThreshold([{ usage: 1 }, { usage: 0.7 }])).toBe(70);
    expect(recruitTileBossThreshold([{ usage: 0.54 }, { usage: 0.3 }])).toBe(30);
    expect(recruitTileBossThreshold([])).toBe(30);
  });
});

describe("isFeaturedRecruitRecommendation", () => {
  it("features 최우선 and 우선, and the first three of the newbie order", () => {
    expect(isFeaturedRecruitRecommendation("platinum", { verdict: top, newbie: null })).toBe(true);
    expect(isFeaturedRecruitRecommendation("top", { verdict: special, newbie: null })).toBe(false);
    expect(isFeaturedRecruitRecommendation("newbie", { verdict: top, newbie: { rank: 3 } })).toBe(true);
    expect(isFeaturedRecruitRecommendation("newbie", { verdict: top, newbie: { rank: 4 } })).toBe(false);
    expect(isFeaturedRecruitRecommendation("newbie", { verdict: top, newbie: null })).toBe(false);
  });
});

describe("recruitDistribution", () => {
  it("counts each student once by verdict, strongest first, and leaves out empty verdicts", () => {
    const result = recruitDistribution("top", [
      student("1", special),
      student("2", top),
      student("2", top),
      student("3", niche),
      student("4", special),
      student("5", none),
    ]);
    expect(result).toEqual({
      total: 4,
      entries: [
        { key: "top", label: "최우선", count: 1 },
        { key: "special", label: "특정 보스 특화", count: 2 },
        { key: "niche", label: "특정 보스 기용", count: 1 },
      ],
    });
  });

  it("names the general pick 우선 under the platinum goal", () => {
    expect(recruitDistribution("platinum", [student("1", top), student("2", optional)]).entries).toEqual([
      { key: "top", label: "우선", count: 1 },
      { key: "optional", label: "여유 시", count: 1 },
    ]);
  });

  it("groups the newbie goal by the group of the newbie order", () => {
    const result = recruitDistribution("newbie", [
      student("1", top, { group: "usual" }),
      student("2", special, { group: "limited_support" }),
      student("3", none, null),
    ]);
    expect(result).toEqual({
      total: 2,
      entries: [
        { key: "limited_support", label: "한정 서포터", count: 1 },
        { key: "usual", label: "통상", count: 1 },
      ],
    });
  });
});
