import { describe, expect, it } from "@jest/globals";

import {
  extractionEmbedUrl,
  extractionFailureText,
  extractionMarkerText,
  extractionStageRatios,
  extractionStatusHeading,
  extractionTimelineStep,
  extractionWarnings,
  formatVideoTime,
  groupCastsByParty,
  nearestCastIndex,
  recentRequestLabel,
  resolveTimelineRaid,
  type TimelineExtractionBoss,
  type TimelineExtractionCast,
  type TimelineExtractionParty,
  type TimelineExtractionRaid,
} from "~/domain/timeline-extraction";

const cast = (videoSec: number, extra: Partial<TimelineExtractionCast> = {}): TimelineExtractionCast => ({
  videoSec,
  remaining: "03:52.967",
  cost: 2.5,
  studentUid: "10000",
  targetStudentUid: null,
  targetMissing: false,
  copied: false,
  variant: null,
  partyIndex: null,
  ...extra,
});

const party = (startSec: number, units: TimelineExtractionParty["units"] = []): TimelineExtractionParty => ({
  startSec,
  endSec: null,
  units,
  startingSkillStudentUids: [],
});

describe("video", () => {
  it("starts the player a second before the cast and never before the video", () => {
    expect(extractionEmbedUrl("abc", 59.9)).toBe(
      "https://www.youtube-nocookie.com/embed/abc?autoplay=1&playsinline=1&start=58",
    );
    expect(extractionEmbedUrl("abc", 0.4)).toContain("start=0");
  });

  it("writes a video position as minutes and seconds", () => {
    expect(formatVideoTime(0)).toBe("0:00");
    expect(formatVideoTime(62.9)).toBe("1:02");
  });
});

describe("casts and parties", () => {
  it("finds the cast closest to a moment", () => {
    const casts = [cast(5), cast(20), cast(60)];
    expect(nearestCastIndex(casts, 0)).toBe(0);
    expect(nearestCastIndex(casts, 41)).toBe(2);
    expect(nearestCastIndex([], 10)).toBe(-1);
  });

  it("does not group casts while no party is known", () => {
    expect(groupCastsByParty([cast(5)], [])).toBeNull();
  });

  it("groups by the party number, and by the time a party started without one", () => {
    const groups = groupCastsByParty(
      [cast(5, { partyIndex: 0 }), cast(50), cast(90, { partyIndex: 1 })],
      [party(0), party(40)],
    );
    expect(groups?.map((group) => group.casts.map(({ index }) => index))).toEqual([[0], [1, 2]]);
  });

  it("writes the remaining time and the cost, leaving out what was not read", () => {
    expect(extractionMarkerText(cast(1))).toBe("03:52.967 · 2.5코");
    expect(extractionMarkerText(cast(1, { cost: null }))).toBe("03:52.967");
    expect(extractionMarkerText(cast(1, { remaining: null, cost: null }))).toBe("");
  });

  it("turns a cast into a timeline step without inventing an unread student", () => {
    const step = extractionTimelineStep(cast(1, { studentUid: null, variant: "fire" }), "step-1", 0);
    expect(step).toMatchObject({ kind: "actions", marker: { kind: "time_remaining", value: "03:52.967 · 2.5코" } });
    expect(step.kind === "actions" ? step.actions[0] : null).toMatchObject({ kind: "student_ex", text: "발사" });
    expect(step.kind === "actions" ? step.actions[0]?.studentUid : "missing").toBeUndefined();
  });

  it("lists targets to check, parties without a cast, and an unread tier", () => {
    expect(
      extractionWarnings({
        casts: [cast(5), cast(10, { targetMissing: true })],
        parties: [party(0, [{ studentUid: "10000", tier: null }]), party(40)],
      }),
    ).toEqual({ targetCheckCastIndexes: [1], partiesWithoutCast: [2], tierUnread: true });
  });

  it("does not count the tier of an unread student", () => {
    expect(extractionWarnings({ casts: [], parties: [party(0, [{ studentUid: null, tier: null }])] }).tierUnread).toBe(
      false,
    );
  });
});

describe("progress", () => {
  it("names the step the extraction is at", () => {
    expect(extractionStatusHeading({ status: "queued", progress: null })).toBe("차례를 기다리고 있어요");
    expect(extractionStatusHeading({ status: "running", progress: null })).toBe("영상을 받고 있어요");
    expect(
      extractionStatusHeading({
        status: "running",
        progress: { stage: "tier", ratio: 0, scannedSec: null, durationSec: 99, casts: [], parties: [] },
      }),
    ).toBe("성급을 읽고 있어요");
    expect(extractionStatusHeading({ status: "done", progress: null })).toBe("다 읽었어요");
  });

  it("fills the bars of the earlier stages and part of the current one", () => {
    expect(extractionStageRatios(null)).toEqual([0, 0, 0, 0]);
    expect(extractionStageRatios({ stage: "fetch", ratio: 0.5 })).toEqual([0, 0, 0, 0]);
    expect(extractionStageRatios({ stage: "tier", ratio: 1.4 })).toEqual([1, 1, 1, 0]);
    expect(extractionStageRatios({ stage: "formation", ratio: 0.5 })).toEqual([1, 0.5, 0, 0]);
  });

  it("has a title for every failure", () => {
    for (const code of ["video_unavailable", "no_battle", "unsupported", "failed"] as const) {
      expect(extractionFailureText(code).title).not.toBe("");
    }
  });

  it("dates a recent request by the Sensei's time zone", () => {
    const now = "2026-12-27T03:00:00.000Z";
    expect(recentRequestLabel("2026-12-26T16:00:00.000Z", now, "Asia/Seoul")).toBe("오늘 01:00");
    expect(recentRequestLabel("2026-12-26T14:00:00.000Z", now, "Asia/Seoul")).toBe("어제 23:00");
    expect(recentRequestLabel("2026-12-20T03:00:00.000Z", now, "Asia/Seoul")).toBe("2026/12/20");
  });
});

describe("raid conditions", () => {
  const bosses: TimelineExtractionBoss[] = [
    { uid: "shirokuro", name: "시로&쿠로", terrains: ["street", "outdoor"], defenseTypes: ["special", "heavy"] },
    { uid: "binah", name: "비나", terrains: ["outdoor"], defenseTypes: ["light", "elastic"] },
  ];
  const unknown: TimelineExtractionRaid = {
    raidType: null,
    bossUid: null,
    terrain: null,
    defenseType: null,
    difficulty: null,
  };

  it("asks only for what the video does not tell", () => {
    const state = resolveTimelineRaid(
      { ...unknown, bossUid: "shirokuro", terrain: "street", difficulty: "torment" },
      {},
      bosses,
    );
    expect(state.asked).toEqual(["defenseType"]);
    expect(state.defenseTypeOptions).toEqual(["special", "heavy"]);
    expect(state.context).toBeNull();
  });

  it("is complete once every asked value is answered, and keeps the answered questions listed", () => {
    const answers = { bossUid: "shirokuro", terrain: "street", defenseType: "heavy", difficulty: "lunatic" } as const;
    const state = resolveTimelineRaid(unknown, answers, bosses);
    expect(state.asked).toEqual(["bossUid", "terrain", "defenseType", "difficulty"]);
    expect(state.context).toEqual(answers);
  });

  it("does not ask for a condition the boss has only one of", () => {
    const state = resolveTimelineRaid({ ...unknown, bossUid: "binah", difficulty: "insane" }, {}, bosses);
    expect(state.asked).toEqual(["defenseType"]);
    expect(state.values.terrain).toBe("outdoor");
  });

  it("drops an answer the chosen boss does not offer", () => {
    const state = resolveTimelineRaid(unknown, { bossUid: "shirokuro", terrain: "indoor" }, bosses);
    expect(state.values.terrain).toBeUndefined();
  });
});
