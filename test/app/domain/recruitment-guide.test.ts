import { describe, expect, it } from "@jest/globals";
import {
  GUIDE_CARRY_OVER_ROWS,
  GUIDE_MILEAGE_TICKET_THRESHOLDS,
  GUIDE_NEED_DEFAULT_PULLS,
  getGuideCarryOverStack,
  getGuideNeedAxisMax,
  getGuideNeedOdds,
  getGuideRateGroups,
  getGuideRecruitmentNeed,
  guideSimulatorPath,
  selectGuideSimulatorEventUid,
} from "~/domain/recruitment-guide";
import { RECRUITMENT_PYROXENE_PER_PULL } from "~/domain/recruitment-simulation";

describe("guide rates per 1,000 pulls", () => {
  it("counts the pickup student, other ★3, ★2 and ★1 for a pickup or special pickup recruitment", () => {
    const groups = getGuideRateGroups("pickup");
    expect(groups.map(({ tone, count, percent }) => [tone, count, percent])).toEqual([
      ["pickup", 7, 0.7],
      ["tier3", 23, 2.3],
      ["tier2", 185, 18.5],
      ["tier1", 785, 78.5],
    ]);
    expect(groups.reduce((total, { count }) => total + count, 0)).toBe(1000);
  });

  it("doubles the ★3 share of a 페스 recruitment but keeps one pickup student's rate", () => {
    const groups = getGuideRateGroups("fes");
    expect(groups.map(({ tone, count }) => [tone, count])).toEqual([
      ["pickup", 7],
      ["fesTier3", 9],
      ["tier3", 44],
      ["tier2", 185],
      ["tier1", 755],
    ]);
    expect(groups.reduce((total, { count }) => total + count, 0)).toBe(1000);
    const star3 = groups.filter(({ tone }) => ["pickup", "fesTier3", "tier3"].includes(tone));
    expect(star3.reduce((total, { count }) => total + count, 0)).toBe(60);
  });
});

describe("guide recruitment need from stack 0", () => {
  it("ends the chart at the stack where the pickup student is certain", () => {
    expect(getGuideNeedAxisMax()).toBe(200);
    expect(getGuideNeedOdds().cumulative[200]).toBeCloseTo(1, 9);
  });

  it("gives 75.06% for 100 recruits, with 10,800 pyroxene and one 10-pull ticket", () => {
    const need = getGuideRecruitmentNeed(GUIDE_NEED_DEFAULT_PULLS);
    expect(need.probability * 100).toBeCloseTo(75.06, 2);
    expect(need.certain).toBe(false);
    expect(need).toMatchObject({ pulls: 100, pyroxene: 10800, tickets: 1 });
  });

  it("is certain at 200 recruits, with 19,200 pyroxene and four tickets", () => {
    const need = getGuideRecruitmentNeed(200);
    expect(need.probability).toBeGreaterThan(0.999999999);
    expect(need).toMatchObject({ certain: true, pyroxene: 19200, tickets: 4 });
  });

  it("starts at nothing for 0 recruits and is never certain before the stack ceiling", () => {
    expect(getGuideRecruitmentNeed(0)).toMatchObject({ probability: 0, certain: false, pyroxene: 0, tickets: 0 });
    expect(getGuideRecruitmentNeed(190).certain).toBe(false);
  });

  it("pays 120 pyroxene a pull less the pulls a mileage ticket covers, and only for the tickets already earned", () => {
    expect(RECRUITMENT_PYROXENE_PER_PULL).toBe(120);
    for (const pulls of [0, 60, 70, 80, 130, 140, 150, 160, 170, 180, 200]) {
      const { pyroxene, tickets } = getGuideRecruitmentNeed(pulls);
      const earned = GUIDE_MILEAGE_TICKET_THRESHOLDS.filter((threshold) => threshold + 10 <= pulls).length;
      expect(tickets).toBe(earned);
      expect(pyroxene).toBe((pulls - earned * 10) * 120);
    }
  });

  it("clamps pulls to the chart's range", () => {
    expect(getGuideRecruitmentNeed(-10).pulls).toBe(0);
    expect(getGuideRecruitmentNeed(500).pulls).toBe(200);
  });

  it("rises with every ten pulls and never falls", () => {
    let previous = 0;
    for (let pulls = 0; pulls <= 200; pulls += 10) {
      const { probability } = getGuideRecruitmentNeed(pulls);
      expect(probability).toBeGreaterThanOrEqual(previous);
      previous = probability;
    }
  });
});

describe("guide carry-over example", () => {
  it("adds the pulls of each row's pickup students into one stack, the two stacks apart", () => {
    expect(GUIDE_CARRY_OVER_ROWS.map((row) => [row.stackLabel, getGuideCarryOverStack(row)])).toEqual([
      ["모집 스택", 60],
      ["특별 스택", 80],
    ]);
  });

  it("names no student without a uid", () => {
    const students = GUIDE_CARRY_OVER_ROWS.flatMap((row) => [...row.recruited, ...row.next.flatMap((n) => n.students)]);
    expect(students).toHaveLength(9);
    expect(students.every(({ uid }) => /^\d+$/.test(uid))).toBe(true);
  });
});

describe("guide simulator event", () => {
  const at = "2026-12-23T00:00:00Z";
  const c = (uid: string, startAt: string, endAt: string | null, simulatorAvailable = true) => ({
    uid,
    startAt,
    endAt,
    simulatorAvailable,
  });

  it("takes a running event the simulator accepts, the one that started last", () => {
    expect(
      selectGuideSimulatorEventUid(
        [
          c("older", "2026-12-01T00:00:00Z", "2027-01-01T00:00:00Z"),
          c("newer", "2026-12-20T00:00:00Z", null),
          c("ended", "2026-12-21T00:00:00Z", "2026-12-22T00:00:00Z"),
          c("later", "2026-12-24T00:00:00Z", null),
          c("refused", "2026-12-22T00:00:00Z", null, false),
        ],
        at,
      ),
    ).toBe("newer");
  });

  it("is null when nothing qualifies", () => {
    expect(selectGuideSimulatorEventUid([], at)).toBeNull();
    expect(selectGuideSimulatorEventUid([c("later", "2026-12-24T00:00:00Z", null)], at)).toBeNull();
  });

  it("leads to the simulator of the event", () => {
    expect(guideSimulatorPath("abc")).toBe("/events/abc/recruitment-simulator");
  });
});
