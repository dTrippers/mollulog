import { type CardGameFloor, type CardGameView, cardGamePerkTotalCost, cardGameStageOf } from "~/domain/event-shop/card-game";
import { cardGameLocale } from "~/locales/ko";

export function cardGameProgressLabel(floors: readonly CardGameFloor[], total: number, progress: number): string {
  const { progress: labels } = cardGameLocale.plan;
  if (progress >= total) return labels.full;
  const stage = cardGameStageOf(floors, progress);
  return stage ? labels.stage(stage.floor, stage.stage) : labels.none;
}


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
