import { isTranslatedLanguage, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";
import { ABILITY_RELEASE_MAX_LEVEL, EQUIPMENT_LEVEL_MAX_LEVEL, getWeaponLevelMaxByTier } from "./student-growth-state";
import { EX_SKILL_MAX_LEVEL, getExSkillLevelError } from "./student-skill-configuration";
import { messages as validationMessages } from "~/messages/student-detail/validation";

// Both the batch registration and the bulk growth save take at most this many students at once.
export const MAX_RECRUITED_STUDENT_BATCH_SIZE = 500;

// The current-state values the recruited students table edits in bulk. `bond` is stored apart from the others.
export const STUDENT_GROWTH_EDIT_FIELDS = [
  "tier",
  "level",
  "weaponLevel",
  "bond",
  "skillEx",
  "skillNormal",
  "skillEnhanced",
  "skillSub",
  "equip1",
  "equip2",
  "equip3",
  "equip1Level",
  "equip2Level",
  "equip3Level",
  "equipSpecial",
  "abilityHp",
  "abilityAtk",
  "abilityHeal",
] as const;

export type StudentGrowthEditField = (typeof STUDENT_GROWTH_EDIT_FIELDS)[number];
export type StudentGrowthEditValues = Record<StudentGrowthEditField, number | null>;

export const STUDENT_GROWTH_EDIT_RANGES: Record<StudentGrowthEditField, { label: string; min: number; max: number }> = {
  tier: { label: "성급", min: 1, max: 9 },
  level: { label: "학생 Lv", min: 1, max: 90 },
  weaponLevel: { label: "고유무기 Lv", min: 0, max: 60 },
  bond: { label: "인연 랭크", min: 1, max: 100 },
  skillEx: { label: "EX 스킬", min: 1, max: EX_SKILL_MAX_LEVEL },
  skillNormal: { label: "기본 스킬", min: 1, max: 10 },
  skillEnhanced: { label: "강화 스킬", min: 1, max: 10 },
  skillSub: { label: "서브 스킬", min: 1, max: 10 },
  equip1: { label: "장비 1 티어", min: 1, max: 10 },
  equip2: { label: "장비 2 티어", min: 1, max: 10 },
  equip3: { label: "장비 3 티어", min: 1, max: 10 },
  equip1Level: { label: "장비 1 Lv", min: 1, max: EQUIPMENT_LEVEL_MAX_LEVEL },
  equip2Level: { label: "장비 2 Lv", min: 1, max: EQUIPMENT_LEVEL_MAX_LEVEL },
  equip3Level: { label: "장비 3 Lv", min: 1, max: EQUIPMENT_LEVEL_MAX_LEVEL },
  equipSpecial: { label: "애용품", min: 1, max: 2 },
  abilityHp: { label: "체력 해방", min: 0, max: ABILITY_RELEASE_MAX_LEVEL },
  abilityAtk: { label: "공격력 해방", min: 0, max: ABILITY_RELEASE_MAX_LEVEL },
  abilityHeal: { label: "치유력 해방", min: 0, max: ABILITY_RELEASE_MAX_LEVEL },
};

export const STUDENT_GROWTH_EQUIPMENT_SLOTS = [
  { index: 0, tierField: "equip1", levelField: "equip1Level" },
  { index: 1, tierField: "equip2", levelField: "equip2Level" },
  { index: 2, tierField: "equip3", levelField: "equip3Level" },
] as const satisfies readonly {
  index: number;
  tierField: StudentGrowthEditField;
  levelField: StudentGrowthEditField;
}[];

// The same names for the translated sites. The Korean label stays on the range, which other screens read directly.
const TRANSLATED_FIELD_LABELS: Record<TranslatedLanguage, Record<StudentGrowthEditField, string>> = {
  en: {
  tier: "Star Level",
  level: "Student Level",
  weaponLevel: "Exclusive Weapon Level",
  bond: "Relationship Rank",
  skillEx: "EX Skill",
  skillNormal: "Basic Skill",
  skillEnhanced: "Enhanced Skill",
  skillSub: "Sub Skill",
  equip1: "Equipment Slot 1 Tier",
  equip2: "Equipment Slot 2 Tier",
  equip3: "Equipment Slot 3 Tier",
  equip1Level: "Equipment Slot 1 Level",
  equip2Level: "Equipment Slot 2 Level",
  equip3Level: "Equipment Slot 3 Level",
  equipSpecial: "Unique Item",
  abilityHp: "Max HP Talent Unlock",
  abilityAtk: "ATK Talent Unlock",
  abilityHeal: "Healing Talent Unlock",
  },
  ja: {
  tier: "レアリティ",
  level: "生徒レベル",
  weaponLevel: "固有武器レベル",
  bond: "絆ランク",
  skillEx: "EXスキル",
  skillNormal: "ノーマルスキル",
  skillEnhanced: "パッシブスキル",
  skillSub: "サブスキル",
  equip1: "装備1 Tier",
  equip2: "装備2 Tier",
  equip3: "装備3 Tier",
  equip1Level: "装備1 レベル",
  equip2Level: "装備2 レベル",
  equip3Level: "装備3 レベル",
  equipSpecial: "愛用品",
  abilityHp: "能力解放 最大HP",
  abilityAtk: "能力解放 攻撃力",
  abilityHeal: "能力解放 治癒力",
  },
};

export function studentGrowthFieldLabel(field: StudentGrowthEditField, language: SiteLanguage = "ko"): string {
  return isTranslatedLanguage(language) ? TRANSLATED_FIELD_LABELS[language][field] : STUDENT_GROWTH_EDIT_RANGES[field].label;
}

// What the student's catalog entry allows. The screen and the server read the same shape.
export type StudentGrowthEditStudent = {
  initialTier: number;
  // Equipment category per slot. A student with fewer than three slots has fewer entries.
  equipments: readonly string[];
  gearAvailable: boolean;
  exSkillMaxLevel?: number | null;
};

export type StudentGrowthEquipmentLimit = { category: string; tier: number; maxLevel: number };

export type StudentGrowthEditError = {
  field: StudentGrowthEditField;
  message: string;
  // The largest value the field accepts right now, when the cap depends on another value of the student.
  max?: number;
};

export function emptyStudentGrowthEditValues(): StudentGrowthEditValues {
  return Object.fromEntries(STUDENT_GROWTH_EDIT_FIELDS.map((field) => [field, null])) as StudentGrowthEditValues;
}

export function getEquipmentLevelMax(
  limits: readonly StudentGrowthEquipmentLimit[],
  category: string | null | undefined,
  tier: number | null,
): number | null {
  if (category == null) return null;
  const match = limits.find((limit) => limit.category === category && limit.tier === (tier ?? 1));
  return match?.maxLevel ?? null;
}

// A value that does not apply to the student is not editable: the weapon and ability release need ★6 or more,
// a slot needs the student to have that equipment, and the favorite item needs the student to have one.
export function isStudentGrowthFieldApplicable(
  field: StudentGrowthEditField,
  student: StudentGrowthEditStudent,
  tier: number | null,
): boolean {
  switch (field) {
    case "skillEx":
      return student.exSkillMaxLevel != null;
    case "weaponLevel":
    case "abilityHp":
    case "abilityAtk":
    case "abilityHeal":
      return (tier ?? 0) > 5;
    case "equip1":
    case "equip1Level":
      return student.equipments[0] != null;
    case "equip2":
    case "equip2Level":
      return student.equipments[1] != null;
    case "equip3":
    case "equip3Level":
      return student.equipments[2] != null;
    case "equipSpecial":
      return student.gearAvailable;
    default:
      return true;
  }
}

// Checks the values of one student. The same function runs on the screen while typing and on the server before a save,
// so the two cannot disagree. An empty value (null) is "not entered" and always passes.
export function validateStudentGrowthEdit(
  values: StudentGrowthEditValues,
  student: StudentGrowthEditStudent,
  equipmentLimits: readonly StudentGrowthEquipmentLimit[],
  language: SiteLanguage = "ko",
): StudentGrowthEditError[] {
  const t = validationMessages[language];
  const errors: StudentGrowthEditError[] = [];
  for (const field of STUDENT_GROWTH_EDIT_FIELDS) {
    const value = values[field];
    if (value == null) continue;
    const range = STUDENT_GROWTH_EDIT_RANGES[field];
    const label = studentGrowthFieldLabel(field, language);
    if (field === "skillEx") {
      const message = getExSkillLevelError(value, student.exSkillMaxLevel, language);
      if (message) errors.push({ field, message, max: student.exSkillMaxLevel ?? undefined });
      continue;
    }
    if (!Number.isInteger(value)) {
      errors.push({ field, message: t.integer({ label }) });
      continue;
    }
    if (field === "tier") {
      if (value < student.initialTier || value > range.max) {
        errors.push({
          field,
          message: t.tierRange({ initialTier: student.initialTier, maxWeaponTier: range.max - 5 }),
        });
      }
      continue;
    }
    if (field === "weaponLevel") {
      const max = getWeaponLevelMaxByTier(values.tier);
      if (value < range.min || value > max) {
        errors.push({
          field,
          max,
          message: max === 0 ? t.weaponBeforeEquip : t.weaponMax({ weaponTier: (values.tier ?? 0) - 5, max }),
        });
      }
      continue;
    }
    if (field === "abilityHp" || field === "abilityAtk" || field === "abilityHeal") {
      if (!isStudentGrowthFieldApplicable(field, student, values.tier)) {
        if (value > 0) errors.push({ field, max: 0, message: t.abilityBeforeEquip });
        continue;
      }
    } else if (!isStudentGrowthFieldApplicable(field, student, values.tier)) {
      errors.push({ field, message: t.notApplicable({ label }) });
      continue;
    }
    const slot = STUDENT_GROWTH_EQUIPMENT_SLOTS.find((candidate) => candidate.levelField === field);
    if (slot) {
      const max = getEquipmentLevelMax(equipmentLimits, student.equipments[slot.index], values[slot.tierField]);
      if (max == null) {
        errors.push({ field, message: t.equipmentUnknown({ slot: slot.index + 1 }) });
      } else if (value < range.min || value > max) {
        errors.push({ field, max, message: t.equipmentRange({ slot: slot.index + 1, min: range.min, max }) });
      }
      continue;
    }
    if (value < range.min || value > range.max) {
      errors.push({ field, max: range.max, message: t.range({ label, min: range.min, max: range.max }) });
    }
  }
  return errors;
}
