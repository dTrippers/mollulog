import type { StudentTextLanguages } from "~/domain/student-english-texts";
import { EQUIPMENT_LEVEL_MAX_LEVEL } from "~/domain/student-growth-state";
import {
  EX_SKILL_MAX_LEVEL,
  getStudentExSkillMaxLevel,
  selectUniqueMaximalSkillConfiguration,
} from "~/domain/student-skill-configuration";
import type {
  StudentCatalogStat,
  StudentCatalogStatGrowthType,
  StudentCatalogStatModifierKind,
  StudentDetailQuery,
  StudentSkillTypeEnum,
} from "~/graphql/graphql";
import { StudentSkillModifierActivation, StudentSkillModifierPersistence } from "~/graphql/graphql";

type DetailStudent = NonNullable<StudentDetailQuery["student"]>;
type DetailStudentCatalog = NonNullable<DetailStudent["catalog"]>;
type DetailCatalog = NonNullable<StudentDetailQuery["studentCatalog"]>;

/** The texts the English site shows in another language carry that language beside them. */
export type StudentCalculatorSource = Pick<
  DetailStudent,
  "uid" | "name" | "initialTier" | "attackType" | "equipments" | "character" | "studentVariant"
> & {
  catalog?:
    | (Omit<DetailStudentCatalog, "weapon" | "gear"> & {
        weapon: DetailStudentCatalog["weapon"] & StudentTextLanguages;
        gear?: (NonNullable<DetailStudentCatalog["gear"]> & StudentTextLanguages) | null;
      })
    | null;
  skills: Array<DetailStudent["skills"][number] & StudentTextLanguages>;
};
export type StudentCalculatorCatalog = Omit<DetailCatalog, "equipment"> & {
  equipment: Array<DetailCatalog["equipment"][number] & StudentTextLanguages>;
};

export const EQUIPMENT_SLOT_UNLOCK_LEVELS = [1, 10, 20] as const;

export type StudentCalculatorState = {
  level: number | null;
  tier: number | null;
  bond: number | null;
  skillEx: number | null;
  skillNormal: number | null;
  skillEnhanced: number | null;
  skillSub: number | null;
  equip1: number | null;
  equip2: number | null;
  equip3: number | null;
  equip1Level: number | null;
  equip2Level: number | null;
  equip3Level: number | null;
  equipSpecial: number | null;
  weaponLevel: number | null;
  abilityHp: number | null;
  abilityAtk: number | null;
  abilityHeal: number | null;
};

export type ResolvedStudentCalculatorState = {
  level: number;
  tier: number;
  bond: number;
  skillEx: number;
  skillNormal: number;
  skillEnhanced: number;
  skillSub: number;
  equip1: number;
  equip2: number;
  equip3: number;
  equip1Level: number;
  equip2Level: number;
  equip3Level: number;
  equipSpecial: number;
  weaponStar: number;
  weaponLevel: number;
  abilityHp: number;
  abilityAtk: number;
  abilityHeal: number;
};

export type StudentCalculatedStat = {
  stat: StudentCatalogStat;
  value: number;
};

export type RelatedStudentFavorState = {
  favorRewards: NonNullable<StudentCalculatorSource["catalog"]>["favorRewards"];
  bond: number | null;
};

export type StudentSkillDescriptionPart = {
  key: string;
  text: string;
  dynamic: boolean;
  emphasized: boolean;
};

export type SelectedStudentSkill = StudentCalculatorSource["skills"][number] & {
  slot: StudentSkillTypeEnum;
  position: number;
  selectedLevel: number;
};

export type StatModifier = {
  stat: StudentCatalogStat;
  kind: StudentCatalogStatModifierKind;
  value: number;
};

export function roundAwayFromZero(value: number): number {
  return value < 0 ? -Math.round(-value) : Math.round(value);
}

export function resolveStudentCalculatorState(
  student: Pick<StudentCalculatorSource, "initialTier"> & Partial<Pick<StudentCalculatorSource, "equipments" | "skills">>,
  state: StudentCalculatorState,
  catalog?: StudentCalculatorCatalog,
): ResolvedStudentCalculatorState {
  const exSkillMaxLevel = getStudentExSkillMaxLevel(student.skills ?? []) ?? EX_SKILL_MAX_LEVEL;
  const tier = clampInteger(state.tier ?? student.initialTier, student.initialTier, 9);
  const weaponStar = Math.max(0, tier - 5);
  const weaponLevelMax = weaponStar === 0 ? 0 : 20 + weaponStar * 10;
  const equipmentTiers = [
    clampInteger(state.equip1 ?? 1, 1, 10),
    clampInteger(state.equip2 ?? 1, 1, 10),
    clampInteger(state.equip3 ?? 1, 1, 10),
  ] as const;
  const equipmentLevelMaxes =
    student.equipments && catalog
      ? equipmentTiers.map((equipmentTier, index) => {
          const category = student.equipments?.[index];
          return category == null ? null : getEquipmentMaxLevel(catalog, category, equipmentTier);
        })
      : [];

  return {
    level: clampInteger(state.level ?? 1, 1, 90),
    tier,
    bond: clampInteger(state.bond ?? 1, 1, 100),
    skillEx: clampInteger(state.skillEx ?? 1, 1, exSkillMaxLevel),
    skillNormal: clampInteger(state.skillNormal ?? 1, 1, 10),
    skillEnhanced: clampInteger(state.skillEnhanced ?? 1, 1, 10),
    skillSub: clampInteger(state.skillSub ?? 1, 1, 10),
    equip1: equipmentTiers[0],
    equip2: equipmentTiers[1],
    equip3: equipmentTiers[2],
    equip1Level: resolveEquipmentLevel(state.equip1Level, equipmentLevelMaxes[0]),
    equip2Level: resolveEquipmentLevel(state.equip2Level, equipmentLevelMaxes[1]),
    equip3Level: resolveEquipmentLevel(state.equip3Level, equipmentLevelMaxes[2]),
    equipSpecial: clampInteger(state.equipSpecial ?? 0, 0, 2),
    weaponStar,
    weaponLevel: weaponLevelMax === 0 ? 0 : clampInteger(state.weaponLevel ?? 1, 1, weaponLevelMax),
    abilityHp: clampInteger(state.abilityHp ?? 0, 0, 25),
    abilityAtk: clampInteger(state.abilityAtk ?? 0, 0, 25),
    abilityHeal: clampInteger(state.abilityHeal ?? 0, 0, 25),
  };
}

export function calculateStudentStats(
  student: StudentCalculatorSource,
  catalog: StudentCalculatorCatalog,
  input: StudentCalculatorState,
  relatedFavorStates: readonly RelatedStudentFavorState[] = [],
  includeSkillEffects = false,
  /** What the 심층상담 steps Sensei chose add, as the client stores them. */
  deepCounselModifiers: readonly StatModifier[] = [],
): StudentCalculatedStat[] {
  if (!student.catalog) return [];

  const state = resolveStudentCalculatorState(student, input, catalog);
  const stats = new Map<StudentCatalogStat, number>();
  const coefficientRates = new Map<StudentCatalogStat, number>();
  const growthType = student.catalog.statProfile.growthType;

  for (const levelStat of student.catalog.statProfile.levelStats) {
    stats.set(
      levelStat.stat,
      interpolateLevelStat(levelStat.level1, levelStat.level100, growthType, state.level, catalog),
    );
  }
  for (const fixedStat of student.catalog.statProfile.fixedStats) {
    stats.set(fixedStat.stat, fixedStat.value);
  }

  const potentialLevels = new Map<StudentCatalogStat, number>([
    ["MAX_HP" as StudentCatalogStat, state.abilityHp],
    ["ATTACK_POWER" as StudentCatalogStat, state.abilityAtk],
    ["HEAL_POWER" as StudentCatalogStat, state.abilityHeal],
  ]);
  for (const [stat, currentValue] of stats) {
    const starRate = student.catalog.starBonuses
      .filter((bonus) => bonus.star <= Math.min(state.tier, 5))
      .flatMap((bonus) => bonus.modifiers)
      .filter((modifier) => modifier.stat === stat)
      .reduce((sum, modifier) => sum + modifier.value, 0);
    const selectedPotentialLevel = state.level >= 90 && state.weaponStar > 0 ? (potentialLevels.get(stat) ?? 0) : 0;
    const potential = student.catalog.potentialBonuses.find((bonus) => bonus.stat === stat);
    const potentialRate = potential?.levels.find((level) => level.level === selectedPotentialLevel)?.rate ?? 0;
    if (starRate !== 0 || potentialRate !== 0) {
      stats.set(stat, currentValue + Math.ceil((currentValue * (starRate + potentialRate)) / 10_000));
    }
  }

  const equipmentTiers = [state.equip1, state.equip2, state.equip3];
  const equipmentLevels = [state.equip1Level, state.equip2Level, state.equip3Level];
  student.equipments.forEach((category, index) => {
    if (state.level < getEquipmentSlotUnlockLevel(index)) return;
    const selectedTier = equipmentTiers[index];
    const equipment = catalog.equipment.find(
      (candidate) => candidate.category === category && candidate.tier === selectedTier,
    );
    if (!equipment) return;
    applyModifiers(
      stats,
      coefficientRates,
      equipment.modifiers.map((modifier) => ({
        stat: modifier.stat,
        kind: modifier.kind,
        value: interpolateEquipmentModifier(
          modifier.level1,
          modifier.levelMax,
          equipment.maxLevel,
          equipmentLevels[index] ?? equipment.maxLevel,
          equipment.growthType,
          catalog,
        ),
      })),
    );
  });

  if (student.catalog.gear && state.equipSpecial > 0) {
    for (const gearTier of getActiveGearTiers(student.catalog.gear, state.equipSpecial, state.bond)) {
      applyModifiers(
        stats,
        coefficientRates,
        gearTier.modifiers.map((modifier) => ({
          stat: modifier.stat,
          kind: modifier.kind,
          value: interpolateEquipmentModifier(
            modifier.level1,
            modifier.levelMax,
            gearTier.maxLevel,
            gearTier.maxLevel,
            gearTier.growthType,
            catalog,
          ),
        })),
      );
    }
  }

  applyModifiers(
    stats,
    coefficientRates,
    student.catalog.favorRewards.filter((reward) => reward.level <= state.bond).flatMap((reward) => reward.modifiers),
  );
  for (const relatedFavor of relatedFavorStates) {
    const bond = clampInteger(relatedFavor.bond ?? 1, 1, 100);
    applyModifiers(
      stats,
      coefficientRates,
      relatedFavor.favorRewards.filter((reward) => reward.level <= bond).flatMap((reward) => reward.modifiers),
    );
  }

  if (state.weaponStar > 0 && state.weaponLevel > 0) {
    for (const levelStat of student.catalog.weapon.levelStats) {
      const value = interpolateLevelStat(
        levelStat.level1,
        levelStat.level100,
        student.catalog.weapon.growthType,
        state.weaponLevel,
        catalog,
      );
      stats.set(levelStat.stat, (stats.get(levelStat.stat) ?? 0) + value);
    }
    applyModifiers(
      stats,
      coefficientRates,
      student.catalog.weapon.stages
        .filter((stage) => stage.unlocked && stage.stage <= state.weaponStar)
        .flatMap((stage) => stage.modifiers),
    );
  }

  applyModifiers(stats, coefficientRates, deepCounselModifiers);

  if (includeSkillEffects) {
    const permanentSkillModifiers = selectStudentSkills(student, input).flatMap((skill) =>
      (skill.levels.find((level) => level.level === skill.selectedLevel)?.statModifiers ?? [])
        .filter((modifier) => {
          const unlocked =
            skill.slot === "passive" ? state.tier >= 2 : skill.slot === "extra_passive" ? state.tier >= 3 : true;
          return (
            modifier.persistence === StudentSkillModifierPersistence.Permanent &&
            unlocked &&
            (skill.slot === "passive" || modifier.activation === StudentSkillModifierActivation.Unconditional)
          );
        })
        .map((modifier) => ({ stat: modifier.stat, kind: modifier.kind, value: modifier.value })),
    );
    applyModifiers(stats, coefficientRates, permanentSkillModifiers);
  }
  applyCoefficientModifiers(stats, coefficientRates);

  return [...stats.entries()].map(([stat, value]) => ({ stat, value: Math.round(value) }));
}

export function selectStudentSkills(
  student: StudentCalculatorSource,
  input: StudentCalculatorState,
  formIndex = 0,
): SelectedStudentSkill[] {
  if (!student.catalog) return [];
  const state = resolveStudentCalculatorState(student, input);
  const gearTier = student.catalog.gear
    ? Math.max(0, ...getActiveGearTiers(student.catalog.gear, state.equipSpecial, state.bond).map((tier) => tier.tier))
    : state.equipSpecial;
  const configuration = selectUniqueMaximalSkillConfiguration(
    student.catalog.skillConfigurations,
    formIndex,
    state.weaponStar,
    gearTier,
  );
  if (!configuration) return [];

  const levelBySlot: Record<StudentSkillTypeEnum, number> = {
    ex: state.skillEx,
    public: state.skillNormal,
    passive: state.skillEnhanced,
    extra_passive: state.skillSub,
  };
  const skillByUid = new Map(student.skills.map((skill) => [skill.uid, skill]));
  return configuration.slots.flatMap((slot) =>
    slot.skills.flatMap((reference) => {
      const skill = reference.skillUid ? skillByUid.get(reference.skillUid) : undefined;
      if (!skill) return [];
      const selectedLevel = slot.slot === "ex" ? Math.min(levelBySlot.ex, skill.maxLevel) : levelBySlot[slot.slot];
      return [{ ...skill, slot: slot.slot, position: reference.position, selectedLevel }];
    }),
  );
}

export type StudentSkillLinkKind =
  | { kind: "additional" }
  | {
      kind: "selectable";
      condition: StudentCalculatorSource["skills"][number]["selectableSkills"][number]["condition"];
    };

export type DisplayedStudentSkill = {
  skill: SelectedStudentSkill;
  /**
   * A skill with selectable skills only frames the choice: the game stores a placeholder as its own text
   * ("" at level 1, "0" above, for every such skill in BAQL), so only its choices are described.
   */
  showsOwnDescription: boolean;
  linkedSkills: DisplayedLinkedStudentSkill[];
};

export type DisplayedLinkedStudentSkill = {
  skill: StudentCalculatorSource["skills"][number];
  link: StudentSkillLinkKind;
  /** Links of a hidden slot entry that repeats this linked skill, shown beneath it. */
  linkedSkills: DisplayedLinkedStudentSkill[];
};

/**
 * Game data can split one skill into several entries that share the same text, one per trigger or target
 * (for example CH0346Public01/02, or CH0187GearPublic03 repeating GearPublic01 and GearPublic04 repeating
 * its additional skill GearPublic02). The game shows each such skill once, so within a slot this keeps the
 * first entry with a given displayed content, whether as a row or as a linked skill, and moves the links of a
 * hidden entry beneath the entry it repeats (CH0294Ex01 repeats a choice of CH0294SelectEx01, so its
 * additional skill CH0294Ex03 stays under that choice). Stat calculation keeps using every entry from
 * selectStudentSkills.
 */
export function selectDisplayedStudentSkills(
  selected: readonly SelectedStudentSkill[],
  allSkills: StudentCalculatorSource["skills"],
): DisplayedStudentSkill[] {
  const skillByUid = new Map(allSkills.map((skill) => [skill.uid, skill]));
  const rows: DisplayedStudentSkill[] = [];
  let slot: StudentSkillTypeEnum | null = null;
  let entryByContent = new Map<string, { linkedSkills: DisplayedLinkedStudentSkill[] }>();

  for (const skill of selected) {
    if (skill.slot !== slot) {
      slot = skill.slot;
      entryByContent = new Map();
    }
    const content = displayedSkillContent(skill);
    let entry = entryByContent.get(content);
    if (!entry) {
      const row = { skill, showsOwnDescription: skill.selectableSkills.length === 0, linkedSkills: [] };
      rows.push(row);
      entryByContent.set(content, row);
      entry = row;
    }
    const links: Array<{ uid: string; link: StudentSkillLinkKind }> = [
      ...skill.additionalSkillUids.map((uid) => ({ uid, link: { kind: "additional" } as const })),
      ...skill.selectableSkills.map(({ skillUid, condition }) => ({
        uid: skillUid,
        link: { kind: "selectable", condition } as const,
      })),
    ];
    for (const { uid, link } of links) {
      const linked = skillByUid.get(uid);
      if (!linked) continue;
      const linkedContent = displayedSkillContent(linked);
      if (entryByContent.has(linkedContent)) continue;
      const linkedEntry = { skill: linked, link, linkedSkills: [] };
      entry.linkedSkills.push(linkedEntry);
      entryByContent.set(linkedContent, linkedEntry);
    }
  }
  return rows;
}

function displayedSkillContent(skill: StudentCalculatorSource["skills"][number]): string {
  return JSON.stringify([
    skill.name,
    skill.iconUrl,
    skill.maxLevel,
    skill.levels.map((level) => [level.level, level.cost]),
    skill.description
      ? [
          skill.description.template,
          skill.description.parameters.map((parameter) => [
            parameter.id,
            parameter.emphasized,
            parameter.values.map((value) => [value.level, value.text]),
          ]),
        ]
      : null,
  ]);
}

export function renderStudentSkillDescription(
  skill: Pick<SelectedStudentSkill, "description" | "selectedLevel">,
): string | null {
  return (
    renderStudentSkillDescriptionParts(skill)
      ?.map((part) => part.text)
      .join("") ?? null
  );
}

export function renderStudentSkillDescriptionParts(
  skill: Pick<SelectedStudentSkill, "description" | "selectedLevel">,
): StudentSkillDescriptionPart[] | null {
  if (!skill.description) return null;
  const values = new Map(
    skill.description.parameters.map((parameter) => [
      parameter.id,
      {
        text: parameter.values.find((value) => value.level === skill.selectedLevel)?.text ?? "",
        emphasized: parameter.emphasized,
      },
    ]),
  );
  const parts: StudentSkillDescriptionPart[] = [];
  const pattern = /\{\{(\d+)\}\}/g;
  let cursor = 0;
  for (const match of skill.description.template.matchAll(pattern)) {
    const matchIndex = match.index ?? cursor;
    if (matchIndex > cursor) {
      parts.push({
        key: `text-${cursor}`,
        text: skill.description.template.slice(cursor, matchIndex),
        dynamic: false,
        emphasized: false,
      });
    }
    const value = values.get(Number(match[1]));
    if (value) parts.push({ key: `value-${matchIndex}`, ...value, dynamic: true });
    cursor = matchIndex + match[0].length;
  }
  if (cursor < skill.description.template.length) {
    parts.push({
      key: `text-${cursor}`,
      text: skill.description.template.slice(cursor),
      dynamic: false,
      emphasized: false,
    });
  }
  return parts;
}

function interpolateLevelStat(
  level1: number,
  level100: number,
  growthType: StudentCatalogStatGrowthType,
  level: number,
  catalog: StudentCalculatorCatalog,
): number {
  if (level <= 1) return level1;
  const ratio = getGrowthRatio(catalog, growthType, level);
  return level1 + roundAwayFromZero((level100 - level1) * ratio);
}

function getGrowthRatio(
  catalog: StudentCalculatorCatalog,
  growthType: StudentCatalogStatGrowthType,
  level: number,
): number {
  const interpolation = catalog.statLevelInterpolations.find((row) => row.level === level);
  if (!interpolation) {
    throw new Error(`능력치 보간 데이터가 레벨 ${level}에 없어요`);
  }

  const endLevel = catalog.statLevelInterpolationEndLevel;
  const endInterpolation = catalog.statLevelInterpolations.find((row) => row.level === endLevel);
  if (!endInterpolation) {
    throw new Error(`능력치 보간 종료 데이터가 레벨 ${endLevel}에 없어요`);
  }

  const ratio = interpolation.ratios.find((candidate) => candidate.growthType === growthType)?.value;
  if (ratio == null) {
    throw new Error(`능력치 보간 데이터의 성장 타입 값이 레벨 ${level}에 없어요`);
  }

  const endRatio = endInterpolation.ratios.find((candidate) => candidate.growthType === growthType)?.value;
  if (endRatio == null) {
    throw new Error(`능력치 보간 종료 데이터의 성장 타입 값이 레벨 ${endLevel}에 없어요`);
  }
  if (endRatio === 0) {
    throw new Error(`능력치 보간 종료 데이터의 성장 타입 값이 0이에요`);
  }

  return ratio / endRatio;
}

export function getEquipmentMaxLevel(catalog: StudentCalculatorCatalog, category: string, tier: number): number | null {
  return (
    catalog.equipment.find((equipment) => equipment.category === category && equipment.tier === tier)?.maxLevel ?? null
  );
}

export function getEquipmentSlotUnlockLevel(index: number): number {
  return EQUIPMENT_SLOT_UNLOCK_LEVELS[index] ?? 1;
}

export function validateStudentEquipmentLevels(
  student: Pick<StudentCalculatorSource, "equipments">,
  // Only the equipment list is read, so a caller that has no full catalog can pass just the list.
  catalog:
    | { equipment: readonly Pick<StudentCalculatorCatalog["equipment"][number], "category" | "tier" | "maxLevel">[] }
    | null
    | undefined,
  state: Pick<StudentCalculatorState, "equip1" | "equip2" | "equip3"> &
    Partial<Pick<StudentCalculatorState, "equip1Level" | "equip2Level" | "equip3Level">>,
) {
  const equipmentTiers = [state.equip1 ?? 1, state.equip2 ?? 1, state.equip3 ?? 1];
  const equipmentLevels = [state.equip1Level, state.equip2Level, state.equip3Level];

  equipmentLevels.forEach((level, index) => {
    if (level == null) return;

    const category = student.equipments[index];
    const selectedEquipment =
      category == null
        ? undefined
        : catalog?.equipment.find(
            (equipment) => equipment.category === category && equipment.tier === equipmentTiers[index],
          );
    if (!selectedEquipment) {
      throw new Error(`장비 ${index + 1} 정보를 확인하지 못했어요`);
    }
    if (!Number.isInteger(level)) {
      throw new Error(`장비 ${index + 1} 레벨은(는) 숫자만 입력할 수 있어요`);
    }
    if (level < 1 || level > selectedEquipment.maxLevel) {
      throw new Error(`장비 ${index + 1} 레벨은(는) 1부터 ${selectedEquipment.maxLevel} 사이만 입력할 수 있어요`);
    }
  });
}

export function interpolateEquipmentModifier(
  level1: number,
  levelMax: number,
  maxLevel: number,
  level: number,
  growthType: StudentCatalogStatGrowthType,
  catalog: StudentCalculatorCatalog,
): number {
  if (level <= 1 || maxLevel <= 1) return roundAwayFromZero(level1);
  const interpolationLevel = roundAwayFromZero((catalog.statLevelInterpolationEndLevel * level) / maxLevel);
  const ratio = getGrowthRatio(catalog, growthType, interpolationLevel);
  return level1 + roundAwayFromZero((levelMax - level1) * ratio);
}

function getActiveGearTiers(
  gear: NonNullable<NonNullable<StudentCalculatorSource["catalog"]>["gear"]>,
  selectedTier: number,
  bond: number,
) {
  return gear.tiers.filter((tier) => tier.tier <= selectedTier && tier.openFavorLevel <= bond);
}

function applyModifiers(
  stats: Map<StudentCatalogStat, number>,
  coefficientRates: Map<StudentCatalogStat, number>,
  modifiers: readonly StatModifier[],
) {
  for (const modifier of modifiers) {
    const current = stats.get(modifier.stat) ?? 0;
    if (modifier.kind === "BASE") {
      stats.set(modifier.stat, current + modifier.value);
    } else if (modifier.kind === "COEFFICIENT") {
      coefficientRates.set(modifier.stat, (coefficientRates.get(modifier.stat) ?? 0) + modifier.value);
    }
  }
}

function applyCoefficientModifiers(
  stats: Map<StudentCatalogStat, number>,
  coefficientRates: ReadonlyMap<StudentCatalogStat, number>,
) {
  for (const [stat, rate] of coefficientRates) {
    const current = stats.get(stat) ?? 0;
    stats.set(stat, current + Math.round((current * rate) / 10_000));
  }
}

function resolveEquipmentLevel(value: number | null, maxLevel: number | null | undefined): number {
  if (maxLevel == null) return clampInteger(value ?? 1, 1, EQUIPMENT_LEVEL_MAX_LEVEL);
  return clampInteger(value ?? maxLevel, 1, Math.max(1, maxLevel));
}

function clampInteger(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.trunc(value)));
}
