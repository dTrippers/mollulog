import Decimal from "decimal.js";
import {
  type EventLocationModel,
  type EventLocationResource,
  type EventLocationRewardItem,
  eventLocationResourceKey,
  eventLocationTierAt,
} from "~/domain/event-shop/event-location";

// The count a reward chip shows. A plan's expected reward is rarely whole, so a count under 10 keeps one decimal; the
// exact count goes into the image's tooltip. From 10,000 the Korean units 만, 억 and 조 are used, as the game and the
// approved prototype write them (`200만`, `1,695만`), so a plan of any size fits the chip.
const KOREAN_UNITS = [
  { unit: "조", size: 1e12 },
  { unit: "억", size: 1e8 },
  { unit: "만", size: 1e4 },
] as const;

const grouped = (value: number) => value.toLocaleString("ko-KR");

export function eventLocationQuantityLabel(quantity: number): string {
  for (const [index, { unit, size }] of KOREAN_UNITS.entries()) {
    if (quantity < size) continue;
    const scaled = quantity / size;
    const rounded = scaled >= 100 ? Math.round(scaled) : Number(scaled.toFixed(1));
    // A value that rounds up to the next unit is written in that unit.
    const larger = KOREAN_UNITS[index - 1];
    if (larger && rounded * size >= larger.size) return eventLocationQuantityLabel(rounded * size);
    return `${grouped(rounded)}${unit}`;
  }
  if (quantity >= 10) return grouped(Math.round(quantity));
  return grouped(Number(quantity.toFixed(1)));
}

// The facts the game diagrams show, read from the data so a changed rule or value changes the diagrams.
export type EventLocationGuideFacts = {
  runCost: EventLocationRewardItem;
  // The rewards every run pays, in the data's order: at most three, as the diagram has room for.
  sureRewards: EventLocationResource[];
  relationshipExp: number | null;
  // The lowest and highest chance of an eleph, as percent text; null when no tier pays one.
  elephChance: { min: string; max: string } | null;
  runsPerVisitorChange: number;
};

const SURE_REWARD_LIMIT = 3;

function percent(probability: number): string {
  return new Decimal(probability).times(100).toDecimalPlaces(2).toString();
}

export function buildEventLocationGuideFacts(model: EventLocationModel): EventLocationGuideFacts {
  const { config } = model;
  const zone = [...config.zones].sort((a, b) => a.rank - b.rank)[0];
  const tier = zone ? eventLocationTierAt(zone, zone.rank) : null;
  const sure = new Map<string, EventLocationResource>();
  for (const reward of tier?.rewards ?? []) {
    if (reward.probability === 1) {
      const { quantity: _quantity, probability: _probability, ...resource } = reward;
      if (!sure.has(eventLocationResourceKey(resource))) sure.set(eventLocationResourceKey(resource), resource);
    }
  }
  const elephTiers = config.zones
    .flatMap(({ rewardTiers }) => rewardTiers)
    .filter(({ elephQuantity, elephProbability }) => elephQuantity > 0 && elephProbability > 0);
  const chances = elephTiers.map(({ elephProbability }) => elephProbability);
  return {
    runCost: config.runCost,
    sureRewards: [...sure.values()].slice(0, SURE_REWARD_LIMIT),
    relationshipExp: tier?.relationshipExp ?? null,
    elephChance: chances.length > 0 ? { min: percent(Math.min(...chances)), max: percent(Math.max(...chances)) } : null,
    runsPerVisitorChange: config.runsPerVisitorChange,
  };
}
