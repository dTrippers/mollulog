import type {
  CardGameConfig,
  CardGameData,
  CardGameMissions,
  CardGameResource,
  CardGameRewardItem,
} from "~/domain/event-shop/card-game";
import type { EventContentShopContentQuery } from "~/graphql/graphql";

type ServerEventContent = NonNullable<EventContentShopContentQuery["eventContent"]>;
export type ServerCardGame = NonNullable<ServerEventContent["minigameConfigs"][number]["cardGame"]>;
export type ServerMission = ServerEventContent["missions"][number];

type ServerResource = {
  type: CardGameResource["resourceType"];
  uid: string;
  name: string;
  rarity?: number;
  imageUrl?: string | null;
  category?: string;
};

// The mission condition types of the card game. Perk activation missions pay when a perk is bought, so the plan's
// totals leave them out; the perk list only summarizes them.
const RESULT_COUNT = "reset_ccg_result_count";
const COMPLETE_COUNT = "reset_ccg_complete_count";
const ACTIVATE_PERK_COUNT = "reset_ccg_activate_perk_count";

function resourceFields(resource: ServerResource): CardGameResource {
  const { type, uid, name, rarity, imageUrl, category } = resource;
  return {
    resourceType: type,
    resourceUid: uid,
    resourceName: name,
    ...(imageUrl !== undefined ? { imageUrl } : {}),
    ...(rarity !== undefined ? { rarity } : {}),
    ...(category !== undefined ? { category } : {}),
  };
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

// BAQL returns null for a card game it has no detail for yet (unavailable); a card game that misses a value the screen
// needs, or whose values contradict each other, is invalid.
export function transformCardGame(cardGame: ServerCardGame | null | undefined): CardGameData {
  if (!cardGame) return { status: "unavailable" };
  const invalid = { status: "invalid" } as const;
  const { entryCost, perkCostResource, perks, startingStrikers, startingDeck, floors, rewardTiers } = cardGame;
  if (
    !entryCost?.resource ||
    !(entryCost.quantity > 0) ||
    !Array.isArray(perks) ||
    !Array.isArray(startingStrikers) ||
    startingStrikers.length === 0 ||
    !Array.isArray(startingDeck) ||
    startingDeck.length === 0 ||
    !Array.isArray(floors) ||
    floors.length === 0 ||
    !Array.isArray(rewardTiers) ||
    rewardTiers.length === 0
  ) {
    return invalid;
  }
  if (floors.some(({ floor, nodesPerPath }) => !Number.isSafeInteger(floor) || !(nodesPerPath >= 1) || !Number.isSafeInteger(nodesPerPath))) {
    return invalid;
  }
  if (
    perks.some(
      (perk) =>
        !isNonEmptyString(perk.uid) ||
        !isNonEmptyString(perk.name) ||
        !isNonEmptyString(perk.description) ||
        !isNonNegativeNumber(perk.cost) ||
        !Number.isSafeInteger(perk.shopOrder),
    ) ||
    new Set(perks.map(({ uid }) => uid)).size !== perks.length
  ) {
    return invalid;
  }
  const perkUids = new Set(perks.map(({ uid }) => uid));
  if (perks.some(({ requiredPerkUids }) => requiredPerkUids.some((uid) => !perkUids.has(uid)))) return invalid;
  if (perks.length > 0 && !perkCostResource) return invalid;
  if (
    startingStrikers.some((striker) => !isNonEmptyString(striker.uid) || !isNonEmptyString(striker.name)) ||
    startingDeck.some((card) => !isNonEmptyString(card.uid) || !isNonEmptyString(card.name) || !(card.copies >= 1))
  ) {
    return invalid;
  }

  const tiers: CardGameConfig["rewardTiers"] = [];
  let previousPoint = 0;
  for (const tier of rewardTiers) {
    // The source lists tiers in increasing `minPoint`; the stage table and the cumulative sums read them that way.
    if (!Number.isSafeInteger(tier.minPoint) || tier.minPoint <= previousPoint || !Array.isArray(tier.rewards)) return invalid;
    previousPoint = tier.minPoint;
    const rewards: CardGameRewardItem[] = [];
    for (const reward of tier.rewards) {
      if (!reward.resource || !isNonNegativeNumber(reward.quantity)) return invalid;
      rewards.push({ ...resourceFields(reward.resource), quantity: reward.quantity });
    }
    tiers.push({ minPoint: tier.minPoint, rewards });
  }

  return {
    status: "available",
    config: {
      entryCost: { ...resourceFields(entryCost.resource), quantity: entryCost.quantity },
      perkCostResource: perkCostResource ? resourceFields(perkCostResource) : null,
      perks: perks.map(({ uid, name, description, cost, requiredPerkUids, shopOrder }) => ({
        uid,
        name: name as string,
        description: description as string,
        cost,
        requiredPerkUids: [...requiredPerkUids],
        shopOrder,
      })),
      startingStrikers: startingStrikers.map(({ uid, name, maxHealth, exCost }) => ({
        uid,
        name: name as string,
        maxHealth,
        exCost,
      })),
      startingDeck: startingDeck.map(({ uid, name, cost, copies }) => ({ uid, name: name as string, cost, copies })),
      floors: floors.map(({ floor, mapCount, nodesPerPath }) => ({ floor, mapCount, nodesPerPath })),
      rewardTiers: tiers,
      missions: null,
    },
  };
}

const CARD_GAME_MISSION_TYPES: readonly string[] = [RESULT_COUNT, COMPLETE_COUNT, ACTIVATE_PERK_COUNT];

// Whether the event run has missions of the card game, which BAQL enters before the card game's own configuration.
export function hasCardGameMissions(missions: readonly { condition: { type: string } }[] | null | undefined): boolean {
  return (missions ?? []).some(({ condition }) => CARD_GAME_MISSION_TYPES.includes(condition.type));
}

// The card game's missions of the event run. null when BAQL returns none of them: the screen then says the mission
// information is missing instead of leaving the missions out of the totals unannounced.
export function transformCardGameMissions(missions: readonly ServerMission[] | null | undefined): CardGameMissions | null {
  const rows = (missions ?? [])
    .filter(({ condition }) => CARD_GAME_MISSION_TYPES.includes(condition.type))
    .sort((a, b) => a.displayOrder - b.displayOrder);
  if (rows.length === 0) return null;
  const toReward = ({ reward }: ServerMission): CardGameRewardItem | null =>
    reward.resource ? { ...resourceFields(reward.resource), quantity: reward.amount } : null;
  const withCount = (type: string) =>
    rows.flatMap((row) => {
      const reward = row.condition.type === type ? toReward(row) : null;
      return reward && row.condition.count != null ? [{ count: row.condition.count, reward }] : [];
    });
  return {
    runCounts: withCount(RESULT_COUNT).sort((a, b) => a.count - b.count),
    // Only the first full clear is planned; a mission for a later one is not part of the totals.
    firstFullClear: withCount(COMPLETE_COUNT)
      .filter(({ count }) => count === 1)
      .map(({ reward }) => reward),
    perkActivation: withCount(ACTIVATE_PERK_COUNT).sort((a, b) => a.count - b.count),
  };
}
