import Decimal from "decimal.js";
import type { RewardItem } from "~/domain/event-shop";

// The event location minigame (`event_location`, the game's 이벤트 전용 스케줄): a run spends the event points of the
// event and pays the rewards of a zone the run's rank has opened. Runs raise the rank: rank N needs N runs, so the rank at
// run i follows from the zones' `rankUpPoints`. There is no play and no win or loss, so the plan is a count of runs.
// Everything here is pure; the view model is what a loader hands the screen.

// A resource the minigame pays or costs. `category` is BAQL's item category, which the screen reads to tell currencies
// from growth materials; it is absent for a resource that is not an item.
export type EventLocationResource = Omit<RewardItem, "quantity"> & { category?: string | null };
export type EventLocationRewardItem = RewardItem & { category?: string | null };

// A reward a run pays with a chance. The same resource can appear twice in a tier: a sure amount and a chance of one more.
export type EventLocationChanceReward = EventLocationRewardItem & { probability: number };

// What a run pays at one rank of the zone: from `minRank` on, until a higher tier takes over.
export type EventLocationTier = {
  minRank: number;
  relationshipExp: number;
  elephQuantity: number;
  elephProbability: number;
  rewards: EventLocationChanceReward[];
};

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
  rankRewards: { rank: number; reward: EventLocationRewardItem }[];
  completion: { count: number; reward: EventLocationRewardItem } | null;
};

// A reward the event points paid in total give: `requiredAmount` is the points collected.
export type EventLocationTotalReward = { requiredAmount: number; items: EventLocationRewardItem[] };

export type EventLocationConfig = {
  // The event points one run costs.
  runCost: EventLocationRewardItem;
  // How many runs one visiting student stays.
  runsPerVisitorChange: number;
  // The ranks that unlock a 추억.
  collectionUnlockRanks: number[];
  zones: EventLocationZone[];
  // null while the data has no mission information
  missions: EventLocationMissions | null;
  // The rewards for event points collected, which come with the event run. Empty when BAQL has none.
  totalRewards: EventLocationTotalReward[];
};

// What the event shop's content carries for the minigame. `unavailable` is an event location BAQL has no detail for yet (a
// neutral notice), `invalid` one that misses a value the screen needs (a danger notice).
export type EventLocationData =
  | { status: "available"; config: EventLocationConfig }
  | { status: "unavailable" }
  | { status: "invalid" };

export type EventLocationPlan = {
  // The runs the Sensei plans to have done in total, with no upper limit.
  targetRuns: number;
  // The runs already done. Not capped by the target, because typing the target passes through smaller numbers; readers
  // use what lies within the target.
  doneRuns: number;
  // The uid of the oparts to collect, one of the model's choices; null for the first choice.
  opartsUid: string | null;
  // When the Sensei last changed the plan, in client milliseconds. The account keeps the plan with the newest stamp, so a
  // request that arrives late cannot overwrite a newer one. A plan saved without a stamp is the oldest.
  editedAt?: number;
};

export function defaultEventLocationPlan(): EventLocationPlan {
  return { targetRuns: 0, doneRuns: 0, opartsUid: null };
}

export function eventLocationResourceKey(
  resource: Pick<EventLocationResource, "resourceType" | "resourceUid">,
): string {
  return `${resource.resourceType}:${resource.resourceUid}`;
}

function resourceOf({ quantity: _quantity, ...resource }: EventLocationRewardItem): EventLocationResource {
  return resource;
}

export type EventLocationRankStep = {
  rank: number;
  // The runs the rank lasts; null on the last rank, which has no end.
  runs: number | null;
  // The runs done before the rank starts: the run count at which the rank is reached.
  startRun: number;
};

// A choice of oparts: the zones that pay one kind of oparts, named by its first piece.
export type EventLocationOpartsChoice = {
  // The uid of the first piece, which a plan stores.
  uid: string;
  name: string;
  resource: EventLocationResource;
  zoneUids: string[];
  // Every piece of the oparts the zones pay.
  resourceKeys: string[];
};

export type EventLocationModel = {
  config: EventLocationConfig;
  ranks: EventLocationRankStep[];
  lastRank: number;
  // The runs to reach the last rank.
  lastRankStart: number;
  // Empty when the zones pay the same rewards, so there is nothing to choose.
  opartsChoices: EventLocationOpartsChoice[];
  // The order rewards are listed in: the sure and general rewards in the order the data lists them, then the oparts.
  rewardOrder: EventLocationResource[];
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
export function eventLocationTierAt(zone: EventLocationZone, rank: number): EventLocationTier | null {
  let best: EventLocationTier | null = null;
  for (const tier of zone.rewardTiers) {
    if (tier.minRank <= rank && (best === null || tier.minRank > best.minRank)) best = tier;
  }
  return best;
}

function deriveOpartsChoices(zones: readonly EventLocationZone[]): EventLocationOpartsChoice[] {
  const keysOf = (zone: EventLocationZone) =>
    new Set(zone.rewardTiers.flatMap(({ rewards }) => rewards.map((reward) => eventLocationResourceKey(reward))));
  const perZone = zones.map(keysOf);
  const common = [...perZone[0]].filter((key) => perZone.every((keys) => keys.has(key)));
  const commonKeys = new Set(common);
  // The oparts of a zone are the rewards the other zones do not all pay: the pieces that tell the zones apart.
  const groups = new Map<string, { resources: Map<string, EventLocationResource>; zoneUids: string[] }>();
  zones.forEach((zone, index) => {
    const distinct = [...perZone[index]].filter((key) => !commonKeys.has(key)).sort();
    if (distinct.length === 0) return;
    const id = distinct.join("|");
    const group = groups.get(id) ?? { resources: new Map<string, EventLocationResource>(), zoneUids: [] };
    for (const { rewards } of zone.rewardTiers) {
      for (const reward of rewards) {
        const key = eventLocationResourceKey(reward);
        if (!commonKeys.has(key) && !group.resources.has(key)) group.resources.set(key, resourceOf(reward));
      }
    }
    group.zoneUids.push(zone.uid);
    groups.set(id, group);
  });
  if (groups.size < 2) return [];
  return [...groups.values()].map(({ resources, zoneUids }) => {
    const pieces = [...resources.values()].sort((a, b) => Number(a.resourceUid) - Number(b.resourceUid));
    const first = pieces[0];
    return {
      uid: first.resourceUid,
      name: first.resourceName ?? first.resourceUid,
      resource: first,
      zoneUids,
      resourceKeys: pieces.map(eventLocationResourceKey),
    };
  });
}

function deriveRewardOrder(config: EventLocationConfig, choices: readonly EventLocationOpartsChoice[]) {
  const opartsKeys = new Set(choices.flatMap(({ resourceKeys }) => resourceKeys));
  const seen = new Map<string, EventLocationResource>();
  const tiers = config.zones.flatMap((zone) => zone.rewardTiers).sort((a, b) => a.minRank - b.minRank);
  for (const { rewards } of tiers) {
    for (const reward of rewards) {
      const key = eventLocationResourceKey(reward);
      if (!seen.has(key)) seen.set(key, resourceOf(reward));
    }
  }
  const others = [...seen].filter(([key]) => !opartsKeys.has(key)).map(([, resource]) => resource);
  const oparts = choices.flatMap(({ resourceKeys }) =>
    resourceKeys.flatMap((key) => {
      const resource = seen.get(key);
      return resource ? [resource] : [];
    }),
  );
  return [...others, ...oparts];
}

// The model of the screen, or null when the data does not describe a usable ladder of ranks and rewards. `null` is the
// loader's `invalid`: it is never hidden as an empty result.
export function deriveEventLocationModel(config: EventLocationConfig): EventLocationModel | null {
  const ranks = deriveRankSteps(config);
  if (!ranks) return null;
  // A zone that opens at a rank must pay something at that rank.
  if (config.zones.some((zone) => eventLocationTierAt(zone, zone.rank) === null)) return null;
  const opartsChoices = deriveOpartsChoices(config.zones);
  const last = ranks[ranks.length - 1];
  return {
    config,
    ranks,
    lastRank: last.rank,
    lastRankStart: last.startRun,
    opartsChoices,
    rewardOrder: deriveRewardOrder(config, opartsChoices),
  };
}

// The rank a run count has reached: the rank of the next run.
export function eventLocationRankAt(model: EventLocationModel, runsDone: number): number {
  let rank = 1;
  for (const step of model.ranks) {
    if (runsDone >= step.startRun) rank = step.rank;
  }
  return rank;
}

// The choice a plan stands for: its own when the model has it, else the first. null when there is nothing to choose.
export function eventLocationChoiceOf(
  model: EventLocationModel,
  plan: Pick<EventLocationPlan, "opartsUid">,
): EventLocationOpartsChoice | null {
  return model.opartsChoices.find(({ uid }) => uid === plan.opartsUid) ?? model.opartsChoices[0] ?? null;
}

// The zone a run at `rank` uses: an open zone that pays the chosen oparts, else any open zone (the lowest). All zones of one
// tier pay the same rewards apart from the oparts, so which one of several matches does not matter.
export function eventLocationZoneFor(
  model: EventLocationModel,
  rank: number,
  choice: EventLocationOpartsChoice | null,
): EventLocationZone {
  const open = model.config.zones.filter((zone) => zone.rank <= rank).sort((a, b) => a.rank - b.rank);
  const preferred = choice ? open.filter((zone) => choice.zoneUids.includes(zone.uid)) : [];
  return preferred[preferred.length - 1] ?? open[0];
}

export type EventLocationTotal = { resource: EventLocationResource; quantity: number };

type Totals = Map<string, { resource: EventLocationResource; quantity: Decimal }>;

function addTo(totals: Totals, resource: EventLocationResource, quantity: Decimal) {
  const key = eventLocationResourceKey(resource);
  totals.set(key, { resource, quantity: (totals.get(key)?.quantity ?? new Decimal(0)).plus(quantity) });
}

// The runs of the range [from, to) that fall on a rank step.
function runsOnStep(step: EventLocationRankStep, from: number, to: number): number {
  const end = step.runs === null ? Number.POSITIVE_INFINITY : step.startRun + step.runs;
  return Math.max(0, Math.min(to, end) - Math.max(from, step.startRun));
}

// The rewards of the runs [from, to), each paid by the tier of the rank it starts at: quantity × probability, summed by
// resource. Counted by rank, so a plan of any size costs the same.
export function expectedEventLocationRewards(
  model: EventLocationModel,
  choice: EventLocationOpartsChoice | null,
  from: number,
  to: number,
): EventLocationTotal[] {
  const totals: Totals = new Map();
  for (const step of model.ranks) {
    const runs = runsOnStep(step, from, to);
    if (runs === 0) continue;
    const tier = eventLocationTierAt(eventLocationZoneFor(model, step.rank, choice), step.rank);
    if (!tier) continue;
    for (const reward of tier.rewards) {
      addTo(totals, resourceOf(reward), new Decimal(reward.quantity).times(reward.probability).times(runs));
    }
  }
  const order = model.rewardOrder.map(eventLocationResourceKey);
  return [...totals]
    .sort(([a], [b]) => {
      const left = order.indexOf(a);
      const right = order.indexOf(b);
      return (left < 0 ? order.length : left) - (right < 0 ? order.length : right);
    })
    .map(([, { resource, quantity }]) => ({ resource, quantity: quantity.toNumber() }))
    .filter(({ quantity }) => quantity > 0);
}

export type EventLocationColumn = {
  rank: number;
  // The runs the rank lasts; null on the last rank.
  runs: number | null;
  // The runs of the plan on the rank that are already done, and those still to do.
  done: number;
  planned: number;
  // Whether the plan reaches the rank.
  reached: boolean;
  // Whether the rank unlocks a 추억.
  collection: boolean;
};

export type EventLocationMissionReached = { rank: number; reward: EventLocationRewardItem; reached: boolean };

export type EventLocationEvaluation = {
  targetRuns: number;
  // The runs done within the target.
  doneRuns: number;
  remainingRuns: number;
  // The rank the plan reaches.
  rank: number;
  runCost: EventLocationRewardItem;
  // The event points the remaining runs cost, and all the runs of the plan.
  pointsRemaining: number;
  pointsTotal: number;
  columns: EventLocationColumn[];
  // The runs on the last rank beyond reaching it: the bar for that rank only draws a part of them.
  lastRankExtra: number;
  choice: EventLocationOpartsChoice | null;
  missions: {
    rankRewards: EventLocationMissionReached[];
    completion: { reward: EventLocationRewardItem; reached: boolean } | null;
    // What the reached missions pay, summed by resource.
    totals: EventLocationRewardItem[];
  } | null;
  // The expected rewards of all the runs of the plan, and of the remaining ones.
  rewards: EventLocationTotal[];
  remainingRewards: EventLocationTotal[];
};

function sumRewardItems(items: readonly EventLocationRewardItem[]): EventLocationRewardItem[] {
  const sums = new Map<string, EventLocationRewardItem>();
  for (const item of items) {
    const key = eventLocationResourceKey(item);
    const sum = sums.get(key);
    sums.set(key, sum ? { ...sum, quantity: sum.quantity + item.quantity } : item);
  }
  return [...sums.values()];
}

export function evaluateEventLocationPlan(model: EventLocationModel, plan: EventLocationPlan): EventLocationEvaluation {
  const targetRuns = Math.max(0, Math.floor(plan.targetRuns));
  const doneRuns = Math.min(targetRuns, Math.max(0, Math.floor(plan.doneRuns)));
  const choice = eventLocationChoiceOf(model, plan);
  const rank = eventLocationRankAt(model, targetRuns);
  const collection = new Set(model.config.collectionUnlockRanks);
  const columns = model.ranks.map((step) => ({
    rank: step.rank,
    runs: step.runs,
    done: runsOnStep(step, 0, doneRuns),
    planned: runsOnStep(step, doneRuns, targetRuns),
    reached: rank >= step.rank && targetRuns > 0,
    collection: collection.has(step.rank),
  }));
  const { missions } = model.config;
  const rankRewards = (missions?.rankRewards ?? []).map(({ rank: missionRank, reward }) => ({
    rank: missionRank,
    reward,
    reached: rank >= missionRank,
  }));
  const reachedCount = rankRewards.filter(({ reached }) => reached).length;
  const completion = missions?.completion
    ? { reward: missions.completion.reward, reached: reachedCount >= missions.completion.count }
    : null;
  return {
    targetRuns,
    doneRuns,
    remainingRuns: targetRuns - doneRuns,
    rank,
    runCost: model.config.runCost,
    pointsRemaining: (targetRuns - doneRuns) * model.config.runCost.quantity,
    pointsTotal: targetRuns * model.config.runCost.quantity,
    columns,
    lastRankExtra: Math.max(0, targetRuns - model.lastRankStart),
    choice,
    missions: missions
      ? {
          rankRewards,
          completion,
          totals: sumRewardItems([
            ...rankRewards.filter(({ reached }) => reached).map(({ reward }) => reward),
            ...(completion?.reached ? [completion.reward] : []),
          ]),
        }
      : null,
    rewards: expectedEventLocationRewards(model, choice, 0, targetRuns),
    remainingRewards: expectedEventLocationRewards(model, choice, doneRuns, targetRuns),
  };
}

// The cells the last rank's bar draws at most: the longest of the other bars, less one for the count above it.
export function eventLocationLastRankCells(model: EventLocationModel): number {
  const others = model.ranks.flatMap(({ runs }) => (runs === null ? [] : [runs]));
  return Math.max(1, (others.length > 0 ? Math.max(...others) : 1) - 1);
}

// What the shop calculator still has to plan: the runs not marked done, their event points, and the rewards they pay.
export function eventLocationRemaining(
  model: EventLocationModel,
  plan: EventLocationPlan,
): { runs: number; cost: EventLocationRewardItem; rewards: RewardItem[] } {
  const evaluation = evaluateEventLocationPlan(model, plan);
  return {
    runs: evaluation.remainingRuns,
    cost: { ...evaluation.runCost, quantity: evaluation.pointsRemaining },
    rewards: evaluation.remainingRewards.map(({ resource, quantity }) => ({ ...resource, quantity })),
  };
}

export type EventLocationShortcuts = {
  // The run counts that reach the highest ranks: the last five, never the first rank.
  ranks: { rank: number; runs: number }[];
  // The runs whose points reach the last reward for points collected; null when there is none.
  allRewardsRuns: number | null;
};

export function eventLocationShortcuts(model: EventLocationModel): EventLocationShortcuts {
  const ranks = model.ranks
    .filter(({ rank }) => rank >= 2 && rank > model.lastRank - 5)
    .map(({ rank, startRun }) => ({ rank, runs: startRun }));
  const lastRequired = model.config.totalRewards.reduce((max, { requiredAmount }) => Math.max(max, requiredAmount), 0);
  return {
    ranks,
    allRewardsRuns: lastRequired > 0 ? Math.ceil(lastRequired / model.config.runCost.quantity) : null,
  };
}

// The rewards for points that the screen shows first: every reward that is an item of the `coin` category (the eligma),
// the rewards of the highest rarity among them, and the largest amount of each currency. All of them are shown on demand.
export function mainEventLocationTotalRewards(
  rewards: readonly EventLocationTotalReward[],
): EventLocationTotalReward[] {
  const items = rewards.flatMap(({ items: list }) => list);
  const topRarity = items.reduce((max, item) => Math.max(max, item.rarity ?? 0), 0);
  const largestCurrency = new Map<string, number>();
  for (const item of items) {
    if (item.resourceType !== "currency") continue;
    largestCurrency.set(item.resourceUid, Math.max(largestCurrency.get(item.resourceUid) ?? 0, item.quantity));
  }
  const isMain = (item: EventLocationRewardItem) =>
    item.category === "coin" ||
    (topRarity > 0 && item.rarity === topRarity) ||
    (item.resourceType === "currency" && largestCurrency.get(item.resourceUid) === item.quantity);
  return rewards.filter(({ items: list }) => list.some(isMain));
}

// Plan edits, kept pure so the screen's controls and their rules are testable.

function wholeNumber(value: number): number {
  return Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
}

export function setTargetRuns(plan: EventLocationPlan, targetRuns: number): EventLocationPlan {
  return { ...plan, targetRuns: wholeNumber(targetRuns) };
}

export function setDoneRuns(plan: EventLocationPlan, doneRuns: number): EventLocationPlan {
  return { ...plan, doneRuns: wholeNumber(doneRuns) };
}

export function setOpartsUid(plan: EventLocationPlan, opartsUid: string): EventLocationPlan {
  return { ...plan, opartsUid };
}
