import {
  classifyGrowthResourceKind,
  compareGrowthResourceKindOrder,
  GROWTH_RESOURCE_KIND_ORDER,
  getEquipmentBlueprintChoiceBoxTier,
  getEquipmentTier,
  getEquipmentTypeOrder,
  getSkillMaterialChoiceBoxRarity,
  getUniversalEquipmentBlueprintTypeKey,
  isGiftBoxUid,
  shouldSortGrowthResourceKindByUid,
} from "~/domain/growth-resource";
import {
  buildOcrInventoryCatalogResources,
  type OcrInventoryCatalogResource,
  parseOcrInventoryResourceUid,
} from "~/domain/ocr-resource-identity";
import { graphql } from "~/graphql";
import type { ResourceTypeEnum } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchSourceCached } from "~/lib/cache";
import { GAME_TEXT_LANGUAGES, type GameText, toGameText } from "~/lib/game-text";
import type { TranslatedLanguage } from "~/lib/site-language";

const ITEM_CATALOG_RESOURCES_CACHE_KEY = cacheKey("source", "item-catalog", 1, "user-resource-inventory");

const translatedItemCatalogNamesQuery = graphql(`
  query TranslatedItemCatalogNames($languages: [Language!]!) {
    items {
      uid type
      localizedName(languages: $languages) { language value }
      japaneseName: localizedName(languages: [ja]) { language value }
    }
    equipments {
      uid type
      localizedName(languages: $languages) { language value }
      japaneseName: localizedName(languages: [ja]) { language value }
    }
  }
`);

/** The names of one item or equipment for a translated site. */
export type TranslatedItemCatalogName = {
  /** The official name in the language of the site, else the Japanese one, else null. */
  name: GameText | null;
  /** Read by search only. */
  japaneseName: string | null;
};

const itemCatalogQuery = graphql(`
  query UserResourceInventoryCatalog {
    items {
      uid name rarity type
      ... on Item { category subCategory }
    }
    equipments {
      uid name rarity type category
    }
  }
`);

const itemCatalogResourceDescriptionsQuery = graphql(`
  query ItemCatalogResourceDescriptions($uids: [String!]) {
    items(uids: $uids) {
      uid description
    }
    equipments(uids: $uids) {
      uid description
    }
  }
`);

export type ItemCatalogResource = {
  uid: string;
  name: string;
  rarity: number;
  type: ResourceTypeEnum;
  category: string | null;
  subCategory: string | null;
};

export type ItemCatalogInventoryResource = OcrInventoryCatalogResource<ItemCatalogResource>;

export async function getItemCatalogResources(env: Env, forceRefresh = false): Promise<ItemCatalogResource[]> {
  return fetchSourceCached(
    env,
    ITEM_CATALOG_RESOURCES_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(itemCatalogQuery, {});
      if (error) {
        throw error;
      }

      const items = data?.items ?? [];
      const equipments = data?.equipments ?? [];
      return [
        ...items.map((item) => ({
          uid: item.uid,
          name: item.name.replaceAll("\n", " ").trim(),
          rarity: item.rarity,
          type: item.type,
          category: item.category,
          subCategory: item.subCategory,
        })),
        ...equipments.map((equipment) => ({
          uid: equipment.uid,
          name: equipment.name.replaceAll("\n", " ").trim(),
          rarity: equipment.rarity,
          type: equipment.type,
          category: equipment.category,
          subCategory: null,
        })),
      ].sort((a, b) => Number(a.uid) - Number(b.uid));
    },
    forceRefresh,
  );
}

/** The English names of every item and equipment, by `type:uid`. An item and an equipment can have the same uid. */
export async function getTranslatedItemCatalogNames(
  env: Env, language: TranslatedLanguage,
  forceRefresh = false,
): Promise<Record<string, TranslatedItemCatalogName>> {
  return fetchSourceCached(
    env,
    cacheKey("source", "item-catalog", 1, `user-resource-inventory:${language}`),
    async () => {
      const { data, error } = await runQuery(translatedItemCatalogNamesQuery, {
        languages: GAME_TEXT_LANGUAGES[language],
      });
      if (error || !data) {
        throw error ?? new Error("BAQL returned no item names");
      }
      return Object.fromEntries(
        [...data.items, ...data.equipments].map((resource) => {
          const name = toGameText(resource.localizedName, language);
          return [
            `${resource.type}:${resource.uid}`,
            {
              name: typeof name === "string" ? name.replaceAll("\n", " ") : name,
              japaneseName: resource.japaneseName?.value.replaceAll("\n", " ").trim() || null,
            },
          ];
        }),
      );
    },
    forceRefresh,
    { rejectOnForcedRefresh: true },
  );
}

export async function getItemCatalogResourceMap(env: Env): Promise<Record<string, ItemCatalogInventoryResource>> {
  const resources = await getItemCatalogResources(env);
  return Object.fromEntries(
    buildOcrInventoryCatalogResources(resources).map((resource) => [resource.inventoryUid, resource]),
  );
}

export async function getItemCatalogResourceDescriptionMap(itemUids: string[]): Promise<Record<string, string>> {
  if (itemUids.length === 0) {
    return {};
  }

  const requestedResources = itemUids.map(parseOcrInventoryResourceUid);
  const sourceUids = [...new Set(requestedResources.map(({ sourceUid }) => sourceUid))];
  const { data, error } = await runQuery(itemCatalogResourceDescriptionsQuery, { uids: sourceUids });
  if (error) {
    throw error;
  }

  const itemDescriptions = buildDescriptionMap(data?.items ?? []);
  const equipmentDescriptions = buildDescriptionMap(data?.equipments ?? []);
  return Object.fromEntries(
    requestedResources.flatMap(({ inventoryUid, sourceUid, resourceType }) => {
      const description =
        resourceType === "equipment"
          ? equipmentDescriptions[sourceUid]
          : (itemDescriptions[sourceUid] ?? equipmentDescriptions[sourceUid]);
      return description ? [[inventoryUid, description]] : [];
    }),
  );
}

function buildDescriptionMap(resources: Array<{ uid: string; description: string | null }>): Record<string, string> {
  return Object.fromEntries(
    resources.flatMap((resource) => {
      const description = resource.description?.replaceAll(/\s+/g, " ").trim();
      return description ? [[resource.uid, description]] : [];
    }),
  );
}

export function getGrowthPlannerCatalogResources<T extends ItemCatalogResource>(resources: T[]): T[] {
  return resources
    .filter((resource) => getGrowthPlannerCatalogResourceKindOrder(resource) !== null)
    .sort(compareGrowthPlannerCatalogResources);
}

export function getGrowthPlannerCatalogResourceKindOrder(resource: ItemCatalogResource): number | null {
  return classifyGrowthResourceKind(resource);
}

function compareGrowthPlannerCatalogResources(a: ItemCatalogResource, b: ItemCatalogResource): number {
  const kindOrderA = getGrowthPlannerCatalogResourceKindOrder(a) ?? GROWTH_RESOURCE_KIND_ORDER.other;
  const kindOrderB = getGrowthPlannerCatalogResourceKindOrder(b) ?? GROWTH_RESOURCE_KIND_ORDER.other;
  const kindDelta = compareGrowthResourceKindOrder(kindOrderA, kindOrderB);
  if (kindDelta !== 0) {
    return kindDelta;
  }

  if (kindOrderA === GROWTH_RESOURCE_KIND_ORDER.favor && kindOrderB === GROWTH_RESOURCE_KIND_ORDER.favor) {
    const aIsGiftBox = isGiftBoxUid(a.uid);
    const bIsGiftBox = isGiftBoxUid(b.uid);
    if (aIsGiftBox !== bIsGiftBox) {
      return aIsGiftBox ? -1 : 1;
    }
  }

  if (kindOrderA === GROWTH_RESOURCE_KIND_ORDER.bd || kindOrderA === GROWTH_RESOURCE_KIND_ORDER.techNote) {
    const choiceBoxRarityA = getSkillMaterialChoiceBoxRarity(a.uid);
    const choiceBoxRarityB = getSkillMaterialChoiceBoxRarity(b.uid);

    if (choiceBoxRarityA !== null && choiceBoxRarityB === null) {
      return -1;
    }

    if (choiceBoxRarityA === null && choiceBoxRarityB !== null) {
      return 1;
    }

    if (choiceBoxRarityA !== null && choiceBoxRarityB !== null) {
      return choiceBoxRarityA - choiceBoxRarityB;
    }
  }

  if (shouldSortGrowthResourceKindByUid(kindOrderA) && shouldSortGrowthResourceKindByUid(kindOrderB)) {
    return compareUidAscending(a.uid, b.uid);
  }

  if (kindOrderA === GROWTH_RESOURCE_KIND_ORDER.equipment && kindOrderB === GROWTH_RESOURCE_KIND_ORDER.equipment) {
    const choiceBoxTierA = getEquipmentBlueprintChoiceBoxTier(a.uid);
    const choiceBoxTierB = getEquipmentBlueprintChoiceBoxTier(b.uid);
    const universalTypeA = getUniversalEquipmentBlueprintTypeKey(a.uid);
    const universalTypeB = getUniversalEquipmentBlueprintTypeKey(b.uid);

    if (universalTypeA !== null || universalTypeB !== null) {
      if (universalTypeA !== null && universalTypeB === null) {
        return -1;
      }
      if (universalTypeA === null && universalTypeB !== null) {
        return 1;
      }

      const universalTypeDelta = getEquipmentTypeOrder(a.uid) - getEquipmentTypeOrder(b.uid);
      if (universalTypeDelta !== 0) {
        return universalTypeDelta;
      }
      return Number(a.uid) - Number(b.uid);
    }

    if (a.type === "equipment" && b.type === "equipment") {
      const equipmentTypeOrderA = getEquipmentTypeOrder(a.uid);
      const equipmentTypeOrderB = getEquipmentTypeOrder(b.uid);
      const equipmentTypeDelta = equipmentTypeOrderA - equipmentTypeOrderB;
      if (equipmentTypeDelta !== 0) {
        return equipmentTypeDelta;
      }

      return getEquipmentTier(a.uid) - getEquipmentTier(b.uid);
    }

    if (a.type === "equipment" && choiceBoxTierB !== null) {
      return 1;
    }

    if (choiceBoxTierA !== null && b.type === "equipment") {
      return -1;
    }

    if (choiceBoxTierA !== null && choiceBoxTierB !== null) {
      return choiceBoxTierA - choiceBoxTierB;
    }
  }

  if (a.type === "equipment" && b.type === "equipment") {
    const equipmentTypeOrderA = getEquipmentTypeOrder(a.uid);
    const equipmentTypeOrderB = getEquipmentTypeOrder(b.uid);
    const equipmentTypeDelta = equipmentTypeOrderA - equipmentTypeOrderB;
    if (equipmentTypeDelta !== 0) {
      return equipmentTypeDelta;
    }

    return getEquipmentTier(a.uid) - getEquipmentTier(b.uid);
  }

  if (a.rarity !== b.rarity) {
    return a.rarity - b.rarity;
  }

  return Number(a.uid) - Number(b.uid);
}

function compareUidAscending(a: string, b: string): number {
  return Number(a) - Number(b);
}
