import { describe, expect, it } from "@jest/globals";
import { convolvePullCostDistributions } from "~/domain/recruitment-cost";
import {
  calculateRecruitmentOdds,
  calculateRecruitmentSpending,
  drawRecruitmentSimulationTenPull,
  getNonPickupPullLimit,
  getOddsAxisMax,
  getOddsBins,
  getPickupStackScope,
  isLegacyExchangePoint,
  isPickupTarget,
  listRecruitmentTargetCandidates,
  probabilityObtainedBy,
  probabilityWithin,
  selectActivePickup,
  selectLegacyExchangeTarget,
  simulateAutoRecruitment,
} from "~/domain/recruitment-simulation";
import type { RecruitmentTypeEnum } from "~/graphql/graphql";
import { buildFixtureSnapshot } from "./recruitment-simulation-fixture";

const usual = "usual" as RecruitmentTypeEnum;
const limited = "limited" as RecruitmentTypeEnum;

const snapshot = buildFixtureSnapshot({
  pickups: [
    { uid: "usual-a", initialTier: 3, recruitmentType: usual },
    { uid: "limited-b", initialTier: 3, recruitmentType: limited },
    { uid: "limited-c", initialTier: 3, recruitmentType: limited },
  ],
});

// No draw ever reaches a pickup or a ★3 student: every slot is a ★1 student.
const NEVER_LUCKY = () => 0.9999;

describe("targets and the pickup recruited next", () => {
  it("recognizes pickups, their stack scope and the students a target can be", () => {
    expect(isPickupTarget(snapshot, "usual-a")).toBe(true);
    expect(isPickupTarget(snapshot, "t3-1")).toBe(false);
    expect(getPickupStackScope(snapshot, "usual-a")).toBe("regular");
    expect(getPickupStackScope(snapshot, "limited-b")).toBe("limited");
    expect(getPickupStackScope(snapshot, "t3-1")).toBeNull();

    const candidates = listRecruitmentTargetCandidates(snapshot);
    expect(candidates.some((student) => student.uid === "limited-c")).toBe(true);
    expect(candidates.some((student) => student.uid === "t1-0")).toBe(true);
    expect(new Set(candidates.map((student) => student.uid)).size).toBe(candidates.length);
  });

  it("recruits the earliest pickup target not obtained yet and skips non-pickup targets", () => {
    const targets = ["t3-1", "limited-b", "usual-a"];
    expect(selectActivePickup(snapshot, targets, new Set(), null)).toBe("limited-b");
    expect(selectActivePickup(snapshot, targets, new Set(["limited-b"]), "limited-b")).toBe("usual-a");
  });

  it("keeps the last pickup used when every pickup target is obtained, else the first pickup", () => {
    const targets = ["usual-a", "t3-1"];
    expect(selectActivePickup(snapshot, targets, new Set(["usual-a"]), "usual-a")).toBe("usual-a");
    expect(selectActivePickup(snapshot, ["t3-1"], new Set(), null)).toBe("usual-a");
    expect(selectActivePickup(snapshot, [], new Set(), null)).toBe("usual-a");
    expect(selectActivePickup({ ...snapshot, pickupStudents: [] }, ["t3-1"], new Set(), null)).toBeNull();
  });

  it("exchanges the earliest pickup target not obtained, every 200 pulls", () => {
    expect(isLegacyExchangePoint(200)).toBe(true);
    expect(isLegacyExchangePoint(400)).toBe(true);
    expect(isLegacyExchangePoint(190)).toBe(false);
    expect(isLegacyExchangePoint(0)).toBe(false);
    const targets = ["t3-1", "usual-a", "limited-b"];
    expect(selectLegacyExchangeTarget(snapshot, targets, new Set())).toBe("usual-a");
    expect(selectLegacyExchangeTarget(snapshot, targets, new Set(["usual-a"]))).toBe("limited-b");
    expect(selectLegacyExchangeTarget(snapshot, targets, new Set(["usual-a", "limited-b"]))).toBeNull();
  });
});

describe("drawRecruitmentSimulationTenPull", () => {
  it("moves only the stack of the recruited pickup's scope", () => {
    const pull = drawRecruitmentSimulationTenPull({
      snapshot,
      ruleSet: "call_charge_v1",
      pickupUid: "limited-b",
      stacks: { regular: 40, limited: 20 },
      random: NEVER_LUCKY,
    });
    expect(pull.scope).toBe("limited");
    expect(pull.stacks).toEqual({ regular: 40, limited: 30 });
    expect(pull.results).toHaveLength(10);

    const regular = drawRecruitmentSimulationTenPull({
      snapshot,
      ruleSet: "call_charge_v1",
      pickupUid: "usual-a",
      stacks: { regular: 40, limited: 20 },
      random: NEVER_LUCKY,
    });
    expect(regular.scope).toBe("regular");
    expect(regular.stacks).toEqual({ regular: 50, limited: 20 });
  });

  it("resets the stack at the 200th pull and keeps counting the rest of the ten-pull", () => {
    const pull = drawRecruitmentSimulationTenPull({
      snapshot,
      ruleSet: "call_charge_v1",
      pickupUid: "usual-a",
      stacks: { regular: 195, limited: 7 },
      random: NEVER_LUCKY,
    });
    expect(pull.results[4]).toMatchObject({ adjustment: 200, resetCharge: true });
    expect(pull.stacks).toEqual({ regular: 5, limited: 7 });
  });

  it("has no stack under the legacy rules", () => {
    const stacks = { regular: 40, limited: 20 };
    const pull = drawRecruitmentSimulationTenPull({
      snapshot,
      ruleSet: "legacy_points",
      pickupUid: "usual-a",
      stacks,
      random: NEVER_LUCKY,
    });
    expect(pull.scope).toBeNull();
    expect(pull.stacks).toEqual(stacks);
    expect(pull.results.every((result) => result.adjustment === null && !result.resetCharge)).toBe(true);
  });

  it("rejects a student that is not a pickup of the event", () => {
    expect(() =>
      drawRecruitmentSimulationTenPull({
        snapshot,
        ruleSet: "call_charge_v1",
        pickupUid: "t3-1",
        stacks: { regular: 0, limited: 0 },
      }),
    ).toThrow("not a pickup");
  });
});

describe("simulateAutoRecruitment", () => {
  it("recruits the earliest target first and ends at the ten-pull that holds the last one", () => {
    // The 200th pull of a stack always gives the pickup: stacks of 195 and 199 find both in turn.
    const run = simulateAutoRecruitment({
      snapshot,
      ruleSet: "call_charge_v1",
      targets: ["usual-a", "limited-b"],
      stacks: { regular: 195, limited: 199 },
      random: NEVER_LUCKY,
    });
    expect(run.completed).toBe(true);
    expect(run.totalPulls).toBe(20);
    expect([...run.obtainedAt]).toEqual([
      ["usual-a", 5],
      ["limited-b", 11],
    ]);
    expect(run.stacks).toEqual({ regular: 5, limited: 9 });
  });

  it("exchanges one pickup per 200 pulls under the legacy rules", () => {
    const run = simulateAutoRecruitment({
      snapshot,
      ruleSet: "legacy_points",
      targets: ["usual-a", "t3-1", "limited-b"],
      random: NEVER_LUCKY,
      maxPulls: 1000,
    });
    // t3-1 is not a pickup and never comes up with this random source, so the run stops at the limit.
    expect(run.completed).toBe(false);
    expect([...run.obtainedAt]).toEqual([
      ["usual-a", 200],
      ["limited-b", 400],
    ]);
  });

  it("stops at the pull limit when a target never comes", () => {
    const run = simulateAutoRecruitment({
      snapshot,
      ruleSet: "call_charge_v1",
      targets: ["t3-1"],
      random: NEVER_LUCKY,
      maxPulls: 100,
    });
    expect(run).toMatchObject({ completed: false, totalPulls: 100 });
  });
});

describe("calculateRecruitmentOdds", () => {
  it("has no odds without a target and rejects duplicates", () => {
    expect(calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: [] })).toBeNull();
    expect(() =>
      calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: ["usual-a", "usual-a"] }),
    ).toThrow("unique");
    expect(() => calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: ["nobody"] })).toThrow(
      "neither a pickup nor in the pool",
    );
  });

  it("gives a distribution of ten-pull multiples that adds up to one for pickup targets", () => {
    const odds = calculateRecruitmentOdds({
      snapshot,
      ruleSet: "call_charge_v1",
      targets: ["usual-a", "limited-b"],
      stacks: { regular: 60, limited: 0 },
    });
    if (!odds) throw new Error("no odds");
    expect(odds.distribution.some((probability, pulls) => probability > 0 && pulls % 10 !== 0)).toBe(false);
    expect(odds.cumulative.at(-1)).toBeCloseTo(1, 9);
    expect(probabilityWithin(odds, 0)).toBe(0);
    for (let pulls = 10; pulls < odds.cumulative.length; pulls += 10) {
      expect(probabilityWithin(odds, pulls)).toBeGreaterThanOrEqual(probabilityWithin(odds, pulls - 10));
    }
    expect(probabilityWithin(odds, 100_000)).toBeCloseTo(1, 9);
    expect(odds.mean).not.toBeNull();
  });

  it("counts pull by pull when the last target came, and meets the ten-pull odds at every ten", () => {
    const one = calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: ["usual-a"] });
    if (!one) throw new Error("no odds");
    // Before the 100th pull of the stack every pull has the pickup's own rate of 0.7%.
    for (const pulls of [1, 9, 92, 99]) expect(probabilityObtainedBy(one, pulls)).toBeCloseTo(1 - 0.993 ** pulls, 10);
    expect(probabilityObtainedBy(one, 100)).toBeCloseTo(1 - 0.993 ** 99 / 2, 10);
    expect(probabilityObtainedBy(one, 199)).toBeLessThan(0.9);
    expect(probabilityObtainedBy(one, 200)).toBeCloseTo(1, 10);

    for (const ruleSet of ["call_charge_v1", "legacy_points"] as const) {
      const odds = calculateRecruitmentOdds({ snapshot, ruleSet, targets: ["usual-a", "limited-b", "t2-3"] });
      if (!odds) throw new Error("no odds");
      for (let pulls = 0; pulls <= 600; pulls += 10) {
        expect(probabilityObtainedBy(odds, pulls)).toBeCloseTo(probabilityWithin(odds, pulls), 10);
      }
    }
  });

  it("is certain within ten pulls when the next pull is the 200th of the stack", () => {
    const odds = calculateRecruitmentOdds({
      snapshot,
      ruleSet: "call_charge_v1",
      targets: ["usual-a"],
      stacks: { regular: 199, limited: 0 },
    });
    expect(odds && probabilityWithin(odds, 10)).toBeCloseTo(1, 12);
  });

  it("is at least a half within ten pulls when the next pull is the 100th of the stack", () => {
    const odds = calculateRecruitmentOdds({
      snapshot,
      ruleSet: "call_charge_v1",
      targets: ["usual-a"],
      stacks: { regular: 99, limited: 0 },
    });
    expect(odds && probabilityWithin(odds, 10)).toBeGreaterThanOrEqual(0.5);
    expect(odds && probabilityWithin(odds, 10)).toBeLessThan(0.55);
  });

  it("starts each scope from its own stack", () => {
    const odds = (stacks: { regular: number; limited: number }) =>
      calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: ["usual-a", "limited-b"], stacks });
    const fresh = odds({ regular: 0, limited: 0 });
    const regularAhead = odds({ regular: 150, limited: 0 });
    const limitedAhead = odds({ regular: 0, limited: 150 });
    if (!fresh || !regularAhead || !limitedAhead) throw new Error("no odds");
    expect(regularAhead.mean).toBeLessThan((fresh.mean ?? 0) - 20);
    expect(limitedAhead.mean).toBeLessThan((fresh.mean ?? 0) - 20);
  });

  it("counts a target obtained off-rate while another pickup is recruited, which independent phases miss", () => {
    const single = (uid: string) =>
      calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: [uid] })?.distribution ?? [];
    const independent = convolvePullCostDistributions(single("usual-a"), single("limited-b"));
    const odds = calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: ["usual-a", "limited-b"] });
    if (!odds) throw new Error("no odds");
    let independentCumulative = 0;
    let largestGain = 0;
    independent.forEach((probability, pulls) => {
      independentCumulative += probability;
      if (pulls > 0 && pulls % 10 === 0) {
        largestGain = Math.max(largestGain, probabilityWithin(odds, pulls) - independentCumulative);
      }
    });
    // About one point at the curve's steepest, from the other target dropping off-rate during the first one's pulls.
    expect(largestGain).toBeGreaterThan(0.005);
    expect(largestGain).toBeLessThan(0.03);
  });

  it("answers a non-pickup target only up to the pulls it covers and gives it no mean", () => {
    const odds = calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: ["t3-1"] });
    if (!odds) throw new Error("no odds");
    expect(odds.hasNonPickupTarget).toBe(true);
    expect(odds.mean).toBeNull();
    expect(odds.coveredPulls).toBeGreaterThanOrEqual(3000);
    expect(probabilityWithin(odds, 400)).toBeGreaterThan(0.05);
    expect(probabilityWithin(odds, 400)).toBeLessThan(0.25);
  });

  it("covers a run that goes past the first limit of a non-pickup target", () => {
    expect([0, 3000, 3010, 6010].map(getNonPickupPullLimit)).toEqual([3000, 3000, 6000, 12000]);
    const oddsFor = (pullsMade: number) => {
      const odds = calculateRecruitmentOdds({
        snapshot,
        ruleSet: "call_charge_v1",
        targets: ["t3-1"],
        nonPickupPullLimit: getNonPickupPullLimit(pullsMade),
      });
      if (!odds) throw new Error("no odds");
      return odds;
    };
    expect(probabilityWithin(oddsFor(5000), 5000)).toBeGreaterThan(probabilityWithin(oddsFor(0), 3000) + 0.05);
    expect(probabilityWithin(oddsFor(5000), 3000)).toBeCloseTo(probabilityWithin(oddsFor(0), 3000), 9);
  });

  it("gives the same odds for the same input, and none depend on the stacks under the legacy rules", () => {
    const first = calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: ["limited-b"] });
    const again = calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: ["limited-b"] });
    expect(again).toBe(first);
    const legacy = (regular: number) =>
      calculateRecruitmentOdds({
        snapshot,
        ruleSet: "legacy_points",
        targets: ["limited-b"],
        stacks: { regular, limited: regular },
      });
    expect(legacy(0)?.distribution).toEqual(legacy(150)?.distribution);
    // The pickup is exchanged by 200 pulls at the latest: a run ends there unless it found the pickup within 190
    // pulls, at 0.7% a pull.
    expect(legacy(0)?.distribution.length).toBe(201);
    expect(legacy(0)?.distribution[200]).toBeCloseTo(0.993 ** 190, 9);
  });
});

describe("the chart axis and the distribution per ten pulls", () => {
  it("ends the axis at the longest possible run rounded up to 50, at least 100 pulls", () => {
    const axis = (targets: string[], stacks = { regular: 0, limited: 0 }) => {
      const odds = calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets, stacks });
      if (!odds) throw new Error("no odds");
      return odds.baseAxisMax;
    };
    expect(axis(["usual-a"])).toBe(200);
    expect(axis(["limited-b", "limited-c"])).toBe(400);
    expect(axis(["usual-a", "limited-b", "limited-c"])).toBe(600);
    // 40 pulls are left of the stack: the axis keeps its 100-pull minimum.
    expect(axis(["usual-a"], { regular: 160, limited: 0 })).toBe(100);
    // A non-pickup target needs a long axis whatever the pickups need.
    // A non-pickup target: up to 99%, or to the end of the calculation, so a budget past 400 pulls can be planned.
    expect(axis(["t3-1"])).toBe(3000);
    expect(axis(["usual-a", "t3-1"])).toBe(3000);
    expect(axis(["t2-1"])).toBeGreaterThan(400);
    expect(axis(["t2-1"])).toBeLessThan(3000);
    expect(axis(["t1-1"])).toBe(400);
  });

  it("stretches the axis to the pulls already made", () => {
    const odds = calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: ["usual-a"] });
    if (!odds) throw new Error("no odds");
    expect(getOddsAxisMax(odds)).toBe(200);
    expect(getOddsAxisMax(odds, 130)).toBe(200);
    expect(getOddsAxisMax(odds, 210)).toBe(250);
    expect(getOddsAxisMax(odds, 600)).toBe(600);
  });

  it("splits the distribution per ten pulls with its running total", () => {
    const odds = calculateRecruitmentOdds({ snapshot, ruleSet: "call_charge_v1", targets: ["usual-a"] });
    if (!odds) throw new Error("no odds");
    const bins = getOddsBins(odds, 200);
    expect(bins).toHaveLength(20);
    expect(bins[0]).toMatchObject({ pulls: 10 });
    expect(bins.at(-1)).toMatchObject({ pulls: 200 });
    expect(bins.reduce((sum, bin) => sum + bin.probability, 0)).toBeCloseTo(1, 9);
    expect(bins[9]?.cumulative).toBeCloseTo(probabilityWithin(odds, 100), 12);
  });
});

describe("calculateRecruitmentSpending", () => {
  it("takes the mileage tickets off the pulls of the period", () => {
    // 160 pulls earn the 70, 130 and 150 tickets, leaving 130 paid pulls.
    expect(calculateRecruitmentSpending({ ruleSet: "call_charge_v1", pulls: 160 })).toEqual({
      tickets: 3,
      freePulls: 0,
      paidPulls: 130,
      pyroxene: 15_600,
    });
    expect(calculateRecruitmentSpending({ ruleSet: "call_charge_v1", pulls: 0 })).toEqual({
      tickets: 0,
      freePulls: 0,
      paidPulls: 0,
      pyroxene: 0,
    });
  });

  it("lets free pulls earn mileage too and counts only the free pulls the tickets do not cover", () => {
    // 300 pulls earn five tickets (50 pulls); 200 free pulls cover most of the rest.
    expect(calculateRecruitmentSpending({ ruleSet: "call_charge_v1", pulls: 300, freePulls: 200 })).toEqual({
      tickets: 5,
      freePulls: 200,
      paidPulls: 50,
      pyroxene: 6_000,
    });
    // 100 pulls: one ticket covers ten, so only 90 free pulls are used.
    expect(calculateRecruitmentSpending({ ruleSet: "call_charge_v1", pulls: 100, freePulls: 200 })).toEqual({
      tickets: 1,
      freePulls: 90,
      paidPulls: 0,
      pyroxene: 0,
    });
  });

  it("has no mileage tickets under the legacy rules", () => {
    expect(calculateRecruitmentSpending({ ruleSet: "legacy_points", pulls: 160, freePulls: 100 })).toEqual({
      tickets: 0,
      freePulls: 100,
      paidPulls: 60,
      pyroxene: 7_200,
    });
  });
});
