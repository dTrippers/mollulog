import {
  deriveEventLocationModel,
  type EventLocationChanceReward,
  type EventLocationConfig,
  type EventLocationData,
  type EventLocationMissions,
  type EventLocationRewardItem,
  type EventLocationTier,
  type EventLocationTotalReward,
  type EventLocationZone,
} from "~/domain/event-shop/event-location";
import type { EventContentShopContentQuery, ResourceTypeEnum } from "~/graphql/graphql";

type ServerEventContent = NonNullable<EventContentShopContentQuery["eventContent"]>;
export type ServerEventLocation = NonNullable<ServerEventContent["minigameConfigs"][number]["eventLocation"]>;
export type ServerEventLocationMission = ServerEventContent["missions"][number];
export type ServerStageTotalReward = ServerEventContent["stageTotalRewards"][number];

type ServerResource = {
  type: ResourceTypeEnum;
  uid: string;
  name: string;
  rarity?: number;
  imageUrl?: string | null;
  category?: string;
};

// The mission condition types of the event location: a rank reached at the location, and completing other missions.
const RANK_MISSION = "reset_academy_location_at_specific_rank";
const COMPLETE_MISSION = "reset_complete_mission";

function rewardFields(resource: ServerResource, quantity: number): EventLocationRewardItem {
  const { type, uid, name, rarity, imageUrl, category } = resource;
  return {
    resourceType: type,
    resourceUid: uid,
    resourceName: name,
    quantity,
    ...(imageUrl !== undefined ? { imageUrl } : {}),
    ...(rarity !== undefined ? { rarity } : {}),
    ...(category !== undefined ? { category } : {}),
  };
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

// A chance as BAQL writes it, a decimal string from 0.0 to 1.0; null for anything else.
function parseProbability(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d+(\.\d+)?$/.test(value)) return null;
  const probability = Number(value);
  return probability >= 0 && probability <= 1 ? probability : null;
}

// BAQL returns null for an event location it has no detail for yet (unavailable); one that misses a value the screen
// needs, or whose values contradict each other, is invalid. The missions and the rewards for points come with the event
// run, not with the minigame config, so they are handed in.
export function transformEventLocation(
  eventLocation: ServerEventLocation | null | undefined,
  missions: readonly ServerEventLocationMission[] | null | undefined,
  stageTotalRewards: readonly ServerStageTotalReward[] | null | undefined,
): EventLocationData {
  if (!eventLocation) return { status: "unavailable" };
  const invalid = { status: "invalid" } as const;
  const { runCost, runsPerVisitorChange, collectionUnlockRanks, zones } = eventLocation;
  if (!runCost.resource || !isNonNegativeInteger(runCost.quantity) || runCost.quantity === 0) return invalid;
  if (!isNonNegativeInteger(runsPerVisitorChange) || runsPerVisitorChange === 0) return invalid;
  if (!collectionUnlockRanks.every(isNonNegativeInteger) || zones.length === 0) return invalid;

  const transformedZones: EventLocationZone[] = [];
  for (const zone of zones) {
    if (
      !zone.uid ||
      !isNonNegativeInteger(zone.rank) ||
      zone.rank === 0 ||
      !(zone.rankUpPoints === null || isNonNegativeInteger(zone.rankUpPoints)) ||
      zone.rewardTiers.length === 0
    ) {
      return invalid;
    }
    const rewardTiers: EventLocationTier[] = [];
    for (const tier of zone.rewardTiers) {
      const elephProbability = parseProbability(tier.elephProbability);
      if (
        !isNonNegativeInteger(tier.minRank) ||
        !isNonNegativeInteger(tier.relationshipExp) ||
        !isNonNegativeInteger(tier.elephQuantity) ||
        elephProbability === null
      ) {
        return invalid;
      }
      const rewards: EventLocationChanceReward[] = [];
      for (const reward of tier.rewards) {
        const probability = parseProbability(reward.probability);
        if (!reward.resource || !isNonNegativeInteger(reward.quantity) || probability === null) return invalid;
        rewards.push({ ...rewardFields(reward.resource, reward.quantity), probability });
      }
      rewardTiers.push({
        minRank: tier.minRank,
        relationshipExp: tier.relationshipExp,
        elephQuantity: tier.elephQuantity,
        elephProbability,
        rewards,
      });
    }
    transformedZones.push({ uid: zone.uid, rank: zone.rank, rankUpPoints: zone.rankUpPoints, rewardTiers });
  }

  const totalRewards = transformEventLocationTotalRewards(stageTotalRewards);
  if (!totalRewards) return invalid;
  const config: EventLocationConfig = {
    runCost: rewardFields(runCost.resource, runCost.quantity),
    runsPerVisitorChange,
    collectionUnlockRanks: [...collectionUnlockRanks].sort((a, b) => a - b),
    zones: transformedZones,
    missions: transformEventLocationMissions(missions),
    totalRewards,
  };
  // The rank ladder the zones describe must be usable: ranks 1..N, whole runs per rank, a tier for every open zone.
  return deriveEventLocationModel(config) ? { status: "available", config } : invalid;
}

// The rewards for points collected, in increasing points. null when a reward misses its resource: the list is then
// not trusted, and the config is invalid instead of showing a table with holes.
export function transformEventLocationTotalRewards(
  stageTotalRewards: readonly ServerStageTotalReward[] | null | undefined,
): EventLocationTotalReward[] | null {
  const rewards: EventLocationTotalReward[] = [];
  for (const { requiredAmount, items } of stageTotalRewards ?? []) {
    if (!isNonNegativeInteger(requiredAmount) || requiredAmount === 0) return null;
    const transformed: EventLocationRewardItem[] = [];
    for (const { amount, resource } of items) {
      if (!resource || !isNonNegativeInteger(amount)) return null;
      transformed.push(rewardFields(resource, amount));
    }
    rewards.push({ requiredAmount, items: transformed });
  }
  return rewards.sort((a, b) => a.requiredAmount - b.requiredAmount);
}

// The event location's missions of the event run: one per rank, and the one that rewards completing them all, which is
// the `reset_complete_mission` whose parameters are exactly the rank missions' uids. null when there is no rank mission:
// the screen then says the mission information is missing instead of leaving the missions out unannounced.
export function transformEventLocationMissions(
  missions: readonly ServerEventLocationMission[] | null | undefined,
): EventLocationMissions | null {
  const sorted = [...(missions ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  const rankMissions = sorted.filter(({ condition, reward }) => condition.type === RANK_MISSION && reward.resource);
  if (rankMissions.length === 0) return null;
  const rankRewards = rankMissions
    .flatMap(({ condition, reward }) =>
      reward.resource ? [{ rank: condition.count, reward: rewardFields(reward.resource, reward.amount) }] : [],
    )
    .sort((a, b) => a.rank - b.rank);
  const rankMissionUids = new Set(rankMissions.map(({ uid }) => uid));
  const completion = sorted.find(
    ({ condition, reward }) =>
      condition.type === COMPLETE_MISSION &&
      reward.resource &&
      condition.parameters.length === rankMissionUids.size &&
      condition.parameters.every((uid) => rankMissionUids.has(uid)),
  );
  return {
    rankRewards,
    completion: completion?.reward.resource
      ? {
          count: completion.condition.count,
          reward: rewardFields(completion.reward.resource, completion.reward.amount),
        }
      : null,
  };
}
