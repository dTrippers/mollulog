import { FunnelIcon } from "@heroicons/react/24/outline";
import { useMemo } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useActionData, useLoaderData, useOutletContext } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { AsideLinks, PageAside, PageHeader, PageMain, PanelSheet, useV2Page, V2Page } from "~/components/v2/layout";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { Button } from "~/components/v2/primitives/Button";
import {
  aggregateGrowthResourceRequirements,
  buildRelationshipGiftResourceRequirements,
  buildRelationshipGiftResourceRequirementsByStudent,
  getEquipmentTypeKey,
  UNIVERSAL_EQUIPMENT_BLUEPRINT_TYPE_BY_UID,
} from "~/domain/growth-resource";
import { buildOcrInventoryCatalogResources, parseOcrInventoryResourceUid } from "~/domain/ocr-resource-identity";
import { ResourceTypeEnum } from "~/graphql/graphql";
import { useTrackGoogleAnalyticsSearch } from "~/lib/google-analytics-hooks";
import { getLogger } from "~/lib/observability.server";
import { getGrowthPlannerCatalogResources, getItemCatalogResources } from "~/models/item-catalog";
import { getRelationshipLevels } from "~/models/relationship-level";
import {
  getUserResourceInventoryMap,
  parseUserResourceInventoryQuantity,
  upsertUserResourceInventories,
} from "~/models/user-resource-inventory";
import type { ResourcePlannerOutletContext } from "./utils.resources";
import ResourceInventoryEditor from "./utils.resources._components/ResourceInventoryEditor";
import ResourceInventoryFilterPanel from "./utils.resources._components/ResourceInventoryFilterPanel";
import { buildResourceNeedBreakdown, hasAnyGrowthTarget } from "./utils.resources._components/resource-inventory-model";
import { getResourcePlannerPageLinks } from "./utils.resources._components/resource-page-links";

type ResourceInventorySavePayload = {
  items?: unknown;
};

type ActionData = {
  error?: string;
  saved?: boolean;
  savedAt?: number;
};

// A failure on the server is one neutral message, whichever step failed (MLLG-184 D4).
const SAVE_FAILED_MESSAGE = "보유 재화를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.";

const FILTER_PANEL_ID = "resource-inventory-filter";
const PAGE_TITLE = "재화 플래너";
const PAGE_DESCRIPTION = "각 재화의 보유·필요 수량을 관리해요";

export const meta: MetaFunction = (args) => [{ title: pageDocumentTitle("재화 플래너 | 몰루로그", args) }];

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "utils.resources.inventory.loader" });
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) {
    return redirect("/unauthorized");
  }

  const [catalogResources, ownedQuantities, relationshipLevels] = await Promise.all([
    loadValidatedUniversalEquipmentCatalog(env, logger),
    getUserResourceInventoryMap(env, currentUser.id),
    getRelationshipLevels(env, currentUser.id),
  ]);
  const inventoryCatalogResources = buildOcrInventoryCatalogResources(catalogResources);

  return {
    resources: getGrowthPlannerCatalogResources(inventoryCatalogResources),
    ownedQuantities,
    // The aggregate keeps the shape an already open page reads when it revalidates across a deploy.
    relationshipGiftRequirements: buildRelationshipGiftResourceRequirements(relationshipLevels, catalogResources),
    // Per student, so the 필요량 내역 can split each gift by student.
    relationshipGiftRequirementsByStudent: buildRelationshipGiftResourceRequirementsByStudent(
      relationshipLevels,
      catalogResources,
    ),
  };
};

export const action = async ({ context, request }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "utils.resources.inventory.action" });
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) {
    return data<ActionData>({ error: "로그인이 필요해요" }, { status: 401 });
  }

  if (request.method !== "POST") {
    return data<ActionData>({ error: "지원하지 않는 요청 방식이에요" }, { status: 405 });
  }

  let payload: ResourceInventorySavePayload;
  try {
    payload = await request.json<ResourceInventorySavePayload>();
  } catch {
    return data<ActionData>({ error: "요청 형식이 올바르지 않아요" }, { status: 400 });
  }
  if (!Array.isArray(payload.items)) {
    return data<ActionData>({ error: "저장할 재화가 필요해요" }, { status: 400 });
  }

  let catalogResources: Awaited<ReturnType<typeof getItemCatalogResources>>;
  let ownedQuantities: Awaited<ReturnType<typeof getUserResourceInventoryMap>>;
  try {
    [catalogResources, ownedQuantities] = await Promise.all([
      loadValidatedUniversalEquipmentCatalog(env, logger),
      getUserResourceInventoryMap(env, currentUser.id),
    ]);
  } catch (error) {
    if (error instanceof Response) {
      return data<ActionData>({ error: SAVE_FAILED_MESSAGE }, { status: 503 });
    }
    logger.error("Failed to load resource inventory save dependencies", error, { userId: currentUser.id });
    return data<ActionData>({ error: SAVE_FAILED_MESSAGE }, { status: 500 });
  }

  let parsedItems: Array<{ itemUid: string; quantity: number }>;
  try {
    parsedItems = payload.items.map((item) => parseDraftItem(item));
  } catch (error) {
    return data<ActionData>(
      { error: error instanceof Error ? error.message : "저장할 재화를 확인해주세요" },
      { status: 400 },
    );
  }

  const resourceUidSet = new Set(
    buildOcrInventoryCatalogResources(catalogResources).map((resource) => resource.inventoryUid),
  );
  const items = parsedItems
    .filter((item) => isKnownResourceUid(resourceUidSet, item.itemUid))
    .filter((item) => item.quantity !== (ownedQuantities[item.itemUid] ?? 0));

  if (items.length === 0) {
    return data<ActionData>({ error: "변경된 보유 재화가 없어요" }, { status: 400 });
  }

  try {
    await upsertUserResourceInventories(env, currentUser.id, items);
  } catch (error) {
    logger.error("Failed to save resource inventory", error, { userId: currentUser.id, itemCount: items.length });
    return data<ActionData>({ error: SAVE_FAILED_MESSAGE }, { status: 500 });
  }

  return data<ActionData>({ saved: true, savedAt: Date.now() });
};

export default function ResourceInventoryPage() {
  return (
    <V2Page width="wide">
      <ResourceInventoryScreen />
    </V2Page>
  );
}

function ResourceInventoryScreen() {
  const { resources, ownedQuantities, relationshipGiftRequirements, relationshipGiftRequirementsByStudent } =
    useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const { managedStudents, availableStudents, resourceInventoryFilter, setResourceInventoryFilter } =
    useOutletContext<ResourcePlannerOutletContext>();
  const { stacked, openSheet } = useV2Page();

  const requiredResources = useMemo(
    () =>
      aggregateGrowthResourceRequirements([
        ...managedStudents.flatMap((student) => (student.resourceRequirements ? [student.resourceRequirements] : [])),
        relationshipGiftRequirements,
      ]),
    [managedStudents, relationshipGiftRequirements],
  );
  const breakdown = useMemo(
    () =>
      buildResourceNeedBreakdown({
        students: managedStudents.map((student) => ({
          uid: student.uid,
          name: student.name,
          resourceRequirements: student.resourceRequirements,
        })),
        relationshipGifts: relationshipGiftRequirementsByStudent,
        // Gift plans can belong to students outside the growth planner; the planner's add list names every other one.
        otherStudentNames: new Map(availableStudents.map((student) => [student.uid, student.name])),
      }),
    [availableStudents, managedStudents, relationshipGiftRequirementsByStudent],
  );
  const hasGrowthGoals = managedStudents.some(hasAnyGrowthTarget);

  const searchResultCount = resources.filter((resource) =>
    resource.name.toLowerCase().includes(resourceInventoryFilter.search.trim().toLowerCase()),
  ).length;
  useTrackGoogleAnalyticsSearch(resourceInventoryFilter.search, "resources", searchResultCount);

  const links = getResourcePlannerPageLinks().map(({ to, title, description, Icon }) => ({
    key: to,
    title,
    description,
    Icon,
    to,
  }));

  const filterApplied =
    resourceInventoryFilter.search.trim() !== "" ||
    resourceInventoryFilter.rarities.length > 0 ||
    resourceInventoryFilter.shortageOnly === true;

  return (
    <>
      <PageHeader
        title={PAGE_TITLE}
        description={PAGE_DESCRIPTION}
        // Stacked layouts open the 검색 및 필터 sheet from beside the title; the Aside shows the panel itself.
        trailing={
          <Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={() => openSheet(FILTER_PANEL_ID)}>
            <FunnelIcon className="size-4" aria-hidden="true" />
            검색 및 필터
            {/* A saved grade filter, 부족 재화만, or a search narrows the view: the dot says so before the sheet opens. */}
            {filterApplied ? (
              <>
                <span className="size-1.5 rounded-full bg-v2-accent" aria-hidden="true" />
                <span className="sr-only">(적용 중)</span>
              </>
            ) : null}
          </Button>
        }
        trailingInline
        trailingClassName="@min-[48rem]/page-available:hidden"
      />
      <PageAside>
        <PanelSheet panelId={FILTER_PANEL_ID} title="검색 및 필터" Icon={FunnelIcon}>
          <ResourceInventoryFilterPanel value={resourceInventoryFilter} onChange={setResourceInventoryFilter} />
          {/* The sheet also carries the related screens, which the Aside lists under the panel. */}
          {stacked ? (
            <div className="mt-v2-block-gap @min-[48rem]/page-available:hidden">
              <AsideLinks items={links} />
            </div>
          ) : null}
        </PanelSheet>
        <AsideLinks items={links} />
      </PageAside>
      <PageMain>
        <ResourceInventoryEditor
          resources={resources}
          requiredResources={requiredResources}
          ownedQuantities={ownedQuantities}
          filter={resourceInventoryFilter}
          breakdown={breakdown}
          hasGrowthGoals={hasGrowthGoals}
          error={actionData?.error}
        />
      </PageMain>
    </>
  );
}

function parseDraftItem(item: unknown): { itemUid: string; quantity: number } {
  if (typeof item !== "object" || item === null || !("itemUid" in item) || !("quantity" in item)) {
    throw new Error("저장할 재화 형식이 올바르지 않아요");
  }

  const itemUid = item.itemUid;
  if (typeof itemUid !== "string" || itemUid.trim().length === 0) {
    throw new Error("재화 정보가 필요해요");
  }

  return {
    itemUid: itemUid.trim(),
    quantity: parseUserResourceInventoryQuantity(item.quantity),
  };
}

function isKnownResourceUid(resourceUidSet: Set<string>, itemUid: string): boolean {
  if (resourceUidSet.has(itemUid)) {
    return true;
  }

  const { resourceType, sourceUid } = parseOcrInventoryResourceUid(itemUid);
  return (resourceType === null || resourceType === "equipment") && getEquipmentTypeKey(sourceUid) !== null;
}

async function loadValidatedUniversalEquipmentCatalog(
  env: Env,
  logger: ReturnType<typeof getLogger>,
): Promise<Awaited<ReturnType<typeof getItemCatalogResources>>> {
  const catalogResources = await getItemCatalogResources(env);
  if (hasValidUniversalEquipmentBlueprintCatalog(catalogResources)) {
    return catalogResources;
  }

  let refreshedCatalogResources: Awaited<ReturnType<typeof getItemCatalogResources>>;
  try {
    refreshedCatalogResources = await getItemCatalogResources(env, true);
  } catch (error) {
    logger.error("Failed to refresh resource inventory catalog", undefined, {
      forceRefresh: true,
      errorCategory: error instanceof Error ? error.name : "UnknownError",
    });
    throw new Response("만능 설계도 정보를 불러오지 못했어요.", { status: 503 });
  }
  if (!hasValidUniversalEquipmentBlueprintCatalog(refreshedCatalogResources)) {
    throw new Response("만능 설계도 정보를 불러오지 못했어요.", { status: 503 });
  }
  return refreshedCatalogResources;
}

function hasValidUniversalEquipmentBlueprintCatalog(
  resources: Awaited<ReturnType<typeof getItemCatalogResources>>,
): boolean {
  const resourcesByUid = new Map(resources.map((resource) => [resource.uid, resource]));
  return Object.entries(UNIVERSAL_EQUIPMENT_BLUEPRINT_TYPE_BY_UID).every(([uid, category]) => {
    const resource = resourcesByUid.get(uid);
    return (
      resource !== undefined &&
      resource.type === ResourceTypeEnum.Equipment &&
      resource.category === category &&
      typeof resource.name === "string" &&
      resource.name.trim().length > 0
    );
  });
}
