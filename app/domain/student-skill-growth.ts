import {
  calculateSkillStepResourceItems,
  type GrowthResourceItem,
  type SkillCostStudent,
} from "~/domain/growth-resource";
import { EX_SKILL_MAX_LEVEL } from "~/domain/student-skill-configuration";
import type { ResourceTypeEnum, StudentSkillTypeEnum } from "~/graphql/graphql";
import type { GameTextLanguage } from "~/lib/game-text";

/** The skill slot a unique weapon stage enhances, and the weapon star (stage) that enhances it. */
export type WeaponSkillEnhancement = { slot: StudentSkillTypeEnum; stage: number };

type WeaponStage = { stage: number; unlocked: boolean; learnSkillSlot: StudentSkillTypeEnum | null };

/**
 * The first unlocked unique weapon stage that enhances a skill (BAQL `weapon.stages[].learnSkillSlot`), or null when no
 * stage does. Today every student's stage 2 enhances the 강화 스킬, but the slot and stage are read, not assumed.
 */
export function findWeaponSkillEnhancement(stages: readonly WeaponStage[] | null | undefined): WeaponSkillEnhancement | null {
  const stage = [...(stages ?? [])]
    .filter((candidate) => candidate.unlocked && candidate.learnSkillSlot !== null)
    .sort((a, b) => a.stage - b.stage)[0];
  return stage?.learnSkillSlot ? { slot: stage.learnSkillSlot, stage: stage.stage } : null;
}

/** One item of a skill level-up, with what the screen shows and orders it by. */
export type SkillStepMaterial = {
  uid: string;
  type: ResourceTypeEnum;
  rarity: number;
  subCategory: string | null;
  amount: number;
  name: string;
  /** Set on the English site when the name is not in English. */
  nameLanguage?: GameTextLanguage;
};

/** A level-up's key: `ex2`–`ex6` for the EX skill, `normal2`–`normal10` for the other skills, which share one table. */
export type SkillStepKey = `${"ex" | "normal"}${number}`;

/**
 * The materials of every skill level-up of one student, by step key, or `failed` when they could not be read. A step
 * missing from `steps` could not be read either (its cost row or an item's name was missing).
 */
export type StudentSkillStepMaterials =
  | { status: "available"; steps: Partial<Record<SkillStepKey, SkillStepMaterial[]>> }
  | { status: "failed" };

/** What a skill row's 재료 panel shows for its selected level. */
export type SkillMaterialsView =
  | { kind: "items"; fromLevel: number; toLevel: number; items: SkillStepMaterial[] }
  | { kind: "failed"; fromLevel: number; toLevel: number };

const EX_STEP_LEVELS = [2, 3, 4, 5, EX_SKILL_MAX_LEVEL] as const;
const NORMAL_STEP_LEVELS = [2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** BAQL `Item.subCategory` of the skill books: 전술 교육 BD, and 기술 노트 with the 비의서. */
const SKILL_BOOK_SUB_CATEGORIES = new Set(["cd_item", "book_item"]);

export function getSkillStepKey(slot: StudentSkillTypeEnum, level: number): SkillStepKey {
  return `${slot === "ex" ? "ex" : "normal"}${level}`;
}

/**
 * The materials to raise a skill of `slot` to `level`: the single level-up into it, or with `cumulative` every level-up
 * from level 1. No level-up leads into level 1, where every skill starts, so it shows the first one (1 → 2). A range
 * with a level-up that could not be read is failed, never a partial sum.
 */
export function selectSkillMaterials(
  materials: StudentSkillStepMaterials,
  slot: StudentSkillTypeEnum,
  level: number,
  cumulative: boolean,
): SkillMaterialsView {
  const toLevel = Math.max(level, 2);
  const fromLevel = cumulative ? 1 : toLevel - 1;
  const failed = { kind: "failed", fromLevel, toLevel } as const;
  if (materials.status === "failed") return failed;

  const items = new Map<string, SkillStepMaterial>();
  for (let step = fromLevel + 1; step <= toLevel; step += 1) {
    const stepItems = materials.steps[getSkillStepKey(slot, step)];
    if (!stepItems || stepItems.length === 0) return failed;
    for (const item of stepItems) {
      const key = `${item.type}:${item.uid}`;
      items.set(key, { ...item, amount: item.amount + (items.get(key)?.amount ?? 0) });
    }
  }
  return { kind: "items", fromLevel, toLevel, items: [...items.values()].sort(compareSkillMaterials) };
}

/** Skill books first, then the other materials, each from the highest rarity. */
function compareSkillMaterials(a: SkillStepMaterial, b: SkillStepMaterial): number {
  return (
    Number(isSkillBook(b)) - Number(isSkillBook(a)) ||
    b.rarity - a.rarity ||
    a.uid.localeCompare(b.uid, "en", { numeric: true })
  );
}

function isSkillBook(item: SkillStepMaterial): boolean {
  return item.subCategory !== null && SKILL_BOOK_SUB_CATEGORIES.has(item.subCategory);
}

type ResourceMetadata = { name: string; rarity: number; type: ResourceTypeEnum; subCategory: string | null };

/**
 * Every level-up's materials from a student's skill cost table, named by `findMetadata`. A step whose cost row is
 * missing, or one of whose items has no name, is left out, so the screen shows it as not read instead of an id.
 */
export function buildSkillStepMaterials(
  skillCost: SkillCostStudent,
  findMetadata: (item: GrowthResourceItem) => ResourceMetadata | undefined,
): Partial<Record<SkillStepKey, SkillStepMaterial[]>> {
  const steps: Partial<Record<SkillStepKey, SkillStepMaterial[]>> = {};
  const entries = [
    ...EX_STEP_LEVELS.map((level) => ["ex", level] as const),
    ...NORMAL_STEP_LEVELS.map((level) => ["normal", level] as const),
  ];
  for (const [prefix, level] of entries) {
    const items = calculateSkillStepResourceItems(skillCost, prefix, level);
    if (!items || items.length === 0) continue;
    const named: SkillStepMaterial[] = [];
    for (const item of items) {
      const metadata = findMetadata(item);
      if (!metadata?.name) break;
      const { name, rarity, type, subCategory } = metadata;
      named.push({ uid: item.uid, type, rarity, subCategory, amount: item.amount, name });
    }
    if (named.length === items.length) steps[`${prefix}${level}`] = named;
  }
  return steps;
}

/** Puts the names `nameOf` gives on the materials, for the English site. */
export function nameSkillStepMaterials(
  materials: StudentSkillStepMaterials,
  nameOf: (material: SkillStepMaterial) => { name: string; nameLanguage?: GameTextLanguage },
): StudentSkillStepMaterials {
  if (materials.status === "failed") return materials;
  const steps = Object.entries(materials.steps).map(([key, items]) => [
    key,
    items?.map((item) => {
      const { name, nameLanguage } = nameOf(item);
      return { ...item, name, ...(nameLanguage ? { nameLanguage } : {}) };
    }),
  ]);
  return { status: "available", steps: Object.fromEntries(steps) };
}
