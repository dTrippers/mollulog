import { EX_SKILL_MAX_LEVEL } from "~/domain/student-skill-configuration";
import {
  ABILITY_RELEASE_COST_BANDS,
  ABILITY_RELEASE_WB_UIDS,
  TARGET_ABILITY_RELEASE_WB_UIDS,
} from "~/domain/student-growth-state";
import {
  calculateEquipmentTierUpExp,
  calculateWeaponLevelUpExp,
  emptyWeaponExpByBonusFamily,
  WEAPON_EXP_BONUS_FAMILIES,
  type WeaponExpByBonusFamily,
} from "~/domain/growth-material-exp";
import { ResourceTypeEnum } from "~/graphql/graphql";
import type { GameTextLanguage } from "~/lib/game-text";
import type { SiteLanguage } from "~/lib/site-language";

export type GrowthResourceSource = "level" | "skill" | "equipment" | "tier" | "gear" | "relationship" | "ability";

export type GrowthResourceItem = {
  uid: string;
  type: ResourceTypeEnum;
  rarity: number;
  amount: number;
  name?: string;
  /** Set on the English site when the name is not in English. */
  nameLanguage?: GameTextLanguage;
  category?: string | null;
  subCategory?: string | null;
  source: GrowthResourceSource;
  /**
   * The amount per growth item, set only when the item merges amounts of more than one growth item; it then adds up
   * to `amount`. Read it through `getGrowthResourceAmountsBySource`, which also covers single-source items.
   */
  amountsBySource?: Partial<Record<GrowthResourceSource, number>>;
};

export type GrowthResourceKindInput = {
  uid: string;
  type?: ResourceTypeEnum | string | null;
  category?: string | null;
  subCategory?: string | null;
  source?: GrowthResourceSource | null;
};

export type StudentGrowthResourceRequirements = {
  items: GrowthResourceItem[];
  characterExp: number;
  /** Enhancement-stone EXP, assuming every tier is leveled to its max. */
  equipmentExp: number;
  /** Unique-weapon EXP, grouped by the material family that gives the weapon bonus EXP. */
  weaponExp: WeaponExpByBonusFamily;
  credit: number;
  skillUnavailable: boolean;
};

export type RelationshipGiftResourceInput = {
  items: Record<string, number>;
};

export type StudentRelationshipGiftResourceInput = RelationshipGiftResourceInput & {
  studentId: string;
};

export type RelationshipGiftResourceMetadata = {
  uid: string;
  name?: string;
  rarity: number;
  type: ResourceTypeEnum;
  category?: string | null;
  subCategory?: string | null;
};

export type AggregatedGrowthResourceRequirements = {
  items: GrowthResourceItem[];
  characterExp: number;
  equipmentExp: number;
  weaponExp: WeaponExpByBonusFamily;
  credit: number;
  skillUnavailable: boolean;
};

export type GrowthResourceStudentInput = {
  uid: string;
  isRecruited?: boolean;
  hasGear?: boolean;
  initialTier: number;
  tier: number | null;
  level: number | null;
  skillEx: number | null;
  skillNormal: number | null;
  skillEnhanced: number | null;
  skillSub: number | null;
  equip1: number | null;
  equip2: number | null;
  equip3: number | null;
  equipSpecial: number | null;
  weaponLevel?: number | null;
  abilityHp?: number | null;
  abilityAtk?: number | null;
  abilityHeal?: number | null;
  targetLevel: number | null;
  targetWeaponLevel?: number | null;
  targetAbilityHp?: number | null;
  targetAbilityAtk?: number | null;
  targetAbilityHeal?: number | null;
  targetSkillEx: number | null;
  targetSkillNormal: number | null;
  targetSkillEnhanced: number | null;
  targetSkillSub: number | null;
  targetEquip1: number | null;
  targetEquip2: number | null;
  targetEquip3: number | null;
  targetEquipSpecial: number | null;
  targetTier: number | null;
};

type MutableRequirements = {
  items: Map<string, GrowthResourceItem>;
  characterExp: number;
  credit: number;
  skillUnavailable: boolean;
};

type GrowthResourceLogger = {
  error(message: string, error?: unknown, context?: Record<string, unknown>): void;
};

type GrowthResourceCalculationOptions = {
  logger?: GrowthResourceLogger;
};

export type SkillCostItem = {
  amount: number;
  item: {
    uid: string;
    rarity: number;
    category?: string | null;
    subCategory?: string | null;
  };
};

export type SkillCostLevelKey =
  | "ex2"
  | "ex3"
  | "ex4"
  | "ex5"
  | "ex6"
  | "normal2"
  | "normal3"
  | "normal4"
  | "normal5"
  | "normal6"
  | "normal7"
  | "normal8"
  | "normal9";

export type SkillCostStudent = {
  uid: string;
} & Partial<Record<SkillCostLevelKey, SkillCostItem[]>>;

export type ItemMetadata = {
  uid: string;
  name: string;
  rarity: number;
  type: ResourceTypeEnum;
  category?: string | null;
  subCategory?: string | null;
};

export type EquipmentMetadata = {
  uid: string;
  name: string;
  rarity: number;
  type: ResourceTypeEnum;
  category?: string | null;
};

export type StudentGearData = {
  name: string;
  growthItems: {
    gearTier: number;
    amount: number;
    item: ItemMetadata;
  }[];
};

const CHARACTER_TOTAL_EXP_BY_LEVEL: Record<number, number> = {
  1: 0,
  2: 10,
  3: 35,
  4: 75,
  5: 130,
  6: 200,
  7: 275,
  8: 355,
  9: 445,
  10: 540,
  11: 645,
  12: 760,
  13: 890,
  14: 1035,
  15: 1195,
  16: 1370,
  17: 1555,
  18: 1755,
  19: 1970,
  20: 2200,
  21: 2585,
  22: 3010,
  23: 3490,
  24: 4025,
  25: 4605,
  26: 5240,
  27: 6025,
  28: 6870,
  29: 7765,
  30: 8690,
  31: 9665,
  32: 10675,
  33: 11770,
  34: 12935,
  35: 14185,
  36: 15520,
  37: 16945,
  38: 18490,
  39: 20115,
  40: 21800,
  41: 23535,
  42: 25335,
  43: 27310,
  44: 29475,
  45: 31845,
  46: 34430,
  47: 37245,
  48: 40310,
  49: 43650,
  50: 47295,
  51: 51280,
  52: 55645,
  53: 60435,
  54: 65700,
  55: 71495,
  56: 77880,
  57: 84920,
  58: 92685,
  59: 101250,
  60: 110695,
  61: 121105,
  62: 132570,
  63: 145185,
  64: 159050,
  65: 174270,
  66: 190955,
  67: 209220,
  68: 229185,
  69: 250975,
  70: 274720,
  71: 300420,
  72: 328075,
  73: 357685,
  74: 389250,
  75: 422770,
  76: 458245,
  77: 495675,
  78: 535060,
  79: 574445,
  80: 613830,
  81: 653215,
  82: 692600,
  83: 731985,
  84: 771370,
  85: 814665,
  86: 866930,
  87: 936130,
  88: 1020550,
  89: 1123540,
  90: 1249185,
};

export const CHARACTER_EXP_REPORTS = [
  { uid: "13", exp: 10000, rarity: 4 },
  { uid: "12", exp: 2000, rarity: 3 },
  { uid: "11", exp: 500, rarity: 2 },
  { uid: "10", exp: 50, rarity: 1 },
] as const;

const EQUIPMENT_BLUEPRINT_BASE_UID = {
  hat: 100999,
  gloves: 101999,
  shoes: 102999,
  bag: 103999,
  badge: 104999,
  hairpin: 105999,
  charm: 106999,
  watch: 107999,
  necklace: 108999,
} as const;

export const UNIVERSAL_EQUIPMENT_BLUEPRINT_TYPE_BY_UID = {
  "501000": "hat",
  "502000": "gloves",
  "503000": "shoes",
  "504000": "bag",
  "505000": "badge",
  "506000": "hairpin",
  "507000": "charm",
  "508000": "watch",
  "509000": "necklace",
} as const;

export type EquipmentTypeKey =
  | "hat"
  | "gloves"
  | "shoes"
  | "bag"
  | "badge"
  | "hairpin"
  | "charm"
  | "watch"
  | "necklace";

export const EQUIPMENT_TYPE_ORDER: readonly string[] = [
  "hat",
  "gloves",
  "shoes",
  "bag",
  "badge",
  "hairpin",
  "charm",
  "watch",
  "necklace",
];

export const EQUIPMENT_BLUEPRINT_CHOICE_BOX_UID_BY_TIER: Record<number, string> = {
  2: "150028",
  3: "150029",
  4: "150030",
  5: "150031",
  6: "150032",
  7: "150033",
  8: "150041",
  9: "150045",
  10: "150048",
};

const EQUIPMENT_BLUEPRINT_CHOICE_BOX_TIER_BY_UID = Object.fromEntries(
  Object.entries(EQUIPMENT_BLUEPRINT_CHOICE_BOX_UID_BY_TIER).map(([tier, uid]) => [uid, Number(tier)]),
) as Record<string, number>;

const SKILL_MATERIAL_CHOICE_BOX_UIDS_BY_KIND = {
  techNote: {
    1: "150000",
    2: "150001",
    3: "150002",
    4: "150003",
  },
  bd: {
    1: "150004",
    2: "150005",
    3: "150006",
    4: "150007",
  },
} as const;

const SKILL_MATERIAL_CHOICE_BOX_BY_UID = Object.fromEntries(
  Object.entries(SKILL_MATERIAL_CHOICE_BOX_UIDS_BY_KIND).flatMap(([kind, uidsByRarity]) =>
    Object.entries(uidsByRarity).map(([rarity, uid]) => [uid, { kind, rarity: Number(rarity) }]),
  ),
) as Record<string, { kind: keyof typeof SKILL_MATERIAL_CHOICE_BOX_UIDS_BY_KIND; rarity: number }>;

export const EQUIPMENT_TYPE_LABELS: Record<string, string> = {
  hat: "모자",
  gloves: "장갑",
  shoes: "신발",
  bag: "가방",
  badge: "배지",
  hairpin: "헤어핀",
  charm: "부적",
  watch: "시계",
  necklace: "목걸이",
};

const EQUIPMENT_UID_PREFIX_TO_TYPE = Object.fromEntries(
  Object.entries(EQUIPMENT_BLUEPRINT_BASE_UID).map(([type, baseUid]) => [Math.floor(baseUid / 1000) + 1, type]),
) as Record<number, string>;

export function getEquipmentTypeKey(uid: string): string | null {
  const prefix = Math.floor(Number(uid) / 1000);
  return EQUIPMENT_UID_PREFIX_TO_TYPE[prefix] ?? null;
}

export function getUniversalEquipmentBlueprintTypeKey(uid: string): EquipmentTypeKey | null {
  return (
    UNIVERSAL_EQUIPMENT_BLUEPRINT_TYPE_BY_UID[uid as keyof typeof UNIVERSAL_EQUIPMENT_BLUEPRINT_TYPE_BY_UID] ?? null
  );
}

export function getUniversalEquipmentBlueprintUid(typeKey: string): string | null {
  const entry = Object.entries(UNIVERSAL_EQUIPMENT_BLUEPRINT_TYPE_BY_UID).find(([, value]) => value === typeKey);
  return entry?.[0] ?? null;
}

export function isUniversalEquipmentBlueprintUid(uid: string): boolean {
  return getUniversalEquipmentBlueprintTypeKey(uid) !== null;
}

export function getEquipmentTypeOrder(uid: string): number {
  const typeKey = getEquipmentTypeKey(uid) ?? getUniversalEquipmentBlueprintTypeKey(uid);
  const index = typeKey ? EQUIPMENT_TYPE_ORDER.indexOf(typeKey as EquipmentTypeKey) : -1;
  return index === -1 ? EQUIPMENT_TYPE_ORDER.length : index;
}

export function getEquipmentTier(uid: string): number {
  return (Number(uid) % 1000) + 1;
}

export function getEquipmentTierLabel(uid: string): string | null {
  if (getEquipmentTypeKey(uid) === null) {
    return null;
  }

  return `T${getEquipmentTier(uid)}`;
}

export function getEquipmentResourceTierLabel(uid: string): string | null {
  const equipmentTierLabel = getEquipmentTierLabel(uid);
  if (equipmentTierLabel !== null) {
    return equipmentTierLabel;
  }

  const choiceBoxTier = getEquipmentBlueprintChoiceBoxTier(uid);
  return choiceBoxTier === null ? null : `T${choiceBoxTier}`;
}

export function getEquipmentBlueprintChoiceBoxTier(uid: string): number | null {
  return EQUIPMENT_BLUEPRINT_CHOICE_BOX_TIER_BY_UID[uid] ?? null;
}

export function getEquipmentBlueprintChoiceBoxUid(tier: number): string | null {
  return EQUIPMENT_BLUEPRINT_CHOICE_BOX_UID_BY_TIER[tier] ?? null;
}

export function getSkillMaterialChoiceBoxKindOrder(uid: string): number | null {
  const choiceBox = SKILL_MATERIAL_CHOICE_BOX_BY_UID[uid];
  if (!choiceBox) {
    return null;
  }

  return choiceBox.kind === "bd" ? GROWTH_RESOURCE_KIND_ORDER.bd : GROWTH_RESOURCE_KIND_ORDER.techNote;
}

export function getSkillMaterialChoiceBoxRarity(uid: string): number | null {
  return SKILL_MATERIAL_CHOICE_BOX_BY_UID[uid]?.rarity ?? null;
}

export function getSkillMaterialChoiceBoxUid(kindOrder: number, rarity: number): string | null {
  if (kindOrder === GROWTH_RESOURCE_KIND_ORDER.bd) {
    return (
      SKILL_MATERIAL_CHOICE_BOX_UIDS_BY_KIND.bd[rarity as keyof typeof SKILL_MATERIAL_CHOICE_BOX_UIDS_BY_KIND.bd] ??
      null
    );
  }

  if (kindOrder === GROWTH_RESOURCE_KIND_ORDER.techNote) {
    return (
      SKILL_MATERIAL_CHOICE_BOX_UIDS_BY_KIND.techNote[
        rarity as keyof typeof SKILL_MATERIAL_CHOICE_BOX_UIDS_BY_KIND.techNote
      ] ?? null
    );
  }

  return null;
}

export function getSkillMaterialResourceChoiceBoxUid(
  item: Pick<GrowthResourceItem, "uid" | "rarity"> & Partial<Pick<GrowthResourceItem, "subCategory">>,
): string | null {
  if (getSkillMaterialChoiceBoxKindOrder(item.uid) !== null) {
    return null;
  }

  if (item.uid === "9998" || item.uid === "9999") {
    return null;
  }

  const itemUid = Number(item.uid);
  if (item.subCategory === "cd_item" || isUidInRange(itemUid, 3000, 3999)) {
    return getSkillMaterialChoiceBoxUid(GROWTH_RESOURCE_KIND_ORDER.bd, item.rarity);
  }

  if (item.subCategory === "book_item" || isUidInRange(itemUid, 4000, 4999)) {
    return getSkillMaterialChoiceBoxUid(GROWTH_RESOURCE_KIND_ORDER.techNote, item.rarity);
  }

  return null;
}

const EQUIPMENT_TIER_RECIPE: Record<number, readonly { tier: number; amount: number }[]> = {
  2: [{ tier: 2, amount: 15 }],
  3: [{ tier: 3, amount: 20 }],
  4: [
    { tier: 4, amount: 30 },
    { tier: 2, amount: 10 },
  ],
  5: [
    { tier: 5, amount: 35 },
    { tier: 3, amount: 20 },
    { tier: 2, amount: 15 },
  ],
  6: [
    { tier: 6, amount: 40 },
    { tier: 4, amount: 15 },
    { tier: 3, amount: 5 },
  ],
  7: [
    { tier: 7, amount: 40 },
    { tier: 5, amount: 15 },
    { tier: 4, amount: 5 },
  ],
  8: [
    { tier: 8, amount: 40 },
    { tier: 6, amount: 15 },
    { tier: 5, amount: 5 },
  ],
  9: [
    { tier: 9, amount: 50 },
    { tier: 7, amount: 15 },
    { tier: 6, amount: 10 },
  ],
  10: [
    { tier: 10, amount: 60 },
    { tier: 8, amount: 20 },
    { tier: 7, amount: 10 },
  ],
};

const EX_SKILL_LEVELS = [2, 3, 4, 5, EX_SKILL_MAX_LEVEL] as const;
const NORMAL_SKILL_LEVELS = [2, 3, 4, 5, 6, 7, 8, 9] as const;

// BAQL currently omits non-EX level 10 materials. 9->10 uses Secret Tech Sheet, not Secret Tech Sheet Piece.
const SECRET_TECH_SHEET = {
  uid: "9999",
  rarity: 4,
};

const TIER_UP_ELEPH_REQUIREMENTS: Record<number, number> = {
  2: 30,
  3: 80,
  4: 100,
  5: 120,
  6: 0,
  7: 120,
  8: 180,
  9: 200,
};

export function calculateCharacterExpDifference(currentLevel: number, targetLevel: number): number {
  const currentTotalExp = CHARACTER_TOTAL_EXP_BY_LEVEL[currentLevel];
  const targetTotalExp = CHARACTER_TOTAL_EXP_BY_LEVEL[targetLevel];
  if (currentTotalExp == null || targetTotalExp == null) {
    return 0;
  }
  return Math.max(0, targetTotalExp - currentTotalExp);
}

export function calculateLevelRequiredExp(student: Pick<GrowthResourceStudentInput, "level" | "targetLevel">): number {
  if (student.level == null || student.targetLevel == null || student.targetLevel <= student.level) {
    return 0;
  }

  return calculateCharacterExpDifference(student.level, student.targetLevel);
}

export function breakdownCharacterExpToBooks(exp: number): GrowthResourceItem[] {
  if (exp <= 0) {
    return [];
  }

  const bestCounts = findBestExpBookCounts(exp);
  const resources: GrowthResourceItem[] = [];
  for (const [index, book] of CHARACTER_EXP_REPORTS.entries()) {
    const amount = bestCounts[index];
    if (amount <= 0) {
      continue;
    }

    resources.push({
      uid: book.uid,
      type: ResourceTypeEnum.Item,
      rarity: book.rarity,
      amount,
      source: "level",
    });
  }

  return resources;
}

export function calculateLevelResourceItems(
  student: Pick<GrowthResourceStudentInput, "level" | "targetLevel">,
): GrowthResourceItem[] {
  if (student.level == null || student.targetLevel == null || student.targetLevel <= student.level) {
    return [];
  }

  return breakdownCharacterExpToBooks(calculateLevelRequiredExp(student));
}

export function calculateTierResourceItems(
  student: Pick<GrowthResourceStudentInput, "uid" | "initialTier" | "tier" | "targetTier">,
): GrowthResourceItem[] {
  const currentTier = normalizeCurrentTierForCalculation(student);
  if (currentTier == null || student.targetTier == null || student.targetTier <= currentTier) {
    return [];
  }

  const requiredEleph = Math.max(
    0,
    calculateCumulativeTierEleph(student.initialTier, student.targetTier) -
      calculateCumulativeTierEleph(student.initialTier, currentTier),
  );
  if (requiredEleph <= 0) {
    return [];
  }

  return [
    {
      uid: student.uid,
      type: ResourceTypeEnum.Item,
      rarity: 1,
      amount: requiredEleph,
      source: "tier",
    },
  ];
}

export function calculateEquipmentResourceItems(
  student: Pick<
    GrowthResourceStudentInput,
    "equip1" | "targetEquip1" | "equip2" | "targetEquip2" | "equip3" | "targetEquip3"
  >,
  equipmentSlots: string[],
): GrowthResourceItem[] {
  const items = new Map<string, GrowthResourceItem>();

  accumulateEquipmentSlot(items, equipmentSlots[0], student.equip1, student.targetEquip1);
  accumulateEquipmentSlot(items, equipmentSlots[1], student.equip2, student.targetEquip2);
  accumulateEquipmentSlot(items, equipmentSlots[2], student.equip3, student.targetEquip3);

  return Array.from(items.values());
}

/** Enhancement-stone EXP for the three equipment slots, assuming every tier is leveled to its max. */
export function calculateEquipmentRequiredExp(
  student: Pick<
    GrowthResourceStudentInput,
    "equip1" | "targetEquip1" | "equip2" | "targetEquip2" | "equip3" | "targetEquip3"
  >,
): number {
  return (
    calculateEquipmentTierUpExp(student.equip1, student.targetEquip1) +
    calculateEquipmentTierUpExp(student.equip2, student.targetEquip2) +
    calculateEquipmentTierUpExp(student.equip3, student.targetEquip3)
  );
}

export function calculateWeaponRequiredExp(
  student: Pick<GrowthResourceStudentInput, "weaponLevel" | "targetWeaponLevel">,
): number {
  return calculateWeaponLevelUpExp(student.weaponLevel, student.targetWeaponLevel);
}

export function calculateGearResourceItems(
  student: Pick<GrowthResourceStudentInput, "equipSpecial" | "targetEquipSpecial">,
  gearData: StudentGearData | null,
): GrowthResourceItem[] {
  if (
    !gearData ||
    student.equipSpecial == null ||
    student.targetEquipSpecial == null ||
    student.targetEquipSpecial <= student.equipSpecial
  ) {
    return [];
  }

  const items = new Map<string, GrowthResourceItem>();

  for (const growthItem of gearData.growthItems) {
    if (growthItem.gearTier <= student.equipSpecial || growthItem.gearTier > student.targetEquipSpecial) {
      continue;
    }

    const existing = items.get(growthItem.item.uid);
    if (existing) {
      existing.amount += growthItem.amount;
      continue;
    }

    items.set(growthItem.item.uid, {
      uid: growthItem.item.uid,
      type: growthItem.item.type,
      rarity: growthItem.item.rarity,
      amount: growthItem.amount,
      name: growthItem.item.name,
      category: growthItem.item.category ?? null,
      subCategory: growthItem.item.subCategory ?? null,
      source: "gear",
    });
  }

  return Array.from(items.values());
}

export function hasCompleteExLevelSixCosts(costs: SkillCostStudent["ex6"]): boolean {
  return costs?.length === 3 &&
    new Set(costs.map(({ item }) => item.uid)).size === 3 &&
    costs.every(({ amount }) => Number.isSafeInteger(amount) && amount > 0);
}

export function calculateSkillResourceItems(
  student: GrowthResourceStudentInput,
  skillCost: SkillCostStudent,
): GrowthResourceItem[] {
  const items = new Map<string, GrowthResourceItem>();

  accumulateSkillRange(items, skillCost, "ex", student.skillEx, student.targetSkillEx);
  accumulateSkillRange(items, skillCost, "normal", student.skillNormal, student.targetSkillNormal);
  accumulateSkillRange(items, skillCost, "normal", student.skillEnhanced, student.targetSkillEnhanced);
  accumulateSkillRange(items, skillCost, "normal", student.skillSub, student.targetSkillSub);

  return Array.from(items.values());
}

/**
 * The items one skill level-up takes, from `level - 1` to `level`: none for level 1, the 비의서 for level 10 of a
 * normal skill, else the cost table's row for that level. Null when the table has no items for that level, which no
 * student's real table lacks, so a caller shows it as a failed read rather than a free level-up.
 */
export function calculateSkillStepResourceItems(
  skillCost: SkillCostStudent,
  prefix: "ex" | "normal",
  level: number,
): GrowthResourceItem[] | null {
  if (level <= 1) return [];
  const levels: readonly number[] = prefix === "ex" ? EX_SKILL_LEVELS : [...NORMAL_SKILL_LEVELS, 10];
  if (!levels.includes(level)) return null;
  if (!(prefix === "normal" && level === 10) && !skillCost[`${prefix}${level}` as SkillCostLevelKey]?.length) {
    return null;
  }

  const items = new Map<string, GrowthResourceItem>();
  accumulateSkillRange(items, skillCost, prefix, level - 1, level);
  return Array.from(items.values());
}

export type AbilityReleaseRequirements = {
  items: GrowthResourceItem[];
  credit: number;
  unavailable: boolean;
};

type AbilityReleaseArtifactItem = SkillCostItem["item"];

export function calculateAbilityReleaseRequirements(
  student: Pick<
    GrowthResourceStudentInput,
    "abilityHp" | "targetAbilityHp" | "abilityAtk" | "targetAbilityAtk" | "abilityHeal" | "targetAbilityHeal"
  >,
  skillCost: SkillCostStudent,
): AbilityReleaseRequirements {
  const artifactItemsByRarity = getAbilityReleaseArtifactItemsByRarity(skillCost);
  const items = new Map<string, GrowthResourceItem>();
  let unavailable = false;

  for (const { current, target, wbUid } of [
    {
      current: student.abilityHp,
      target: student.targetAbilityHp,
      wbUid: TARGET_ABILITY_RELEASE_WB_UIDS.targetAbilityHp,
    },
    {
      current: student.abilityAtk,
      target: student.targetAbilityAtk,
      wbUid: TARGET_ABILITY_RELEASE_WB_UIDS.targetAbilityAtk,
    },
    {
      current: student.abilityHeal,
      target: student.targetAbilityHeal,
      wbUid: TARGET_ABILITY_RELEASE_WB_UIDS.targetAbilityHeal,
    },
  ]) {
    if (!hasTargetIncrease(current, target)) {
      continue;
    }

    for (const band of ABILITY_RELEASE_COST_BANDS) {
      const levelCount = countOverlappingLevels(current as number, target as number, band.minLevel, band.maxLevel);
      if (levelCount <= 0) {
        continue;
      }

      const artifactItem = artifactItemsByRarity.get(band.artifactRarity);
      if (!artifactItem) {
        unavailable = true;
      } else {
        addGrowthResourceItemToMap(items, {
          uid: artifactItem.uid,
          type: ResourceTypeEnum.Item,
          rarity: artifactItem.rarity,
          amount: band.artifactAmount * levelCount,
          category: artifactItem.category ?? null,
          subCategory: artifactItem.subCategory ?? null,
          source: "ability",
        });
      }

      addGrowthResourceItemToMap(items, {
        uid: wbUid,
        type: ResourceTypeEnum.Item,
        rarity: 1,
        amount: band.wbAmount * levelCount,
        source: "ability",
      });
    }
  }

  return { items: Array.from(items.values()), credit: 0, unavailable };
}

export function needsSkillResources(student: GrowthResourceStudentInput): boolean {
  return (
    hasTargetIncrease(student.skillEx, student.targetSkillEx) ||
    hasTargetIncrease(student.skillNormal, student.targetSkillNormal) ||
    hasTargetIncrease(student.skillEnhanced, student.targetSkillEnhanced) ||
    hasTargetIncrease(student.skillSub, student.targetSkillSub) ||
    hasTargetIncrease(student.abilityHp, student.targetAbilityHp) ||
    hasTargetIncrease(student.abilityAtk, student.targetAbilityAtk) ||
    hasTargetIncrease(student.abilityHeal, student.targetAbilityHeal)
  );
}

function hasTargetIncrease(current: number | null | undefined, target: number | null | undefined): boolean {
  return current != null && target != null && target > current;
}

export function normalizeStudentGrowthInputForCalculation(
  student: GrowthResourceStudentInput,
): GrowthResourceStudentInput {
  const useMinimumCurrentGrowth = student.isRecruited === false;
  const hasGear = student.hasGear !== false;

  return {
    ...student,
    level: coerceCurrentGrowthValue(student.level, student.targetLevel, 1, useMinimumCurrentGrowth),
    skillEx: coerceCurrentGrowthValue(student.skillEx, student.targetSkillEx, 1, useMinimumCurrentGrowth),
    skillNormal: coerceCurrentGrowthValue(student.skillNormal, student.targetSkillNormal, 1, useMinimumCurrentGrowth),
    skillEnhanced: coerceCurrentGrowthValue(
      student.skillEnhanced,
      student.targetSkillEnhanced,
      1,
      useMinimumCurrentGrowth,
    ),
    skillSub: coerceCurrentGrowthValue(student.skillSub, student.targetSkillSub, 1, useMinimumCurrentGrowth),
    weaponLevel: coerceCurrentGrowthValue(student.weaponLevel, student.targetWeaponLevel, 0, useMinimumCurrentGrowth),
    abilityHp: coerceCurrentGrowthValue(student.abilityHp, student.targetAbilityHp, 0, useMinimumCurrentGrowth),
    abilityAtk: coerceCurrentGrowthValue(student.abilityAtk, student.targetAbilityAtk, 0, useMinimumCurrentGrowth),
    abilityHeal: coerceCurrentGrowthValue(student.abilityHeal, student.targetAbilityHeal, 0, useMinimumCurrentGrowth),
    equip1: coerceCurrentGrowthValue(student.equip1, student.targetEquip1, 1, useMinimumCurrentGrowth),
    equip2: coerceCurrentGrowthValue(student.equip2, student.targetEquip2, 1, useMinimumCurrentGrowth),
    equip3: coerceCurrentGrowthValue(student.equip3, student.targetEquip3, 1, useMinimumCurrentGrowth),
    equipSpecial: hasGear
      ? coerceCurrentGrowthValue(student.equipSpecial, student.targetEquipSpecial, 1, useMinimumCurrentGrowth)
      : null,
    targetEquipSpecial: hasGear ? student.targetEquipSpecial : null,
  };
}

function coerceCurrentGrowthValue(
  current: number | null | undefined,
  target: number | null | undefined,
  minimum: number,
  forceMinimum: boolean,
): number | null {
  if (forceMinimum) {
    if (target == null) {
      return null;
    }
    return minimum;
  }

  if (current != null) {
    return current;
  }
  if (target == null) {
    return null;
  }
  return minimum;
}

function normalizeCurrentTierForCalculation(
  student: Pick<GrowthResourceStudentInput, "initialTier" | "tier" | "targetTier">,
): number | null {
  if (student.tier != null) {
    return student.tier;
  }
  if (student.targetTier == null) {
    return null;
  }
  return student.initialTier;
}

function addItems(requirement: MutableRequirements, items: GrowthResourceItem[]) {
  for (const item of items) {
    addGrowthResourceItemToMap(requirement.items, item);
  }
}

/** The amount per growth item of a requirement item; a single-source item has its whole amount under its source. */
export function getGrowthResourceAmountsBySource(
  item: Pick<GrowthResourceItem, "amount" | "source" | "amountsBySource">,
): Partial<Record<GrowthResourceSource, number>> {
  return item.amountsBySource ? { ...item.amountsBySource } : { [item.source]: item.amount };
}

// Merges `item`'s per-source amounts into `existing` before `existing.amount` grows. The field stays absent while
// every merged amount comes from one source, so single-source items keep their shape.
function mergeGrowthResourceAmountsBySource(existing: GrowthResourceItem, item: GrowthResourceItem) {
  const merged = getGrowthResourceAmountsBySource(existing);
  for (const [source, amount] of Object.entries(getGrowthResourceAmountsBySource(item)) as Array<
    [GrowthResourceSource, number]
  >) {
    merged[source] = (merged[source] ?? 0) + amount;
  }
  if (Object.keys(merged).length > 1) {
    existing.amountsBySource = merged;
  }
}

export function addGrowthResourceItemToMap(items: Map<string, GrowthResourceItem>, item: GrowthResourceItem) {
  const resourceKey = `${item.type}:${item.uid}`;
  const existing = items.get(resourceKey);
  if (existing) {
    mergeGrowthResourceAmountsBySource(existing, item);
    existing.amount += item.amount;
    if (existing.name == null && item.name != null) {
      existing.name = item.name;
    }
    if (existing.category == null && item.category != null) {
      existing.category = item.category;
    }
    if (existing.subCategory == null && item.subCategory != null) {
      existing.subCategory = item.subCategory;
    }
    return;
  }
  items.set(resourceKey, copyGrowthResourceItem(item));
}

function copyGrowthResourceItem(item: GrowthResourceItem): GrowthResourceItem {
  return item.amountsBySource ? { ...item, amountsBySource: { ...item.amountsBySource } } : { ...item };
}

// 잠재력 개방 spends one artifact family per student. In the game data (CharacterPotentialStatExcel recipes in
// RecipeIngredientExcel) it is the family of the single artifact in the EX skill's level 2 recipe: checked for all 278
// students whose BAQL skill items include artifacts on 2026-12-20. BAQL has no potential recipe of its own, so a
// student without that artifact (the collaboration students) stays unavailable.
function getAbilityReleaseArtifactItemsByRarity(skillCost: SkillCostStudent): Map<number, AbilityReleaseArtifactItem> {
  const artifactItems = new Map<number, AbilityReleaseArtifactItem>();
  const exLevel2Artifacts = (skillCost.ex2 ?? []).filter(({ item }) => item.subCategory === "artifact");
  if (exLevel2Artifacts.length !== 1) {
    return artifactItems;
  }

  const family = getArtifactFamily(exLevel2Artifacts[0].item.uid);
  for (const levelItems of Object.values(skillCost)) {
    if (!Array.isArray(levelItems)) {
      continue;
    }

    for (const { item } of levelItems) {
      if (item.subCategory === "artifact" && getArtifactFamily(item.uid) === family) {
        artifactItems.set(item.rarity, item);
      }
    }
  }

  return artifactItems;
}

// An artifact family's four tiers share every digit but the last (150 to 153).
function getArtifactFamily(uid: string): number {
  return Math.floor(Number(uid) / 10);
}

function countOverlappingLevels(currentLevel: number, targetLevel: number, bandMin: number, bandMax: number): number {
  const from = Math.max(currentLevel + 1, bandMin);
  const to = Math.min(targetLevel, bandMax);
  return Math.max(0, to - from + 1);
}

function accumulateEquipmentSlot(
  items: Map<string, GrowthResourceItem>,
  equipmentType: string | undefined,
  currentTier: number | null,
  targetTier: number | null,
) {
  if (!equipmentType || currentTier == null || targetTier == null || targetTier <= currentTier) {
    return;
  }

  const baseUid = EQUIPMENT_BLUEPRINT_BASE_UID[equipmentType as keyof typeof EQUIPMENT_BLUEPRINT_BASE_UID];
  if (!baseUid) {
    return;
  }

  for (let tier = currentTier + 1; tier <= targetTier; tier++) {
    const recipe = EQUIPMENT_TIER_RECIPE[tier];
    if (!recipe) {
      continue;
    }

    for (const ingredient of recipe) {
      const uid = String(baseUid + ingredient.tier);
      const existing = items.get(uid);
      if (existing) {
        existing.amount += ingredient.amount;
        continue;
      }

      items.set(uid, {
        uid,
        type: ResourceTypeEnum.Equipment,
        rarity: 1,
        amount: ingredient.amount,
        source: "equipment",
      });
    }
  }
}

function accumulateSkillRange(
  items: Map<string, GrowthResourceItem>,
  skillCost: SkillCostStudent,
  prefix: "ex" | "normal",
  currentLevel: number | null,
  targetLevel: number | null,
) {
  if (currentLevel == null || targetLevel == null || targetLevel <= currentLevel) {
    return;
  }

  const levels = prefix === "ex" ? EX_SKILL_LEVELS : NORMAL_SKILL_LEVELS;
  for (const level of levels) {
    if (level <= currentLevel || level > targetLevel) {
      continue;
    }

    if (prefix === "ex" && level === EX_SKILL_MAX_LEVEL && !hasCompleteExLevelSixCosts(skillCost.ex6)) continue;
    const levelKey = `${prefix}${level}` as SkillCostLevelKey;
    const levelItems = skillCost[levelKey] ?? [];
    for (const levelItem of levelItems) {
      const existing = items.get(levelItem.item.uid);
      if (existing) {
        existing.amount += levelItem.amount;
        continue;
      }

      items.set(levelItem.item.uid, {
        uid: levelItem.item.uid,
        type: ResourceTypeEnum.Item,
        rarity: levelItem.item.rarity,
        amount: levelItem.amount,
        source: "skill",
      });
    }
  }

  if (prefix === "normal" && currentLevel < 10 && targetLevel >= 10) {
    const existing = items.get(SECRET_TECH_SHEET.uid);
    if (existing) {
      existing.amount += 1;
      return;
    }

    items.set(SECRET_TECH_SHEET.uid, {
      uid: SECRET_TECH_SHEET.uid,
      type: ResourceTypeEnum.Item,
      rarity: SECRET_TECH_SHEET.rarity,
      amount: 1,
      source: "skill",
    });
  }
}

function findBestExpBookCounts(exp: number): [number, number, number, number] {
  let best: {
    counts: [number, number, number, number];
    totalBooks: number;
    totalExp: number;
  } | null = null;

  const superiorMax = Math.ceil(exp / CHARACTER_EXP_REPORTS[0].exp);
  const advancedMax = Math.ceil(exp / CHARACTER_EXP_REPORTS[1].exp);

  for (let superior = 0; superior <= superiorMax; superior++) {
    for (let advanced = 0; advanced <= advancedMax; advanced++) {
      const expFromLargeBooks = superior * CHARACTER_EXP_REPORTS[0].exp + advanced * CHARACTER_EXP_REPORTS[1].exp;
      const remainingAfterLargeBooks = Math.max(0, exp - expFromLargeBooks);
      const normalBase = Math.floor(remainingAfterLargeBooks / CHARACTER_EXP_REPORTS[2].exp);

      for (const normal of new Set([normalBase, normalBase + 1])) {
        const expFromMidBooks = expFromLargeBooks + normal * CHARACTER_EXP_REPORTS[2].exp;
        const novice = expFromMidBooks >= exp ? 0 : Math.ceil((exp - expFromMidBooks) / CHARACTER_EXP_REPORTS[3].exp);
        const totalExp = expFromMidBooks + novice * CHARACTER_EXP_REPORTS[3].exp;
        const totalBooks = superior + advanced + normal + novice;

        if (!best || totalBooks < best.totalBooks || (totalBooks === best.totalBooks && totalExp < best.totalExp)) {
          best = {
            counts: [superior, advanced, normal, novice],
            totalBooks,
            totalExp,
          };
        }
      }
    }
  }

  return best?.counts ?? [0, 0, 0, 0];
}

export function calculateCumulativeTierEleph(initialTier: number, targetTier: number): number {
  if (targetTier <= initialTier) {
    return 0;
  }

  let total = 0;
  for (let tier = initialTier + 1; tier <= targetTier; tier++) {
    total += TIER_UP_ELEPH_REQUIREMENTS[tier] ?? 0;
  }
  return total;
}

function applyItemMetadata(items: Map<string, GrowthResourceItem>, metadataMap: Map<string, ItemMetadata>) {
  for (const item of items.values()) {
    const metadata = metadataMap.get(item.uid);
    if (!metadata) {
      continue;
    }

    item.name = metadata.name;
    item.rarity = metadata.rarity;
    item.type = metadata.type;
    item.category = metadata.category ?? null;
    item.subCategory = metadata.subCategory ?? null;
  }
}

function applyEquipmentMetadata(items: Map<string, GrowthResourceItem>, metadataMap: Map<string, EquipmentMetadata>) {
  for (const item of items.values()) {
    const metadata = metadataMap.get(item.uid);
    if (!metadata) {
      continue;
    }

    item.name = metadata.name;
    item.rarity = metadata.rarity;
    item.type = metadata.type;
    item.category = metadata.category ?? null;
    item.subCategory = null;
  }
}

export function sortGrowthResourceItems(items: GrowthResourceItem[]): GrowthResourceItem[] {
  return items.sort((a, b) => {
    const kindOrderA = getResourceKindOrder(a);
    const kindOrderB = getResourceKindOrder(b);
    const kindDelta = compareGrowthResourceKindOrder(kindOrderA, kindOrderB);
    if (kindDelta !== 0) {
      return kindDelta;
    }

    const subKindDelta = getResourceWithinKindOrder(a, kindOrderA) - getResourceWithinKindOrder(b, kindOrderB);
    if (subKindDelta !== 0) {
      return subKindDelta;
    }

    if (shouldSortGrowthResourceKindByUid(kindOrderA) && shouldSortGrowthResourceKindByUid(kindOrderB)) {
      return compareUidAscending(a.uid, b.uid);
    }

    if (a.source === "equipment" && b.source === "equipment") {
      return Number(a.uid) - Number(b.uid);
    }

    if (a.rarity !== b.rarity) {
      return a.rarity - b.rarity;
    }

    return Number(a.uid) - Number(b.uid);
  });
}

export function aggregateGrowthResourceRequirements(
  requirements: StudentGrowthResourceRequirements[],
): AggregatedGrowthResourceRequirements {
  const aggregatedItems = new Map<string, GrowthResourceItem>();
  let characterExp = 0;
  let equipmentExp = 0;
  const weaponExp = emptyWeaponExpByBonusFamily();
  let credit = 0;

  for (const requirement of requirements) {
    characterExp += requirement.characterExp;
    equipmentExp += requirement.equipmentExp;
    for (const family of WEAPON_EXP_BONUS_FAMILIES) {
      weaponExp[family] += requirement.weaponExp[family];
    }
    credit += requirement.credit;
    for (const item of requirement.items) {
      const resourceKey = `${item.type}:${item.uid}`;
      const existing = aggregatedItems.get(resourceKey);
      if (existing) {
        mergeGrowthResourceAmountsBySource(existing, item);
        existing.amount += item.amount;
        existing.name ??= item.name;
        existing.category ??= item.category ?? null;
        existing.subCategory ??= item.subCategory ?? null;
        continue;
      }

      aggregatedItems.set(resourceKey, copyGrowthResourceItem(item));
    }
  }

  return {
    items: sortGrowthResourceItems(Array.from(aggregatedItems.values())),
    characterExp,
    equipmentExp,
    weaponExp,
    credit,
    skillUnavailable: requirements.some((requirement) => requirement.skillUnavailable),
  };
}

export function buildRelationshipGiftResourceRequirements(
  relationships: RelationshipGiftResourceInput[],
  metadata: RelationshipGiftResourceMetadata[],
): StudentGrowthResourceRequirements {
  const quantities = new Map<string, number>();
  for (const relationship of relationships) {
    addRelationshipGiftQuantities(quantities, relationship);
  }
  return buildRelationshipGiftRequirement(quantities, new Map(metadata.map((item) => [item.uid, item])));
}

/**
 * Relationship gift requirements per student, keyed by student UID. A student's gift plan counts here whether or not
 * the student is in the growth planner; together they add up to `buildRelationshipGiftResourceRequirements`.
 */
export function buildRelationshipGiftResourceRequirementsByStudent(
  relationships: StudentRelationshipGiftResourceInput[],
  metadata: RelationshipGiftResourceMetadata[],
): Record<string, StudentGrowthResourceRequirements> {
  const metadataByUid = new Map(metadata.map((item) => [item.uid, item]));
  const quantitiesByStudent = new Map<string, Map<string, number>>();
  for (const relationship of relationships) {
    const quantities = quantitiesByStudent.get(relationship.studentId) ?? new Map<string, number>();
    addRelationshipGiftQuantities(quantities, relationship);
    quantitiesByStudent.set(relationship.studentId, quantities);
  }

  const requirements: Record<string, StudentGrowthResourceRequirements> = {};
  for (const [studentId, quantities] of quantitiesByStudent) {
    if (quantities.size > 0) {
      requirements[studentId] = buildRelationshipGiftRequirement(quantities, metadataByUid);
    }
  }
  return requirements;
}

function addRelationshipGiftQuantities(quantities: Map<string, number>, relationship: RelationshipGiftResourceInput) {
  for (const [itemUid, quantity] of Object.entries(relationship.items)) {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      continue;
    }
    quantities.set(itemUid, (quantities.get(itemUid) ?? 0) + quantity);
  }
}

function buildRelationshipGiftRequirement(
  quantities: Map<string, number>,
  metadataByUid: Map<string, RelationshipGiftResourceMetadata>,
): StudentGrowthResourceRequirements {
  return {
    items: sortGrowthResourceItems(
      Array.from(quantities.entries()).map(([uid, amount]) => {
        const itemMetadata = metadataByUid.get(uid);
        return {
          uid,
          type: itemMetadata?.type ?? ResourceTypeEnum.Item,
          rarity: itemMetadata?.rarity ?? 1,
          amount,
          name: itemMetadata?.name,
          category: itemMetadata?.category ?? "favor",
          subCategory: itemMetadata?.subCategory ?? null,
          source: "relationship",
        };
      }),
    ),
    characterExp: 0,
    equipmentExp: 0,
    weaponExp: emptyWeaponExpByBonusFamily(),
    credit: 0,
    skillUnavailable: false,
  };
}

export const GROWTH_RESOURCE_KIND_ORDER = {
  eleph: 0,
  characterExp: 1,
  bd: 2,
  techNote: 3,
  favor: 4,
  artifact: 5,
  ability: 6,
  equipment: 7,
  other: 8,
  equipmentExp: 9,
  uniqueWeaponGrowth: 10,
} as const;

export type GrowthResourceKindOrder = (typeof GROWTH_RESOURCE_KIND_ORDER)[keyof typeof GROWTH_RESOURCE_KIND_ORDER];

export const GROWTH_RESOURCE_KIND_LABELS: Record<number, string> = {
  [GROWTH_RESOURCE_KIND_ORDER.eleph]: "엘레프",
  [GROWTH_RESOURCE_KIND_ORDER.characterExp]: "활동 보고서",
  [GROWTH_RESOURCE_KIND_ORDER.bd]: "BD",
  [GROWTH_RESOURCE_KIND_ORDER.techNote]: "기술 노트",
  [GROWTH_RESOURCE_KIND_ORDER.favor]: "선물",
  [GROWTH_RESOURCE_KIND_ORDER.artifact]: "오파츠",
  [GROWTH_RESOURCE_KIND_ORDER.ability]: "교양 WB",
  [GROWTH_RESOURCE_KIND_ORDER.equipment]: "장비 설계도",
  [GROWTH_RESOURCE_KIND_ORDER.other]: "기타",
  [GROWTH_RESOURCE_KIND_ORDER.equipmentExp]: "강화석",
  [GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth]: "고유무기 성장 재료",
} satisfies Record<GrowthResourceKindOrder, string>;

const ENGLISH_GROWTH_RESOURCE_KIND_LABELS: Record<number, string> = {
  [GROWTH_RESOURCE_KIND_ORDER.eleph]: "Eleph",
  [GROWTH_RESOURCE_KIND_ORDER.characterExp]: "Activity Reports",
  [GROWTH_RESOURCE_KIND_ORDER.bd]: "Blu-rays",
  [GROWTH_RESOURCE_KIND_ORDER.techNote]: "Tech Notes",
  [GROWTH_RESOURCE_KIND_ORDER.favor]: "Gifts",
  [GROWTH_RESOURCE_KIND_ORDER.artifact]: "Artifacts",
  [GROWTH_RESOURCE_KIND_ORDER.ability]: "Workbooks",
  [GROWTH_RESOURCE_KIND_ORDER.equipment]: "Equipment Blueprints",
  [GROWTH_RESOURCE_KIND_ORDER.other]: "Other",
  [GROWTH_RESOURCE_KIND_ORDER.equipmentExp]: "Enhancement Stones",
  [GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth]: "Exclusive Weapon Materials",
} satisfies Record<GrowthResourceKindOrder, string>;

const JAPANESE_GROWTH_RESOURCE_KIND_LABELS: Record<number, string> = {
  [GROWTH_RESOURCE_KIND_ORDER.eleph]: "神名文字",
  [GROWTH_RESOURCE_KIND_ORDER.characterExp]: "レポート",
  [GROWTH_RESOURCE_KIND_ORDER.bd]: "戦術教育BD",
  [GROWTH_RESOURCE_KIND_ORDER.techNote]: "技術ノート",
  [GROWTH_RESOURCE_KIND_ORDER.favor]: "贈り物",
  [GROWTH_RESOURCE_KIND_ORDER.artifact]: "オーパーツ",
  [GROWTH_RESOURCE_KIND_ORDER.ability]: "WB",
  [GROWTH_RESOURCE_KIND_ORDER.equipment]: "設計図",
  [GROWTH_RESOURCE_KIND_ORDER.other]: "その他",
  [GROWTH_RESOURCE_KIND_ORDER.equipmentExp]: "強化珠",
  [GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth]: "固有武器の強化素材",
} satisfies Record<GrowthResourceKindOrder, string>;

const RESOURCE_KIND_LABELS: Record<SiteLanguage, Record<number, string>> = {
  ko: GROWTH_RESOURCE_KIND_LABELS,
  en: ENGLISH_GROWTH_RESOURCE_KIND_LABELS,
  ja: JAPANESE_GROWTH_RESOURCE_KIND_LABELS,
};

/** The name of a resource section in a language. */
export function getGrowthResourceKindLabel(kindOrder: number, language: SiteLanguage = "ko"): string {
  const labels = RESOURCE_KIND_LABELS[language];
  return labels[kindOrder] ?? labels[GROWTH_RESOURCE_KIND_ORDER.other];
}

const GROWTH_RESOURCE_KIND_DISPLAY_ORDER = [
  GROWTH_RESOURCE_KIND_ORDER.characterExp,
  GROWTH_RESOURCE_KIND_ORDER.artifact,
  GROWTH_RESOURCE_KIND_ORDER.ability,
  GROWTH_RESOURCE_KIND_ORDER.bd,
  GROWTH_RESOURCE_KIND_ORDER.techNote,
  GROWTH_RESOURCE_KIND_ORDER.favor,
  GROWTH_RESOURCE_KIND_ORDER.eleph,
  GROWTH_RESOURCE_KIND_ORDER.equipmentExp,
  GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth,
  GROWTH_RESOURCE_KIND_ORDER.equipment,
  GROWTH_RESOURCE_KIND_ORDER.other,
] as const;

const ABILITY_RELEASE_WB_UID_SET = new Set<string>(Object.values(ABILITY_RELEASE_WB_UIDS));
const GIFT_BOX_UID_SET = new Set(["100000", "100008", "100009"]);

export function isGiftBoxUid(uid: string): boolean {
  return GIFT_BOX_UID_SET.has(uid);
}

export function compareGrowthResourceKindOrder(a: number, b: number): number {
  return getGrowthResourceKindDisplayOrder(a) - getGrowthResourceKindDisplayOrder(b);
}

export function shouldSortGrowthResourceKindByUid(kindOrder: number): boolean {
  return (
    kindOrder === GROWTH_RESOURCE_KIND_ORDER.bd ||
    kindOrder === GROWTH_RESOURCE_KIND_ORDER.techNote ||
    kindOrder === GROWTH_RESOURCE_KIND_ORDER.artifact
  );
}

export function classifyGrowthResourceKind(resource: GrowthResourceKindInput): number | null {
  const itemUid = Number(resource.uid);

  if (resource.source === "tier" || resource.category === "secret_stone") {
    return GROWTH_RESOURCE_KIND_ORDER.eleph;
  }

  if (getEquipmentBlueprintChoiceBoxTier(resource.uid) !== null) {
    return GROWTH_RESOURCE_KIND_ORDER.equipment;
  }

  const skillMaterialChoiceBoxKindOrder = getSkillMaterialChoiceBoxKindOrder(resource.uid);
  if (skillMaterialChoiceBoxKindOrder !== null) {
    return skillMaterialChoiceBoxKindOrder;
  }

  const isEquipmentResource = resource.source === "equipment" || resource.type === ResourceTypeEnum.Equipment;
  if (isEquipmentResource) {
    if (resource.category === "exp") {
      return GROWTH_RESOURCE_KIND_ORDER.equipmentExp;
    }

    if (resource.category?.startsWith("weapon_exp_growth_")) {
      return GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth;
    }

    if (getUniversalEquipmentBlueprintTypeKey(resource.uid) !== null) {
      return GROWTH_RESOURCE_KIND_ORDER.equipment;
    }

    // Only direct blueprint UIDs are included here. Regular equipment stays
    // excluded because its category alone does not identify a blueprint.
    return getEquipmentTypeKey(resource.uid) === null ? null : GROWTH_RESOURCE_KIND_ORDER.equipment;
  }

  if (resource.category === "character_exp_growth" || isUidInRange(itemUid, 10, 13)) {
    return GROWTH_RESOURCE_KIND_ORDER.characterExp;
  }

  if (resource.subCategory === "cd_item" || isUidInRange(itemUid, 3000, 3999)) {
    return GROWTH_RESOURCE_KIND_ORDER.bd;
  }

  if (
    resource.subCategory === "book_item" ||
    resource.uid === "9998" ||
    resource.uid === "9999" ||
    isUidInRange(itemUid, 4000, 4999)
  ) {
    return GROWTH_RESOURCE_KIND_ORDER.techNote;
  }

  if (resource.category === "favor" || isGiftBoxUid(resource.uid)) {
    return GROWTH_RESOURCE_KIND_ORDER.favor;
  }

  if (resource.subCategory === "artifact") {
    // Skill materials are the 4-tier artifact families at uids 100-299 (all 80 that BAQL students used on 2026-12-20).
    // BAQL files other items as artifacts too, such as 산산이 조각난 어른의 카드 (200001, 200003), which no skill uses.
    return isUidInRange(itemUid, 100, 299) ? GROWTH_RESOURCE_KIND_ORDER.artifact : null;
  }

  if (resource.source === "ability" || ABILITY_RELEASE_WB_UID_SET.has(resource.uid)) {
    return GROWTH_RESOURCE_KIND_ORDER.ability;
  }

  if (resource.source === "gear") {
    return GROWTH_RESOURCE_KIND_ORDER.favor;
  }

  if (resource.source === "relationship") {
    return GROWTH_RESOURCE_KIND_ORDER.favor;
  }

  if (resource.source === "skill") {
    return GROWTH_RESOURCE_KIND_ORDER.artifact;
  }

  return null;
}

export function getResourceKindOrder(item: GrowthResourceItem): number {
  return classifyGrowthResourceKind(item) ?? GROWTH_RESOURCE_KIND_ORDER.other;
}

function getResourceWithinKindOrder(item: GrowthResourceItem, kindOrder: number): number {
  const itemUid = Number(item.uid);

  if (kindOrder === GROWTH_RESOURCE_KIND_ORDER.techNote) {
    if (item.subCategory === "book_item" || isUidInRange(itemUid, 4000, 4999)) {
      return 0;
    }
    if (item.uid === "9998" || item.uid === "9999") {
      return 1;
    }
  }

  return 0;
}

function isUidInRange(uid: number, start: number, end: number): boolean {
  return Number.isFinite(uid) && uid >= start && uid <= end;
}

function getGrowthResourceKindDisplayOrder(kindOrder: number): number {
  const index = GROWTH_RESOURCE_KIND_DISPLAY_ORDER.indexOf(kindOrder as GrowthResourceKindOrder);
  return index === -1 ? GROWTH_RESOURCE_KIND_DISPLAY_ORDER.length : index;
}

function compareUidAscending(a: string, b: string): number {
  return Number(a) - Number(b);
}
