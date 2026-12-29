import {
  type CardGameFloor,
  type CardGameMissions,
  type CardGameResource,
  type CardGameView,
  cardGamePerkTotalCost,
  cardGameResourceKey,
  cardGameStageOf,
} from "~/domain/event-shop/card-game";
import { cardGameMessages } from "~/locales/event-shop-messages";

export function cardGameProgressLabel(
  floors: readonly CardGameFloor[],
  total: number,
  progress: number,
  language: SiteLanguage = "ko",
): string {
  const { progress: labels } = cardGameMessages[language].plan;
  if (progress >= total) return labels.full;
  const stage = cardGameStageOf(floors, progress);
  return stage ? labels.stage(stage.floor, stage.stage) : labels.none;
}

import type { SiteLanguage } from "~/lib/site-language";
import type { CardGameGuideFacts } from "~/locales/ko";

// The facts the game text states, read from the data so a changed rule or value changes the text. null when a name the
// text needs is missing, which the screen shows as an invalid configuration instead of a text with a hole.
export function buildCardGameGuideFacts(view: CardGameView): CardGameGuideFacts | null {
  const { config, display, shop } = view;
  const entryName = config.entryCost.resourceName;
  const perkCurrencyName = config.perkCostResource?.resourceName;
  const striker = config.startingStrikers[0];
  const firstFloor = config.floors[0];
  const lastFloor = config.floors[config.floors.length - 1];
  if (!entryName || !perkCurrencyName || !striker || !firstFloor || !lastFloor) return null;
  if (config.startingDeck.some(({ name }) => !name)) return null;
  return {
    entryName,
    entryQuantity: config.entryCost.quantity,
    strikerName: striker.name,
    deck: config.startingDeck.map(({ name, copies }) => ({ name, copies })),
    floorCount: config.floors.length,
    stagesPerFloor: firstFloor.nodesPerPath,
    lastStageLabel: `${lastFloor.floor}-${lastFloor.nodesPerPath}`,
    perkCount: config.perks.length,
    perkTotalCost: cardGamePerkTotalCost(config.perks),
    perkCurrencyName,
    studentGrowthName: display.studentGrowth?.resourceName ?? null,
    shopCurrencyName: shop?.currency.resourceName ?? null,
  };
}

// One group of the perk activation missions: the rows that pay the same resource, from their first to their last count.
// `amount` is the quantity text ("200만~600만"), or null when every row pays a single unit and the name says it all.
export type PerkMissionGroup = { countText: string; resource: CardGameResource; amount: string | null };

// "1~22회 [크레딧] 200만~600만, 26회 티파티 앨범 수납장 교환 티켓": the perk activation missions, grouped by the
// resource they pay, each group from its first to its last count and from its smallest to its largest quantity. The
// screen draws the resource of a group that has an amount as its game image, as the approved prototype does.
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });

/** How the perk missions write their quantities and counts in each language. */
const missionText = {
  ko: {
    quantity: (quantity: number) =>
      quantity >= 10000 && quantity % 10000 === 0
        ? `${(quantity / 10000).toLocaleString("ko-KR")}만`
        : quantity.toLocaleString("ko-KR"),
    count: (count: number) => `${count}회`,
    counts: (from: number, to: number) => `${from}~${to}회`,
    range: (low: string, high: string) => `${low}~${high}`,
  },
  en: {
    quantity: (quantity: number) => (quantity >= 10000 ? compact.format(quantity) : quantity.toLocaleString("en-US")),
    count: (count: number) => `${count} ${count === 1 ? "perk" : "perks"}`,
    counts: (from: number, to: number) => `${from}–${to} perks`,
    range: (low: string, high: string) => `${low}–${high}`,
  },
  ja: {
    quantity: (quantity: number) =>
      quantity >= 10000 && quantity % 10000 === 0
        ? `${(quantity / 10000).toLocaleString("ja-JP")}万`
        : quantity.toLocaleString("ja-JP"),
    count: (count: number) => `${count}回`,
    counts: (from: number, to: number) => `${from}〜${to}回`,
    range: (low: string, high: string) => `${low}〜${high}`,
  },
} satisfies Record<SiteLanguage, unknown>;

export function buildPerkMissionSummary(
  missions: CardGameMissions | null,
  language: SiteLanguage = "ko",
): PerkMissionGroup[] | null {
  const text = missionText[language];
  const rows = missions?.perkActivation ?? [];
  if (rows.length === 0) return null;
  const groups = new Map<string, { resource: CardGameResource; counts: number[]; quantities: number[] }>();
  for (const { count, reward } of rows) {
    const key = cardGameResourceKey(reward);
    const { quantity: _quantity, ...resource } = reward;
    const group = groups.get(key) ?? { resource, counts: [], quantities: [] };
    group.counts.push(count);
    group.quantities.push(reward.quantity);
    groups.set(key, group);
  }
  return [...groups.values()].map(({ resource, counts, quantities }) => {
    const countText =
      Math.min(...counts) === Math.max(...counts)
        ? text.count(counts[0])
        : text.counts(Math.min(...counts), Math.max(...counts));
    const low = Math.min(...quantities);
    const high = Math.max(...quantities);
    const amount =
      high === 1 && low === 1
        ? null
        : low === high
          ? text.quantity(low)
          : text.range(text.quantity(low), text.quantity(high));
    return { countText, resource, amount };
  });
}
