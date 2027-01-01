import { EX_SKILL_MAX_LEVEL, getExSkillLevelError } from "~/domain/student-skill-configuration";
import { isTranslatedLanguage, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import {
  ABILITY_RELEASE_MAX_LEVEL,
  getWeaponLevelMaxByTier,
  WEAPON_LEVEL_MAX_LEVEL,
} from "~/domain/student-growth-state";
import { messages as validationMessages } from "~/messages/growth-planner/validation";
import type { GrowthStudent } from "./types";

// One numeric value of a student's growth, with its current and target keys. The label is the column name in the table;
// `name` is the full name for screen readers and validation messages.
export const fieldDefinitions = [
  { key: "level", targetKey: "targetLevel", label: "Lv", name: "학생 레벨", min: 1, max: 90 },
  {
    key: "weaponLevel",
    targetKey: "targetWeaponLevel",
    label: "고유무기",
    name: "고유무기 레벨",
    min: 0,
    max: WEAPON_LEVEL_MAX_LEVEL,
  },
  { key: "skillEx", targetKey: "targetSkillEx", label: "EX", name: "EX 스킬", min: 1, max: EX_SKILL_MAX_LEVEL },
  { key: "skillNormal", targetKey: "targetSkillNormal", label: "기본", name: "기본 스킬", min: 1, max: 10 },
  { key: "skillEnhanced", targetKey: "targetSkillEnhanced", label: "강화", name: "강화 스킬", min: 1, max: 10 },
  { key: "skillSub", targetKey: "targetSkillSub", label: "서브", name: "서브 스킬", min: 1, max: 10 },
  { key: "equip1", targetKey: "targetEquip1", label: "1", name: "장비 1 티어", min: 1, max: 10 },
  { key: "equip2", targetKey: "targetEquip2", label: "2", name: "장비 2 티어", min: 1, max: 10 },
  { key: "equip3", targetKey: "targetEquip3", label: "3", name: "장비 3 티어", min: 1, max: 10 },
  { key: "equipSpecial", targetKey: "targetEquipSpecial", label: "애용품", name: "애용품", min: 1, max: 2 },
  {
    key: "abilityHp",
    targetKey: "targetAbilityHp",
    label: "체력",
    name: "능력 개방 체력",
    min: 0,
    max: ABILITY_RELEASE_MAX_LEVEL,
  },
  {
    key: "abilityAtk",
    targetKey: "targetAbilityAtk",
    label: "공격력",
    name: "능력 개방 공격력",
    min: 0,
    max: ABILITY_RELEASE_MAX_LEVEL,
  },
  {
    key: "abilityHeal",
    targetKey: "targetAbilityHeal",
    label: "치유력",
    name: "능력 개방 치유력",
    min: 0,
    max: ABILITY_RELEASE_MAX_LEVEL,
  },
] as const;

export type FieldDefinition = (typeof fieldDefinitions)[number];
export type CurrentFieldKey = FieldDefinition["key"];
export type TargetFieldKey = FieldDefinition["targetKey"];
export type GrowthValues = Record<CurrentFieldKey | TargetFieldKey, number | null>;
export type RelationshipValues = {
  relationshipCurrentLevel: number | null;
  relationshipTargetLevel: number | null;
};

const field = (key: CurrentFieldKey): FieldDefinition => {
  const definition = fieldDefinitions.find((candidate) => candidate.key === key);
  if (!definition) throw new Error(`Unknown growth field: ${key}`);
  return definition;
};

// A cell of a group. Tier and relationship rank are separate inputs, not growth values.
export type GrowthCell = { kind: "tier" } | { kind: "relationship" } | { kind: "field"; field: FieldDefinition };

export type GrowthGroupKey = "basic" | "skill" | "equipment" | "gear" | "ability";

// One field box of the table: the values of one domain side by side, as in the profile edit table.
export type GrowthGroup = {
  key: GrowthGroupKey;
  label: string;
  // The group has no visible heading but still needs a name for screen readers.
  labelHidden?: boolean;
  cells: GrowthCell[];
};

export const GROWTH_GROUPS: GrowthGroup[] = [
  {
    key: "basic",
    label: "기본 정보",
    cells: [
      { kind: "tier" },
      { kind: "field", field: field("level") },
      { kind: "field", field: field("weaponLevel") },
      { kind: "relationship" },
    ],
  },
  {
    key: "skill",
    label: "스킬",
    cells: (["skillEx", "skillNormal", "skillEnhanced", "skillSub"] as const).map((key) => ({
      kind: "field" as const,
      field: field(key),
    })),
  },
  {
    key: "equipment",
    label: "장비 티어",
    cells: (["equip1", "equip2", "equip3"] as const).map((key) => ({ kind: "field" as const, field: field(key) })),
  },
  { key: "gear", label: "애용품", labelHidden: true, cells: [{ kind: "field", field: field("equipSpecial") }] },
  {
    key: "ability",
    label: "능력 개방",
    cells: (["abilityHp", "abilityAtk", "abilityHeal"] as const).map((key) => ({
      kind: "field" as const,
      field: field(key),
    })),
  },
];

export function getGrowthGroup(key: GrowthGroupKey): GrowthGroup {
  const group = GROWTH_GROUPS.find((candidate) => candidate.key === key);
  if (!group) throw new Error(`Unknown growth group: ${key}`);
  return group;
}

// The stacked layout shows one tab at a time, as the profile edit table does. Equipment and the favorite item share one.
export type GrowthTab = { key: "basic" | "skill" | "equipment" | "ability"; label: string; groups: GrowthGroupKey[] };

export const GROWTH_TABS: GrowthTab[] = [
  { key: "basic", label: "기본 정보", groups: ["basic"] },
  { key: "skill", label: "스킬", groups: ["skill"] },
  { key: "equipment", label: "장비", groups: ["equipment", "gear"] },
  { key: "ability", label: "능력 개방", groups: ["ability"] },
];

// The translated texts of the fields, groups and tabs above, which hold the Korean ones. Column names are short, because
// a column is as wide as its number; `name` is the full one.
const TRANSLATED_FIELDS: Record<TranslatedLanguage, Record<CurrentFieldKey, { label: string; name: string }>> = {
  en: {
    level: { label: "Lv", name: "Level" },
    weaponLevel: { label: "Wpn", name: "Exclusive Weapon Level" },
    skillEx: { label: "EX", name: "EX Skill" },
    skillNormal: { label: "Basic", name: "Basic Skill" },
    skillEnhanced: { label: "Enh.", name: "Enhanced Skill" },
    skillSub: { label: "Sub", name: "Sub Skill" },
    equip1: { label: "1", name: "Equipment Slot 1 Tier" },
    equip2: { label: "2", name: "Equipment Slot 2 Tier" },
    equip3: { label: "3", name: "Equipment Slot 3 Tier" },
    equipSpecial: { label: "Unique Item", name: "Unique Item" },
    abilityHp: { label: "HP", name: "Talent Unlock Max HP" },
    abilityAtk: { label: "ATK", name: "Talent Unlock ATK" },
    abilityHeal: { label: "Heal", name: "Talent Unlock Healing" },
  },
  ja: {
    level: { label: "Lv", name: "レベル" },
    weaponLevel: { label: "固有", name: "固有武器レベル" },
    skillEx: { label: "EX", name: "EXスキル" },
    skillNormal: { label: "NS", name: "ノーマルスキル" },
    skillEnhanced: { label: "PS", name: "パッシブスキル" },
    skillSub: { label: "SS", name: "サブスキル" },
    equip1: { label: "1", name: "装備1 Tier" },
    equip2: { label: "2", name: "装備2 Tier" },
    equip3: { label: "3", name: "装備3 Tier" },
    equipSpecial: { label: "愛用品", name: "愛用品" },
    abilityHp: { label: "HP", name: "能力解放 最大HP" },
    abilityAtk: { label: "攻撃力", name: "能力解放 攻撃力" },
    abilityHeal: { label: "治癒力", name: "能力解放 治癒力" },
  },
};

const TRANSLATED_GROUP_LABELS: Record<TranslatedLanguage, Record<GrowthGroupKey, string>> = {
  en: {
    basic: "Basics",
    skill: "Skills",
    equipment: "Equipment Tier",
    gear: "Unique Item",
    ability: "Talent Unlock",
  },
  ja: {
    basic: "基本情報",
    skill: "スキル",
    equipment: "装備Tier",
    gear: "愛用品",
    ability: "能力解放",
  },
};

const TRANSLATED_TAB_LABELS: Record<TranslatedLanguage, Record<GrowthTab["key"], string>> = {
  en: {
    basic: "Basics",
    skill: "Skills",
    equipment: "Equipment",
    ability: "Talents",
  },
  ja: {
    basic: "基本情報",
    skill: "スキル",
    equipment: "装備",
    ability: "能力解放",
  },
};

export function groupLabel(group: GrowthGroup, language: SiteLanguage = "ko"): string {
  return isTranslatedLanguage(language) ? TRANSLATED_GROUP_LABELS[language][group.key] : group.label;
}

export function tabLabel(tab: GrowthTab, language: SiteLanguage = "ko"): string {
  return isTranslatedLanguage(language) ? TRANSLATED_TAB_LABELS[language][tab.key] : tab.label;
}

export function fieldName(definition: FieldDefinition, language: SiteLanguage = "ko"): string {
  return isTranslatedLanguage(language) ? TRANSLATED_FIELDS[language][definition.key].name : definition.name;
}

export function cellLabel(cell: GrowthCell, language: SiteLanguage = "ko"): string {
  if (cell.kind === "tier") return { ko: "성급", en: "Star", ja: "★" }[language];
  if (cell.kind === "relationship") return { ko: "인연", en: "Rank", ja: "絆" }[language];
  return isTranslatedLanguage(language) ? TRANSLATED_FIELDS[language][cell.field.key].label : cell.field.label;
}

export function cellName(cell: GrowthCell, language: SiteLanguage = "ko"): string {
  if (cell.kind === "tier") return { ko: "성급", en: "Star Level", ja: "レアリティ" }[language];
  if (cell.kind === "relationship") return { ko: "인연 랭크", en: "Relationship Rank", ja: "絆ランク" }[language];
  return fieldName(cell.field, language);
}

export function cellKey(cell: GrowthCell): string {
  return cell.kind === "field" ? cell.field.key : cell.kind;
}

export const RELATIONSHIP_MIN = 1;
export const RELATIONSHIP_MAX = 100;

export function pickGrowthValues(student: GrowthStudent): GrowthValues {
  return Object.fromEntries(
    fieldDefinitions.flatMap(({ key, targetKey }) => [
      [key, student[key]],
      [targetKey, student[targetKey]],
    ]),
  ) as GrowthValues;
}

export function pickRelationshipValues(student: GrowthStudent): RelationshipValues {
  return {
    relationshipCurrentLevel: student.relationshipCurrentLevel,
    relationshipTargetLevel: student.relationshipTargetLevel,
  };
}

export function isGearField(key: CurrentFieldKey | TargetFieldKey): boolean {
  return key === "equipSpecial" || key === "targetEquipSpecial";
}

function isWeaponLevelField(key: CurrentFieldKey | TargetFieldKey): boolean {
  return key === "weaponLevel" || key === "targetWeaponLevel";
}

function isAbilityReleaseField(key: CurrentFieldKey | TargetFieldKey): boolean {
  return (
    key === "abilityHp" ||
    key === "abilityAtk" ||
    key === "abilityHeal" ||
    key === "targetAbilityHp" ||
    key === "targetAbilityAtk" ||
    key === "targetAbilityHeal"
  );
}

// A tier without the exclusive weapon (★5 or lower) has no weapon level and no ability release.
export function isFieldDisabledByTier(key: CurrentFieldKey | TargetFieldKey, tier: number): boolean {
  return (isAbilityReleaseField(key) || isWeaponLevelField(key)) && tier <= 5;
}

export function getFieldMax(
  key: CurrentFieldKey | TargetFieldKey,
  fallbackMax: number,
  tier: number,
  exSkillMaxLevel?: number | null,
): number | null {
  if (key === "skillEx" || key === "targetSkillEx") return exSkillMaxLevel ?? null;
  return isWeaponLevelField(key) ? getWeaponLevelMaxByTier(tier) : fallbackMax;
}

export function getClientValidationError(
  values: GrowthValues,
  currentTier: number,
  targetTier: number | null,
  exSkillMaxLevel?: number | null,
  language: SiteLanguage = "ko",
): string | null {
  const t = validationMessages[language];
  for (const definition of fieldDefinitions) {
    const { key, targetKey, min, max } = definition;
    const current = values[key];
    const target = values[targetKey];
    if (key === "skillEx") {
      const error =
        getExSkillLevelError(current, exSkillMaxLevel, language) ??
        getExSkillLevelError(target, exSkillMaxLevel, language);
      if (error) return error;
      continue;
    }
    const currentMax = getFieldMax(key, max, currentTier) ?? max;
    const effectiveTargetTier = targetTier ?? currentTier;
    const targetMax = getFieldMax(targetKey, max, effectiveTargetTier) ?? max;
    if (isAbilityReleaseField(key) && isFieldDisabledByTier(key, currentTier) && (current ?? 0) > 0) {
      return t.abilityNeedsWeapon;
    }
    if (
      isAbilityReleaseField(targetKey) &&
      isFieldDisabledByTier(targetKey, effectiveTargetTier) &&
      (target ?? 0) > 0
    ) {
      return t.targetAbilityNeedsWeapon;
    }
    if (current != null && (current < min || current > currentMax)) {
      return t.range({ name: fieldName(definition, language), min, max: currentMax });
    }
    if (target != null && (target < min || target > targetMax)) {
      return t.targetRange({ name: fieldName(definition, language), min, max: targetMax });
    }
  }
  return null;
}

export function normalizeTargetValuesForTier(values: GrowthValues, tier: number): GrowthValues {
  const nextValues = { ...values };
  const weaponLevelMax = getWeaponLevelMaxByTier(tier);
  if (nextValues.targetWeaponLevel != null && nextValues.targetWeaponLevel > weaponLevelMax) {
    nextValues.targetWeaponLevel = weaponLevelMax;
  }
  if (tier <= 5) {
    nextValues.targetAbilityHp = null;
    nextValues.targetAbilityAtk = null;
    nextValues.targetAbilityHeal = null;
  }
  return nextValues;
}

// The equipment part names, such as 신발 · 헤어핀 · 시계, for the equipment tier columns.
export function getEquipmentLabels(
  student: Pick<GrowthStudent, "equipments">,
  language: SiteLanguage = "ko",
): [string, string, string] {
  const names = gameTerms[language].equipmentType;
  return [0, 1, 2].map((index) => names[student.equipments[index]] ?? "") as [string, string, string];
}
