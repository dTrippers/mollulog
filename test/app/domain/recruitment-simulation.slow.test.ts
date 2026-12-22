import { describe, expect, it } from "@jest/globals";
import type { RecruitmentRuleSet } from "~/domain/recruitment-cost";
import { createRandomSource } from "~/domain/recruitment-sampling";
import {
  calculateRecruitmentOdds,
  probabilityObtainedBy,
  probabilityWithin,
  type RecruitmentStacks,
  simulateAutoRecruitment,
} from "~/domain/recruitment-simulation";
import type { RecruitmentTypeEnum } from "~/graphql/graphql";
import { buildFixtureSnapshot } from "./recruitment-simulation-fixture";

// The probability curve against many automatic runs of the same rules (`simulateAutoRecruitment`, which draws
// every ten-pull with the real draw functions). The curve may differ from the runs' share that finished within n
// pulls by at most 1 point at every multiple of 10, and so may the pull at which the last target came, at every pull. With 100,000 runs every condition is within 0.5 points; CI uses
// fewer runs to keep the suite short.
const RUNS = 25_000;
const TOLERANCE = 0.01;
// Targets that are not pickups can take thousands of pulls; the comparison stops where the axis starts.
const NON_PICKUP_COMPARED_PULLS = 300;

const usual = "usual" as RecruitmentTypeEnum;
const limited = "limited" as RecruitmentTypeEnum;
const fes = "fes" as RecruitmentTypeEnum;

const snapshot = buildFixtureSnapshot({
  pickups: [
    { uid: "usual-a", initialTier: 3, recruitmentType: usual },
    { uid: "limited-b", initialTier: 3, recruitmentType: limited },
    { uid: "limited-c", initialTier: 3, recruitmentType: limited },
    { uid: "usual-d", initialTier: 2, recruitmentType: usual },
  ],
});
const fesSnapshot = buildFixtureSnapshot({
  recruitmentType: fes,
  pickups: [
    { uid: "fes-a", initialTier: 3, recruitmentType: fes },
    { uid: "fes-b", initialTier: 3, recruitmentType: fes },
  ],
});

type Condition = {
  name: string;
  ruleSet?: RecruitmentRuleSet;
  fes?: boolean;
  targets: string[];
  stacks?: Partial<RecruitmentStacks>;
};

const conditions: Condition[] = [
  { name: "one pickup, stack 0", targets: ["usual-a"] },
  { name: "one pickup, stack 60", targets: ["usual-a"], stacks: { regular: 60 } },
  { name: "one pickup, stack 99", targets: ["usual-a"], stacks: { regular: 99 } },
  { name: "one pickup, stack 199", targets: ["usual-a"], stacks: { regular: 199 } },
  { name: "two pickups of one scope, stack 0", targets: ["limited-b", "limited-c"] },
  { name: "two pickups of one scope, stack 99", targets: ["limited-b", "limited-c"], stacks: { limited: 99 } },
  { name: "one of each scope, stacks 0/0", targets: ["usual-a", "limited-b"] },
  { name: "one of each scope, stacks 99/60", targets: ["limited-b", "usual-a"], stacks: { regular: 99, limited: 60 } },
  {
    name: "one of each scope, stacks 199/60",
    targets: ["usual-a", "limited-b"],
    stacks: { regular: 199, limited: 60 },
  },
  {
    name: "scope, other scope, back to the first scope, stacks 99/60",
    targets: ["limited-b", "usual-a", "limited-c"],
    stacks: { regular: 99, limited: 60 },
  },
  { name: "pickup + non-pickup ★3, stack 0", targets: ["limited-b", "t3-5"] },
  { name: "pickup + non-pickup ★3, stack 99", targets: ["t3-5", "limited-b"], stacks: { limited: 99 } },
  { name: "non-pickup ★3 only, stack 60", targets: ["t3-5"], stacks: { regular: 60 } },
  { name: "legacy, one pickup", ruleSet: "legacy_points", targets: ["usual-a"] },
  { name: "legacy, two pickups", ruleSet: "legacy_points", targets: ["usual-a", "limited-b"] },
  // Beyond the required set: tiers and rates that change the off-rate chances.
  {
    name: "★2 pickup then ★3 pickup, stack 60",
    targets: ["usual-d", "limited-b"],
    stacks: { regular: 60, limited: 60 },
  },
  { name: "★3 pickup + non-pickup ★2 and ★1", targets: ["limited-b", "t2-3", "t1-2"], stacks: { limited: 60 } },
  { name: "fes: two pickups, stack 99", fes: true, targets: ["fes-a", "fes-b"], stacks: { limited: 99 } },
];

function snapshotOf(condition: Condition) {
  return condition.fes ? fesSnapshot : snapshot;
}

function stacksOf(condition: Condition): RecruitmentStacks {
  return { regular: 0, limited: 0, ...condition.stacks };
}

describe("recruitment probability against automatic runs", () => {
  const rows: string[] = [];

  it.each(conditions.map((condition) => [condition.name, condition] as const))(
    "%s",
    (_name, condition) => {
      const ruleSet = condition.ruleSet ?? "call_charge_v1";
      const pool = snapshotOf(condition);
      const stacks = stacksOf(condition);
      const hasNonPickup = condition.targets.some((uid) => !pool.pickupStudents.some((student) => student.uid === uid));

      const calculationStart = performance.now();
      const odds = calculateRecruitmentOdds({ snapshot: pool, ruleSet, targets: condition.targets, stacks });
      const calculationMs = performance.now() - calculationStart;
      if (!odds) throw new Error("no odds");

      const maxPulls = hasNonPickup ? NON_PICKUP_COMPARED_PULLS : 5_000;
      const finishedAt: number[] = [];
      const obtainedBy = new Array<number>(maxPulls + 1).fill(0);
      const random = createRandomSource(0x1a2b3c4d);
      for (let run = 0; run < RUNS; run += 1) {
        const result = simulateAutoRecruitment({
          snapshot: pool,
          ruleSet,
          targets: condition.targets,
          stacks,
          random,
          maxPulls,
        });
        if (!result.completed) continue;
        finishedAt.push(result.totalPulls);
        const last = Math.max(...result.obtainedAt.values());
        obtainedBy[last] = (obtainedBy[last] ?? 0) + 1;
      }
      const finishedWithin = new Array<number>(maxPulls + 1).fill(0);
      for (const pulls of finishedAt) finishedWithin[pulls] = (finishedWithin[pulls] ?? 0) + 1;

      let cumulative = 0;
      let worst = 0;
      let worstAt = 0;
      for (let pulls = 0; pulls <= maxPulls; pulls += 1) {
        cumulative += finishedWithin[pulls] ?? 0;
        if (pulls === 0 || pulls % 10 !== 0) continue;
        const difference = Math.abs(cumulative / RUNS - probabilityWithin(odds, pulls));
        if (difference > worst) {
          worst = difference;
          worstAt = pulls;
        }
      }
      rows.push(
        `| ${condition.name} | ${(worst * 100).toFixed(2)} | ${worstAt} | ${odds.mean?.toFixed(1) ?? "-"} | ${calculationMs.toFixed(1)} |`,
      );
      expect(worst).toBeLessThanOrEqual(TOLERANCE);

      let obtained = 0;
      let worstPull = 0;
      for (let pulls = 1; pulls <= maxPulls; pulls += 1) {
        obtained += obtainedBy[pulls] ?? 0;
        worstPull = Math.max(worstPull, Math.abs(obtained / RUNS - probabilityObtainedBy(odds, pulls)));
      }
      expect(worstPull).toBeLessThanOrEqual(TOLERANCE);
    },
    600_000,
  );

  it("prints the table", () => {
    console.log(
      `\n| condition (${RUNS} runs) | max difference (points) | at pulls | mean pulls | calculation (ms) |\n|---|---|---|---|---|\n${rows.join("\n")}`,
    );
  });
});
