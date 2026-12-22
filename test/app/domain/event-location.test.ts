import { describe, expect, it } from "@jest/globals";
import {
  deriveEventLocationModel,
  type EventLocationConfig,
  type EventLocationData,
  type EventLocationModel,
  evaluateEventLocationPlan,
  eventLocationLastRankCells,
  eventLocationRankAt,
  eventLocationRemaining,
  eventLocationShortcuts,
  mainEventLocationTotalRewards,
  setDoneRuns,
  setOpartsUid,
  setTargetRuns,
} from "~/domain/event-shop/event-location";
import { transformEventLocation } from "~/models/event-location-content";
import {
  eventLocationBaqlSource,
  eventLocationMissionsSource,
  eventLocationStageTotalRewardsSource,
} from "./fixtures/event-location-862";

const transform = (source: unknown = eventLocationBaqlSource, missions: unknown = eventLocationMissionsSource) =>
  transformEventLocation(
    source as Parameters<typeof transformEventLocation>[0],
    missions as Parameters<typeof transformEventLocation>[1],
    eventLocationStageTotalRewardsSource as unknown as Parameters<typeof transformEventLocation>[2],
  );

// The fixture without its `readonly` markers, for the tests that break one value of it.
type MutableSource = {
  zones: { rankUpPoints: number | null; rewardTiers: { rewards: { probability: string }[] }[] }[];
};

function availableConfig(data: EventLocationData = transform()): EventLocationConfig {
  if (data.status !== "available") throw new Error(`expected available data, got ${data.status}`);
  return data.config;
}

function model(config: EventLocationConfig = availableConfig()): EventLocationModel {
  const derived = deriveEventLocationModel(config);
  if (!derived) throw new Error("expected a model");
  return derived;
}

const PHAESTOS = "110";
const ROMA = "260";
const CREDIT = "1";
const ELIGMA = "23";
const FURNITURE = "211319";
const planOf = (targetRuns: number, doneRuns = 0, opartsUid: string | null = PHAESTOS) => ({
  targetRuns,
  doneRuns,
  opartsUid,
});
const quantityOf = (rows: { resource: { resourceUid: string }; quantity: number }[], uid: string) =>
  rows.find(({ resource }) => resource.resourceUid === uid)?.quantity ?? 0;

describe("event location data", () => {
  it("reads event 862 as one ladder of eight ranks with the cost of a run", () => {
    const m = model();
    expect(m.config.runCost).toMatchObject({ resourceUid: "80880", quantity: 500 });
    expect(m.lastRank).toBe(8);
    expect(m.ranks.map(({ runs }) => runs)).toEqual([1, 2, 3, 4, 5, 6, 7, null]);
    expect(m.ranks.map(({ startRun }) => startRun)).toEqual([0, 1, 3, 6, 10, 15, 21, 28]);
    expect(m.config.runsPerVisitorChange).toBe(5);
    expect(m.config.collectionUnlockRanks).toEqual([2, 4, 5, 8]);
  });

  it("derives the oparts to collect from the zones that differ", () => {
    const m = model();
    expect(m.opartsChoices.map(({ uid }) => uid)).toEqual([PHAESTOS, ROMA]);
    expect(m.opartsChoices.map(({ name }) => name)).toEqual(["파에스토스 원반 조각", "로마 12면체 조각"]);
  });

  it("finds the rank missions and the mission that completes them from the data", () => {
    const { missions } = availableConfig();
    expect(missions?.rankRewards.map(({ rank }) => rank)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(missions?.rankRewards.map(({ reward }) => reward.quantity)).toEqual([
      100000, 200000, 200000, 300000, 300000, 400000, 500000,
    ]);
    expect(missions?.completion?.count).toBe(7);
    expect(missions?.completion?.reward).toMatchObject({ resourceUid: FURNITURE, quantity: 1 });
  });

  it("does not take a completion mission that lists other missions", () => {
    const missions = (
      eventLocationMissionsSource as unknown as { condition: { type: string; parameters?: string[] } }[]
    ).map((mission) =>
      mission.condition.type === "reset_complete_mission"
        ? { ...mission, condition: { ...mission.condition, parameters: ["1", "2"] } }
        : mission,
    );
    expect(availableConfig(transform(eventLocationBaqlSource, missions)).missions?.completion).toBeNull();
  });

  it("is unavailable without data and invalid with a broken ladder", () => {
    expect(transformEventLocation(null, [], [])).toEqual({ status: "unavailable" });
    const broken = structuredClone(eventLocationBaqlSource) as unknown as MutableSource;
    broken.zones[0].rankUpPoints = 750;
    // A rank-up cost that is not a whole number of runs contradicts the ladder.
    expect(transform(broken)).toEqual({ status: "invalid" });
    const badProbability = structuredClone(eventLocationBaqlSource) as unknown as MutableSource;
    badProbability.zones[0].rewardTiers[0].rewards[0].probability = "many";
    expect(transform(badProbability)).toEqual({ status: "invalid" });
  });

  it("is invalid when a rank of the ladder is missing", () => {
    const config = availableConfig();
    expect(deriveEventLocationModel({ ...config, zones: config.zones.filter(({ rank }) => rank !== 4) })).toBeNull();
    expect(deriveEventLocationModel({ ...config, zones: [] })).toBeNull();
  });
});

describe("event location plan, 28 runs from rank 1 collecting the 파에스토스 원반", () => {
  const m = model();
  const evaluation = evaluateEventLocationPlan(m, planOf(28));

  it("needs 14,000 event points and reaches rank 8", () => {
    expect(evaluation.pointsRemaining).toBe(14000);
    expect(evaluation.pointsTotal).toBe(14000);
    expect(evaluation.rank).toBe(8);
    expect(evaluation.columns.map(({ planned }) => planned)).toEqual([1, 2, 3, 4, 5, 6, 7, 0]);
  });

  it("pays 16,950,000 credits and 3.77 eligma in expectation", () => {
    expect(quantityOf(evaluation.rewards, CREDIT)).toBe(16950000);
    expect(quantityOf(evaluation.rewards, ELIGMA)).toBeCloseTo(3.77, 10);
  });

  it("collects only the chosen oparts", () => {
    const romaPieces = ["260", "261", "262"];
    const phaestosPieces = ["110", "111", "112"];
    const total = (uids: string[]) => uids.reduce((sum, uid) => sum + quantityOf(evaluation.rewards, uid), 0);
    expect(total(phaestosPieces)).toBeGreaterThan(0);
    expect(total(romaPieces)).toBe(0);
    const roma = evaluateEventLocationPlan(m, planOf(28, 0, ROMA));
    expect(romaPieces.reduce((sum, uid) => sum + quantityOf(roma.rewards, uid), 0)).toBeGreaterThan(0);
    // The first run is at rank 1, where only the first zone is open, so it pays that zone's oparts whichever is chosen.
    const firstRun = evaluateEventLocationPlan(m, planOf(1, 0, ROMA));
    expect(phaestosPieces.reduce((sum, uid) => sum + quantityOf(roma.rewards, uid), 0)).toBe(
      phaestosPieces.reduce((sum, uid) => sum + quantityOf(firstRun.rewards, uid), 0),
    );
    expect(romaPieces.reduce((sum, uid) => sum + quantityOf(firstRun.rewards, uid), 0)).toBe(0);
  });

  it("reaches every mission: 2,000,000 credits and the furniture", () => {
    expect(evaluation.missions?.rankRewards.every(({ reached }) => reached)).toBe(true);
    expect(evaluation.missions?.completion?.reached).toBe(true);
    expect(
      quantityOf(
        evaluation.missions?.totals.map((item) => ({ resource: item, quantity: item.quantity })) ?? [],
        CREDIT,
      ),
    ).toBe(2000000);
    expect(evaluation.missions?.totals.find(({ resourceUid }) => resourceUid === FURNITURE)?.quantity).toBe(1);
  });

  it("stops one run short of rank 8 without its missions", () => {
    const short = evaluateEventLocationPlan(m, planOf(27));
    expect(short.rank).toBe(7);
    expect(short.missions?.completion?.reached).toBe(false);
    expect(short.missions?.totals.find(({ resourceUid }) => resourceUid === FURNITURE)).toBeUndefined();
    expect(short.missions?.totals.find(({ resourceUid }) => resourceUid === CREDIT)?.quantity).toBe(1500000);
  });
});

describe("event location plan edits and runs done", () => {
  const m = model();

  it("pays the rank of each run: 33 runs of which 12 are done", () => {
    const evaluation = evaluateEventLocationPlan(m, planOf(33, 12));
    expect(evaluation.remainingRuns).toBe(21);
    expect(evaluation.pointsRemaining).toBe(10500);
    expect(evaluation.pointsTotal).toBe(16500);
    expect(evaluation.lastRankExtra).toBe(5);
    expect(evaluation.columns.map(({ done }) => done)).toEqual([1, 2, 3, 4, 2, 0, 0, 0]);
    expect(evaluation.columns.map(({ planned }) => planned)).toEqual([0, 0, 0, 0, 3, 6, 7, 5]);
    const whole = evaluateEventLocationPlan(m, planOf(33));
    const doneOnly = evaluateEventLocationPlan(m, planOf(12));
    const credits = (rows: typeof whole.rewards) => quantityOf(rows, CREDIT);
    expect(credits(evaluation.rewards)).toBe(credits(whole.rewards));
    expect(credits(evaluation.remainingRewards)).toBeCloseTo(credits(whole.rewards) - credits(doneOnly.rewards), 6);
  });

  it("hands the shop only the runs not done", () => {
    const remaining = eventLocationRemaining(m, planOf(33, 12));
    expect(remaining.runs).toBe(21);
    expect(remaining.cost).toMatchObject({ resourceUid: "80880", quantity: 10500 });
    expect(remaining.rewards.find(({ resourceUid }) => resourceUid === CREDIT)?.quantity).toBeGreaterThan(0);
    expect(eventLocationRemaining(m, planOf(10, 10)).runs).toBe(0);
  });

  it("uses the done runs within the target only", () => {
    const evaluation = evaluateEventLocationPlan(m, planOf(10, 40));
    expect(evaluation.doneRuns).toBe(10);
    expect(evaluation.remainingRuns).toBe(0);
  });

  it("takes any number of runs with no upper limit, in time that does not grow with the runs", () => {
    const started = performance.now();
    const evaluation = evaluateEventLocationPlan(m, planOf(10_000_000));
    expect(performance.now() - started).toBeLessThan(500);
    expect(evaluation.pointsTotal).toBe(5_000_000_000);
    expect(evaluation.rank).toBe(8);
    expect(evaluation.lastRankExtra).toBe(10_000_000 - 28);
    expect(quantityOf(evaluation.rewards, CREDIT)).toBeGreaterThan(1e9);
  });

  it("has nothing to pay for an empty plan", () => {
    const evaluation = evaluateEventLocationPlan(m, planOf(0));
    expect(evaluation.rewards).toEqual([]);
    expect(evaluation.pointsTotal).toBe(0);
    expect(evaluation.missions?.totals).toEqual([]);
    expect(evaluation.columns.every(({ reached }) => !reached)).toBe(true);
  });

  it("keeps edits to whole numbers of at least zero", () => {
    const plan = planOf(5);
    expect(setTargetRuns(plan, 7.9).targetRuns).toBe(7);
    expect(setTargetRuns(plan, -3).targetRuns).toBe(0);
    expect(setTargetRuns(plan, Number.NaN).targetRuns).toBe(0);
    expect(setDoneRuns(plan, 400).doneRuns).toBe(400);
    expect(setOpartsUid(plan, ROMA).opartsUid).toBe(ROMA);
  });

  it("counts the rank by the runs done", () => {
    expect([0, 1, 3, 6, 10, 15, 21, 28, 100].map((runs) => eventLocationRankAt(m, runs))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 8,
    ]);
  });

  it("draws at most as many last-rank cells as the longest other bar leaves room for", () => {
    expect(eventLocationLastRankCells(m)).toBe(6);
  });
});

describe("event location shortcuts and rewards for points", () => {
  const m = model();

  it("offers ranks 4 to 8 and the run count of the last reward", () => {
    expect(eventLocationShortcuts(m)).toEqual({
      ranks: [
        { rank: 4, runs: 6 },
        { rank: 5, runs: 10 },
        { rank: 6, runs: 15 },
        { rank: 7, runs: 21 },
        { rank: 8, runs: 28 },
      ],
      allRewardsRuns: 30,
    });
  });

  it("shows the ten main rewards of the 45 first", () => {
    const { totalRewards } = m.config;
    expect(totalRewards).toHaveLength(45);
    expect(totalRewards[0].requiredAmount).toBe(10);
    expect(totalRewards[totalRewards.length - 1].requiredAmount).toBe(15000);
    expect(mainEventLocationTotalRewards(totalRewards).map(({ requiredAmount }) => requiredAmount)).toEqual([
      2200, 4000, 8000, 9000, 10000, 11000, 12000, 13000, 14000, 15000,
    ]);
  });
});
