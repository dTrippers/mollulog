import {
  deriveEventLocationModel,
  type EventLocationChanceReward,
  type EventLocationConfig,
  type EventLocationData,
  type EventLocationTier,
  type EventLocationZone,
} from "~/domain/event-shop/event-location";
import type { RewardItem } from "~/domain/event-shop";
import type { EventContentShopContentQuery, ResourceTypeEnum } from "~/graphql/graphql";

type ServerEventContent = NonNullable<EventContentShopContentQuery["eventContent"]>;
export type ServerEventLocation = NonNullable<ServerEventContent["minigameConfigs"][number]["eventLocation"]>;

type ServerResource = {
  type: ResourceTypeEnum;
  uid: string;
  name: string;
  rarity?: number;
  imageUrl?: string | null;
};

function rewardFields(resource: ServerResource, quantity: number): RewardItem {
  const { type, uid, name, rarity, imageUrl } = resource;
  return {
    resourceType: type,
    resourceUid: uid,
    resourceName: name,
    quantity,
    ...(imageUrl !== undefined ? { imageUrl } : {}),
    ...(rarity !== undefined ? { rarity } : {}),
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

// BAQL returns null for an event location it has no detail for yet (unavailable); one that misses a value the
// calculation needs, or whose values contradict each other, is invalid.
export function transformEventLocation(
  eventLocation: ServerEventLocation | null | undefined,
): EventLocationData {
  if (!eventLocation) return { status: "unavailable" };
  const invalid = { status: "invalid" } as const;
  const { runCost, zones } = eventLocation;
  if (!runCost.resource || !isNonNegativeInteger(runCost.quantity) || runCost.quantity === 0) return invalid;
  if (zones.length === 0) return invalid;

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
      if (!isNonNegativeInteger(tier.minRank)) return invalid;
      const rewards: EventLocationChanceReward[] = [];
      for (const reward of tier.rewards) {
        const probability = parseProbability(reward.probability);
        if (!reward.resource || !isNonNegativeInteger(reward.quantity) || probability === null) return invalid;
        rewards.push({ ...rewardFields(reward.resource, reward.quantity), probability });
      }
      rewardTiers.push({ minRank: tier.minRank, rewards });
    }
    transformedZones.push({ uid: zone.uid, rank: zone.rank, rankUpPoints: zone.rankUpPoints, rewardTiers });
  }

  const config: EventLocationConfig = {
    runCost: rewardFields(runCost.resource, runCost.quantity),
    zones: transformedZones,
  };
  // The rank ladder the zones describe must be usable: ranks 1..N, whole runs per rank, a tier for every open zone.
  return deriveEventLocationModel(config) ? { status: "available", config } : invalid;
}
