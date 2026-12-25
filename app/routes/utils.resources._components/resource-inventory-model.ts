import {
  allocateEquipmentBlueprints,
  type EquipmentBlueprintAllocation,
  getUniversalBlueprintCost,
} from "~/domain/equipment-blueprint-allocation";
import {
  allocateWeaponExpMaterials,
  emptyWeaponExpByBonusFamily,
  getEquipmentExpStoneExp,
  getWeaponExpMaterial,
  type WeaponExpFamily,
} from "~/domain/growth-material-exp";
import {
  type AggregatedGrowthResourceRequirements,
  CHARACTER_EXP_REPORTS,
  calculateCharacterExpDifference,
  compareGrowthResourceKindOrder,
  EQUIPMENT_TYPE_ORDER,
  GROWTH_RESOURCE_KIND_ORDER,
  type GrowthResourceSource,
  getEquipmentBlueprintChoiceBoxTier,
  getEquipmentResourceTierLabel,
  getEquipmentTier,
  getEquipmentTypeKey,
  getGrowthResourceAmountsBySource,
  getResourceKindOrder,
  getSkillMaterialChoiceBoxRarity,
  getSkillMaterialResourceChoiceBoxUid,
  getUniversalEquipmentBlueprintTypeKey,
  type StudentGrowthResourceRequirements,
} from "~/domain/growth-resource";
import { buildOcrInventoryCatalogResources } from "~/domain/ocr-resource-identity";
import { ResourceTypeEnum } from "~/graphql/graphql";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { getGrowthPlannerCatalogResourceKindOrder, type ItemCatalogResource } from "~/models/item-catalog";
import { filterResourceInventoryResources, type ResourceInventoryFilterState } from "./ResourceInventoryFilterPanel";

// The screen's calculations. Components read the results; they never compute a requirement, an allocation, or a
// shortage themselves.

const messages = defineMessages({
  ko: {
    underOneStudent: "1명분 미만",
    students: (count: number) => `${count}명분`,
    noMatch: "조건에 맞는 재화가 없어요",
    noMatchingShortage: "조건에 맞는 부족 재화가 없어요",
    noShortageInCalculated: "계산된 필요량으로는 부족한 재화가 없어요",
    noShortage: "부족한 재화가 없어요",
    noGoals: "학생들의 성장 목표를 선택하여 필요 재화량을 계산해보세요",
    noNeededInCalculated: "계산된 범위에서는 여기에 필요한 재화가 없어요",
    noNeeded: "여기에는 성장 목표에 필요한 재화가 없어요",
    nothingToShow: "표시할 재화가 없어요",
    choiceBoxes: "선택 상자",
    universal: "만능",
    sources: {
      level: "학생 레벨",
      tier: "성급",
      skill: "스킬",
      equipment: "장비 티어",
      gear: "애용품",
      ability: "능력 개방",
      relationship: "인연",
    },
  },
  en: {
    underOneStudent: "Less than 1 student",
    students: (count: number) => `${count} ${count === 1 ? "student" : "students"}`,
    noMatch: "No items match.",
    noMatchingShortage: "No matching items are short.",
    noShortageInCalculated: "Nothing is short in the amounts that could be calculated.",
    noShortage: "Nothing is short.",
    noGoals: "Set growth goals for your students to see the items you need.",
    noNeededInCalculated: "Nothing here is needed in the amounts that could be calculated.",
    noNeeded: "Your growth goals need nothing here.",
    nothingToShow: "No items to show.",
    choiceBoxes: "Choice Boxes",
    universal: "Any",
    sources: {
      level: "Level",
      tier: "Star Level",
      skill: "Skills",
      equipment: "Equipment",
      gear: "Unique Item",
      ability: "Talent Unlock",
      relationship: "Relationship",
    },
  },
});

/** What an English screen adds to a resource; a Korean screen has none of them. */
type EnglishResourceNames = {
  /** Set when the name is not in the language of the page. */
  nameLanguage?: GameTextLanguage;
  /** The Korean name, so choice boxes are shared out in the same order whatever the page's language. */
  sortName?: string;
  /** Names search also finds the resource by. */
  searchNames?: string[];
};

export type InventoryCatalogResource = ItemCatalogResource & EnglishResourceNames & { inventoryUid?: string };

export type InventoryResource = InventoryCatalogResource & {
  requiredAmount: number;
  kindOrder: number;
};

export type ResourceMode = "all" | "needed" | "shortage";

export const RESOURCE_MODES: readonly ResourceMode[] = ["all", "needed", "shortage"];
export const CATEGORY_MODES_STORAGE_KEY = "mollulog::resources::inventory-category-modes";

export type CategoryDisplayPolicy = {
  defaultMode: ResourceMode;
  modes: ResourceMode[];
  emptyNeededDefaultMode?: ResourceMode;
};

export type ResourceGroupView = {
  kindOrder: number;
  resources: InventoryResource[];
  allocationResources: InventoryResource[];
  policy: CategoryDisplayPolicy;
  mode: ResourceMode;
  shortageOverride: boolean;
  hasNeededResources: boolean;
  /** Every tile's state and the EXP summary, from the whole section whatever the view and filters. */
  states: GroupTileStates;
};

export type RequiredMaterialExp = Pick<AggregatedGrowthResourceRequirements, "equipmentExp" | "weaponExp">;

export type MaterialExpBalance = {
  requiredExp: number;
  ownedExp: number;
  /** Surplus when positive, shortage when negative. */
  balance: number;
};

const DEFAULT_CATEGORY_POLICY: CategoryDisplayPolicy = {
  defaultMode: "needed",
  modes: ["all", "needed", "shortage"],
  emptyNeededDefaultMode: "all",
};
const CATEGORY_DISPLAY_POLICIES: Record<number, CategoryDisplayPolicy> = {
  [GROWTH_RESOURCE_KIND_ORDER.eleph]: {
    defaultMode: "needed",
    modes: ["all", "needed", "shortage"],
    emptyNeededDefaultMode: "needed",
  },
  [GROWTH_RESOURCE_KIND_ORDER.characterExp]: { defaultMode: "all", modes: ["all"] },
  // EXP materials are compared as total EXP, so their tiles have no per-item requirement to filter by.
  [GROWTH_RESOURCE_KIND_ORDER.equipmentExp]: { defaultMode: "all", modes: ["all"] },
  [GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth]: { defaultMode: "all", modes: ["all"] },
  [GROWTH_RESOURCE_KIND_ORDER.favor]: { defaultMode: "all", modes: ["all", "needed", "shortage"] },
};

const NO_REQUIRED_MATERIAL_EXP: RequiredMaterialExp = {
  equipmentExp: 0,
  weaponExp: emptyWeaponExpByBonusFamily(),
};

/** The three sections whose materials add up as EXP; their summary replaces per-item requirements. */
export const EXP_KIND_ORDERS: ReadonlySet<number> = new Set([
  GROWTH_RESOURCE_KIND_ORDER.characterExp,
  GROWTH_RESOURCE_KIND_ORDER.equipmentExp,
  GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth,
]);

/** Sections whose requirements include skill costs, so a skill-cost gap may have left some requirement out. */
export const SKILL_GAP_KIND_ORDERS: ReadonlySet<number> = new Set([
  GROWTH_RESOURCE_KIND_ORDER.artifact,
  GROWTH_RESOURCE_KIND_ORDER.ability,
  GROWTH_RESOURCE_KIND_ORDER.bd,
  GROWTH_RESOURCE_KIND_ORDER.techNote,
]);

/** Sections that line up each item's four grades in one group. */
export const GRADE_GROUP_KIND_ORDERS: ReadonlySet<number> = new Set([
  GROWTH_RESOURCE_KIND_ORDER.artifact,
  GROWTH_RESOURCE_KIND_ORDER.bd,
  GROWTH_RESOURCE_KIND_ORDER.techNote,
]);

export function getInventoryUid(resource: { uid: string; inventoryUid?: string }): string {
  return resource.inventoryUid ?? resource.uid;
}

/** The key a requirement and its 필요량 내역 rows share: the BAQL resource type and UID. */
export function resourceRequirementKey(resource: { uid: string; type: string }): string {
  return `${resource.type}:${resource.uid}`;
}

export function getCategoryDisplayPolicy(kindOrder: number): CategoryDisplayPolicy {
  return CATEGORY_DISPLAY_POLICIES[kindOrder] ?? DEFAULT_CATEGORY_POLICY;
}

function resolveCategoryMode(
  kindOrder: number,
  categoryModes: Record<number, ResourceMode>,
  hasNeededResources = true,
): ResourceMode {
  const policy = getCategoryDisplayPolicy(kindOrder);
  const storedMode = categoryModes[kindOrder];
  if (storedMode && policy.modes.includes(storedMode)) {
    return storedMode;
  }
  if (!hasNeededResources && policy.emptyNeededDefaultMode && policy.modes.includes(policy.emptyNeededDefaultMode)) {
    return policy.emptyNeededDefaultMode;
  }
  return policy.defaultMode;
}

export function normalizeCategoryModes(value: unknown): Record<number, ResourceMode> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  const modes: Record<number, ResourceMode> = {};
  for (const [key, mode] of Object.entries(value)) {
    const kindOrder = Number(key);
    if (Number.isInteger(kindOrder) && RESOURCE_MODES.includes(mode as ResourceMode)) {
      modes[kindOrder] = mode as ResourceMode;
    }
  }
  return modes;
}

/* ---------- tile states ---------- */

export type NeedSegmentKind = "own" | "choiceBox" | "universal" | "shortage";

export type NeedSegment = { kind: NeedSegmentKind; amount: number };

export type InventoryTileState = {
  /** The 필요 line. Null when the tile has none: choice boxes, EXP materials, and items nothing requires. */
  required: number | null;
  /** The 부족·여유 line. */
  result: { tone: "shortage" | "surplus"; amount: number } | null;
  /** How the requirement is met, in bar order. Null when there is nothing to show. */
  segments: NeedSegment[] | null;
  /**
   * plain: own stock against the requirement. skillChoiceBox and equipment: a deficit that choice boxes (and, for
   * blueprints, universal blueprints) helped cover. choiceBox and universal: a shared pool. exp: a material counted
   * as section EXP.
   */
  allocation: "none" | "plain" | "skillChoiceBox" | "equipment" | "choiceBox" | "universal" | "exp";
  /** Universal blueprints that replace one blueprint of this tier, for an equipment allocation. */
  universalCost: number | null;
  /** The blueprint's tier, for an equipment allocation. */
  tier: number | null;
  shortage: boolean;
};

const NO_REQUIREMENT_STATE: InventoryTileState = {
  required: null,
  result: null,
  segments: null,
  allocation: "none",
  universalCost: null,
  tier: null,
  shortage: false,
};

function plainState(required: number, owned: number): InventoryTileState {
  if (required <= 0) {
    return NO_REQUIREMENT_STATE;
  }
  return owned >= required
    ? {
        required,
        result: { tone: "surplus", amount: owned - required },
        segments: [
          { kind: "own", amount: required },
          { kind: "shortage", amount: 0 },
        ],
        allocation: "plain",
        universalCost: null,
        tier: null,
        shortage: false,
      }
    : {
        required,
        result: { tone: "shortage", amount: required - owned },
        segments: [
          { kind: "own", amount: owned },
          { kind: "shortage", amount: required - owned },
        ],
        allocation: "plain",
        universalCost: null,
        tier: null,
        shortage: true,
      };
}

function poolState(kind: "choiceBox" | "universal", owned: number, demand: number): InventoryTileState {
  const balance = owned - demand;
  return {
    // A universal blueprint shows what the other blueprints' shortfall needs from it; a choice box has no 필요 line.
    required: kind === "universal" ? demand : null,
    result: balance >= 0 ? { tone: "surplus", amount: balance } : { tone: "shortage", amount: -balance },
    segments:
      demand > 0
        ? [
            { kind: "own", amount: Math.min(owned, demand) },
            { kind: "shortage", amount: Math.max(0, demand - owned) },
          ]
        : null,
    allocation: kind,
    universalCost: null,
    tier: null,
    shortage: balance < 0,
  };
}

function quantityOf(quantities: Record<string, number>, resource: { uid: string; inventoryUid?: string }): number {
  return quantities[getInventoryUid(resource)] ?? 0;
}

function findInventoryUidBySourceUid(
  resources: Array<{ uid: string; inventoryUid?: string }>,
  sourceUid: string,
): string {
  const resource = resources.find((candidate) => candidate.uid === sourceUid);
  return resource ? getInventoryUid(resource) : sourceUid;
}

function compareChoiceBoxAllocationTargets(
  a: { resource: InventoryResource; directDeficit: number },
  b: { resource: InventoryResource; directDeficit: number },
): number {
  if (a.directDeficit !== b.directDeficit) {
    return b.directDeficit - a.directDeficit;
  }
  const nameComparison = (a.resource.sortName ?? a.resource.name).localeCompare(
    b.resource.sortName ?? b.resource.name,
    "ko",
  );
  if (nameComparison !== 0) {
    return nameComparison;
  }
  return a.resource.uid.localeCompare(b.resource.uid);
}

// BD and tech notes: every school's item of one grade shares that grade's choice box, largest deficit first.
function buildSkillMaterialTileStates(
  resources: InventoryResource[],
  quantities: Record<string, number>,
): Map<string, InventoryTileState> {
  const states = new Map<string, InventoryTileState>();
  const choiceBoxes = resources.filter((resource) => getSkillMaterialChoiceBoxRarity(resource.uid) !== null);
  const materials = resources.filter((resource) => getSkillMaterialChoiceBoxRarity(resource.uid) === null);
  const remainingByChoiceBoxUid = new Map<string, number>();
  const totalDeficitByChoiceBoxUid = new Map<string, number>();
  for (const choiceBox of choiceBoxes) {
    remainingByChoiceBoxUid.set(getInventoryUid(choiceBox), Math.max(0, quantityOf(quantities, choiceBox)));
  }

  const targets: Array<{ resource: InventoryResource; choiceBoxUid: string; directDeficit: number }> = [];
  for (const resource of materials) {
    const owned = quantityOf(quantities, resource);
    const sourceChoiceBoxUid = getSkillMaterialResourceChoiceBoxUid(resource);
    const choiceBoxUid =
      sourceChoiceBoxUid === null ? null : findInventoryUidBySourceUid(choiceBoxes, sourceChoiceBoxUid);
    const directDeficit = Math.max(0, resource.requiredAmount - owned);
    if (choiceBoxUid !== null && directDeficit > 0) {
      targets.push({ resource, choiceBoxUid, directDeficit });
    } else {
      states.set(getInventoryUid(resource), plainState(resource.requiredAmount, owned));
    }
  }

  targets.sort(compareChoiceBoxAllocationTargets);
  for (const { resource, choiceBoxUid, directDeficit } of targets) {
    totalDeficitByChoiceBoxUid.set(choiceBoxUid, (totalDeficitByChoiceBoxUid.get(choiceBoxUid) ?? 0) + directDeficit);
    const remaining = remainingByChoiceBoxUid.get(choiceBoxUid) ?? 0;
    const choiceBoxAmount = Math.min(directDeficit, remaining);
    remainingByChoiceBoxUid.set(choiceBoxUid, remaining - choiceBoxAmount);
    const finalDeficit = directDeficit - choiceBoxAmount;
    states.set(getInventoryUid(resource), {
      required: resource.requiredAmount,
      result: finalDeficit > 0 ? { tone: "shortage", amount: finalDeficit } : null,
      segments: [
        { kind: "own", amount: quantityOf(quantities, resource) },
        { kind: "choiceBox", amount: choiceBoxAmount },
        { kind: "shortage", amount: finalDeficit },
      ],
      allocation: "skillChoiceBox",
      universalCost: null,
      tier: null,
      shortage: finalDeficit > 0,
    });
  }

  for (const choiceBox of choiceBoxes) {
    const uid = getInventoryUid(choiceBox);
    states.set(
      uid,
      poolState("choiceBox", Math.max(0, quantityOf(quantities, choiceBox)), totalDeficitByChoiceBoxUid.get(uid) ?? 0),
    );
  }
  return states;
}

export function buildEquipmentBlueprintAllocation(
  resources: InventoryResource[],
  quantities: Record<string, number>,
): EquipmentBlueprintAllocation {
  const choiceBoxes = resources.filter((resource) => getEquipmentBlueprintChoiceBoxTier(resource.uid) !== null);
  const universals = resources.filter((resource) => getUniversalEquipmentBlueprintTypeKey(resource.uid) !== null);
  const blueprints = resources.filter(
    (resource) =>
      getEquipmentBlueprintChoiceBoxTier(resource.uid) === null &&
      getUniversalEquipmentBlueprintTypeKey(resource.uid) === null,
  );
  return allocateEquipmentBlueprints({
    directDemands: blueprints.map((resource) => ({
      uid: resource.uid,
      inventoryUid: getInventoryUid(resource),
      requiredAmount: resource.requiredAmount,
      ownedAmount: quantityOf(quantities, resource),
    })),
    choiceBoxes: choiceBoxes.map((resource) => ({
      uid: resource.uid,
      inventoryUid: getInventoryUid(resource),
      ownedAmount: quantityOf(quantities, resource),
    })),
    universalBlueprints: universals.map((resource) => ({
      uid: resource.uid,
      inventoryUid: getInventoryUid(resource),
      ownedAmount: quantityOf(quantities, resource),
    })),
  });
}

// Equipment blueprints: same-tier choice boxes first, then the same type's universal blueprints.
function buildEquipmentTileStates(
  resources: InventoryResource[],
  quantities: Record<string, number>,
): Map<string, InventoryTileState> {
  const states = new Map<string, InventoryTileState>();
  for (const resource of resources) {
    states.set(getInventoryUid(resource), plainState(resource.requiredAmount, quantityOf(quantities, resource)));
  }
  const allocation = buildEquipmentBlueprintAllocation(resources, quantities);
  for (const demand of allocation.demands) {
    if (demand.directDeficit <= 0) {
      continue;
    }
    states.set(demand.inventoryUid, {
      required: demand.requiredAmount,
      result: demand.finalDeficit > 0 ? { tone: "shortage", amount: demand.finalDeficit } : null,
      segments: [
        { kind: "own", amount: demand.directOwnedAmount },
        { kind: "choiceBox", amount: demand.choiceBoxAmount },
        { kind: "universal", amount: demand.universalBlueprintAmount },
        { kind: "shortage", amount: demand.finalDeficit },
      ],
      allocation: "equipment",
      universalCost: getUniversalBlueprintCost(demand.tier),
      tier: demand.tier,
      shortage: demand.finalDeficit > 0,
    });
  }
  for (const choiceBox of allocation.choiceBoxes) {
    states.set(choiceBox.inventoryUid, poolState("choiceBox", choiceBox.ownedAmount, choiceBox.requiredAmount));
  }
  for (const universal of allocation.universalBlueprints) {
    states.set(universal.inventoryUid, poolState("universal", universal.ownedAmount, universal.requiredAmount));
  }
  return states;
}

export type GroupTileStates = {
  tiles: Map<string, InventoryTileState>;
  /** The section's EXP summary, for the three EXP sections. */
  exp: MaterialExpBalance | null;
};

/** Every tile's state in one section, from its whole catalog regardless of the view and filters. */
export function buildGroupTileStates(
  kindOrder: number,
  resources: InventoryResource[],
  quantities: Record<string, number>,
  requiredCharacterExp: number,
  requiredMaterialExp: RequiredMaterialExp = NO_REQUIRED_MATERIAL_EXP,
): GroupTileStates {
  if (kindOrder === GROWTH_RESOURCE_KIND_ORDER.characterExp) {
    const ownedExp = calculateOwnedCharacterExp(quantities);
    const exp = { requiredExp: requiredCharacterExp, ownedExp, balance: ownedExp - requiredCharacterExp };
    const shortage = requiredCharacterExp > 0 && ownedExp < requiredCharacterExp;
    return { tiles: expTileStates(resources, shortage), exp };
  }
  const materialExp = calculateMaterialExpBalance(kindOrder, resources, quantities, requiredMaterialExp);
  if (materialExp) {
    // Any stone or material can make up an EXP shortage, so the whole section is short together.
    return { tiles: expTileStates(resources, materialExp.balance < 0), exp: materialExp };
  }
  if (kindOrder === GROWTH_RESOURCE_KIND_ORDER.bd || kindOrder === GROWTH_RESOURCE_KIND_ORDER.techNote) {
    return { tiles: buildSkillMaterialTileStates(resources, quantities), exp: null };
  }
  if (kindOrder === GROWTH_RESOURCE_KIND_ORDER.equipment) {
    return { tiles: buildEquipmentTileStates(resources, quantities), exp: null };
  }
  const tiles = new Map<string, InventoryTileState>();
  for (const resource of resources) {
    tiles.set(getInventoryUid(resource), plainState(resource.requiredAmount, quantityOf(quantities, resource)));
  }
  return { tiles, exp: null };
}

function expTileStates(resources: InventoryResource[], shortage: boolean): Map<string, InventoryTileState> {
  return new Map(
    resources.map((resource) => [getInventoryUid(resource), { ...NO_REQUIREMENT_STATE, allocation: "exp", shortage }]),
  );
}

/**
 * The section's `N종 부족`: items still short after choice boxes and universal blueprints, counted over the whole
 * section whatever the view and filters. The pools themselves are not counted, and EXP sections show their summary
 * instead.
 */
export function countSectionShortages(kindOrder: number, states: GroupTileStates): number {
  if (EXP_KIND_ORDERS.has(kindOrder)) {
    return 0;
  }
  let count = 0;
  for (const state of states.tiles.values()) {
    if (state.shortage && state.allocation !== "choiceBox" && state.allocation !== "universal") {
      count += 1;
    }
  }
  return count;
}

/* ---------- groups and views ---------- */

function hasEquipmentTypeRequirement(resources: InventoryResource[], typeKey: string | null): boolean {
  return (
    typeKey !== null &&
    resources.some((resource) => getEquipmentTypeKey(resource.uid) === typeKey && resource.requiredAmount > 0)
  );
}

export function buildResourceGroups(
  resources: InventoryResource[],
  categoryModes: Record<number, ResourceMode>,
  filter: ResourceInventoryFilterState,
  requiredCharacterExp: number,
  quantities: Record<string, number>,
  requiredMaterialExp: RequiredMaterialExp = NO_REQUIRED_MATERIAL_EXP,
): ResourceGroupView[] {
  const grouped = new Map<number, InventoryResource[]>();
  for (const resource of resources) {
    const current = grouped.get(resource.kindOrder);
    if (current) {
      current.push(resource);
    } else {
      grouped.set(resource.kindOrder, [resource]);
    }
  }

  const shortageOverride = filter.shortageOnly === true;
  const hasNameOrRarityFilter = filter.search.trim().length > 0 || filter.rarities.length > 0;
  return Array.from(grouped.entries())
    .sort(([a], [b]) => compareGrowthResourceKindOrder(a, b))
    .map(([kindOrder, groupResources]) => {
      const hasNeededResources = groupResources.some((resource) => resource.requiredAmount > 0);
      const mode = shortageOverride ? "shortage" : resolveCategoryMode(kindOrder, categoryModes, hasNeededResources);
      const policy = getCategoryDisplayPolicy(kindOrder);
      const states = buildGroupTileStates(
        kindOrder,
        groupResources,
        quantities,
        requiredCharacterExp,
        requiredMaterialExp,
      );
      const modeResources = groupResources.filter(
        (resource) =>
          mode === "all" ||
          mode === "shortage" ||
          resource.requiredAmount > 0 ||
          (getUniversalEquipmentBlueprintTypeKey(resource.uid) !== null &&
            (quantityOf(quantities, resource) > 0 ||
              hasEquipmentTypeRequirement(groupResources, getUniversalEquipmentBlueprintTypeKey(resource.uid)))) ||
          (getEquipmentBlueprintChoiceBoxTier(resource.uid) !== null && quantityOf(quantities, resource) > 0) ||
          (getSkillMaterialChoiceBoxRarity(resource.uid) !== null && quantityOf(quantities, resource) > 0) ||
          (kindOrder === GROWTH_RESOURCE_KIND_ORDER.characterExp && requiredCharacterExp > 0),
      );
      const filteredResources = filterResourceInventoryResources(
        modeResources.map((resource) => ({
          ...resource,
          shortage: states.tiles.get(getInventoryUid(resource))?.shortage ?? false,
        })),
        { ...filter, shortageOnly: mode === "shortage" },
      );
      // Name and rarity filters hide categories without a match. In the shortage tab, a category
      // whose resources match them stays visible with its empty state even when none are short.
      const keepWhenEmpty =
        !hasNameOrRarityFilter ||
        (mode === "shortage" &&
          filterResourceInventoryResources(groupResources, { ...filter, shortageOnly: false }).length > 0);

      return {
        group: {
          kindOrder,
          resources: filteredResources,
          allocationResources: groupResources,
          policy,
          mode,
          shortageOverride,
          hasNeededResources,
          states,
        },
        keepWhenEmpty,
      };
    })
    .filter(({ group, keepWhenEmpty }) => group.resources.length > 0 || keepWhenEmpty)
    .map(({ group }) => group);
}

export function buildInventoryResources(
  catalogResources: InventoryCatalogResource[],
  requiredItems: AggregatedGrowthResourceRequirements["items"],
): InventoryResource[] {
  const identityBySourceKey = new Map(
    buildOcrInventoryCatalogResources([...catalogResources, ...requiredItems]).map((resource) => [
      resourceRequirementKey(resource),
      resource.inventoryUid,
    ]),
  );
  const catalogResourceMap = new Map(catalogResources.map((resource) => [resourceRequirementKey(resource), resource]));
  const requiredItemMap = new Map(requiredItems.map((item) => [resourceRequirementKey(item), item]));
  const equipmentChoiceBoxRequiredAmountByUid = getEquipmentChoiceBoxRequiredAmounts(catalogResources, requiredItems);
  const skillMaterialChoiceBoxRequiredAmountByUid = getSkillMaterialChoiceBoxRequiredAmounts(requiredItems);
  if (catalogResources.some((resource) => !resource.name?.trim())) {
    throw new Error("필요한 재화 카탈로그 정보를 확인하지 못했어요");
  }
  const inventoryResources: InventoryResource[] = catalogResources.map((resource) => ({
    ...resource,
    inventoryUid: resource.inventoryUid ?? identityBySourceKey.get(resourceRequirementKey(resource)) ?? resource.uid,
    requiredAmount:
      requiredItemMap.get(resourceRequirementKey(resource))?.amount ??
      equipmentChoiceBoxRequiredAmountByUid.get(resource.uid) ??
      skillMaterialChoiceBoxRequiredAmountByUid.get(resource.uid) ??
      0,
    kindOrder: getGrowthPlannerCatalogResourceKindOrder(resource) ?? GROWTH_RESOURCE_KIND_ORDER.other,
  }));

  for (const item of requiredItems) {
    if (catalogResourceMap.has(resourceRequirementKey(item))) {
      continue;
    }

    if (!item.name?.trim()) {
      throw new Error("필요한 재화 카탈로그 정보를 확인하지 못했어요");
    }

    inventoryResources.push({
      uid: item.uid,
      inventoryUid: identityBySourceKey.get(resourceRequirementKey(item)) ?? item.uid,
      name: item.name,
      ...(item.nameLanguage ? { nameLanguage: item.nameLanguage } : {}),
      rarity: item.rarity,
      type: item.type,
      category: item.category ?? null,
      subCategory: item.subCategory ?? null,
      requiredAmount: item.amount,
      kindOrder: getResourceKindOrder(item),
    });
  }

  return inventoryResources;
}

function getEquipmentChoiceBoxRequiredAmounts(
  catalogResources: InventoryCatalogResource[],
  requiredItems: AggregatedGrowthResourceRequirements["items"],
): Map<string, number> {
  const choiceBoxResources = catalogResources.filter(
    (resource) => getEquipmentBlueprintChoiceBoxTier(resource.uid) !== null,
  );
  if (choiceBoxResources.length === 0) {
    return new Map();
  }

  const directDemands = requiredItems
    .filter((item) => item.source === "equipment" && getEquipmentTypeKey(item.uid) !== null)
    .map((item) => ({ uid: item.uid, requiredAmount: item.amount, ownedAmount: 0 }));
  const allocation = allocateEquipmentBlueprints({
    directDemands,
    choiceBoxes: choiceBoxResources.map((resource) => ({
      uid: resource.uid,
      inventoryUid: getInventoryUid(resource),
      ownedAmount: Number.MAX_SAFE_INTEGER,
    })),
    universalBlueprints: [],
  });
  return new Map(allocation.choiceBoxes.map((choiceBox) => [choiceBox.uid, choiceBox.requiredAmount]));
}

function getSkillMaterialChoiceBoxRequiredAmounts(
  requiredItems: AggregatedGrowthResourceRequirements["items"],
): Map<string, number> {
  const requiredAmounts = new Map<string, number>();
  for (const item of requiredItems) {
    const choiceBoxUid = getSkillMaterialResourceChoiceBoxUid(item);
    if (choiceBoxUid === null) {
      continue;
    }
    requiredAmounts.set(choiceBoxUid, (requiredAmounts.get(choiceBoxUid) ?? 0) + Math.max(0, item.amount));
  }
  return requiredAmounts;
}

/* ---------- EXP ---------- */

export const CHARACTER_EXP_PER_STUDENT = calculateCharacterExpDifference(1, 90);

export function calculateOwnedCharacterExp(quantities: Record<string, number>): number {
  return CHARACTER_EXP_REPORTS.reduce((sum, report) => sum + (quantities[report.uid] ?? 0) * report.exp, 0);
}

export function formatCharacterExpEquivalent(exp: number, language: SiteLanguage = "ko"): string {
  const equivalent = Math.floor(Math.max(0, exp) / CHARACTER_EXP_PER_STUDENT);
  return equivalent === 0 ? messages[language].underOneStudent : messages[language].students(equivalent);
}

/** Compares the owned and required EXP of an EXP-material category. Returns null for other categories. */
export function calculateMaterialExpBalance(
  kindOrder: number,
  resources: InventoryResource[],
  quantities: Record<string, number>,
  required: RequiredMaterialExp,
): MaterialExpBalance | null {
  if (kindOrder === GROWTH_RESOURCE_KIND_ORDER.equipmentExp) {
    let ownedExp = 0;
    for (const resource of resources) {
      const exp = resource.type === ResourceTypeEnum.Equipment ? getEquipmentExpStoneExp(resource.uid) : null;
      if (exp !== null) {
        ownedExp += quantityOf(quantities, resource) * exp;
      }
    }
    return { requiredExp: required.equipmentExp, ownedExp, balance: ownedExp - required.equipmentExp };
  }

  if (kindOrder === GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth) {
    const ownedBaseExpByFamily: Record<WeaponExpFamily, number> = { a: 0, b: 0, c: 0, z: 0 };
    for (const resource of resources) {
      const material = resource.type === ResourceTypeEnum.Equipment ? getWeaponExpMaterial(resource.uid) : null;
      if (material !== null) {
        ownedBaseExpByFamily[material.family] += quantityOf(quantities, resource) * material.exp;
      }
    }
    const allocation = allocateWeaponExpMaterials(required.weaponExp, ownedBaseExpByFamily);
    return {
      requiredExp: allocation.requiredExp,
      ownedExp: allocation.ownedExp,
      balance: allocation.surplusExp - allocation.shortageExp,
    };
  }

  return null;
}

/* ---------- copy for empty states ---------- */

export function getResourceInventoryEmptyText(
  filter: ResourceInventoryFilterState,
  { requirementGap = false }: { requirementGap?: boolean } = {},
  language: SiteLanguage = "ko",
): string {
  const t = messages[language];
  if (!filter.shortageOnly) {
    return t.noMatch;
  }

  const hasNameOrRarityFilter = filter.search.trim().length > 0 || filter.rarities.length > 0;
  if (hasNameOrRarityFilter) {
    return t.noMatchingShortage;
  }
  // Some requirement may be missing, so "nothing is short" would not be certain (rule L72).
  return requirementGap ? t.noShortageInCalculated : t.noShortage;
}

export function getResourceGroupEmptyText(
  mode: ResourceMode,
  { hasGrowthGoals, requirementGap }: { hasGrowthGoals: boolean; requirementGap: boolean },
  language: SiteLanguage = "ko",
): string {
  const t = messages[language];
  switch (mode) {
    case "needed":
      if (!hasGrowthGoals) {
        return t.noGoals;
      }
      // Some requirement may be missing, so "nothing is needed" would not be certain (rule L72).
      return requirementGap ? t.noNeededInCalculated : t.noNeeded;
    case "shortage":
      return requirementGap ? t.noShortageInCalculated : t.noShortage;
    case "all":
      return t.nothingToShow;
  }
}

/* ---------- 필요량 내역 (MLLG-184 decision 7) ---------- */

/** One student's share of a requirement. */
export type NeedBreakdownRow = {
  studentUid: string;
  /** The student's name with its variant, as the growth planner shows it. */
  studentName: string;
  /** Set when the name is not in the language of the page. */
  studentNameLanguage?: GameTextLanguage;
  amount: number;
  /**
   * The amount per growth item (성급, 스킬, 장비 티어, 애용품, 능력 개방, 인연). Absent when the data does not say;
   * the 내역 then names no growth item.
   */
  amountsBySource?: Partial<Record<GrowthResourceSource, number>>;
};

export type ResourceNeedBreakdown = {
  /** Rows per resource, keyed by `resourceRequirementKey` (BAQL type and UID). */
  items: Record<string, NeedBreakdownRow[]>;
  /** Per-student EXP for the three EXP sections, keyed by their kind order. */
  exp: Partial<Record<number, NeedBreakdownRow[]>>;
  /** Students part of whose requirement could not be calculated (skill-cost gaps). */
  skillUnavailableStudentUids: string[];
};

type BreakdownStudent = {
  uid: string;
  name: string;
  nameLanguage?: GameTextLanguage;
  resourceRequirements: StudentGrowthResourceRequirements | null;
};

export type ResourceNeedBreakdownInput = {
  /** The growth planner's managed students with their requirements. */
  students: BreakdownStudent[];
  /** Relationship gift requirements per student UID, managed in the growth planner or not. */
  relationshipGifts: Record<string, StudentGrowthResourceRequirements>;
  /** Names of students outside the growth planner, by UID, for their gift rows. */
  otherStudentNames: ReadonlyMap<string, string>;
  /** The names above that are not in the language of the page, by UID. */
  otherStudentNameLanguages?: ReadonlyMap<string, GameTextLanguage>;
};

function sortBreakdownRows(rows: NeedBreakdownRow[]): NeedBreakdownRow[] {
  return rows.sort((a, b) => b.amount - a.amount || a.studentName.localeCompare(b.studentName, "ko"));
}

type StudentResourceShare = { amount: number; amountsBySource: Partial<Record<GrowthResourceSource, number>> };

function addStudentShares(shares: Map<string, StudentResourceShare>, requirements: StudentGrowthResourceRequirements) {
  for (const item of requirements.items) {
    if (item.amount <= 0) {
      continue;
    }
    const key = resourceRequirementKey(item);
    const share = shares.get(key) ?? { amount: 0, amountsBySource: {} };
    share.amount += item.amount;
    for (const [source, amount] of Object.entries(getGrowthResourceAmountsBySource(item)) as Array<
      [GrowthResourceSource, number]
    >) {
      share.amountsBySource[source] = (share.amountsBySource[source] ?? 0) + amount;
    }
    shares.set(key, share);
  }
}

/**
 * Who needs each resource and for which growth items: each managed student's requirements and each student's
 * relationship gifts, one row per student. A student without a known name gets no row, so the 내역 of what they
 * need does not add up and stays closed rather than showing a placeholder.
 */
export function buildResourceNeedBreakdown({
  students,
  relationshipGifts,
  otherStudentNames,
  otherStudentNameLanguages,
}: ResourceNeedBreakdownInput): ResourceNeedBreakdown {
  const items: Record<string, NeedBreakdownRow[]> = {};
  const characterExp: NeedBreakdownRow[] = [];
  const equipmentExp: NeedBreakdownRow[] = [];
  const weaponExp: NeedBreakdownRow[] = [];
  const skillUnavailableStudentUids: string[] = [];

  const sharesByStudent = new Map<string, { name: string | null; shares: Map<string, StudentResourceShare> }>();
  const studentShares = (uid: string, name: string | null) => {
    const current = sharesByStudent.get(uid);
    if (current) {
      return current.shares;
    }
    const shares = new Map<string, StudentResourceShare>();
    sharesByStudent.set(uid, { name, shares });
    return shares;
  };

  // The growth planner falls back to the uid when a student's metadata is missing; that is not a name to show.
  const knownName = (student: BreakdownStudent) =>
    student.name !== student.uid ? student.name : (otherStudentNames.get(student.uid) ?? null);

  for (const student of students) {
    const requirements = student.resourceRequirements;
    if (!requirements) {
      continue;
    }
    if (requirements.skillUnavailable) {
      skillUnavailableStudentUids.push(student.uid);
    }
    const name = knownName(student);
    addStudentShares(studentShares(student.uid, name), requirements);
    // An unnamed student gets no EXP row either, so that 내역 does not add up and stays closed.
    if (name === null) {
      continue;
    }
    if (requirements.characterExp > 0) {
      characterExp.push({ studentUid: student.uid, studentName: name, amount: requirements.characterExp });
    }
    if (requirements.equipmentExp > 0) {
      equipmentExp.push({ studentUid: student.uid, studentName: name, amount: requirements.equipmentExp });
    }
    const studentWeaponExp = Object.values(requirements.weaponExp).reduce((sum, exp) => sum + exp, 0);
    if (studentWeaponExp > 0) {
      weaponExp.push({ studentUid: student.uid, studentName: name, amount: studentWeaponExp });
    }
  }

  const managedNames = new Map(students.map((student) => [student.uid, knownName(student)]));
  for (const [studentUid, requirements] of Object.entries(relationshipGifts)) {
    const name = managedNames.get(studentUid) ?? otherStudentNames.get(studentUid) ?? null;
    addStudentShares(studentShares(studentUid, name), requirements);
  }

  const nameLanguages = new Map(otherStudentNameLanguages);
  for (const student of students) {
    if (student.name !== student.uid && student.nameLanguage) {
      nameLanguages.set(student.uid, student.nameLanguage);
    }
  }
  const withNameLanguage = (row: NeedBreakdownRow): NeedBreakdownRow => {
    const studentNameLanguage = nameLanguages.get(row.studentUid);
    return studentNameLanguage ? { ...row, studentNameLanguage } : row;
  };

  for (const [studentUid, { name, shares }] of sharesByStudent) {
    if (name === null) {
      continue;
    }
    for (const [key, share] of shares) {
      items[key] ??= [];
      items[key].push({
        studentUid,
        studentName: name,
        amount: share.amount,
        amountsBySource: share.amountsBySource,
      });
    }
  }

  for (const [key, rows] of Object.entries(items)) {
    items[key] = sortBreakdownRows(rows.map(withNameLanguage));
  }
  return {
    items,
    exp: {
      [GROWTH_RESOURCE_KIND_ORDER.characterExp]: sortBreakdownRows(characterExp.map(withNameLanguage)),
      [GROWTH_RESOURCE_KIND_ORDER.equipmentExp]: sortBreakdownRows(equipmentExp.map(withNameLanguage)),
      [GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth]: sortBreakdownRows(weaponExp.map(withNameLanguage)),
    },
    skillUnavailableStudentUids,
  };
}

/** Rows that explain `total` exactly, or null: a 내역 never opens on rows that do not add up to the number it explains. */
export function matchingBreakdownRows(
  rows: NeedBreakdownRow[] | undefined,
  total: number | null,
): NeedBreakdownRow[] | null {
  if (!rows || rows.length === 0 || total === null || total <= 0) {
    return null;
  }
  return rows.reduce((sum, row) => sum + row.amount, 0) === total ? rows : null;
}

/** Growth item names in the 내역, as the growth planner names its columns. */
export const GROWTH_SOURCE_LABELS: Record<GrowthResourceSource, string> = messages.ko.sources;

export type NeedBreakdownViewRow = {
  studentUid: string;
  studentName: string;
  studentNameLanguage?: GameTextLanguage;
  amount: number;
  /** The row's growth items with their amounts, largest first; null when the 내역 names them once or not at all. */
  sourceText: string | null;
  /** Part of this student's requirement could not be calculated. */
  gap: boolean;
};

export type NeedBreakdownView = {
  total: number;
  rows: NeedBreakdownViewRow[];
  /** The one growth item every row shares, named once under the title. */
  commonSourceLabel: string | null;
  hasGap: boolean;
};

function rowSources(row: NeedBreakdownRow): Array<[GrowthResourceSource, number]> {
  return Object.entries(row.amountsBySource ?? {})
    .filter((entry): entry is [GrowthResourceSource, number] => (entry[1] ?? 0) > 0)
    .sort((a, b) => b[1] - a[1]);
}

/**
 * What a 내역 shows for `total`, or null when its rows do not add up to it. `gapStudentUids` marks students whose
 * requirement may be short; pass null for sections without skill costs.
 */
export function buildNeedBreakdownView(
  rows: NeedBreakdownRow[] | undefined,
  total: number | null,
  gapStudentUids: ReadonlySet<string> | null,
  language: SiteLanguage = "ko",
): NeedBreakdownView | null {
  const sourceLabels = messages[language].sources;
  const matching = matchingBreakdownRows(rows, total);
  if (!matching || total === null) {
    return null;
  }
  const sourcesByRow = matching.map(rowSources);
  const first = sourcesByRow[0];
  const common =
    first?.length === 1 && sourcesByRow.every((sources) => sources.length === 1 && sources[0][0] === first[0][0])
      ? sourceLabels[first[0][0]]
      : null;
  const viewRows = matching.map((row, index) => {
    const sources = sourcesByRow[index];
    const sourceText =
      common !== null || sources.length === 0
        ? null
        : sources.length === 1
          ? sourceLabels[sources[0][0]]
          : sources
              .map(([source, amount]) => `${sourceLabels[source]} ${amount.toLocaleString(NUMBER_LOCALES[language])}`)
              .join(" · ");
    return {
      studentUid: row.studentUid,
      studentName: row.studentName,
      ...(row.studentNameLanguage ? { studentNameLanguage: row.studentNameLanguage } : {}),
      amount: row.amount,
      sourceText,
      gap: gapStudentUids?.has(row.studentUid) ?? false,
    };
  });
  return { total, rows: viewRows, commonSourceLabel: common, hasGap: viewRows.some((row) => row.gap) };
}

/* ---------- tile detail ---------- */

export type TileDetailRow = {
  kind: NeedSegmentKind;
  amount: number;
  /** Where the segment starts and how long it is, as fractions of the requirement. */
  offset: number;
  share: number;
  /** Universal blueprints spent for a universal row. */
  universalUsed: number | null;
};

export type TileDetailView = {
  /** `필요 {n}개 중` under the name. */
  required: number | null;
  rows: TileDetailRow[];
  /** `보유 {n}개`, for a tile without a requirement to split. */
  ownedOnly: number | null;
  /** The universal blueprint exchange rate, for a blueprint that universal blueprints helped cover. */
  universal: { tier: number; cost: number } | null;
};

/**
 * What the tile detail lists. `state` is null for a tile outside the current view: the detail then names the owned
 * quantity only.
 */
export function buildTileDetail(state: InventoryTileState | null, owned: number): TileDetailView {
  if (!state) {
    return { required: null, rows: [], ownedOnly: owned, universal: null };
  }
  const segments = state.segments ?? [];
  const segmentTotal = segments.reduce((sum, segment) => sum + segment.amount, 0);
  // A choice box has no 필요 line on its tile, but its 보유 row counts only what the requirements use, so the detail
  // names that demand; without it the row would read as the box's whole stock.
  const required =
    state.allocation === "choiceBox"
      ? segmentTotal > 0
        ? segmentTotal
        : null
      : state.required !== null && (state.allocation === "universal" || state.required > 0)
        ? state.required
        : null;
  const rows: TileDetailRow[] = [];
  const total = segmentTotal || 1;
  let offset = 0;
  for (const segment of segments) {
    const shown =
      segment.kind === "own" ||
      segment.kind === "shortage" ||
      state.allocation === "equipment" ||
      (segment.kind === "choiceBox" && segment.amount > 0);
    if (shown) {
      rows.push({
        kind: segment.kind,
        amount: segment.amount,
        offset: offset / total,
        share: segment.amount / total,
        universalUsed:
          segment.kind === "universal" && state.universalCost !== null && segment.amount > 0
            ? segment.amount * state.universalCost
            : null,
      });
    }
    offset += segment.amount;
  }
  return {
    required,
    rows,
    ownedOnly: rows.length === 0 && state.allocation !== "exp" ? owned : null,
    universal:
      state.allocation === "equipment" && state.tier !== null && state.universalCost !== null
        ? { tier: state.tier, cost: state.universalCost }
        : null,
  };
}

/* ---------- section layout ---------- */

/** A place in a 4-grade group or tier row: the resource, whether the current view shows it, or an empty cell. */
export type SectionLayoutCell = { resource: InventoryResource; inView: boolean } | null;

export type SectionLayoutBlock =
  | { kind: "gradeGroups"; label: string | null; groups: SectionLayoutCell[][] }
  | { kind: "tierRow"; label: string; cells: SectionLayoutCell[] }
  | { kind: "tiles"; resources: InventoryResource[] };

const BLUEPRINT_TIERS = [2, 3, 4, 5, 6, 7, 8, 9, 10];
const GRADE_SLOTS = [1, 2, 3, 4];
/** UIDs from here on are single items (such as 비의서), not one grade of a family. */
const GRADE_FAMILY_UID_LIMIT = 9990;

function gradeSlots(members: InventoryResource[], inView: ReadonlySet<string>): SectionLayoutCell[] {
  return GRADE_SLOTS.map((rarity) => {
    const resource = members.find((member) => member.rarity === rarity);
    return resource ? { resource, inView: inView.has(getInventoryUid(resource)) } : null;
  });
}

function isGradeFamily(members: InventoryResource[]): boolean {
  const rarities = members.map((member) => member.rarity);
  return rarities.every((rarity) => GRADE_SLOTS.includes(rarity)) && new Set(rarities).size === rarities.length;
}

function buildGradeLayout(
  all: InventoryResource[],
  inView: ReadonlySet<string>,
  language: SiteLanguage,
): SectionLayoutBlock[] {
  const blocks: SectionLayoutBlock[] = [];
  const choiceBoxes = all.filter((resource) => getSkillMaterialChoiceBoxRarity(resource.uid) !== null);
  if (choiceBoxes.some((resource) => inView.has(getInventoryUid(resource)))) {
    blocks.push({
      kind: "gradeGroups",
      label: messages[language].choiceBoxes,
      groups: [gradeSlots(choiceBoxes, inView)],
    });
  }
  const families = new Map<number, InventoryResource[]>();
  const singles: InventoryResource[] = [];
  for (const resource of all) {
    if (getSkillMaterialChoiceBoxRarity(resource.uid) !== null) {
      continue;
    }
    const uid = Number(resource.uid);
    if (!Number.isInteger(uid) || uid >= GRADE_FAMILY_UID_LIMIT) {
      singles.push(resource);
      continue;
    }
    const key = Math.floor(uid / 10);
    const members = families.get(key);
    if (members) {
      members.push(resource);
    } else {
      families.set(key, [resource]);
    }
  }
  const groups: SectionLayoutCell[][] = [];
  for (const members of families.values()) {
    if (!isGradeFamily(members)) {
      // A family the grade slots cannot hold (two items of one grade) falls back to single tiles.
      singles.push(...members);
      continue;
    }
    if (members.some((member) => inView.has(getInventoryUid(member)))) {
      groups.push(gradeSlots(members, inView));
    }
  }
  if (groups.length > 0) {
    blocks.push({ kind: "gradeGroups", label: null, groups });
  }
  const shownSingles = singles.filter((resource) => inView.has(getInventoryUid(resource)));
  if (shownSingles.length > 0) {
    blocks.push({ kind: "tiles", resources: shownSingles });
  }
  return blocks;
}

function buildEquipmentLayout(
  all: InventoryResource[],
  inView: ReadonlySet<string>,
  language: SiteLanguage,
): SectionLayoutBlock[] {
  const blocks: SectionLayoutBlock[] = [];
  const cell = (resource: InventoryResource | undefined): SectionLayoutCell =>
    resource ? { resource, inView: inView.has(getInventoryUid(resource)) } : null;
  const anyInView = (cells: SectionLayoutCell[]) => cells.some((current) => current?.inView);

  const choiceBoxCells = BLUEPRINT_TIERS.map((tier) =>
    cell(all.find((resource) => getEquipmentBlueprintChoiceBoxTier(resource.uid) === tier)),
  );
  if (anyInView(choiceBoxCells)) {
    blocks.push({ kind: "tierRow", label: messages[language].choiceBoxes, cells: choiceBoxCells });
  }
  for (const typeKey of EQUIPMENT_TYPE_ORDER) {
    const blueprints = all.filter((resource) => getEquipmentTypeKey(resource.uid) === typeKey);
    const universal = all.find((resource) => getUniversalEquipmentBlueprintTypeKey(resource.uid) === typeKey);
    const cells = [
      ...BLUEPRINT_TIERS.map((tier) => cell(blueprints.find((resource) => getEquipmentTier(resource.uid) === tier))),
      cell(universal),
    ];
    if (anyInView(cells)) {
      blocks.push({ kind: "tierRow", label: gameTerms[language].equipmentType[typeKey] ?? typeKey, cells });
    }
  }
  const placed = new Set(
    blocks.flatMap((block) =>
      block.kind === "tierRow"
        ? block.cells.flatMap((current) => (current ? [getInventoryUid(current.resource)] : []))
        : [],
    ),
  );
  // Anything the tier rows do not hold (a tier outside T2–T10, or an unknown type) still shows, as plain tiles.
  const rest = all.filter(
    (resource) => inView.has(getInventoryUid(resource)) && !placed.has(getInventoryUid(resource)),
  );
  if (rest.length > 0) {
    blocks.push({ kind: "tiles", resources: rest });
  }
  return blocks;
}

/**
 * How a section lays out its tiles. Artifacts, BD, and tech notes line up each item's four grades; equipment
 * blueprints line up each type's tiers with its universal blueprint. A group or row shows when the view shows any of
 * its items, and keeps the others in place without their requirement.
 */
export function buildSectionLayout(
  group: Pick<ResourceGroupView, "kindOrder" | "resources" | "allocationResources">,
  language: SiteLanguage = "ko",
): SectionLayoutBlock[] {
  const inView = new Set(group.resources.map(getInventoryUid));
  if (GRADE_GROUP_KIND_ORDERS.has(group.kindOrder)) {
    return buildGradeLayout(group.allocationResources, inView, language);
  }
  if (group.kindOrder === GROWTH_RESOURCE_KIND_ORDER.equipment) {
    return buildEquipmentLayout(group.allocationResources, inView, language);
  }
  return group.resources.length > 0 ? [{ kind: "tiles", resources: group.resources }] : [];
}

/** The badge on a tile's icon: the tier on blueprints and their choice boxes, 만능 on universal blueprints. */
export function getInventoryTileBadge(resource: { uid: string }, language: SiteLanguage = "ko"): string | null {
  if (getUniversalEquipmentBlueprintTypeKey(resource.uid) !== null) {
    return messages[language].universal;
  }
  return getEquipmentResourceTierLabel(resource.uid);
}

/** A managed student with any growth target set, as the growth planner stores one (a non-null `target…` value). */
export function hasAnyGrowthTarget(student: object): boolean {
  return Object.entries(student).some(
    ([key, value]) => key.startsWith("target") && value !== null && value !== undefined,
  );
}
