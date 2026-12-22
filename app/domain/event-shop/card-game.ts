import type { RewardItem } from "~/domain/event-shop";

// The card game minigame (`card_game`): a run clears up to 21 stages (3 floors x 7). Settling a run pays every reward
// tier up to the stages cleared, and once a run clears all of them, further settlements are sweeps that pay the
// maximum. Everything here is pure; the view model is what a loader hands the screen.

// A resource the card game pays or costs. `category` is BAQL's item category, which the screen reads to tell growth
// materials from currencies; it is absent for a resource that is not an item.
export type CardGameResource = Omit<RewardItem, "quantity"> & { category?: string | null };
export type CardGameRewardItem = RewardItem & { category?: string | null };

export type CardGamePerk = {
  uid: string;
  name: string;
  description: string;
  cost: number;
  requiredPerkUids: string[];
  shopOrder: number;
};

export type CardGameStriker = { uid: string; name: string; maxHealth: number; exCost: number };

export type CardGameDeckCard = { uid: string; name: string; cost: number; copies: number };

export type CardGameFloor = { floor: number; mapCount: number; nodesPerPath: number };

// One source reward tier: the rows paid at exactly `minPoint` (a run receives every tier up to its progress).
export type CardGameRewardTier = { minPoint: number; rewards: CardGameRewardItem[] };

// Mission rewards that settling and sweeping unlock. Perk activation missions are not part of the calculation.
export type CardGameMissions = {
  // "settle and sweep N times": the reward paid when the N-th settlement or sweep is done
  runCounts: { count: number; reward: CardGameRewardItem }[];
  // paid once, the first time the last stage is cleared
  firstFullClear: CardGameRewardItem[];
  // "activate N perks": paid when a perk is bought, so no total counts them; the perk list only summarizes them
  perkActivation: { count: number; reward: CardGameRewardItem }[];
};

// The BAQL `EventMinigameConfigType.cardGame` fields the screen reads, plus the missions BAQL does not carry yet.
export type CardGameConfig = {
  entryCost: CardGameRewardItem;
  perkCostResource: CardGameResource | null;
  perks: CardGamePerk[];
  startingStrikers: CardGameStriker[];
  startingDeck: CardGameDeckCard[];
  floors: CardGameFloor[];
  rewardTiers: CardGameRewardTier[];
  // null while the data has no mission information
  missions: CardGameMissions | null;
};

// How the reward lists are arranged. A reward missing from a list follows after the listed ones.
export type CardGameDisplay = {
  // order of the rewards in the calculation result
  rewardOrder: CardGameResource[];
  // order of the stage reward table's columns
  stageColumnOrder: CardGameResource[];
  // materials shown in small groups under the result's rewards, one group per kind
  growthGroups: CardGameResource[][];
  // the growth material of the starting student that the game text names; null when no reward is one
  studentGrowth: CardGameResource | null;
};

// The event shop's calculation, which the shop currency comparison reads. null while it is not ready.
export type CardGameShop = {
  currency: CardGameResource;
  required: number;
  held: number;
};

export type CardGameView = {
  config: CardGameConfig;
  display: CardGameDisplay;
  shop: CardGameShop | null;
};

// What the event shop's content carries for the minigame. `unavailable` is a card game BAQL has no detail for yet (a
// neutral notice), `invalid` one that misses a value the screen needs (a danger notice).
export type CardGameData =
  | { status: "available"; config: CardGameConfig }
  | { status: "unavailable" }
  | { status: "invalid" };

export type CardGameGame = { progress: number; done: boolean };

export type CardGamePlan = {
  games: CardGameGame[];
  // sweeps after the first full clear, and how many of them are already done
  sweeps: number;
  // Not capped by `sweeps` as it is stored: typing the sweep count passes through smaller numbers, and the done count
  // must survive them. Readers cap it (`sweepsDoneOf`).
  sweepsDone: number;
  // When the Sensei last changed the plan, in client milliseconds. The account keeps the plan with the newest stamp, so
  // a request that arrives late cannot overwrite a newer one. A plan saved without a stamp is the oldest.
  editedAt?: number;
};

export type CardGameTotal = { resource: CardGameResource; quantity: number };

export type CardGameMilestones = {
  // run counts at which a settle-and-sweep mission pays
  missionRunCounts: { count: number; reward: RewardItem }[];
  // the run (1-based) that first clears every stage, when a mission pays for it
  firstFullClearAt: number | null;
  allPerksAt: number | null;
  shopFilledAt: number | null;
};

export type CardGameEvaluation = {
  runs: number;
  full: boolean;
  entry: CardGameTotal;
  rewards: CardGameTotal[];
  growth: CardGameTotal[][];
  // The shop currency still missing. null while the shop calculation is not ready.
  shopShort: number | null;
  // What the shop calculator's chosen products need of the shop currency. 0 means no goal is set for it. null while the
  // shop calculation is not ready.
  shopRequired: number | null;
  milestones: CardGameMilestones;
};

export function cardGameResourceKey(resource: Pick<CardGameResource, "resourceType" | "resourceUid">): string {
  return `${resource.resourceType}:${resource.resourceUid}`;
}

export function cardGameTotalProgress(floors: readonly CardGameFloor[]): number {
  return floors.reduce((sum, { nodesPerPath }) => sum + nodesPerPath, 0);
}

// How the rewards are arranged is not in the data, so it is read from what the rewards are: the resource the event shop
// is paid in (the shop currency), the starting student's growth item (category `secret_stone`), the perk currency, and
// growth materials (category `material`), which come in series of rising rarity (uid order, a new series where the
// rarity stops rising). The remaining rewards follow the source order in the stage table and the larger total first in
// the result.
export function deriveCardGameDisplay(
  config: CardGameConfig,
  shopPaymentUids: readonly string[],
): { display: CardGameDisplay; shopCurrency: CardGameResource | null } {
  const total = cardGameTotalProgress(config.floors);
  const sums = cumulativeStageRewards(config)[total] ?? new Map<string, CardGameTotal>();
  const tiers = [...config.rewardTiers].sort((a, b) => a.minPoint - b.minPoint);
  const sourceOrder = new Map<string, CardGameResource>();
  for (const tier of tiers) {
    for (const { quantity: _quantity, ...resource } of tier.rewards) {
      const key = cardGameResourceKey(resource);
      if (!sourceOrder.has(key)) sourceOrder.set(key, resource);
    }
  }
  const resources = [...sourceOrder.values()];

  const shopCurrency = resources.find(({ resourceUid }) => shopPaymentUids.includes(resourceUid)) ?? null;
  const growthStudents = resources.filter(({ category }) => category === "secret_stone");
  const studentGrowth = growthStudents.length === 1 ? growthStudents[0] : null;

  const materials = resources
    .filter(({ category }) => category === "material")
    .sort((a, b) => Number(a.resourceUid) - Number(b.resourceUid));
  const growthGroups: CardGameResource[][] = [];
  for (const material of materials) {
    const group = growthGroups[growthGroups.length - 1];
    const previous = group?.[group.length - 1];
    const risesFromPrevious = previous?.rarity == null || material.rarity == null || material.rarity > previous.rarity;
    if (group && risesFromPrevious) group.push(material);
    else growthGroups.push([material]);
  }
  const growthKeys = new Set(growthGroups.flat().map(cardGameResourceKey));

  const perkCurrency = config.perkCostResource;
  const head = [shopCurrency, studentGrowth].flatMap((resource) => (resource ? [resource] : []));
  const headKeys = new Set(head.map(cardGameResourceKey));
  const rest = resources.filter((resource) => {
    const key = cardGameResourceKey(resource);
    return !headKeys.has(key) && !growthKeys.has(key);
  });
  const perkInRest = perkCurrency
    ? rest.find((resource) => cardGameResourceKey(resource) === cardGameResourceKey(perkCurrency))
    : undefined;
  // The currency the settle-and-sweep missions pay follows the head, as the approved prototype lists it, whether or not
  // the stage tiers pay it too.
  const missionCurrencies: CardGameResource[] = [];
  for (const { reward } of config.missions?.runCounts ?? []) {
    const { quantity: _quantity, ...resource } = reward;
    const key = cardGameResourceKey(resource);
    const taken =
      headKeys.has(key) || growthKeys.has(key) || key === (perkCurrency ? cardGameResourceKey(perkCurrency) : null);
    if (!taken && !missionCurrencies.some((listed) => cardGameResourceKey(listed) === key))
      missionCurrencies.push(resource);
  }
  const missionKeys = new Set(missionCurrencies.map(cardGameResourceKey));
  const others = rest.filter((resource) => resource !== perkInRest && !missionKeys.has(cardGameResourceKey(resource)));
  const quantityOf = (resource: CardGameResource) => sums.get(cardGameResourceKey(resource))?.quantity ?? 0;
  const byTotal = [...others].sort((a, b) => quantityOf(b) - quantityOf(a));
  return {
    shopCurrency,
    display: {
      rewardOrder: [...head, ...missionCurrencies, ...(perkInRest ? [perkInRest] : []), ...byTotal],
      stageColumnOrder: [...head, ...rest],
      growthGroups,
      studentGrowth,
    },
  };
}

// The screen's view model: the card game data, how its rewards are arranged, and the shop currency numbers the shop
// calculator holds. `shopCurrency` is null when no reward is paid in the shop's currency.
export function buildCardGameView(
  config: CardGameConfig,
  shopPaymentUids: readonly string[],
  shopNumbers: { required: number; held: number } | null,
): CardGameView {
  const { display, shopCurrency } = deriveCardGameDisplay(config, shopPaymentUids);
  return {
    config,
    display,
    shop: shopCurrency && shopNumbers ? { currency: shopCurrency, ...shopNumbers } : null,
  };
}

export type CardGameStage = { floor: number; stage: number };

// The floor and the stage within it that progress `progress` (1-based) has cleared up to; null for no clear.
export function cardGameStageOf(floors: readonly CardGameFloor[], progress: number): CardGameStage | null {
  if (progress <= 0) return null;
  let rest = progress;
  for (const { floor, nodesPerPath } of floors) {
    if (rest <= nodesPerPath) return { floor, stage: rest };
    rest -= nodesPerPath;
  }
  const last = floors[floors.length - 1];
  return last ? { floor: last.floor, stage: last.nodesPerPath } : null;
}

export function clampCardGameProgress(floors: readonly CardGameFloor[], progress: number): number {
  const total = cardGameTotalProgress(floors);
  return Math.max(0, Math.min(total, Number.isFinite(progress) ? Math.floor(progress) : 0));
}

// Progress of the game at which the run first clears every stage, or -1.
export function firstFullClearIndex(games: readonly CardGameGame[], total: number): number {
  return games.findIndex((game) => game.progress >= total);
}

// Games after the first full clear are settled with the sweep-unlocked maximum, whatever progress they hold.
export function isAfterFullClear(games: readonly CardGameGame[], total: number, index: number): boolean {
  const first = firstFullClearIndex(games, total);
  return first >= 0 && index > first;
}

// The rewards of settling at each progress 0..total: every tier at or below it, summed by resource.
export function cumulativeStageRewards(config: CardGameConfig): Map<string, CardGameTotal>[] {
  const total = cardGameTotalProgress(config.floors);
  const tiers = [...config.rewardTiers].sort((a, b) => a.minPoint - b.minPoint);
  const result: Map<string, CardGameTotal>[] = [];
  for (let progress = 0; progress <= total; progress++) {
    const sum = new Map<string, CardGameTotal>();
    for (const tier of tiers) {
      if (tier.minPoint > progress) break;
      for (const { quantity, ...resource } of tier.rewards) {
        const key = cardGameResourceKey(resource);
        sum.set(key, { resource, quantity: (sum.get(key)?.quantity ?? 0) + quantity });
      }
    }
    result.push(sum);
  }
  return result;
}

function orderTotals(totals: Map<string, CardGameTotal>, order: readonly CardGameResource[]): CardGameTotal[] {
  const listed = new Set(order.map(cardGameResourceKey));
  const ordered = order.flatMap((resource) => {
    const total = totals.get(cardGameResourceKey(resource));
    return total && total.quantity > 0 ? [total] : [];
  });
  const rest = [...totals.entries()].filter(([key, { quantity }]) => !listed.has(key) && quantity > 0);
  return [...ordered, ...rest.map(([, total]) => total)];
}

// The perk currency the perks cost; the total is what unlocks every perk.
export function cardGamePerkTotalCost(perks: readonly CardGamePerk[]): number {
  return perks.reduce((sum, { cost }) => sum + cost, 0);
}

// The stages the plan settles, one entry per settlement: the games, then the sweeps after the first full clear.
export type CardGameRun = { progress: number; done: boolean; sweep: boolean };

export function cardGameRuns(config: CardGameConfig, plan: CardGamePlan): CardGameRun[] {
  const total = cardGameTotalProgress(config.floors);
  const first = firstFullClearIndex(plan.games, total);
  const runs: CardGameRun[] = plan.games.map(({ progress, done }, index) => ({
    progress: first >= 0 && index > first ? total : clampCardGameProgress(config.floors, progress),
    done,
    sweep: false,
  }));
  if (first >= 0) {
    const sweeps = Math.max(0, Math.floor(plan.sweeps));
    const sweepsDone = Math.min(sweeps, Math.max(0, Math.floor(plan.sweepsDone)));
    for (let index = 0; index < sweeps; index++) runs.push({ progress: total, done: index < sweepsDone, sweep: true });
  }
  return runs;
}

// What the shop calculator still has to plan: the runs not marked settled, their entry cost, and the rewards they pay.
// Mission rewards are left out because they are not part of the shop's currencies.
export function cardGameRemaining(
  config: CardGameConfig,
  plan: CardGamePlan,
): { runs: number; entry: CardGameTotal; rewards: RewardItem[] } {
  const perProgress = cumulativeStageRewards(config);
  const remaining = cardGameRuns(config, plan).filter(({ done }) => !done);
  const totals = new Map<string, CardGameTotal>();
  for (const { progress } of remaining) {
    for (const [key, { resource, quantity }] of perProgress[progress] ?? new Map<string, CardGameTotal>()) {
      totals.set(key, { resource, quantity: (totals.get(key)?.quantity ?? 0) + quantity });
    }
  }
  const { quantity, ...entryResource } = config.entryCost;
  return {
    runs: remaining.length,
    entry: { resource: entryResource, quantity: quantity * remaining.length },
    rewards: [...totals.values()]
      .filter(({ quantity: amount }) => amount > 0)
      .map(({ resource, quantity: amount }) => ({ ...resource, quantity: amount })),
  };
}

// The settlement and sweep counts the shop calculator's minigame cell summarises.
export function cardGameRunCounts(config: CardGameConfig, plan: CardGamePlan) {
  const runs = cardGameRuns(config, plan);
  const settlements = runs.filter(({ sweep }) => !sweep);
  const sweeps = runs.filter(({ sweep }) => sweep);
  return {
    settlements: settlements.length,
    sweeps: sweeps.length,
    settlementsDone: settlements.filter(({ done }) => done).length,
    sweepsDone: sweeps.filter(({ done }) => done).length,
  };
}

export function evaluateCardGamePlan(view: CardGameView, plan: CardGamePlan): CardGameEvaluation {
  const { config, display, shop } = view;
  const total = cardGameTotalProgress(config.floors);
  const perProgress = cumulativeStageRewards(config);
  const runs = cardGameRuns(config, plan);
  const full = firstFullClearIndex(plan.games, total) >= 0;
  const firstFull = runs.findIndex(({ progress }) => progress >= total);
  const perkKey = config.perkCostResource ? cardGameResourceKey(config.perkCostResource) : null;
  const shopKey = shop ? cardGameResourceKey(shop.currency) : null;
  const perkTotal = cardGamePerkTotalCost(config.perks);

  const totals = new Map<string, CardGameTotal>();
  const add = (resource: CardGameResource, quantity: number) => {
    const key = cardGameResourceKey(resource);
    totals.set(key, { resource, quantity: (totals.get(key)?.quantity ?? 0) + quantity });
  };
  let perks = 0;
  let shopSoFar = shop?.held ?? 0;
  let remainingShop = 0;
  let allPerksAt: number | null = null;
  let shopFilledAt: number | null = null;
  runs.forEach(({ progress, done }, index) => {
    const rewards = perProgress[progress] ?? new Map<string, CardGameTotal>();
    for (const { resource, quantity } of rewards.values()) add(resource, quantity);
    perks += perkKey ? (rewards.get(perkKey)?.quantity ?? 0) : 0;
    if (allPerksAt == null && perkKey && perkTotal > 0 && perks >= perkTotal) allPerksAt = index + 1;
    // A settled game's rewards are already in the owned quantity, so only the others add to the shop currency.
    const shopReward = shopKey ? (rewards.get(shopKey)?.quantity ?? 0) : 0;
    if (!done) {
      shopSoFar += shopReward;
      remainingShop += shopReward;
    }
    if (shopFilledAt == null && shop && shop.held < shop.required && shopSoFar >= shop.required) {
      shopFilledAt = index + 1;
    }
  });

  const missions = config.missions;
  const missionRunCounts = missions ? missions.runCounts.filter(({ count }) => count <= runs.length) : [];
  for (const { reward } of missionRunCounts) add(reward, reward.quantity);
  let firstFullClearAt: number | null = null;
  if (missions && firstFull >= 0 && missions.firstFullClear.length > 0) {
    firstFullClearAt = firstFull + 1;
    for (const reward of missions.firstFullClear) add(reward, reward.quantity);
  }

  const growthKeys = new Set(display.growthGroups.flat().map(cardGameResourceKey));
  const rewardTotals = new Map([...totals].filter(([key]) => !growthKeys.has(key)));
  const growth = display.growthGroups
    .map((group) =>
      group.flatMap((resource) => {
        const entry = totals.get(cardGameResourceKey(resource));
        return entry && entry.quantity > 0 ? [entry] : [];
      }),
    )
    .filter((group) => group.length > 0);

  const { quantity, ...entryResource } = config.entryCost;
  return {
    runs: runs.length,
    full,
    entry: { resource: entryResource, quantity: quantity * runs.length },
    rewards: orderTotals(rewardTotals, display.rewardOrder),
    growth,
    shopShort: shop ? Math.max(0, shop.required - shop.held - remainingShop) : null,
    shopRequired: shop ? shop.required : null,
    milestones: { missionRunCounts, firstFullClearAt, allPerksAt, shopFilledAt },
  };
}

// The stage reward table, split by how a reward grows: a reward that only changes when a floor starts (its first
// stage's tier pays it) is a floor bundle; the others grow stage by stage and keep a column.
export type CardGameStageRewardTable = {
  // columns that grow stage by stage, in table order
  columns: CardGameResource[];
  // cumulative values at each progress 1..total, in `columns` order
  rows: { progress: number; floor: number; stage: number; values: number[] }[];
  // what each floor's first clear adds, for the rewards that stay constant inside the floor
  bundles: { floor: number; rewards: CardGameTotal[] }[];
};

export function buildStageRewardTable(config: CardGameConfig, display: CardGameDisplay): CardGameStageRewardTable {
  const perProgress = cumulativeStageRewards(config);
  const quantityAt = (progress: number, key: string) => perProgress[progress]?.get(key)?.quantity ?? 0;
  const resources = new Map<string, CardGameResource>();
  for (const sum of perProgress) for (const [key, { resource }] of sum) resources.set(key, resource);
  const listed = display.stageColumnOrder.map(cardGameResourceKey).filter((key) => resources.has(key));
  const keys = [...listed, ...[...resources.keys()].filter((key) => !listed.includes(key))];
  const growthKeys = display.growthGroups.flat().map(cardGameResourceKey);
  const ordered = [
    ...keys.filter((key) => !growthKeys.includes(key)),
    ...growthKeys.filter((key) => resources.has(key)),
  ];

  const firstProgressOfFloor: number[] = [];
  let start = 1;
  for (const { nodesPerPath } of config.floors) {
    firstProgressOfFloor.push(start);
    start += nodesPerPath;
  }
  const constantInFloor = (key: string) =>
    config.floors.every(({ nodesPerPath }, index) => {
      const first = firstProgressOfFloor[index];
      for (let stage = 1; stage < nodesPerPath; stage++) {
        if (quantityAt(first + stage, key) !== quantityAt(first, key)) return false;
      }
      return true;
    });
  const bundleKeys = ordered.filter(constantInFloor);
  const columnKeys = ordered.filter((key) => !bundleKeys.includes(key));

  const rows = config.floors.flatMap(({ floor, nodesPerPath }, index) =>
    Array.from({ length: nodesPerPath }, (_, stageIndex) => {
      const progress = firstProgressOfFloor[index] + stageIndex;
      return { progress, floor, stage: stageIndex + 1, values: columnKeys.map((key) => quantityAt(progress, key)) };
    }),
  );
  const bundles = config.floors.map(({ floor }, index) => {
    const first = firstProgressOfFloor[index];
    const rewards = bundleKeys.flatMap((key) => {
      const quantity = quantityAt(first, key) - (first > 1 ? quantityAt(first - 1, key) : 0);
      const resource = resources.get(key);
      return resource && quantity > 0 ? [{ resource, quantity }] : [];
    });
    return { floor, rewards };
  });
  return {
    columns: columnKeys.flatMap((key) => resources.get(key) ?? []),
    rows,
    bundles,
  };
}

// The perk tree: perks in levels by their prerequisites. A level with one perk is a gate the whole tree passes through.
export type CardGamePerkNode = {
  perk: CardGamePerk;
  level: number;
  // the column the node sits in, 0..columns-1; a level with fewer nodes spreads them over the columns
  lane: number;
  gate: boolean;
  // perk currency needed to unlock this perk and every perk before it in the shop order
  cumulativeCost: number;
  requires: CardGamePerk[];
};

export type CardGamePerkTree = { columns: number; levels: CardGamePerkNode[][] };

export function buildPerkTree(perks: readonly CardGamePerk[]): CardGamePerkTree {
  const sorted = [...perks].sort((a, b) => a.shopOrder - b.shopOrder);
  const byUid = new Map(sorted.map((perk) => [perk.uid, perk]));
  const depth = new Map<string, number>();
  const depthOf = (perk: CardGamePerk, seen: Set<string> = new Set()): number => {
    const known = depth.get(perk.uid);
    if (known !== undefined) return known;
    if (seen.has(perk.uid)) return 0;
    seen.add(perk.uid);
    const parents = perk.requiredPerkUids.flatMap((uid) => byUid.get(uid) ?? []);
    const value = parents.length ? 1 + Math.max(...parents.map((parent) => depthOf(parent, seen))) : 0;
    depth.set(perk.uid, value);
    return value;
  };
  const levelOf = sorted.map((perk) => depthOf(perk));
  const depthCount = levelOf.length ? Math.max(...levelOf) + 1 : 0;
  const grouped: CardGamePerk[][] = Array.from({ length: depthCount }, () => []);
  sorted.forEach((perk, index) => {
    grouped[levelOf[index]].push(perk);
  });
  const columns = Math.max(1, ...grouped.map((level) => level.length));
  let cumulative = 0;
  const cumulativeByUid = new Map<string, number>();
  for (const perk of sorted) {
    cumulative += perk.cost;
    cumulativeByUid.set(perk.uid, cumulative);
  }
  const levels = grouped.map((level, levelIndex) =>
    level.map((perk, index): CardGamePerkNode => {
      const lane =
        level.length === columns
          ? index
          : level.length === 1
            ? (columns - 1) / 2
            : (index * (columns - 1)) / (level.length - 1);
      return {
        perk,
        level: levelIndex,
        lane,
        gate: level.length === 1,
        cumulativeCost: cumulativeByUid.get(perk.uid) ?? 0,
        requires: perk.requiredPerkUids.flatMap((uid) => byUid.get(uid) ?? []),
      };
    }),
  );
  return { columns, levels };
}

// Where goal markers sit on the axis. The markers are stacked into lanes when they would overlap, from the track up.
// A box may cover only the leaders of markers in lower lanes, because those leaders stop below it.
export type AxisMarkerBox = { id: string; x: number; width: number; height: number };
export type AxisMarkerPlacement = { id: string; left: number; lane: number };

const AXIS_GAP = 6;
const AXIS_LEADER_PAD = 3;

export function placeAxisMarkers(boxes: readonly AxisMarkerBox[], axisWidth: number): AxisMarkerPlacement[] {
  const placed: (AxisMarkerPlacement & { box: AxisMarkerBox; right: number })[] = [];
  let rest = [...boxes];
  for (let lane = 0; rest.length && lane <= boxes.length; lane++) {
    const inLane: typeof placed = [];
    let added = true;
    while (added) {
      added = false;
      for (const box of [...rest]) {
        const { width, x } = box;
        const lo = Math.max(0, x - width + 2);
        const hi = Math.min(axisWidth - width, x - 2);
        if (lo > hi) continue;
        const leaders = rest.filter((other) => other !== box).map((other) => other.x);
        const candidates = [
          x - width / 2,
          lo,
          hi,
          ...leaders.flatMap((leader) => [leader + AXIS_LEADER_PAD + 1, leader - AXIS_LEADER_PAD - 1 - width]),
          ...inLane.flatMap((other) => [other.right + AXIS_GAP, other.left - AXIS_GAP - width]),
        ]
          .map((left) => Math.min(Math.max(left, lo), hi))
          .filter((left, index, all) => all.indexOf(left) === index)
          .sort((a, b) => Math.abs(a + width / 2 - x) - Math.abs(b + width / 2 - x));
        const left = candidates.find(
          (candidate) =>
            leaders.every(
              (leader) => leader < candidate - AXIS_LEADER_PAD || leader > candidate + width + AXIS_LEADER_PAD,
            ) &&
            inLane.every((other) => candidate + width + AXIS_GAP <= other.left || other.right + AXIS_GAP <= candidate),
        );
        if (left == null) continue;
        inLane.push({ id: box.id, left, lane, box, right: left + width });
        rest = rest.filter((other) => other !== box);
        added = true;
      }
    }
    placed.push(...inLane);
    if (!inLane.length && rest.length) {
      // A marker that fits nowhere keeps its own lane, so the layout stays finite.
      const box = rest.shift();
      if (box) {
        const left = Math.min(Math.max(box.x - box.width / 2, 0), Math.max(0, axisWidth - box.width));
        placed.push({ id: box.id, left, lane, box, right: left + box.width });
      }
    }
  }
  return placed.map(({ id, left, lane }) => ({ id, left, lane }));
}

// The run numbers under the axis: each is centered under its run, kept inside the axis, and dropped to the next row when
// it would touch a number already placed there. Items are sorted by run.
export type AxisNumberBox = { id: string; x: number; width: number };
export type AxisNumberPlacement = { id: string; left: number; row: number };

export function placeAxisNumbers(boxes: readonly AxisNumberBox[], axisWidth: number, gap = 4): AxisNumberPlacement[] {
  const rowEnds: number[] = [];
  return [...boxes]
    .sort((a, b) => a.x - b.x)
    .map(({ id, x, width }) => {
      const left = Math.min(Math.max(x - width / 2, 0), Math.max(0, axisWidth - width));
      let row = rowEnds.findIndex((end) => end + gap <= left);
      if (row < 0) {
        row = rowEnds.length;
        rowEnds.push(Number.NEGATIVE_INFINITY);
      }
      rowEnds[row] = left + width;
      return { id, left, row };
    });
}
