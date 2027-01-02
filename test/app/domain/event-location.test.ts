import { describe, expect, it } from "@jest/globals";
import type { MinigameConfig } from "~/domain/event-shop";
import {
  deriveEventLocationModel,
  type EventLocationConfig,
  type EventLocationData,
  type EventLocationModel,
  eventLocationOpartsRewards,
  eventLocationRewardGroups,
} from "~/domain/event-shop/event-location";
import { calculateMinigamePaymentCosts, calculateMinigameRewards } from "~/domain/event-shop/utils";
import { transformEventLocation } from "~/models/event-location-content";
import { eventLocationBaqlSource } from "./fixtures/event-location-862";

const transform = (source: unknown = eventLocationBaqlSource) =>
  transformEventLocation(source as Parameters<typeof transformEventLocation>[0]);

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

const PHAESTOS = ["110", "111", "112", "113"];
const ROMA = ["260", "261", "262", "263"];
const CREDIT = "1";
const ELIGMA = "23";
const quantityOf = (items: readonly { resourceType: string; resourceUid: string; quantity: number }[], uid: string) =>
  items.find((item) => item.resourceUid === uid)?.quantity;
const uidsOf = (items: readonly { resourceUid: string }[]) => items.map(({ resourceUid }) => resourceUid);

describe("event location data", () => {
  it("reads event 862 as one ladder of eight ranks with the cost of a run", () => {
    const m = model();
    expect(m.config.runCost).toMatchObject({ resourceUid: "80880", quantity: 500 });
    expect(m.ranks.map(({ runs }) => runs)).toEqual([1, 2, 3, 4, 5, 6, 7, null]);
    expect(m.ranks.map(({ startRun }) => startRun)).toEqual([0, 1, 3, 6, 10, 15, 21, 28]);
  });

  it("derives the two kinds of oparts from the zones that differ", () => {
    const kinds = model().oparts.map(({ resourceKeys }) => resourceKeys.map((key) => key.split(":")[1]));
    expect(kinds).toHaveLength(2);
    expect(kinds[0].every((uid) => PHAESTOS.includes(uid))).toBe(true);
    expect(kinds[1].every((uid) => ROMA.includes(uid))).toBe(true);
  });

  it("is unavailable without data and invalid with a broken ladder", () => {
    expect(transformEventLocation(null)).toEqual({ status: "unavailable" });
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

// The shop's configuration of the event, as the loader builds it.
function shopConfig(m: EventLocationModel): MinigameConfig {
  return {
    minigameType: "event_location",
    payment: m.config.runCost,
    payments: [],
    rewardGroups: eventLocationRewardGroups(m),
  };
}

describe("event location runs in the shop calculation", () => {
  const m = model();
  const config = shopConfig(m);

  it("costs 14,000 event points and pays 16,950,000 credits and 3.77 eligma in expectation for 28 runs", () => {
    expect(calculateMinigamePaymentCosts(config, 28)).toMatchObject([{ resourceUid: "80880", quantity: 14000 }]);
    const rewards = calculateMinigameRewards(config, 28);
    expect(quantityOf(rewards, CREDIT)).toBe(16950000);
    expect(quantityOf(rewards, ELIGMA)).toBeCloseTo(3.77, 10);
  });

  it("splits the runs by rank, with no end to the last rank", () => {
    expect(config.rewardGroups.map(({ rounds }) => rounds).slice(0, 3)).toEqual([[1], [2, 3], [4, 5, 6]]);
    expect(config.rewardGroups.at(-1)?.rounds).toEqual({ gte: 29 });
  });

  it("counts only the rewards every place pays, never an assumed kind of oparts", () => {
    const pieces = [...PHAESTOS, ...ROMA];
    expect(uidsOf(calculateMinigameRewards(config, 100)).filter((uid) => pieces.includes(uid))).toEqual([]);
  });

  it("takes any number of runs with no upper limit, in time that does not grow with the runs", () => {
    const started = performance.now();
    expect(calculateMinigamePaymentCosts(config, 10_000_000)[0].quantity).toBe(5_000_000_000);
    expect(quantityOf(calculateMinigameRewards(config, 10_000_000), CREDIT)).toBeGreaterThan(1e9);
    expect(eventLocationOpartsRewards(m, 10_000_000)).toHaveLength(2);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe("event location oparts", () => {
  const m = model();

  it("keeps the two kinds of oparts apart", () => {
    const oparts = eventLocationOpartsRewards(m, 28);
    expect(oparts).toHaveLength(2);
    expect(uidsOf(oparts[0]).every((uid) => PHAESTOS.includes(uid))).toBe(true);
    // The first run has no place with the second kind, so its sure piece of the first kind stays in the sum.
    expect(oparts[1].filter(({ resourceUid }) => !ROMA.includes(resourceUid))).toMatchObject([
      { resourceUid: PHAESTOS[0], quantity: 1 },
    ]);
    expect(uidsOf(oparts[1]).filter((uid) => ROMA.includes(uid)).length).toBeGreaterThan(0);
  });

  it("offers only the kind the first run can pay: one place is open at rank 1", () => {
    const oparts = eventLocationOpartsRewards(m, 1);
    expect(oparts).toHaveLength(1);
    expect(uidsOf(oparts[0]).every((uid) => PHAESTOS.includes(uid))).toBe(true);
  });

  it("gives nothing for no runs", () => {
    expect(eventLocationOpartsRewards(m, 0)).toEqual([]);
  });
});
