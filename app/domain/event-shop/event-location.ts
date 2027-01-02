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

// Mission rewards of the location: one per rank, and one for completing all of them.
export type EventLocationMissions = {
  rankRewards: { rank: number; reward: RewardItem }[];
  completion: { count: number; reward: RewardItem } | null;
};

// A reward the event points paid in total give: `requiredAmount` is the points collected.
export type EventLocationTotalReward = { requiredAmount: number; items: RewardItem[] };

export type EventLocationConfig = {
  // The event points one run costs.
  runCost: RewardItem;
  zones: EventLocationZone[];
  // null while the data has no mission information
  missions: EventLocationMissions | null;
  // The rewards for event points collected, which come with the event run. Empty when BAQL has none.
  totalRewards: EventLocationTotalReward[];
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

// The oparts one kind of zone pays. Which kind a run pays depends on the place chosen in the game.
export type EventLocationOparts = {
  zoneUids: string[];
  // Every piece of the oparts the zones pay.
  resourceKeys: string[];
};

export type EventLocationModel = {
  config: EventLocationConfig;
  ranks: EventLocationRankStep[];
  // The kinds of oparts the places pay instead of one another. Empty when every place pays the same rewards.
  oparts: EventLocationOparts[];
};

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

function deriveOparts(zones: readonly EventLocationZone[]): EventLocationOparts[] {
  const perZone = zones.map(
    (zone) => new Set(zone.rewardTiers.flatMap(({ rewards }) => rewards.map(eventLocationResourceKey))),
  );
  // The oparts of a zone are the rewards the other zones do not all pay: the pieces that tell the zones apart.
  const kinds = new Map<string, EventLocationOparts>();
  zones.forEach((zone, index) => {
    const resourceKeys = [...perZone[index]].filter((key) => !perZone.every((keys) => keys.has(key))).sort();
    if (resourceKeys.length === 0) return;
    const id = resourceKeys.join("|");
    const kind = kinds.get(id) ?? { zoneUids: [], resourceKeys };
    kind.zoneUids.push(zone.uid);
    kinds.set(id, kind);
  });
  return kinds.size < 2 ? [] : [...kinds.values()];
}

// The model the calculation reads, or null when the data does not describe a usable ladder of ranks and rewards. `null` is
// the loader's `invalid`: it is never hidden as an empty result.
export function deriveEventLocationModel(config: EventLocationConfig): EventLocationModel | null {
  const ranks = deriveRankSteps(config);
  if (!ranks) return null;
  // A zone that opens at a rank must pay something at that rank.
  if (config.zones.some((zone) => tierAt(zone, zone.rank) === null)) return null;
  return { config, ranks, oparts: deriveOparts(config.zones) };
}

// The zone a run at `rank` uses: an open zone that pays the oparts, else any open zone (the lowest). All zones of one tier
// pay the same rewards apart from the oparts, so which one of several matches does not matter.
function zoneFor(model: EventLocationModel, rank: number, oparts: EventLocationOparts | null): EventLocationZone {
  const open = model.config.zones.filter((zone) => zone.rank <= rank).sort((a, b) => a.rank - b.rank);
  const preferred = oparts ? open.filter((zone) => oparts.zoneUids.includes(zone.uid)) : [];
  return preferred[preferred.length - 1] ?? open[0];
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

// The expected rewards of one run at `rank`: quantity × probability, summed by resource. Without a kind of oparts they are
// the rewards every place pays; with one, only the pieces of that kind.
function runRewards(model: EventLocationModel, rank: number, oparts: EventLocationOparts | null): RewardItem[] {
  const opartsKeys = new Set(model.oparts.flatMap(({ resourceKeys }) => resourceKeys));
  const counts = (key: string) => (oparts ? oparts.resourceKeys.includes(key) : !opartsKeys.has(key));
  const rewards = tierAt(zoneFor(model, rank, oparts), rank)?.rewards ?? [];
  return sumRewards(
    rewards
      .filter((reward) => reward.probability > 0 && counts(eventLocationResourceKey(reward)))
      .map(({ probability, ...item }) => ({ item, times: probability })),
  );
}

// The rewards of the runs in the form every minigame of the shop uses, so the shop calculator and the AP planner count the
// runs like any other play count. The oparts are left out, because a count does not say which kind the Sensei collects.
export function eventLocationRewardGroups(model: EventLocationModel): RewardGroup[] {
  return model.ranks.map(({ rank, runs, startRun }) => ({
    rounds: runs === null ? { gte: startRun + 1 } : Array.from({ length: runs }, (_, index) => startRun + index + 1),
    payments: [],
    rewards: runRewards(model, rank, null),
  }));
}

export type EventLocationExtraRewards = {
  // The expected oparts when the runs go to the places of one kind: one list per kind, of which the Sensei gets one.
  oparts: RewardItem[][];
  // What the missions for the rank the runs reach pay, summed by resource; null without mission information.
  missions: RewardItem[] | null;
  // What the event points of the runs give as rewards for points collected, summed by resource.
  totalRewards: RewardItem[];
};

// What a count of runs gives besides the rewards of `eventLocationRewardGroups`. The oparts are counted by rank, so a count
// of any size costs the same.
export function eventLocationExtraRewards(model: EventLocationModel, runs: number): EventLocationExtraRewards {
  const { missions, runCost, totalRewards } = model.config;
  const once = (item: RewardItem) => ({ item, times: 1 });
  const rank = model.ranks.reduce((reached, step) => (runs >= step.startRun ? step.rank : reached), 1);
  const reached = (missions?.rankRewards ?? []).filter((mission) => rank >= mission.rank);
  return {
    oparts: model.oparts
      .map((kind) =>
        sumRewards(
          model.ranks.flatMap((step) => {
            const times = Math.min(Math.max(0, runs - step.startRun), step.runs ?? Number.POSITIVE_INFINITY);
            return times > 0 ? runRewards(model, step.rank, kind).map((item) => ({ item, times })) : [];
          }),
        ),
      )
      .filter((rewards) => rewards.length > 0),
    missions: missions
      ? sumRewards([
          ...reached.map(({ reward }) => once(reward)),
          ...(missions.completion && reached.length >= missions.completion.count
            ? [once(missions.completion.reward)]
            : []),
        ])
      : null,
    totalRewards: sumRewards(
      totalRewards
        .filter(({ requiredAmount }) => requiredAmount <= runs * runCost.quantity)
        .flatMap(({ items }) => items.map(once)),
    ),
  };
}
