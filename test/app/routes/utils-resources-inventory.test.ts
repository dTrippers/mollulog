import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getActiveSensei } from "~/auth/authenticator.server";
import { ExpBalanceSummary } from "~/components/v2/features/resources/ExpBalanceSummary";
import {
  INVENTORY_QUANTITY_MAX,
  InventoryTile,
  type InventoryTileProps,
  parseInventoryQuantity,
} from "~/components/v2/features/resources/InventoryTile";
import { NeedBreakdownContent } from "~/components/v2/features/resources/NeedBreakdownContent";
import { aggregateGrowthResourceRequirements, GROWTH_RESOURCE_KIND_ORDER } from "~/domain/growth-resource";
import { ResourceTypeEnum } from "~/graphql/graphql";
import { getLogger } from "~/lib/observability.server";
import { getItemCatalogResources } from "~/models/item-catalog";
import { getRelationshipLevels } from "~/models/relationship-level";
import { getUserResourceInventoryMap, upsertUserResourceInventories } from "~/models/user-resource-inventory";
import {
  filterResourceInventoryResources,
  normalizeStoredResourceInventoryFilter,
  RESOURCE_INVENTORY_RARITY_OPTIONS,
  type ResourceInventoryFilterState,
} from "~/routes/utils.resources._components/ResourceInventoryFilterPanel";
import {
  buildGroupTileStates,
  buildInventoryResources,
  buildNeedBreakdownView,
  buildResourceGroups,
  buildResourceNeedBreakdown,
  buildSectionLayout,
  buildTileDetail,
  CHARACTER_EXP_PER_STUDENT,
  calculateMaterialExpBalance,
  calculateOwnedCharacterExp,
  countSectionShortages,
  formatCharacterExpEquivalent,
  getInventoryTileBadge,
  getResourceGroupEmptyText,
  getResourceInventoryEmptyText,
  hasAnyGrowthTarget,
  type InventoryResource,
  normalizeCategoryModes,
} from "~/routes/utils.resources._components/resource-inventory-model";
import { action, loader } from "~/routes/utils.resources.inventory";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/models/item-catalog", () => {
  const actual = jest.requireActual<typeof import("~/models/item-catalog")>("~/models/item-catalog");
  return { ...actual, getItemCatalogResources: jest.fn() };
});
jest.mock("~/models/relationship-level", () => ({ getRelationshipLevels: jest.fn() }));
jest.mock("~/models/user-resource-inventory", () => ({
  getUserResourceInventoryMap: jest.fn(),
  upsertUserResourceInventories: jest.fn(),
  parseUserResourceInventoryQuantity: (value: unknown) => {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
      throw new Error("invalid quantity");
    }
    return value;
  },
}));

const mockedGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockedGetCatalogResources = getItemCatalogResources as jest.MockedFunction<typeof getItemCatalogResources>;
const mockedGetLogger = getLogger as jest.MockedFunction<typeof getLogger>;
const mockedGetRelationshipLevels = getRelationshipLevels as jest.MockedFunction<typeof getRelationshipLevels>;
const mockedGetInventory = getUserResourceInventoryMap as jest.MockedFunction<typeof getUserResourceInventoryMap>;
const mockedUpsertInventory = upsertUserResourceInventories as jest.MockedFunction<
  typeof upsertUserResourceInventories
>;
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };

jest.mock("~/lib/observability.server", () => ({
  getLogger: jest.fn(() => logger),
}));

const env = { KV_CACHE: { get: jest.fn(async () => null) } } as unknown as Env;
const catalogResources = [
  {
    uid: "23",
    name: "엘리그마",
    rarity: 1,
    type: ResourceTypeEnum.Item,
    category: "favor",
    subCategory: null,
  },
  {
    uid: "23",
    name: "티타늄 해머",
    rarity: 4,
    type: ResourceTypeEnum.Equipment,
    category: "weapon_exp_growth_b",
    subCategory: null,
  },
] as const;

const giftBoxCatalogResources = [
  {
    uid: "100000",
    name: "선물 상자",
    rarity: 3,
    type: ResourceTypeEnum.Item,
    category: "consumable",
    subCategory: null,
  },
  {
    uid: "100008",
    name: "선물 선택 상자",
    rarity: 3,
    type: ResourceTypeEnum.Item,
    category: "consumable",
    subCategory: null,
  },
  {
    uid: "100009",
    name: "고급 선물 상자",
    rarity: 4,
    type: ResourceTypeEnum.Item,
    category: "consumable",
    subCategory: null,
  },
] as const;

const universalBlueprintCatalogResources = [
  ["501000", "모자 만능 설계도", "hat"],
  ["502000", "장갑 만능 설계도", "gloves"],
  ["503000", "신발 만능 설계도", "shoes"],
  ["504000", "가방 만능 설계도", "bag"],
  ["505000", "배지 만능 설계도", "badge"],
  ["506000", "헤어핀 만능 설계도", "hairpin"],
  ["507000", "부적 만능 설계도", "charm"],
  ["508000", "손목시계 만능 설계도", "watch"],
  ["509000", "목걸이 만능 설계도", "necklace"],
].map(([uid, name, category]) => ({
  uid,
  name,
  rarity: 1,
  type: ResourceTypeEnum.Equipment,
  category,
  subCategory: null,
}));

function routeArgs(request: Request) {
  return {
    request,
    context: { cloudflare: { env } },
  } as never;
}

function assertResponse(value: unknown): asserts value is Response {
  if (!(value instanceof Response)) {
    throw new Error("expected the loader to return a Response error");
  }
}

describe("resource inventory canonical identity", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetActiveSensei.mockResolvedValue({ id: 7 } as never);
    mockedGetCatalogResources.mockResolvedValue([...catalogResources, ...universalBlueprintCatalogResources] as never);
    mockedGetRelationshipLevels.mockResolvedValue([]);
    mockedGetInventory.mockResolvedValue({ "23": 4, "equipment:23": 8 });
    mockedUpsertInventory.mockResolvedValue(undefined);
  });

  it("keeps saved gift-plan requirements when current and target ranks are null", async () => {
    mockedGetRelationshipLevels.mockResolvedValue([
      { studentId: "student-a", currentLevel: null, currentExp: null, targetLevel: null, items: { "23": 4 } },
    ] as never);

    const result = await loader(routeArgs(new Request("https://mollulog.net/utils/resources/inventory")));

    expect(result).toMatchObject({
      // The aggregate keeps the field shape a page opened before the deploy reads.
      relationshipGiftRequirements: {
        items: [expect.objectContaining({ uid: "23", amount: 4, source: "relationship" })],
        characterExp: 0,
        credit: 0,
      },
      relationshipGiftRequirementsByStudent: {
        "student-a": {
          items: [expect.objectContaining({ uid: "23", amount: 4, source: "relationship" })],
          characterExp: 0,
          credit: 0,
        },
      },
    });
  });

  it("keeps colliding catalog resources distinct in editor-facing data", () => {
    const resources = buildInventoryResources(
      catalogResources.map((resource) => ({
        ...resource,
        inventoryUid: resource.type === ResourceTypeEnum.Item ? "23" : "equipment:23",
      })),
      [
        {
          uid: "23",
          name: "엘리그마",
          rarity: 1,
          type: ResourceTypeEnum.Item,
          category: "favor",
          subCategory: null,
          source: "relationship",
          amount: 5,
        },
        {
          uid: "23",
          name: "티타늄 해머",
          rarity: 4,
          type: ResourceTypeEnum.Equipment,
          category: "weapon_exp_growth_b",
          subCategory: null,
          source: "equipment",
          amount: 6,
        },
      ],
    );

    expect(
      resources.map(({ uid, inventoryUid, requiredAmount, type }) => ({ uid, inventoryUid, requiredAmount, type })),
    ).toEqual([
      { uid: "23", inventoryUid: "23", requiredAmount: 5, type: ResourceTypeEnum.Item },
      { uid: "23", inventoryUid: "equipment:23", requiredAmount: 6, type: ResourceTypeEnum.Equipment },
    ]);
  });

  it("assigns a canonical key to a missing required resource that collides with the catalog", () => {
    const resources = buildInventoryResources(
      [catalogResources[0]],
      [
        {
          uid: "23",
          name: "티타늄 해머",
          rarity: 4,
          type: ResourceTypeEnum.Equipment,
          category: "weapon_exp_growth_b",
          subCategory: null,
          source: "equipment",
          amount: 6,
        },
      ],
    );

    expect(resources.map(({ inventoryUid, type }) => ({ inventoryUid, type }))).toEqual([
      { inventoryUid: "23", type: ResourceTypeEnum.Item },
      { inventoryUid: "equipment:23", type: ResourceTypeEnum.Equipment },
    ]);
  });

  it("fails explicitly instead of rendering a required resource without catalog metadata", () => {
    expect(() =>
      buildInventoryResources(
        [...catalogResources],
        [
          {
            uid: "101001",
            name: "",
            rarity: 1,
            type: ResourceTypeEnum.Equipment,
            category: "hat",
            subCategory: null,
            source: "equipment",
            amount: 1,
          },
        ],
      ),
    ).toThrow("필요한 재화 카탈로그 정보를 확인하지 못했어요");
  });

  it("loads both canonical inventory keys with their stored quantities", async () => {
    const result = await loader(routeArgs(new Request("https://mollulog.net/utils/resources/inventory")));
    const payload = result as Extract<Awaited<ReturnType<typeof loader>>, { resources: unknown }>;

    expect(payload.resources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ uid: "23", inventoryUid: "23", name: "엘리그마" }),
        expect.objectContaining({ uid: "23", inventoryUid: "equipment:23", name: "티타늄 해머" }),
      ]),
    );
    expect(payload.ownedQuantities).toEqual({ "23": 4, "equipment:23": 8 });
  });

  it("loads gift boxes into the editor catalog with their stored quantities", async () => {
    const ownedQuantities = { "100000": 2, "100008": 5, "100009": 1 };
    mockedGetCatalogResources.mockResolvedValue([
      ...giftBoxCatalogResources,
      ...universalBlueprintCatalogResources,
    ] as never);
    mockedGetInventory.mockResolvedValue(ownedQuantities);

    const result = await loader(routeArgs(new Request("https://mollulog.net/utils/resources/inventory")));
    const payload = result as Extract<Awaited<ReturnType<typeof loader>>, { resources: unknown }>;

    expect(
      payload.resources
        .filter(({ uid }) => giftBoxCatalogResources.some((resource) => resource.uid === uid))
        .map(({ uid, inventoryUid }) => [uid, inventoryUid]),
    ).toEqual([
      ["100000", "100000"],
      ["100008", "100008"],
      ["100009", "100009"],
    ]);
    expect(payload.ownedQuantities).toEqual(ownedQuantities);
  });

  it("loads all canonical universal equipment blueprints with their stored quantities", async () => {
    const ownedQuantities = Object.fromEntries(universalBlueprintCatalogResources.map(({ uid }) => [uid, 2]));
    mockedGetCatalogResources.mockResolvedValue(universalBlueprintCatalogResources as never);
    mockedGetInventory.mockResolvedValue(ownedQuantities);

    const result = await loader(routeArgs(new Request("https://mollulog.net/utils/resources/inventory")));
    const payload = result as Extract<Awaited<ReturnType<typeof loader>>, { resources: unknown }>;

    expect(payload.resources.map(({ uid, name, inventoryUid }) => [uid, name, inventoryUid])).toEqual(
      universalBlueprintCatalogResources.map(({ uid, name }) => [uid, name, uid]),
    );
    expect(payload.ownedQuantities).toEqual(ownedQuantities);
  });

  it("refreshes a stale incomplete catalog once before loading the planner", async () => {
    const staleCatalogResources = universalBlueprintCatalogResources.slice(0, -1);
    mockedGetCatalogResources
      .mockResolvedValueOnce(staleCatalogResources as never)
      .mockResolvedValueOnce(universalBlueprintCatalogResources as never);
    const ownedQuantities = Object.fromEntries(universalBlueprintCatalogResources.map(({ uid }) => [uid, 2]));
    mockedGetInventory.mockResolvedValue(ownedQuantities);

    const result = await loader(routeArgs(new Request("https://mollulog.net/utils/resources/inventory")));
    const payload = result as Extract<Awaited<ReturnType<typeof loader>>, { resources: unknown }>;

    expect(payload.resources.map(({ uid }) => uid)).toEqual(universalBlueprintCatalogResources.map(({ uid }) => uid));
    expect(mockedGetCatalogResources).toHaveBeenNthCalledWith(1, env);
    expect(mockedGetCatalogResources).toHaveBeenNthCalledWith(2, env, true);
  });

  it("logs a forced refresh failure before returning the safe catalog error", async () => {
    const incompleteCatalogResources = universalBlueprintCatalogResources.slice(0, -1);
    const refreshError = new Error("catalog refresh failed; password=secret");
    mockedGetCatalogResources
      .mockResolvedValueOnce(incompleteCatalogResources as never)
      .mockRejectedValueOnce(refreshError);

    const error = await loader(routeArgs(new Request("https://mollulog.net/utils/resources/inventory"))).catch(
      (value) => value,
    );

    assertResponse(error);
    expect(error.status).toBe(503);
    await expect(error.text()).resolves.toBe("만능 설계도 정보를 불러오지 못했어요.");
    expect(mockedGetCatalogResources).toHaveBeenNthCalledWith(1, env);
    expect(mockedGetCatalogResources).toHaveBeenNthCalledWith(2, env, true);
    expect(mockedGetLogger).toHaveBeenCalledWith(env, undefined, {
      route: "utils.resources.inventory.loader",
    });
    expect(logger.error).toHaveBeenCalledWith("Failed to refresh resource inventory catalog", undefined, {
      forceRefresh: true,
      errorCategory: "Error",
    });
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain("password=secret");
  });

  it("returns an explicit 503 when a canonical universal equipment blueprint is missing", async () => {
    const incompleteCatalogResources = universalBlueprintCatalogResources.slice(0, -1);
    mockedGetCatalogResources
      .mockResolvedValueOnce(incompleteCatalogResources as never)
      .mockResolvedValueOnce(incompleteCatalogResources as never);

    const error = await loader(routeArgs(new Request("https://mollulog.net/utils/resources/inventory"))).catch(
      (value) => value,
    );

    assertResponse(error);
    expect(error.status).toBe(503);
    await expect(error.text()).resolves.toBe("만능 설계도 정보를 불러오지 못했어요.");
    expect(mockedGetCatalogResources).toHaveBeenNthCalledWith(1, env);
    expect(mockedGetCatalogResources).toHaveBeenNthCalledWith(2, env, true);
  });

  it("returns the same explicit 503 when canonical universal metadata mismatches", async () => {
    const mismatchedCatalogResources = universalBlueprintCatalogResources.map((resource, index) =>
      index === 0 ? { ...resource, category: "gloves" } : resource,
    );
    mockedGetCatalogResources
      .mockResolvedValueOnce(mismatchedCatalogResources as never)
      .mockResolvedValueOnce(mismatchedCatalogResources as never);

    const error = await loader(routeArgs(new Request("https://mollulog.net/utils/resources/inventory"))).catch(
      (value) => value,
    );

    assertResponse(error);
    expect(error.status).toBe(503);
    await expect(error.text()).resolves.toBe("만능 설계도 정보를 불러오지 못했어요.");
    expect(mockedGetCatalogResources).toHaveBeenNthCalledWith(1, env);
    expect(mockedGetCatalogResources).toHaveBeenNthCalledWith(2, env, true);
  });

  it("accepts and persists a canonical universal equipment blueprint key", async () => {
    mockedGetCatalogResources.mockResolvedValue([...catalogResources, ...universalBlueprintCatalogResources] as never);
    mockedGetInventory.mockResolvedValue({ "501000": 1 });

    const result = await action(
      routeArgs(
        new Request("https://mollulog.net/utils/resources/inventory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: [{ itemUid: "501000", quantity: 3 }] }),
        }),
      ),
    );

    expect((result as { data: unknown }).data).toEqual({ saved: true, savedAt: expect.any(Number) });
    expect(mockedUpsertInventory).toHaveBeenCalledWith(env, 7, [{ itemUid: "501000", quantity: 3 }]);
  });

  it("accepts a gift-box quantity in the inventory save action", async () => {
    mockedGetCatalogResources.mockResolvedValue([
      ...giftBoxCatalogResources,
      ...universalBlueprintCatalogResources,
    ] as never);
    mockedGetInventory.mockResolvedValue({ "100000": 1 });

    const result = await action(
      routeArgs(
        new Request("https://mollulog.net/utils/resources/inventory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: [{ itemUid: "100000", quantity: 3 }] }),
        }),
      ),
    );

    expect((result as { data: unknown }).data).toEqual({ saved: true, savedAt: expect.any(Number) });
    expect(mockedUpsertInventory).toHaveBeenCalledWith(env, 7, [{ itemUid: "100000", quantity: 3 }]);
  });

  it("does not allocate gift-box quantities against individual gift requirements", () => {
    const individualGift = {
      uid: "5017",
      name: "일반 선물",
      rarity: 3,
      type: ResourceTypeEnum.Item,
      category: "favor",
      subCategory: null,
      source: "relationship" as const,
      amount: 3,
    };
    const resources = buildInventoryResources([...giftBoxCatalogResources, { ...individualGift }], [individualGift]);

    const shortageGroups = buildResourceGroups(
      resources,
      { [GROWTH_RESOURCE_KIND_ORDER.favor]: "all" },
      { search: "", rarities: [], shortageOnly: true },
      0,
      { "100000": 100, "100008": 100, "100009": 100, "5017": 0 },
    );

    expect(shortageGroups[0]?.resources.map(({ uid, requiredAmount }) => [uid, requiredAmount])).toEqual([["5017", 3]]);
  });

  it("applies name and rarity filters to gift boxes", () => {
    const resources = [...giftBoxCatalogResources];

    expect(
      filterResourceInventoryResources(resources, { search: "선물 선택", rarities: [3] }).map(({ uid }) => uid),
    ).toEqual(["100008"]);
    expect(
      filterResourceInventoryResources(resources, { search: "선물", rarities: [4] }).map(({ uid }) => uid),
    ).toEqual(["100009"]);
  });

  it("accepts and persists a canonical equipment key separately from the colliding item", async () => {
    const result = await action(
      routeArgs(
        new Request("https://mollulog.net/utils/resources/inventory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: [{ itemUid: "equipment:23", quantity: 10 }] }),
        }),
      ),
    );

    expect(result).toMatchObject({ type: "DataWithResponseInit" });
    expect((result as { data: unknown }).data).toEqual({ saved: true, savedAt: expect.any(Number) });
    expect(mockedUpsertInventory).toHaveBeenCalledWith(env, 7, [{ itemUid: "equipment:23", quantity: 10 }]);
  });

  it("rejects a mixed save before upserting when the universal catalog is incomplete", async () => {
    const incompleteCatalogResources = [...catalogResources, ...universalBlueprintCatalogResources.slice(0, -1)];
    mockedGetCatalogResources
      .mockResolvedValueOnce(incompleteCatalogResources as never)
      .mockResolvedValueOnce(incompleteCatalogResources as never);

    const result = await action(
      routeArgs(
        new Request("https://mollulog.net/utils/resources/inventory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: [
              { itemUid: "23", quantity: 5 },
              { itemUid: "509000", quantity: 3 },
            ],
          }),
        }),
      ),
    );

    expect(result).toMatchObject({
      type: "DataWithResponseInit",
      data: { error: "보유 재화를 저장하지 못했어요. 잠시 후 다시 시도해 주세요." },
      init: { status: 503 },
    });
    expect(mockedUpsertInventory).not.toHaveBeenCalled();
    expect(mockedGetCatalogResources).toHaveBeenNthCalledWith(1, env);
    expect(mockedGetCatalogResources).toHaveBeenNthCalledWith(2, env, true);
  });

  it("keeps malformed payloads actionable without logging a server failure", async () => {
    const result = await action(
      routeArgs(
        new Request("https://mollulog.net/utils/resources/inventory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: "not-an-array" }),
        }),
      ),
    );

    expect(result).toMatchObject({ data: { error: "저장할 재화가 필요해요" }, init: { status: 400 } });
    expect(mockedUpsertInventory).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("returns a safe retryable 500 and logs unexpected inventory write failures", async () => {
    const internalError = new Error("SQL timeout; password=secret");
    mockedUpsertInventory.mockRejectedValueOnce(internalError);

    const result = await action(
      routeArgs(
        new Request("https://mollulog.net/utils/resources/inventory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: [{ itemUid: "equipment:23", quantity: 10 }] }),
        }),
      ),
    );

    expect(result).toMatchObject({
      data: { error: "보유 재화를 저장하지 못했어요. 잠시 후 다시 시도해 주세요." },
      init: { status: 500 },
    });
    expect(JSON.stringify(result)).not.toContain("password=secret");
    expect(logger.error).toHaveBeenCalledWith(
      "Failed to save resource inventory",
      internalError,
      expect.objectContaining({ userId: 7, itemCount: 1 }),
    );
  });
});

describe("resource inventory filter", () => {
  const resources = [
    { uid: "1", name: "Basic Hammer", rarity: 1 },
    { uid: "2", name: "Titanium Hammer", rarity: 4 },
    { uid: "3", name: "Mystic Lens", rarity: 2 },
  ];

  it("uses the canonical item rarity labels", () => {
    expect(
      RESOURCE_INVENTORY_RARITY_OPTIONS.map(({ value, label, swatchClassName }) => [value, label, swatchClassName]),
    ).toEqual([
      [1, "N", "bg-v2-item-rarity-1"],
      [2, "R", "bg-v2-item-rarity-2"],
      [3, "SR", "bg-v2-item-rarity-3"],
      [4, "SSR", "bg-v2-item-rarity-4"],
    ]);
  });

  it("matches case-insensitive name substrings", () => {
    expect(filterResourceInventoryResources(resources, { search: "HAMMER", rarities: [] })).toEqual([
      resources[0],
      resources[1],
    ]);
  });

  it("uses OR semantics for multiple selected rarities", () => {
    expect(filterResourceInventoryResources(resources, { search: "", rarities: [1, 4] })).toEqual([
      resources[0],
      resources[1],
    ]);
  });

  it("combines name and rarity filters with AND semantics", () => {
    expect(filterResourceInventoryResources(resources, { search: "hammer", rarities: [4] })).toEqual([resources[1]]);
  });

  it("combines shortage, name, and rarity filters with AND semantics", () => {
    const resourcesWithShortage = resources.map((resource) => ({
      ...resource,
      shortage: resource.uid === "2",
    }));

    expect(
      filterResourceInventoryResources(resourcesWithShortage, {
        search: "hammer",
        rarities: [4],
        shortageOnly: true,
      }),
    ).toEqual([resourcesWithShortage[1]]);
    expect(
      filterResourceInventoryResources(resourcesWithShortage, {
        search: "hammer",
        rarities: [],
        shortageOnly: true,
      }),
    ).toEqual([resourcesWithShortage[1]]);
  });

  it("uses shortage-aware empty copy without hiding active name or rarity filters", () => {
    expect(getResourceInventoryEmptyText({ search: "", rarities: [], shortageOnly: true })).toBe(
      "부족한 재화가 없어요",
    );
    expect(getResourceInventoryEmptyText({ search: "보고서", rarities: [], shortageOnly: true })).toBe(
      "조건에 맞는 부족 재화가 없어요",
    );
    expect(getResourceInventoryEmptyText({ search: "", rarities: [4], shortageOnly: true })).toBe(
      "조건에 맞는 부족 재화가 없어요",
    );
  });

  it("treats an empty rarity selection as all rarities", () => {
    const filter: ResourceInventoryFilterState = { search: "", rarities: [] };
    expect(filterResourceInventoryResources(resources, filter)).toEqual(resources);
  });

  it("applies the resource filter after category mode filtering", () => {
    const inventoryResources = resources.map((resource) => ({
      ...resource,
      type: ResourceTypeEnum.Item,
      category: "favor",
      subCategory: null,
      requiredAmount: resource.uid === "1" ? 3 : 0,
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.favor,
    }));
    const groups = buildResourceGroups(
      inventoryResources,
      { [GROWTH_RESOURCE_KIND_ORDER.favor]: "needed" },
      { search: "", rarities: [] },
      0,
      {},
    );

    expect(groups[0]?.resources.map((resource) => resource.uid)).toEqual(["1"]);

    const filteredGroups = buildResourceGroups(
      inventoryResources,
      { [GROWTH_RESOURCE_KIND_ORDER.favor]: "needed" },
      { search: "zzz", rarities: [] },
      0,
      {},
    );

    expect(filteredGroups).toEqual([]);
  });

  it("shows only short resources in a category set to the shortage mode", () => {
    const inventoryResources = resources.map((resource) => ({
      ...resource,
      type: ResourceTypeEnum.Item,
      category: "favor",
      subCategory: null,
      requiredAmount: resource.uid === "3" ? 0 : 3,
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.favor,
    }));

    const groups = buildResourceGroups(
      inventoryResources,
      { [GROWTH_RESOURCE_KIND_ORDER.favor]: "shortage" },
      { search: "", rarities: [] },
      0,
      { "1": 3, "2": 1 },
    );

    expect(groups.map((group) => [group.mode, group.shortageOverride])).toEqual([["shortage", false]]);
    expect(groups[0]?.resources.map((resource) => resource.uid)).toEqual(["2"]);
  });

  it("overrides every category mode with the shortage filter and restores them when it is cleared", () => {
    const favorResources = resources.map((resource) => ({
      ...resource,
      type: ResourceTypeEnum.Item,
      category: "favor",
      subCategory: null,
      requiredAmount: resource.uid === "1" ? 3 : 0,
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.favor,
    }));
    const elephResource = {
      uid: "9001",
      name: "학생 엘레프",
      rarity: 1,
      type: ResourceTypeEnum.Item,
      category: "secretstone",
      subCategory: null,
      requiredAmount: 5,
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.eleph,
    };
    const categoryModes = {
      [GROWTH_RESOURCE_KIND_ORDER.favor]: "all",
      [GROWTH_RESOURCE_KIND_ORDER.eleph]: "needed",
    } as const;
    const quantities = { "1": 0, "9001": 5 };

    const overridden = buildResourceGroups(
      [...favorResources, elephResource],
      categoryModes,
      { search: "", rarities: [], shortageOnly: true },
      0,
      quantities,
    );
    expect(
      overridden.map((group) => [group.kindOrder, group.mode, group.shortageOverride, group.resources.length]),
    ).toEqual(
      expect.arrayContaining([
        [GROWTH_RESOURCE_KIND_ORDER.favor, "shortage", true, 1],
        [GROWTH_RESOURCE_KIND_ORDER.eleph, "shortage", true, 0],
      ]),
    );
    expect(overridden).toHaveLength(2);

    const restored = buildResourceGroups(
      [...favorResources, elephResource],
      categoryModes,
      { search: "", rarities: [], shortageOnly: false },
      0,
      quantities,
    );
    expect(restored.map((group) => [group.kindOrder, group.mode, group.shortageOverride])).toEqual(
      expect.arrayContaining([
        [GROWTH_RESOURCE_KIND_ORDER.favor, "all", false],
        [GROWTH_RESOURCE_KIND_ORDER.eleph, "needed", false],
      ]),
    );
  });

  it("still hides categories without a match when a name filter is combined with the shortage filter", () => {
    const inventoryResources = resources.map((resource) => ({
      ...resource,
      type: ResourceTypeEnum.Item,
      category: "favor",
      subCategory: null,
      requiredAmount: 3,
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.favor,
    }));

    const groups = buildResourceGroups(
      inventoryResources,
      {},
      { search: "zzz", rarities: [], shortageOnly: true },
      0,
      {},
    );

    expect(groups).toEqual([]);
  });

  it("keeps shortage-mode categories whose resources match the name or rarity filter even with no shortage", () => {
    const inventoryResources = resources.map((resource) => ({
      ...resource,
      type: ResourceTypeEnum.Item,
      category: "favor",
      subCategory: null,
      requiredAmount: 3,
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.favor,
    }));
    const stocked = { "1": 3, "2": 3, "3": 3 };
    const allRarities = RESOURCE_INVENTORY_RARITY_OPTIONS.map(({ value }) => value);

    const overridden = buildResourceGroups(
      inventoryResources,
      {},
      { search: "", rarities: allRarities, shortageOnly: true },
      0,
      stocked,
    );
    expect(overridden.map((group) => [group.mode, group.resources.length])).toEqual([["shortage", 0]]);

    const shortageTab = buildResourceGroups(
      inventoryResources,
      { [GROWTH_RESOURCE_KIND_ORDER.favor]: "shortage" },
      { search: "hammer", rarities: [] },
      0,
      stocked,
    );
    expect(shortageTab.map((group) => [group.mode, group.resources.length])).toEqual([["shortage", 0]]);
  });

  it("keeps only known category modes when restoring them from storage", () => {
    expect(normalizeCategoryModes({ "3": "shortage", "4": "needed", "5": "unknown", abc: "all", "6": 1 })).toEqual({
      3: "shortage",
      4: "needed",
    });
    expect(normalizeCategoryModes(null)).toEqual({});
    expect(normalizeCategoryModes(["all"])).toEqual({});
  });

  it("restores only valid rarity and shortage filter values from storage", () => {
    expect(normalizeStoredResourceInventoryFilter({ rarities: [4, 4, 9, "2", 1], shortageOnly: true })).toEqual({
      rarities: [4, 1],
      shortageOnly: true,
    });
    expect(normalizeStoredResourceInventoryFilter({ search: "망치", shortageOnly: "yes" })).toEqual({});
    expect(normalizeStoredResourceInventoryFilter("broken")).toEqual({});
  });

  it("does not classify a resource as short when its choice boxes cover the final deficit", () => {
    const inventoryResources = [
      {
        uid: "101001",
        name: "모자 설계도 2티어",
        rarity: 1,
        type: ResourceTypeEnum.Equipment,
        category: "hat",
        subCategory: null,
        requiredAmount: 5,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
      {
        uid: "150028",
        name: "2티어 장비 설계도 선택 상자",
        rarity: 1,
        type: ResourceTypeEnum.Item,
        category: null,
        subCategory: null,
        requiredAmount: 5,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
    ];

    const groups = buildResourceGroups(
      inventoryResources,
      { [GROWTH_RESOURCE_KIND_ORDER.equipment]: "needed" },
      { search: "", rarities: [], shortageOnly: true },
      0,
      { "101001": 0, "150028": 5 },
    );

    expect(groups.map((group) => [group.mode, group.resources.length])).toEqual([["shortage", 0]]);
  });

  it("keeps shared equipment choice-box allocation stable when shortage filtering narrows tiles", () => {
    const inventoryResources = [
      {
        uid: "101001",
        name: "A 설계도",
        rarity: 1,
        type: ResourceTypeEnum.Equipment,
        category: "hat",
        subCategory: null,
        requiredAmount: 4,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
      {
        uid: "102001",
        name: "B 설계도",
        rarity: 1,
        type: ResourceTypeEnum.Equipment,
        category: "gloves",
        subCategory: null,
        requiredAmount: 4,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
      {
        uid: "150028",
        name: "2티어 선택 상자",
        rarity: 1,
        type: ResourceTypeEnum.Item,
        category: null,
        subCategory: null,
        requiredAmount: 8,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
    ];

    const groups = buildResourceGroups(
      inventoryResources,
      { [GROWTH_RESOURCE_KIND_ORDER.equipment]: "needed" },
      { search: "", rarities: [], shortageOnly: true },
      0,
      { "101001": 0, "102001": 0, "150028": 6 },
    );

    expect(groups[0]?.resources.map((resource) => resource.uid)).toEqual(["102001", "150028"]);
    expect(groups[0]?.allocationResources.map((resource) => resource.uid)).toEqual(["101001", "102001", "150028"]);
  });

  it("uses one full equipment allocation for direct, choice-box, and universal shortage filtering", () => {
    const inventoryResources = [
      {
        uid: "101004",
        name: "T5 모자 설계도",
        rarity: 1,
        type: ResourceTypeEnum.Equipment,
        category: "hat",
        subCategory: null,
        requiredAmount: 1,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
      {
        uid: "102004",
        name: "T5 장갑 설계도",
        rarity: 1,
        type: ResourceTypeEnum.Equipment,
        category: "gloves",
        subCategory: null,
        requiredAmount: 2,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
      {
        uid: "150031",
        name: "T5 선택 상자",
        rarity: 1,
        type: ResourceTypeEnum.Item,
        category: null,
        subCategory: null,
        requiredAmount: 3,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
      {
        uid: "501000",
        name: "모자 만능 설계도",
        rarity: 1,
        type: ResourceTypeEnum.Equipment,
        category: "hat",
        subCategory: null,
        requiredAmount: 0,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
      {
        uid: "502000",
        name: "장갑 만능 설계도",
        rarity: 1,
        type: ResourceTypeEnum.Equipment,
        category: "gloves",
        subCategory: null,
        requiredAmount: 0,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
    ];

    const groups = buildResourceGroups(
      inventoryResources,
      { [GROWTH_RESOURCE_KIND_ORDER.equipment]: "needed" },
      { search: "", rarities: [], shortageOnly: true },
      0,
      { "101004": 0, "102004": 0, "150031": 1, "501000": 7, "502000": 0 },
    );

    expect(groups[0]?.resources.map((resource) => resource.uid)).toEqual(["102004", "150031", "502000"]);
    expect(groups[0]?.allocationResources.map((resource) => resource.uid)).toEqual([
      "101004",
      "102004",
      "150031",
      "501000",
      "502000",
    ]);
  });

  it("does not mark a direct blueprint or optional choice box short when universal stock covers it", () => {
    const inventoryResources = [
      {
        uid: "101004",
        name: "T5 모자 설계도",
        rarity: 1,
        type: ResourceTypeEnum.Equipment,
        category: "hat",
        subCategory: null,
        requiredAmount: 1,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
      {
        uid: "150031",
        name: "T5 선택 상자",
        rarity: 1,
        type: ResourceTypeEnum.Item,
        category: null,
        subCategory: null,
        requiredAmount: 1,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
      {
        uid: "501000",
        name: "모자 만능 설계도",
        rarity: 1,
        type: ResourceTypeEnum.Equipment,
        category: "hat",
        subCategory: null,
        requiredAmount: 0,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      },
    ];

    const groups = buildResourceGroups(
      inventoryResources,
      { [GROWTH_RESOURCE_KIND_ORDER.equipment]: "needed" },
      { search: "", rarities: [], shortageOnly: true },
      0,
      { "101004": 0, "150031": 0, "501000": 7 },
    );

    expect(groups.map((group) => [group.mode, group.resources.length])).toEqual([["shortage", 0]]);
  });

  it("keeps shared skill-material choice-box allocation stable when shortage filtering narrows tiles", () => {
    const inventoryResources = [
      {
        uid: "3001",
        name: "A BD",
        rarity: 1,
        type: ResourceTypeEnum.Item,
        category: null,
        subCategory: "cd_item",
        requiredAmount: 4,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.bd,
      },
      {
        uid: "3002",
        name: "B BD",
        rarity: 1,
        type: ResourceTypeEnum.Item,
        category: null,
        subCategory: "cd_item",
        requiredAmount: 4,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.bd,
      },
      {
        uid: "150004",
        name: "1등급 BD 선택 상자",
        rarity: 1,
        type: ResourceTypeEnum.Item,
        category: null,
        subCategory: null,
        requiredAmount: 8,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.bd,
      },
    ];

    const groups = buildResourceGroups(
      inventoryResources,
      { [GROWTH_RESOURCE_KIND_ORDER.bd]: "needed" },
      { search: "", rarities: [], shortageOnly: true },
      0,
      { "3001": 0, "3002": 0, "150004": 6 },
    );

    expect(groups[0]?.resources.map((resource) => resource.uid)).toEqual(["3002", "150004"]);
    expect(groups[0]?.allocationResources.map((resource) => resource.uid)).toEqual(["3001", "3002", "150004"]);
  });

  it("uses combined activity-report EXP for shortage filtering", () => {
    const reports = ["13", "12", "11", "10"].map((uid) => ({
      uid,
      name: `보고서 ${uid}`,
      rarity: Number(uid) - 9,
      type: ResourceTypeEnum.Item,
      category: "character_exp_growth",
      subCategory: null,
      requiredAmount: 0,
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.characterExp,
    }));

    const shortageGroups = buildResourceGroups(
      reports,
      { [GROWTH_RESOURCE_KIND_ORDER.characterExp]: "all" },
      { search: "", rarities: [], shortageOnly: true },
      10_001,
      { "13": 1 },
    );
    expect(shortageGroups[0]?.resources.map((resource) => resource.uid)).toEqual(reports.map(({ uid }) => uid));

    const coveredGroups = buildResourceGroups(
      reports,
      { [GROWTH_RESOURCE_KIND_ORDER.characterExp]: "all" },
      { search: "", rarities: [], shortageOnly: true },
      10_000,
      { "13": 1 },
    );
    expect(coveredGroups.map((group) => [group.mode, group.resources.length])).toEqual([["shortage", 0]]);
  });

  it("formats activity-report equivalents as floored natural-number counts", () => {
    expect(calculateOwnedCharacterExp({ "13": 1 })).toBe(10_000);
    expect(formatCharacterExpEquivalent(0)).toBe("1명분 미만");
    expect(formatCharacterExpEquivalent(CHARACTER_EXP_PER_STUDENT - 1)).toBe("1명분 미만");
    expect(formatCharacterExpEquivalent(CHARACTER_EXP_PER_STUDENT)).toBe("1명분");
    expect(formatCharacterExpEquivalent(CHARACTER_EXP_PER_STUDENT * 2.9)).toBe("2명분");
  });
});

describe("resource inventory editor material EXP", () => {
  const noWeaponExp = { a: 0, b: 0, c: 0, none: 0 };
  const stones = ["1", "2", "3", "4"].map((uid) => ({
    uid,
    inventoryUid: `equipment:${uid}`,
    name: `강화석 ${uid}`,
    rarity: Number(uid),
    type: ResourceTypeEnum.Equipment,
    category: "exp",
    subCategory: null,
    requiredAmount: 0,
    kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipmentExp,
  }));
  const weaponMaterials = ["10", "20", "43"].map((uid) => ({
    uid,
    inventoryUid: `equipment:${uid}`,
    name: `재료 ${uid}`,
    rarity: (Number(uid) % 10) + 1,
    type: ResourceTypeEnum.Equipment,
    category: `weapon_exp_growth_${uid[0] === "1" ? "a" : uid[0] === "2" ? "b" : "z"}`,
    subCategory: null,
    requiredAmount: 0,
    kindOrder: GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth,
  }));

  it("totals enhancement-stone EXP by inventory UID against the required EXP", () => {
    const balance = calculateMaterialExpBalance(
      GROWTH_RESOURCE_KIND_ORDER.equipmentExp,
      stones,
      // Item UIDs 1-4 are other resources and must not count as stones.
      { "1": 99, "equipment:1": 2, "equipment:4": 1 },
      { equipmentExp: 6000, weaponExp: noWeaponExp },
    );
    expect(balance).toEqual({ requiredExp: 6000, ownedExp: 5940, balance: -60 });
  });

  it("applies the weapon bonus to the matching family and the universal family", () => {
    const balance = calculateMaterialExpBalance(
      GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth,
      weaponMaterials,
      { "equipment:10": 10, "equipment:20": 10, "equipment:43": 1 },
      { equipmentExp: 0, weaponExp: { a: 1650, b: 0, c: 0, none: 0 } },
    );
    // a: 100 x 1.5 = 150, z: 1000 x 1.5 = 1500, and b stays as 100 base EXP.
    expect(balance).toEqual({ requiredExp: 1650, ownedExp: 1750, balance: 100 });
  });

  it("returns no balance for other categories", () => {
    expect(
      calculateMaterialExpBalance(GROWTH_RESOURCE_KIND_ORDER.bd, [], {}, { equipmentExp: 1, weaponExp: noWeaponExp }),
    ).toBeNull();
  });

  it("marks every stone short in the shortage tab when the total EXP is short", () => {
    const required = { equipmentExp: 6000, weaponExp: noWeaponExp };
    const shortageGroups = buildResourceGroups(
      stones,
      {},
      { search: "", rarities: [], shortageOnly: true },
      0,
      { "equipment:4": 1 },
      required,
    );
    expect(shortageGroups[0]?.resources.map((resource) => resource.uid)).toEqual(["1", "2", "3", "4"]);

    const coveredGroups = buildResourceGroups(
      stones,
      {},
      { search: "", rarities: [], shortageOnly: true },
      0,
      { "equipment:4": 2 },
      required,
    );
    expect(coveredGroups.map((group) => [group.mode, group.resources.length])).toEqual([["shortage", 0]]);
  });

  it("shows every stone in the all mode even without per-item requirements", () => {
    const groups = buildResourceGroups(stones, {}, { search: "", rarities: [], shortageOnly: false }, 0, {});
    expect(groups.map((group) => [group.mode, group.resources.length])).toEqual([["all", 4]]);
  });
});

function inventoryResource(
  overrides: Partial<InventoryResource> & Pick<InventoryResource, "uid" | "name" | "kindOrder">,
): InventoryResource {
  return {
    rarity: 1,
    type: ResourceTypeEnum.Item,
    category: null,
    subCategory: null,
    requiredAmount: 0,
    ...overrides,
  };
}

const noFlowInputProps = {
  "data-number-input-flow": "test",
  onFocus: () => {},
  onKeyDown: () => {},
};

function renderTile(props: Partial<InventoryTileProps> = {}) {
  return renderToStaticMarkup(
    createElement(InventoryTile, {
      inventoryUid: "equipment:501000",
      itemUid: "501000",
      resourceType: ResourceTypeEnum.Equipment,
      name: "모자 만능 설계도",
      rarity: 1,
      badge: "만능",
      metrics: { required: 1400, result: { tone: "shortage", amount: 1397 }, segments: null },
      owned: 3,
      changed: false,
      inputProps: noFlowInputProps,
      onQuantityChange: jest.fn(),
      ...props,
    }),
  );
}

describe("resource inventory tile", () => {
  it("gives the quantity input a resource-specific accessible name and shows the badge", () => {
    const markup = renderTile();

    expect(markup).toContain('aria-label="모자 만능 설계도 보유 수량"');
    expect(markup).toContain("만능");
    expect(markup).toContain("1,397개 부족");
    expect(getInventoryTileBadge({ uid: "501000" })).toBe("만능");
    expect(getInventoryTileBadge({ uid: "101004" })).toBe("T5");
    expect(getInventoryTileBadge({ uid: "150028" })).toBe("T2");
    expect(getInventoryTileBadge({ uid: "3001" })).toBeNull();
  });

  it("keeps a result up to 12 characters on one line and wraps a longer one after the number", () => {
    const short = renderTile({
      metrics: { required: 0, result: { tone: "surplus", amount: 999_999 }, segments: null },
    });
    expect(short).toContain("999,999개 여유");
    expect(short).not.toContain("<wbr/>");

    const long = renderTile({
      metrics: { required: 20, result: { tone: "surplus", amount: 2_147_483_627 }, segments: null },
    });
    expect(long).toContain(
      '<span class="whitespace-nowrap">2,147,483,627</span><wbr/><span class="whitespace-nowrap">개 여유</span>',
    );
    expect(long).toContain("text-[0.5625rem]");
  });

  it("clamps overlarge quantities to the database integer bound and keeps only digits", () => {
    expect(parseInventoryQuantity(String(INVENTORY_QUANTITY_MAX + 1))).toEqual({
      value: INVENTORY_QUANTITY_MAX,
      digits: String(INVENTORY_QUANTITY_MAX),
    });
    expect(parseInventoryQuantity("1,2a3")).toEqual({ value: 123, digits: "123" });
    expect(parseInventoryQuantity("")).toEqual({ value: 0, digits: "" });
    expect(renderTile({ owned: INVENTORY_QUANTITY_MAX })).toContain('value="2,147,483,647"');
  });

  it("keeps the 필요 line out of the Tab order when it opens the 필요량 내역", () => {
    const markup = renderTile({ needTrigger: { key: "item:1", open: false } });

    expect(markup).toContain('data-need-trigger="item:1"');
    expect(markup).toContain('tabindex="-1"');
    expect(markup).toContain('aria-expanded="false"');
  });

  it("shows only the icon and the 보유 input for an item outside the current view", () => {
    const markup = renderTile({ metrics: null });

    expect(markup).not.toContain("필요");
    expect(markup).not.toContain("부족");
    expect(markup).toContain("보유");
  });

  it("leaves out the result, bar, and 필요 rows in a compact section", () => {
    const markup = renderTile({ compact: true });

    expect(markup).not.toContain("필요");
    expect(markup).not.toContain("1,397개 부족");
  });

  it("shows the name of a resource that has no image", () => {
    expect(
      renderTile({ itemUid: "unknown-item", resourceType: ResourceTypeEnum.Emblem, name: "이름 있는 재화" }),
    ).toContain("이름 있는 재화</p>");
  });
});

describe("resource inventory EXP summary", () => {
  it("shows owned activity-report EXP even when no growth target is set", () => {
    const owned = calculateOwnedCharacterExp({ "13": 1 });
    const markup = renderToStaticMarkup(
      createElement(ExpBalanceSummary, {
        requiredExp: 0,
        ownedExp: owned,
        balance: owned,
        equivalentOf: (exp: number) => `레벨 1 → 90 기준 ${formatCharacterExpEquivalent(exp)}`,
      }),
    );

    expect(markup).toContain("보유 경험치");
    expect(markup).toContain("10,000");
    expect(markup).toContain("레벨 1 → 90 기준 1명분 미만");
    expect(markup).not.toContain("필요 경험치");
    expect(markup).not.toContain("여유 경험치");
  });

  it("renders required, owned, and shortage EXP with the calculation note and the 내역 button", () => {
    const markup = renderToStaticMarkup(
      createElement(ExpBalanceSummary, {
        requiredExp: 6000,
        ownedExp: 5940,
        balance: -60,
        note: "참고 문구",
        needTrigger: { key: "exp:9", open: false },
      }),
    );
    expect(markup).toContain("필요 경험치");
    expect(markup).toContain('data-need-exp="exp:9"');
    expect(markup).toContain("6,000");
    expect(markup).toContain("부족 경험치");
    expect(markup).toContain(">60<");
    expect(markup).toContain("참고 문구");
  });

  it("renders only owned EXP and no note without a growth target", () => {
    const markup = renderToStaticMarkup(
      createElement(ExpBalanceSummary, { requiredExp: 0, ownedExp: 900, balance: 900, note: "참고 문구" }),
    );
    expect(markup).toContain("보유 경험치");
    expect(markup).not.toContain("필요 경험치");
    expect(markup).not.toContain("참고 문구");
  });
});

describe("resource inventory tile states", () => {
  const blueprint = inventoryResource({
    uid: "101004",
    inventoryUid: "equipment:101004",
    name: "T5 모자 설계도",
    type: ResourceTypeEnum.Equipment,
    category: "hat",
    requiredAmount: 200,
    kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
  });
  const universal = inventoryResource({
    uid: "501000",
    inventoryUid: "equipment:501000",
    name: "모자 만능 설계도",
    type: ResourceTypeEnum.Equipment,
    category: "hat",
    kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
  });

  function equipmentStates(quantities: Record<string, number>, resources = [blueprint, universal]) {
    return buildGroupTileStates(GROWTH_RESOURCE_KIND_ORDER.equipment, resources, quantities, 0);
  }

  it("keeps the universal blueprint requirement independent of its stock and shows the pool balance", () => {
    // T5 shortfall 200 × universal cost 7 = 1,400, whatever the universal stock.
    for (const owned of [3, 7]) {
      const state = equipmentStates({ "equipment:101004": 0, "equipment:501000": owned }).tiles.get("equipment:501000");
      expect(state?.required).toBe(1400);
      expect(state?.allocation).toBe("universal");
      expect(state?.result).toEqual({ tone: "shortage", amount: 1400 - owned });
    }
  });

  it("splits a short blueprint into owned, choice box, universal, and shortage segments", () => {
    const state = equipmentStates({ "equipment:101004": 50, "equipment:501000": 70 }).tiles.get("equipment:101004");

    expect(state?.allocation).toBe("equipment");
    expect(state?.segments).toEqual([
      { kind: "own", amount: 50 },
      { kind: "choiceBox", amount: 0 },
      { kind: "universal", amount: 10 },
      { kind: "shortage", amount: 140 },
    ]);
    expect(state?.result).toEqual({ tone: "shortage", amount: 140 });
    expect(state?.universalCost).toBe(7);
    expect(state?.tier).toBe(5);
  });

  it("shows the surplus of a direct blueprint when its own stock covers the requirement", () => {
    const state = equipmentStates({ "equipment:101004": 215 }).tiles.get("equipment:101004");

    expect(state?.required).toBe(200);
    expect(state?.result).toEqual({ tone: "surplus", amount: 15 });
    expect(state?.shortage).toBe(false);
  });

  it("drops the result line when choice boxes cover a short skill material entirely", () => {
    const bd = (uid: string, name: string) =>
      inventoryResource({
        uid,
        name,
        subCategory: "cd_item",
        requiredAmount: 4,
        kindOrder: GROWTH_RESOURCE_KIND_ORDER.bd,
      });
    const choiceBox = inventoryResource({
      uid: "150004",
      name: "1등급 BD 선택 상자",
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.bd,
    });
    const resources = [bd("3001", "A BD"), bd("3002", "B BD"), choiceBox];

    const surplus = buildGroupTileStates(GROWTH_RESOURCE_KIND_ORDER.bd, resources, { "3001": 10, "3002": 4 }, 0);
    expect(surplus.tiles.get("3001")?.result).toEqual({ tone: "surplus", amount: 6 });
    expect(surplus.tiles.get("3002")?.result).toEqual({ tone: "surplus", amount: 0 });

    const partly = buildGroupTileStates(
      GROWTH_RESOURCE_KIND_ORDER.bd,
      resources,
      { "3001": 10, "3002": 1, "150004": 2 },
      0,
    );
    expect(partly.tiles.get("3002")?.segments).toEqual([
      { kind: "own", amount: 1 },
      { kind: "choiceBox", amount: 2 },
      { kind: "shortage", amount: 1 },
    ]);
    expect(partly.tiles.get("3002")?.result).toEqual({ tone: "shortage", amount: 1 });
    expect(partly.tiles.get("150004")?.required).toBeNull();
    expect(partly.tiles.get("150004")?.result).toEqual({ tone: "shortage", amount: 1 });

    const covered = buildGroupTileStates(
      GROWTH_RESOURCE_KIND_ORDER.bd,
      resources,
      { "3001": 10, "3002": 1, "150004": 3 },
      0,
    );
    expect(covered.tiles.get("3002")?.result).toBeNull();
    expect(covered.tiles.get("3002")?.shortage).toBe(false);

    // The box's detail names the demand its 보유 row is counted against, not the whole stock alone.
    const boxSurplus = buildGroupTileStates(
      GROWTH_RESOURCE_KIND_ORDER.bd,
      resources,
      { "3001": 10, "3002": 1, "150004": 8 },
      0,
    );
    const boxDetail = buildTileDetail(boxSurplus.tiles.get("150004") ?? null, 8);
    expect(boxSurplus.tiles.get("150004")?.required).toBeNull();
    expect(boxDetail.required).toBe(3);
    expect(boxDetail.rows.map((row) => [row.kind, row.amount])).toEqual([
      ["own", 3],
      ["shortage", 0],
    ]);
  });

  it("counts short items but not the pools in the section's 종 부족", () => {
    const states = equipmentStates({ "equipment:101004": 0, "equipment:501000": 0 });

    expect(countSectionShortages(GROWTH_RESOURCE_KIND_ORDER.equipment, states)).toBe(1);
    expect(countSectionShortages(GROWTH_RESOURCE_KIND_ORDER.equipmentExp, states)).toBe(0);
  });

  it("lists every equipment segment in the tile detail with the universal exchange note", () => {
    const state = equipmentStates({ "equipment:101004": 50, "equipment:501000": 70 }).tiles.get("equipment:101004");
    const detail = buildTileDetail(state ?? null, 50);

    expect(detail.required).toBe(200);
    expect(detail.rows.map((row) => [row.kind, row.amount])).toEqual([
      ["own", 50],
      ["choiceBox", 0],
      ["universal", 10],
      ["shortage", 140],
    ]);
    expect(detail.rows.find((row) => row.kind === "universal")?.universalUsed).toBe(70);
    expect(detail.universal).toEqual({ tier: 5, cost: 7 });
    expect(buildTileDetail(null, 12)).toEqual({ required: null, rows: [], ownedOnly: 12, universal: null });
  });
});

describe("resource inventory section layout", () => {
  it("lines up each blueprint type's tiers with its universal blueprint at the end", () => {
    const t5 = inventoryResource({
      uid: "101004",
      name: "T5 모자 설계도",
      type: ResourceTypeEnum.Equipment,
      requiredAmount: 1,
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
    });
    const universal = inventoryResource({
      uid: "501000",
      name: "모자 만능 설계도",
      type: ResourceTypeEnum.Equipment,
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
    });
    const layout = buildSectionLayout({
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.equipment,
      resources: [t5],
      allocationResources: [t5, universal],
    });

    expect(layout).toHaveLength(1);
    const row = layout[0];
    expect(row?.kind).toBe("tierRow");
    if (row?.kind !== "tierRow") return;
    expect(row.label).toBe("모자");
    expect(row.cells).toHaveLength(10);
    expect(row.cells[3]).toEqual({ resource: t5, inView: true });
    expect(row.cells[9]).toEqual({ resource: universal, inView: false });
    expect(row.cells[0]).toBeNull();
  });

  it("puts each item's four grades in one group, choice boxes first and single items last", () => {
    const note = (uid: string, rarity: number) =>
      inventoryResource({ uid, name: `노트 ${uid}`, rarity, kindOrder: GROWTH_RESOURCE_KIND_ORDER.techNote });
    const family = [note("2010", 1), note("2011", 2), note("2012", 3), note("2013", 4)];
    const secret = note("9999", 4);
    const box = inventoryResource({ uid: "150000", name: "선택 상자", kindOrder: GROWTH_RESOURCE_KIND_ORDER.techNote });
    const layout = buildSectionLayout({
      kindOrder: GROWTH_RESOURCE_KIND_ORDER.techNote,
      resources: [family[2], family[3], secret, box],
      allocationResources: [box, ...family, secret],
    });

    expect(layout.map((block) => block.kind)).toEqual(["gradeGroups", "gradeGroups", "tiles"]);
    const [boxes, groups, singles] = layout;
    expect(boxes?.kind === "gradeGroups" && boxes.label).toBe("선택 상자");
    expect(
      groups?.kind === "gradeGroups" &&
        groups.groups[0]?.map((cell) => (cell ? [cell.resource.uid, cell.inView] : null)),
    ).toEqual([
      ["2010", false],
      ["2011", false],
      ["2012", true],
      ["2013", true],
    ]);
    expect(singles?.kind === "tiles" && singles.resources.map((resource) => resource.uid)).toEqual(["9999"]);
  });
});

describe("resource inventory 필요량 내역", () => {
  const requirements = (
    items: Array<{ uid: string; amount: number }>,
    extra: Partial<{ skillUnavailable: boolean; characterExp: number }> = {},
  ) => ({
    items: items.map((item) => ({
      ...item,
      type: ResourceTypeEnum.Item,
      name: `재화 ${item.uid}`,
      rarity: 1,
      source: "skill" as const,
    })),
    characterExp: extra.characterExp ?? 0,
    equipmentExp: 0,
    weaponExp: { a: 0, b: 0, c: 0, none: 0 },
    credit: 0,
    skillUnavailable: extra.skillUnavailable ?? false,
  });

  it("sums each student's need per resource and orders students by amount", () => {
    const breakdown = buildResourceNeedBreakdown({
      relationshipGifts: {},
      otherStudentNames: new Map(),
      students: [
        {
          uid: "10001",
          name: "아루",
          resourceRequirements: requirements([{ uid: "2010", amount: 5 }], { characterExp: 100 }),
        },
        {
          uid: "10002",
          name: "무츠키",
          resourceRequirements: requirements(
            [
              { uid: "2010", amount: 4 },
              { uid: "2010", amount: 4 },
            ],
            { skillUnavailable: true },
          ),
        },
        { uid: "10003", name: "카요코", resourceRequirements: null },
      ],
    });

    expect(breakdown.items[`${ResourceTypeEnum.Item}:2010`]).toEqual([
      { studentUid: "10002", studentName: "무츠키", amount: 8, amountsBySource: { skill: 8 } },
      { studentUid: "10001", studentName: "아루", amount: 5, amountsBySource: { skill: 5 } },
    ]);
    expect(breakdown.exp[GROWTH_RESOURCE_KIND_ORDER.characterExp]).toEqual([
      { studentUid: "10001", studentName: "아루", amount: 100 },
    ]);
    expect(breakdown.skillUnavailableStudentUids).toEqual(["10002"]);
  });

  const giftRequirement = (items: Array<{ uid: string; amount: number }>) => ({
    items: items.map((item) => ({
      ...item,
      type: ResourceTypeEnum.Item,
      name: `선물 ${item.uid}`,
      rarity: 2,
      category: "favor",
      source: "relationship" as const,
    })),
    characterExp: 0,
    equipmentExp: 0,
    weaponExp: { a: 0, b: 0, c: 0, none: 0 },
    credit: 0,
    skillUnavailable: false,
  });

  it("splits gifts per student, one row for a student who needs a resource for gear and a gift plan", () => {
    const gear = {
      ...requirements([]),
      items: [
        {
          uid: "5000",
          type: ResourceTypeEnum.Item,
          name: "선물 5000",
          rarity: 2,
          category: "favor",
          amount: 4,
          source: "gear" as const,
        },
      ],
    };
    const students = [{ uid: "10001", name: "아루", resourceRequirements: gear }];
    const relationshipGifts = {
      "10001": giftRequirement([{ uid: "5000", amount: 3 }]),
      "20001": giftRequirement([{ uid: "5000", amount: 7 }]),
    };
    const breakdown = buildResourceNeedBreakdown({
      students,
      relationshipGifts,
      otherStudentNames: new Map([["20001", "히나"]]),
    });

    const rows = breakdown.items[`${ResourceTypeEnum.Item}:5000`];
    expect(rows).toEqual([
      { studentUid: "10001", studentName: "아루", amount: 7, amountsBySource: { gear: 4, relationship: 3 } },
      { studentUid: "20001", studentName: "히나", amount: 7, amountsBySource: { relationship: 7 } },
    ]);

    // The rows explain the total the tile shows.
    const aggregated = aggregateGrowthResourceRequirements([gear, ...Object.values(relationshipGifts)]);
    const [tile] = buildInventoryResources(
      [
        {
          uid: "5000",
          name: "선물 5000",
          rarity: 2,
          type: ResourceTypeEnum.Item,
          category: "favor",
          subCategory: null,
        },
      ],
      aggregated.items,
    );
    const view = buildNeedBreakdownView(rows, tile?.requiredAmount ?? null, null);
    expect(view?.total).toBe(14);
    expect(view?.rows.map((row) => [row.studentName, row.sourceText])).toEqual([
      ["아루", "애용품 4 · 인연 3"],
      ["히나", "인연"],
    ]);
  });

  it("gives no rows to a student without a known name, so the 내역 stays closed", () => {
    const breakdown = buildResourceNeedBreakdown({
      students: [],
      relationshipGifts: {
        "20001": giftRequirement([{ uid: "5000", amount: 7 }]),
        "29999": giftRequirement([{ uid: "5000", amount: 2 }]),
      },
      otherStudentNames: new Map([["20001", "히나"]]),
    });

    const rows = breakdown.items[`${ResourceTypeEnum.Item}:5000`];
    expect(rows?.map((row) => row.studentUid)).toEqual(["20001"]);
    expect(buildNeedBreakdownView(rows, 9, null)).toBeNull();
  });

  it("gives no rows to a managed student whose name fell back to the uid (missing metadata)", () => {
    const breakdown = buildResourceNeedBreakdown({
      relationshipGifts: {},
      otherStudentNames: new Map(),
      students: [
        {
          uid: "10001",
          name: "아루",
          resourceRequirements: requirements([{ uid: "2010", amount: 5 }], { characterExp: 100 }),
        },
        {
          uid: "19999",
          name: "19999",
          resourceRequirements: requirements([{ uid: "2010", amount: 3 }], { characterExp: 50 }),
        },
      ],
    });

    const rows = breakdown.items[`${ResourceTypeEnum.Item}:2010`];
    expect(rows?.map((row) => row.studentName)).toEqual(["아루"]);
    expect(buildNeedBreakdownView(rows, 8, null)).toBeNull();
    const expRows = breakdown.exp[GROWTH_RESOURCE_KIND_ORDER.characterExp];
    expect(expRows?.map((row) => row.studentName)).toEqual(["아루"]);
    expect(buildNeedBreakdownView(expRows, 150, null)).toBeNull();
  });

  it("names the growth items of one student's need when they differ", () => {
    const breakdown = buildResourceNeedBreakdown({
      relationshipGifts: {},
      otherStudentNames: new Map(),
      students: [
        {
          uid: "10001",
          name: "에리",
          resourceRequirements: {
            ...requirements([]),
            items: [
              {
                uid: "150",
                type: ResourceTypeEnum.Item,
                name: "로혼치 사본 페이지",
                rarity: 1,
                amount: 111,
                source: "gear" as const,
                amountsBySource: { gear: 80, skill: 31 },
              },
            ],
          },
        },
      ],
    });

    const view = buildNeedBreakdownView(breakdown.items[`${ResourceTypeEnum.Item}:150`], 111, null);
    expect(view?.rows[0]?.sourceText).toBe("애용품 80 · 스킬 31");
  });

  it("opens only on rows that add up to the number it explains", () => {
    const rows = [
      { studentUid: "1", studentName: "가", amount: 3 },
      { studentUid: "2", studentName: "나", amount: 2 },
    ];

    expect(buildNeedBreakdownView(rows, 6, null)).toBeNull();
    expect(buildNeedBreakdownView(rows, null, null)).toBeNull();
    expect(buildNeedBreakdownView([], 0, null)).toBeNull();
    expect(buildNeedBreakdownView(rows, 5, new Set(["2"]))).toMatchObject({
      total: 5,
      commonSourceLabel: null,
      hasGap: true,
      rows: [
        { studentUid: "1", sourceText: null, gap: false },
        { studentUid: "2", sourceText: null, gap: true },
      ],
    });
  });

  it("names a growth item once when every row shares it, and per row when they differ", () => {
    const shared = buildNeedBreakdownView(
      [
        { studentUid: "1", studentName: "가", amount: 3, amountsBySource: { skill: 3 } },
        { studentUid: "2", studentName: "나", amount: 2, amountsBySource: { skill: 2 } },
      ],
      5,
      null,
    );
    expect(shared?.commonSourceLabel).toBe("스킬");
    expect(shared?.rows.map((row) => row.sourceText)).toEqual([null, null]);

    const mixed = buildNeedBreakdownView(
      [
        { studentUid: "1", studentName: "에리", amount: 111, amountsBySource: { skill: 31, gear: 80 } },
        { studentUid: "2", studentName: "치나츠(온천)", amount: 90, amountsBySource: { skill: 90 } },
      ],
      201,
      null,
    );
    expect(mixed?.commonSourceLabel).toBeNull();
    expect(mixed?.rows.map((row) => row.sourceText)).toEqual(["애용품 80 · 스킬 31", "스킬"]);
  });

  it("renders the summary, rows, and the gap note", () => {
    const markup = renderToStaticMarkup(
      createElement(NeedBreakdownContent, {
        title: "로혼치 사본 페이지",
        total: 201,
        unit: "item",
        rows: [
          { studentUid: "1", studentName: "에리", amount: 111, sourceText: "애용품 80 · 스킬 31", gap: true },
          { studentUid: "2", studentName: "치나츠(온천)", amount: 90, sourceText: null, gap: false },
        ],
        commonSourceLabel: null,
        hasGap: true,
        twoColumns: false,
      }),
    );

    expect(markup).toContain("로혼치 사본 페이지");
    expect(markup).toContain("필요 201개 · 학생 2명");
    expect(markup).toContain("111개");
    expect(markup).toContain("애용품 80 · 스킬 31");
    expect(markup).toContain("표시한 학생은 필요량을 일부 계산하지 못해, 실제보다 적을 수 있어요.");
  });

  it("names EXP totals without the item unit", () => {
    const markup = renderToStaticMarkup(
      createElement(NeedBreakdownContent, {
        title: "활동 보고서",
        total: 12_444_555,
        unit: "exp",
        rows: [{ studentUid: "1", studentName: "에리", amount: 12_444_555, sourceText: null, gap: false }],
        commonSourceLabel: null,
        hasGap: false,
        twoColumns: false,
      }),
    );

    expect(markup).toContain("필요 경험치 12,444,555 · 학생 1명");
    expect(markup).not.toContain("12,444,555개");
  });
});

describe("resource inventory empty states", () => {
  it("uses the section empty copy for each view", () => {
    expect(getResourceGroupEmptyText("needed", { hasGrowthGoals: true, requirementGap: false })).toBe(
      "여기에는 성장 목표에 필요한 재화가 없어요",
    );
    expect(getResourceGroupEmptyText("needed", { hasGrowthGoals: true, requirementGap: true })).toBe(
      "계산된 범위에서는 여기에 필요한 재화가 없어요",
    );
    expect(getResourceGroupEmptyText("needed", { hasGrowthGoals: false, requirementGap: false })).toBe(
      "학생들의 성장 목표를 선택하여 필요 재화량을 계산해보세요",
    );
    expect(getResourceGroupEmptyText("shortage", { hasGrowthGoals: true, requirementGap: true })).toBe(
      "계산된 필요량으로는 부족한 재화가 없어요",
    );
    expect(getResourceGroupEmptyText("all", { hasGrowthGoals: true, requirementGap: false })).toBe(
      "표시할 재화가 없어요",
    );
  });

  it("detects a growth goal from any target value", () => {
    expect(hasAnyGrowthTarget({ uid: "1", level: 10, targetLevel: null })).toBe(false);
    expect(hasAnyGrowthTarget({ uid: "1", targetSkillEx: 3 })).toBe(true);
  });
});
