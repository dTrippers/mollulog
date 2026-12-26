import { NAME_UNAVAILABLE } from "~/domain/english-content-name";
import { ResourceTypeEnum, StudentCatalogStat, StudentCatalogStatModifierKind } from "~/graphql/graphql";
import { type GameTextLanguage, gameTextLang, gameTextValue, toGameText } from "~/lib/game-text";
import type { SiteLanguage } from "~/lib/site-language";

/**
 * A student's 심층상담 (the client's Engrave): the steps the student can take, each with what it adds and what it costs,
 * and the cost of the EX skill's level 6 unlock when the student has one. The numbers are the ones the client stores.
 */
export type StudentDeepCounsel = {
  steps: DeepCounselStep[];
  exSkillUnlock: { cost: DeepCounselCostEntry[] } | null;
};

export type DeepCounselStep = {
  /** From 1, without gaps. */
  step: number;
  modifiers: DeepCounselModifier[];
  cost: DeepCounselCostEntry[];
};

/** What a step adds, as the client stores it: a COEFFICIENT value of 500 is 5 %. */
export type DeepCounselModifier = {
  stat: StudentCatalogStat;
  kind: StudentCatalogStatModifierKind;
  value: number;
};

/** One item or currency a step costs. `nameLanguage` is set on the English site when the name is not in English. */
export type DeepCounselCostEntry = {
  uid: string;
  resourceType: ResourceTypeEnum;
  amount: number;
  /** The rarity background of an item; a currency has none. */
  rarity: number | null;
  name: string;
  nameLanguage?: GameTextLanguage;
};

/** What the loader gives the screen: the tree, a student without one (no data), or a read that failed. */
export type StudentDeepCounselRead =
  | { status: "available"; deepCounsel: StudentDeepCounsel }
  | { status: "none" }
  | { status: "failed" };

/** The stats a client tree adds, by the key of their name on screen. */
export type DeepCounselStatKey =
  | "maxHp"
  | "attack"
  | "defense"
  | "heal"
  | "dodge"
  | "costRecovery"
  | "healRate"
  | "exDamage"
  | "basicsMastery"
  | "sameAttackTypeDamage"
  | "streetTerrain"
  | "outdoorTerrain"
  | "indoorTerrain"
  | "halfDamageReduction"
  | "buffDuration"
  | "debuffDuration"
  | "crowdControlDuration"
  | "obstacleDamageReduction";

/** `amount`: a BASE value is a plain number. Otherwise the value is hundredths of a percent, as a COEFFICIENT's is. */
const STAT_DEFINITIONS: Partial<Record<StudentCatalogStat, { key: DeepCounselStatKey; baseIsAmount: boolean }>> = {
  [StudentCatalogStat.MaxHp]: { key: "maxHp", baseIsAmount: true },
  [StudentCatalogStat.AttackPower]: { key: "attack", baseIsAmount: true },
  [StudentCatalogStat.DefensePower]: { key: "defense", baseIsAmount: true },
  [StudentCatalogStat.HealPower]: { key: "heal", baseIsAmount: true },
  [StudentCatalogStat.DodgePoint]: { key: "dodge", baseIsAmount: true },
  [StudentCatalogStat.RegenCost]: { key: "costRecovery", baseIsAmount: true },
  [StudentCatalogStat.HealRate]: { key: "healRate", baseIsAmount: false },
  [StudentCatalogStat.EnhanceExDamageRate]: { key: "exDamage", baseIsAmount: false },
  [StudentCatalogStat.EnhanceBasicsDamageRate]: { key: "basicsMastery", baseIsAmount: false },
  [StudentCatalogStat.AddDamageRatioSynergyBulletType]: { key: "sameAttackTypeDamage", baseIsAmount: false },
  [StudentCatalogStat.AddStreetTerrainFactor]: { key: "streetTerrain", baseIsAmount: false },
  [StudentCatalogStat.AddOutdoorTerrainFactor]: { key: "outdoorTerrain", baseIsAmount: false },
  [StudentCatalogStat.AddIndoorTerrainFactor]: { key: "indoorTerrain", baseIsAmount: false },
  [StudentCatalogStat.ReduceResistDamagedRate]: { key: "halfDamageReduction", baseIsAmount: false },
  [StudentCatalogStat.ExtendBuffDuration]: { key: "buffDuration", baseIsAmount: false },
  [StudentCatalogStat.ExtendDebuffDuration]: { key: "debuffDuration", baseIsAmount: false },
  [StudentCatalogStat.ExtendCrowdControlDuration]: { key: "crowdControlDuration", baseIsAmount: false },
  [StudentCatalogStat.AddSummonedObstacleDamagedRatio]: { key: "obstacleDamageReduction", baseIsAmount: false },
};

/** The stats the 능력치 card shows, which come first, in its order. */
const PRIMARY_STATS: readonly StudentCatalogStat[] = [
  StudentCatalogStat.MaxHp,
  StudentCatalogStat.AttackPower,
  StudentCatalogStat.DefensePower,
  StudentCatalogStat.HealPower,
];

export type DeepCounselUnit = "amount" | "percent";

/** What one stat gains in one unit: `raw` is the sum of stored values, which `deepCounselDisplayValue` converts. */
export type DeepCounselEffect = { stat: StudentCatalogStat; unit: DeepCounselUnit; raw: number };

/** The unit a modifier is shown in, or an error for a stat or kind this screen does not know. */
export function deepCounselUnit(modifier: DeepCounselModifier): DeepCounselUnit {
  const definition = STAT_DEFINITIONS[modifier.stat];
  if (!definition) throw new Error(`deep counsel stat ${String(modifier.stat)} is not known`);
  if (modifier.kind === StudentCatalogStatModifierKind.Coefficient) return "percent";
  if (modifier.kind === StudentCatalogStatModifierKind.Base) return definition.baseIsAmount ? "amount" : "percent";
  throw new Error(`deep counsel modifier kind ${String(modifier.kind)} of ${String(modifier.stat)} is not known`);
}

export function deepCounselStatKey(stat: StudentCatalogStat): DeepCounselStatKey {
  const definition = STAT_DEFINITIONS[stat];
  if (!definition) throw new Error(`deep counsel stat ${String(stat)} is not known`);
  return definition.key;
}

/** The number to show for a sum of stored values: a percentage is stored in hundredths. */
export function deepCounselDisplayValue(unit: DeepCounselUnit, raw: number): number {
  return unit === "percent" ? raw / 100 : raw;
}

export type DeepCounselRawStep = {
  step: number;
  modifiers: ReadonlyArray<{ stat: StudentCatalogStat; kind: StudentCatalogStatModifierKind; value: number }>;
  cost: DeepCounselRawCost;
};

type RawName = { name: string; localizedName?: { value: string; language: GameTextLanguage } | null };
export type DeepCounselRawCost = {
  items: ReadonlyArray<{ amount: number; item: RawName & { uid: string; rarity: number } }>;
  currencies: ReadonlyArray<{ amount: number; currency: RawName & { uid: string } }>;
};
export type DeepCounselRaw = {
  steps: readonly DeepCounselRawStep[];
  exSkillUnlock: { cost: DeepCounselRawCost } | null;
};

/**
 * The tree as the screen uses it, from BAQL's rows. Items are named in the language of the page: the Korean name, or on
 * the English site the English one, else the Japanese one with its language. Throws on a stat or kind the screen does
 * not know, and on steps that are not numbered 1 to the last, so the screen shows a failed read and never a part.
 */
export function buildStudentDeepCounsel(raw: DeepCounselRaw, language: SiteLanguage): StudentDeepCounsel {
  if (raw.steps.length === 0) throw new Error("deep counsel has no steps");
  const steps = raw.steps.map((step, index) => {
    if (step.step !== index + 1) throw new Error(`deep counsel step ${step.step} is out of order at position ${index + 1}`);
    const modifiers = step.modifiers.map(({ stat, kind, value }) => {
      const modifier = { stat, kind, value };
      deepCounselUnit(modifier);
      return modifier;
    });
    return { step: step.step, modifiers, cost: buildCost(step.cost, language) };
  });
  return {
    steps,
    exSkillUnlock: raw.exSkillUnlock ? { cost: buildCost(raw.exSkillUnlock.cost, language) } : null,
  };
}

function resourceName(name: RawName, language: SiteLanguage): Pick<DeepCounselCostEntry, "name" | "nameLanguage"> {
  if (language === "ko") return { name: name.name };
  const text = toGameText(name.localizedName, language);
  if (text === null) return { name: NAME_UNAVAILABLE };
  const nameLanguage = gameTextLang(text);
  return { name: gameTextValue(text), ...(nameLanguage ? { nameLanguage } : {}) };
}

function buildCost(cost: DeepCounselRawCost, language: SiteLanguage): DeepCounselCostEntry[] {
  return sortCost([
    ...cost.items.map(({ amount, item }) => ({
      uid: item.uid,
      resourceType: ResourceTypeEnum.Item,
      amount,
      rarity: item.rarity,
      ...resourceName(item, language),
    })),
    ...cost.currencies.map(({ amount, currency }) => ({
      uid: currency.uid,
      resourceType: ResourceTypeEnum.Currency,
      amount,
      rarity: null,
      ...resourceName(currency, language),
    })),
  ]);
}

/** Items from the lowest rarity up, then the currencies. */
function sortCost(entries: DeepCounselCostEntry[]): DeepCounselCostEntry[] {
  return [...entries].sort(
    (a, b) =>
      Number(a.resourceType === ResourceTypeEnum.Currency) - Number(b.resourceType === ResourceTypeEnum.Currency) ||
      (a.rarity ?? 0) - (b.rarity ?? 0) ||
      a.uid.localeCompare(b.uid, "en", { numeric: true }),
  );
}

/** The last step the data has. */
export function deepCounselMaxStep(deepCounsel: StudentDeepCounsel): number {
  return deepCounsel.steps.length;
}

/** One stat the tree ever adds, with the units it adds it in and the first step of each. */
export type DeepCounselStatRow = {
  stat: StudentCatalogStat;
  key: DeepCounselStatKey;
  /** The plain amount before the percentage. */
  units: Array<{ unit: DeepCounselUnit; firstStep: number }>;
};

/**
 * Every stat the student ever gains: 최대 체력, 공격력, 방어력 and 치유력 in the 능력치 card's order, then the others by
 * the step they first appear in.
 */
export function deepCounselStatRows(deepCounsel: StudentDeepCounsel): DeepCounselStatRow[] {
  const rows = new Map<StudentCatalogStat, Map<DeepCounselUnit, number>>();
  for (const { step, modifiers } of deepCounsel.steps) {
    for (const modifier of modifiers) {
      const units = rows.get(modifier.stat) ?? new Map<DeepCounselUnit, number>();
      const unit = deepCounselUnit(modifier);
      if (!units.has(unit)) units.set(unit, step);
      rows.set(modifier.stat, units);
    }
  }
  const primaryRank = (stat: StudentCatalogStat) => {
    const index = PRIMARY_STATS.indexOf(stat);
    return index === -1 ? PRIMARY_STATS.length : index;
  };
  return [...rows.entries()]
    .map(([stat, units], appearance) => ({ stat, units, appearance }))
    .sort((a, b) => primaryRank(a.stat) - primaryRank(b.stat) || a.appearance - b.appearance)
    .map(({ stat, units }) => ({
      stat,
      key: deepCounselStatKey(stat),
      units: (["amount", "percent"] as const).flatMap((unit) => {
        const firstStep = units.get(unit);
        return firstStep === undefined ? [] : [{ unit, firstStep }];
      }),
    }));
}

/** What the steps up to and including `step` add, and cost together. At step 0, nothing. */
export function deepCounselTotals(
  deepCounsel: StudentDeepCounsel,
  step: number,
): { effects: DeepCounselEffect[]; cost: DeepCounselCostEntry[] } {
  const taken = deepCounsel.steps.filter((candidate) => candidate.step <= step);
  const cost = new Map<string, DeepCounselCostEntry>();
  for (const { cost: stepCost } of taken) {
    for (const entry of stepCost) {
      const key = `${entry.resourceType}:${entry.uid}`;
      cost.set(key, { ...entry, amount: entry.amount + (cost.get(key)?.amount ?? 0) });
    }
  }
  return { effects: sumEffects(taken.flatMap((candidate) => candidate.modifiers)), cost: sortCost([...cost.values()]) };
}

/** The effects of one step, in the order of the stat rows. */
export function deepCounselStepEffects(deepCounsel: StudentDeepCounsel, step: DeepCounselStep): DeepCounselEffect[] {
  const rank = new Map(deepCounselStatRows(deepCounsel).map((row, index) => [row.stat, index]));
  return sumEffects(step.modifiers).sort(
    (a, b) =>
      (rank.get(a.stat) ?? 0) - (rank.get(b.stat) ?? 0) || Number(a.unit === "percent") - Number(b.unit === "percent"),
  );
}

function sumEffects(modifiers: readonly DeepCounselModifier[]): DeepCounselEffect[] {
  const effects = new Map<string, DeepCounselEffect>();
  for (const modifier of modifiers) {
    const unit = deepCounselUnit(modifier);
    const key = `${modifier.stat}:${unit}`;
    effects.set(key, { stat: modifier.stat, unit, raw: modifier.value + (effects.get(key)?.raw ?? 0) });
  }
  return [...effects.values()];
}

/** The stored modifiers of the steps up to and including `step`, for the stat calculation. */
export function deepCounselModifiersUpTo(deepCounsel: StudentDeepCounsel, step: number): DeepCounselModifier[] {
  return deepCounsel.steps.filter((candidate) => candidate.step <= step).flatMap((candidate) => candidate.modifiers);
}
