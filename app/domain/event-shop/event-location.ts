import Decimal from "decimal.js";
import type { RewardGroup, RewardItem } from "~/domain/event-shop";

// The event location minigame (`event_location`, the game's 이벤트 전용 스케줄): a run spends the event points of the
// event and pays the rewards of a zone the run's rank has opened. Runs raise the rank: rank N needs N runs, so the rank at
// run i follows from the zones' `rankUpPoints`. There is no play and no win or loss, so the plan is a count of runs, which
// is the shop plan's play count. Everything here is pure.

// A reward a run pays with a chance. The same resource can appear twice in a tier: a sure amount and a chance of one more.
export type EventLocationChanceReward = RewardItem & { probability: number };

// What a run pays at one rank of the zone: from `minRank` on, until a higher tier takes over.
export type EventLocationTier = { minRank: number; rewards: EventLocationChanceReward[] };

export type EventLocationZone = {
  uid: string;
  // The rank that opens the zone.
  rank: number;
  // The event points that raise the rank when the run is at this rank; null on the last rank.
  rankUpPoints: number | null;
  rewardTiers: EventLocationTier[];
};

export type EventLocationConfig = {
  // The event points one run costs.
  runCost: RewardItem;
  zones: EventLocationZone[];
};

// What the event shop's content carries for the minigame. `unavailable` is an event location BAQL has no detail for yet (a
// neutral notice), `invalid` one that misses a value the calculation needs (a danger notice).
export type EventLocationData =
  | { status: "available"; config: EventLocationConfig }
  | { status: "unavailable" }
  | { status: "invalid" };

export function eventLocationResourceKey(resource: Pick<RewardItem, "resourceType" | "resourceUid">): string {
  return `${resource.resourceType}:${resource.resourceUid}`;
}

export type EventLocationRankStep = {
  rank: number;
  // The runs the rank lasts; null on the last rank, which has no end.
  runs: number | null;
  // The runs done before the rank starts: the run count at which the rank is reached.
  startRun: number;
};

export type EventLocationModel = {
  config: EventLocationConfig;
  ranks: EventLocationRankStep[];
  // The rewards only some of the places pay: the oparts, whose kind depends on the place chosen for a run.
  opartsKeys: ReadonlySet<string>;
};

// The oparts of one rarity the runs pay in total, whichever places they go to, and the resources it is made of.
export type EventLocationOparts = { rarity: number | null; resources: RewardItem[]; quantity: number };

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

// The rank steps from the zones, or null when they do not describe one rank ladder: ranks must run 1..N, every rank but
// the last needs a rank-up cost that is a whole number of runs, and the zones of a rank must agree on it.
function deriveRankSteps(config: EventLocationConfig): EventLocationRankStep[] | null {
  const cost = config.runCost.quantity;
  if (!(cost > 0) || config.zones.length === 0) return null;
  const ranks = unique(config.zones.map(({ rank }) => rank)).sort((a, b) => a - b);
  if (ranks.some((rank, index) => rank !== index + 1)) return null;
  const steps: EventLocationRankStep[] = [];
  let startRun = 0;
  for (const rank of ranks) {
    const costs = unique(config.zones.filter((zone) => zone.rank === rank).map((zone) => zone.rankUpPoints ?? 0));
    if (costs.length !== 1) return null;
    if (rank === ranks.length) {
      if (costs[0] !== 0) return null;
      steps.push({ rank, runs: null, startRun });
      continue;
    }
    const runs = costs[0] / cost;
    if (!Number.isSafeInteger(runs) || runs <= 0) return null;
    steps.push({ rank, runs, startRun });
    startRun += runs;
  }
  return steps;
}

// The tier a run at `rank` is paid by: the one with the highest `minRank` that the rank has reached.
function tierAt(zone: EventLocationZone, rank: number): EventLocationTier | null {
  let best: EventLocationTier | null = null;
  for (const tier of zone.rewardTiers) {
    if (tier.minRank <= rank && (best === null || tier.minRank > best.minRank)) best = tier;
  }
  return best;
}

// The rewards the zones do not all pay.
function deriveOpartsKeys(zones: readonly EventLocationZone[]): Set<string> {
  const perZone = zones.map(
    (zone) => new Set(zone.rewardTiers.flatMap(({ rewards }) => rewards.map(eventLocationResourceKey))),
  );
  return new Set(perZone.flatMap((keys) => [...keys].filter((key) => !perZone.every((other) => other.has(key)))));
}

const openZones = (zones: readonly EventLocationZone[], rank: number) =>
  zones.filter((zone) => zone.rank <= rank).sort((a, b) => a.rank - b.rank);

// The expected rewards of one run by resource, with the oparts by rarity instead: what a run at `rank` pays in every place.
function expectedAmounts(zone: EventLocationZone, rank: number, opartsKeys: ReadonlySet<string>): Map<string, Decimal> {
  const amounts = new Map<string, Decimal>();
  for (const reward of tierAt(zone, rank)?.rewards ?? []) {
    if (!(reward.probability > 0)) continue;
    const resourceKey = eventLocationResourceKey(reward);
    const key = opartsKeys.has(resourceKey) ? `oparts:${reward.rarity ?? ""}` : resourceKey;
    amounts.set(key, (amounts.get(key) ?? new Decimal(0)).plus(new Decimal(reward.quantity).times(reward.probability)));
  }
  return amounts;
}

const sameAmounts = (a: ReadonlyMap<string, Decimal>, b: ReadonlyMap<string, Decimal>) =>
  a.size === b.size && [...a].every(([key, amount]) => b.get(key)?.equals(amount));

// The model the calculation reads, or null when the data does not describe a usable ladder of ranks and rewards. `null` is
// the loader's `invalid`: it is never hidden as an empty result.
export function deriveEventLocationModel(config: EventLocationConfig): EventLocationModel | null {
  const ranks = deriveRankSteps(config);
  if (!ranks) return null;
  const opartsKeys = deriveOpartsKeys(config.zones);
  // A count of runs says nothing about the places, so it has one answer only while every open place pays the same amounts.
  // That holds in all five events of 2027-01 (808, 817, 824, 855 and 862).
  for (const { rank } of ranks) {
    const [first, ...others] = openZones(config.zones, rank).map((zone) => expectedAmounts(zone, rank, opartsKeys));
    if (first.size === 0 || others.some((amounts) => !sameAmounts(first, amounts))) return null;
  }
  return { config, ranks, opartsKeys };
}

// Sums items of the same resource, each counted `times`.
function sumRewards(entries: readonly { item: RewardItem; times: number }[]): RewardItem[] {
  const sums = new Map<string, { item: RewardItem; quantity: Decimal }>();
  for (const { item, times } of entries) {
    const key = eventLocationResourceKey(item);
    const added = new Decimal(item.quantity).times(times);
    sums.set(key, { item: sums.get(key)?.item ?? item, quantity: (sums.get(key)?.quantity ?? new Decimal(0)).plus(added) });
  }
  return [...sums.values()].map(({ item, quantity }) => ({ ...item, quantity: quantity.toNumber() }));
}

// The expected rewards every place pays for one run at `rank`: quantity × probability, summed by resource.
function commonRewards(model: EventLocationModel, rank: number): RewardItem[] {
  const [zone] = openZones(model.config.zones, rank);
  return sumRewards(
    (tierAt(zone, rank)?.rewards ?? [])
      .filter((reward) => reward.probability > 0 && !model.opartsKeys.has(eventLocationResourceKey(reward)))
      .map(({ probability, ...item }) => ({ item, times: probability })),
  );
}

// The rewards of the runs in the form every minigame of the shop uses, so the shop calculator and the AP planner count the
// runs like any other play count. The oparts are left out, because a count does not say which kinds the Sensei collects.
export function eventLocationRewardGroups(model: EventLocationModel): RewardGroup[] {
  return model.ranks.map(({ rank, runs, startRun }) => ({
    rounds: runs === null ? { gte: startRun + 1 } : Array.from({ length: runs }, (_, index) => startRun + index + 1),
    payments: [],
    rewards: commonRewards(model, rank),
  }));
}

// The expected oparts of the runs by rarity, lowest first. The Sensei picks a place for every run, so the kinds can mix in
// any ratio, but the total of a rarity stays the same. They are counted by rank, so a count of any size costs the same.
export function eventLocationOparts(model: EventLocationModel, runs: number): EventLocationOparts[] {
  const byRarity = new Map<number | null, { resources: Map<string, RewardItem>; quantity: Decimal }>();
  for (const { rank, startRun, runs: length } of model.ranks) {
    const times = Math.min(Math.max(0, runs - startRun), length ?? Number.POSITIVE_INFINITY);
    if (times === 0) continue;
    openZones(model.config.zones, rank).forEach((zone, index) => {
      for (const { probability, ...item } of tierAt(zone, rank)?.rewards ?? []) {
        const key = eventLocationResourceKey(item);
        if (!(probability > 0) || !model.opartsKeys.has(key)) continue;
        const rarity = item.rarity ?? null;
        const entry = byRarity.get(rarity) ?? { resources: new Map(), quantity: new Decimal(0) };
        if (!entry.resources.has(key)) entry.resources.set(key, item);
        // Every open place pays the same amount, so the first one stands for the run.
        if (index === 0) entry.quantity = entry.quantity.plus(new Decimal(item.quantity).times(probability).times(times));
        byRarity.set(rarity, entry);
      }
    });
  }
  return [...byRarity]
    .map(([rarity, { resources, quantity }]) => ({
      rarity,
      resources: [...resources.values()],
      quantity: quantity.toNumber(),
    }))
    .sort((a, b) => (a.rarity ?? 0) - (b.rarity ?? 0));
}
