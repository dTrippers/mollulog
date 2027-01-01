import type {
  CardFlipCard,
  CardFlipStrategy,
  CollectableResource,
  MinigameConfig,
  MinigamePayment,
  RewardItem,
} from "~/domain/event-shop";
import type { SiteLanguage } from "~/lib/site-language";
import { messages as cardFlipMessages } from "~/messages/event-minigames/card-flip";
import { buildResourceBreakdownLines, type ResourceBreakdownLines } from "./calculations/resource-breakdown-lines";
import type { ItemBreakdownResult } from "./calculations/types";
import { resourceCountLabel } from "./utils";

export function formatCardFlipAmount(quantity: number): string {
  return resourceCountLabel(Math.round(quantity));
}

export type CardFlipPlanSummary = {
  cardCount: number;
  strategy: CardFlipStrategy;
  costs: MinigamePayment[];
  rewards: RewardItem[];
  resources: { resource: CollectableResource; breakdown: ResourceBreakdownLines }[];
};

type SummarizeCardFlipPlanInput = {
  config: MinigameConfig;
  cardCount: number;
  strategy: CardFlipStrategy;
  costs: MinigamePayment[];
  rewards: RewardItem[];
  collectableResources: CollectableResource[];
  itemBreakdown: ItemBreakdownResult["itemBreakdown"];
  overriddenRequiredQuantities: Record<string, number>;
  language?: SiteLanguage;
};

export function summarizeCardFlipPlan({
  config,
  cardCount,
  strategy,
  costs,
  rewards,
  collectableResources,
  itemBreakdown,
  overriddenRequiredQuantities,
  language = "ko",
}: SummarizeCardFlipPlanInput): CardFlipPlanSummary | null {
  if (cardCount <= 0 || config.minigameType !== "card_flip" || config.cardFlip?.status !== "available") {
    return null;
  }

  const costResourceUids = new Set(costs.map(({ resourceUid }) => resourceUid));
  const rewardResourceUids = new Set(rewards.map(({ resourceUid }) => resourceUid));
  const relevantResources = collectableResources.filter(
    ({ uid }) => costResourceUids.has(uid) || rewardResourceUids.has(uid),
  );
  const resources = [
    ...relevantResources.filter(({ uid }) => costResourceUids.has(uid)),
    ...relevantResources.filter(({ uid }) => !costResourceUids.has(uid) && rewardResourceUids.has(uid)),
  ].map((resource) => {
    const breakdown = buildResourceBreakdownLines(
      itemBreakdown,
      resource.uid,
      overriddenRequiredQuantities,
      {
        minigameRequired: cardFlipMessages[language].minigameRequiredLabel,
        minigameAcquired: cardFlipMessages[language].averageMinigameLabel,
      },
      language,
    );
    return { resource, breakdown };
  });

  return { cardCount, strategy, costs, rewards, resources };
}

export function cardFlipCardAccessibleName(card: CardFlipCard, language: SiteLanguage = "ko"): string {
  const t = cardFlipMessages[language];
  const identity: string[] = [];
  if (card.name) {
    // The Korean page reads only a Korean name. A translated one reads the name as the game data has it.
    const readable = language !== "ko" || /[\uAC00-\uD7A3]/u.test(card.name);
    identity.push(readable ? card.name : t.studentNameUnavailable);
  }
  const rarity = card.rarity === 1 || card.rarity === 2 || card.rarity === 3 || card.rarity === 4 ? card.rarity : null;
  if (rarity) {
    identity.push(t.rarityName({ rarity: t.rarity[rarity].text }));
  }

  const rewards = card.rewards.map(({ resourceName, quantity }) =>
    resourceName ? t.rewardAmount({ name: resourceName, quantity }) : t.rewardQuantity({ quantity }),
  );
  return `${identity.length > 0 ? `${identity.join(", ")}, ` : ""}${rewards.join(", ")}`;
}
