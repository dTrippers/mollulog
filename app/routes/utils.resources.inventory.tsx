import { FunnelIcon } from "@heroicons/react/24/outline";
import { useMemo } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useActionData, useLoaderData, useOutletContext } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { AsideLinks, PageAside, PageHeader, PageMain, PanelSheet, useV2Page, V2Page } from "~/components/v2/layout";
import { Button } from "~/components/v2/primitives/Button";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  aggregateGrowthResourceRequirements,
  buildRelationshipGiftResourceRequirements,
  buildRelationshipGiftResourceRequirementsByStudent,
  getEquipmentTypeKey,
  type StudentGrowthResourceRequirements,
  UNIVERSAL_EQUIPMENT_BLUEPRINT_TYPE_BY_UID,
} from "~/domain/growth-resource";
import { buildOcrInventoryCatalogResources, parseOcrInventoryResourceUid } from "~/domain/ocr-resource-identity";
import { ResourceTypeEnum } from "~/graphql/graphql";
import { useTrackGoogleAnalyticsSearch } from "~/lib/google-analytics-hooks";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { getGrowthPlannerCatalogResources, getItemCatalogResources } from "~/models/item-catalog";
import { getRelationshipLevels } from "~/models/relationship-level";
import {
  getUserResourceInventoryMap,
  parseUserResourceInventoryQuantity,
  upsertUserResourceInventories,
} from "~/models/user-resource-inventory";
import { loadEnglishResourceNaming, withResourceNames } from "~/views/planner-names";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";
import type { ResourcePlannerOutletContext } from "./utils.resources";
import ResourceInventoryEditor from "./utils.resources._components/ResourceInventoryEditor";
import ResourceInventoryFilterPanel, {
  matchesResourceName,
} from "./utils.resources._components/ResourceInventoryFilterPanel";
import {
  buildResourceNeedBreakdown,
  hasAnyGrowthTarget,
  type InventoryCatalogResource,
} from "./utils.resources._components/resource-inventory-model";
import { getResourcePlannerPageLinks } from "./utils.resources._components/resource-page-links";

type ResourceInventorySavePayload = {
  items?: unknown;
};

type ActionData = {
  error?: string;
  saved?: boolean;
  savedAt?: number;
};

const messages = defineMessages({
  ko: {
    title: "재화 플래너",
    description: "각 재화의 보유·필요 수량을 관리해요",
    filter: "검색 및 필터",
    filterApplied: "(적용 중)",
    signInRequired: "로그인이 필요해요",
    unsupportedMethod: "지원하지 않는 요청 방식이에요",
    invalidRequest: "요청 형식이 올바르지 않아요",
    itemsRequired: "저장할 재화가 필요해요",
    invalidItems: "저장할 재화를 확인해주세요",
    nothingChanged: "변경된 보유 재화가 없어요",
    // A failure on the server is one neutral message, whichever step failed (MLLG-184 D4).
    saveFailed: "보유 재화를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
    catalogFailed: "만능 설계도 정보를 불러오지 못했어요.",
  },
  en: {
    title: "Resource Planner",
    description: "Manage how many of each item you own and need.",
    filter: "Search and filters",
    filterApplied: "(applied)",
    signInRequired: "Sign in to save.",
    unsupportedMethod: "This request isn't supported.",
    invalidRequest: "This request isn't valid.",
    itemsRequired: "There's nothing to save.",
    invalidItems: "Check the quantities. Each must be a whole number, 0 or more.",
    nothingChanged: "No owned quantities changed.",
    saveFailed: "Couldn't save your items. Please try again in a moment.",
    catalogFailed: "Couldn't load the universal blueprint data.",
  },
});

const FILTER_PANEL_ID = "resource-inventory-filter";

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  return [
    { title: `${messages[language].title} | ${SITE_NAMES[language]}` },
    ...localizedPageLinks(location.pathname, language),
  ];
};

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "utils.resources.inventory.loader" });
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) {
    return redirect("/unauthorized");
  }

  const { language } = parseSiteAddress(new URL(request.url).pathname);
  let namesUnavailable = false;
  const [catalogResources, ownedQuantities, relationshipLevels, naming] = await Promise.all([
    loadValidatedUniversalEquipmentCatalog(env, logger, language),
    getUserResourceInventoryMap(env, currentUser.id),
    getRelationshipLevels(env, currentUser.id),
    language === "en"
      ? loadEnglishResourceNaming(env, (error) => {
          namesUnavailable = true;
          logger.error("Failed to load English resource names", error);
        })
      : null,
  ]);
  const plannerResources = getGrowthPlannerCatalogResources(buildOcrInventoryCatalogResources(catalogResources));
  // The names are put on after sorting and sharing out, so both languages show the same order and amounts.
  const resources: InventoryCatalogResource[] = naming
    ? plannerResources.map((resource) => ({ ...resource, ...naming(resource), sortName: resource.name }))
    : plannerResources;
  const withNames = (requirements: StudentGrowthResourceRequirements): StudentGrowthResourceRequirements =>
    naming
      ? {
          ...requirements,
          items: withResourceNames(
            requirements.items.map((item) => ({ ...item, name: item.name ?? "" })),
            naming,
          ),
        }
      : requirements;

  return {
    resources,
    ownedQuantities,
    ...(namesUnavailable ? { namesUnavailable: true } : {}),
    // The aggregate keeps the shape an already open page reads when it revalidates across a deploy.
    relationshipGiftRequirements: withNames(
      buildRelationshipGiftResourceRequirements(relationshipLevels, catalogResources),
    ),
    // Per student, so the 필요량 내역 can split each gift by student.
    relationshipGiftRequirementsByStudent: Object.fromEntries(
      Object.entries(buildRelationshipGiftResourceRequirementsByStudent(relationshipLevels, catalogResources)).map(
        ([studentUid, requirements]) => [studentUid, withNames(requirements)],
      ),
    ),
  };
};

export const action = async ({ context, request }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "utils.resources.inventory.action" });
  const currentUser = await getActiveSensei(env, request);
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const t = messages[language];
  if (!currentUser) {
    return data<ActionData>({ error: t.signInRequired }, { status: 401 });
  }

  if (request.method !== "POST") {
    return data<ActionData>({ error: t.unsupportedMethod }, { status: 405 });
  }

  let payload: ResourceInventorySavePayload;
  try {
    payload = await request.json<ResourceInventorySavePayload>();
  } catch {
    return data<ActionData>({ error: t.invalidRequest }, { status: 400 });
  }
  if (!Array.isArray(payload.items)) {
    return data<ActionData>({ error: t.itemsRequired }, { status: 400 });
  }

  let catalogResources: Awaited<ReturnType<typeof getItemCatalogResources>>;
  let ownedQuantities: Awaited<ReturnType<typeof getUserResourceInventoryMap>>;
  try {
    [catalogResources, ownedQuantities] = await Promise.all([
      loadValidatedUniversalEquipmentCatalog(env, logger, language),
      getUserResourceInventoryMap(env, currentUser.id),
    ]);
  } catch (error) {
    if (error instanceof Response) {
      return data<ActionData>({ error: t.saveFailed }, { status: 503 });
    }
    logger.error("Failed to load resource inventory save dependencies", error, { userId: currentUser.id });
    return data<ActionData>({ error: t.saveFailed }, { status: 500 });
  }

  let parsedItems: Array<{ itemUid: string; quantity: number }>;
  try {
    parsedItems = payload.items.map((item) => parseDraftItem(item));
  } catch (error) {
    // The parsers word their errors in Korean.
    return data<ActionData>(
      { error: language === "ko" && error instanceof Error ? error.message : t.invalidItems },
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
    return data<ActionData>({ error: t.nothingChanged }, { status: 400 });
  }

  try {
    await upsertUserResourceInventories(env, currentUser.id, items);
  } catch (error) {
    logger.error("Failed to save resource inventory", error, { userId: currentUser.id, itemCount: items.length });
    return data<ActionData>({ error: t.saveFailed }, { status: 500 });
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
  const {
    resources,
    ownedQuantities,
    namesUnavailable,
    relationshipGiftRequirements,
    relationshipGiftRequirementsByStudent,
  } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const t = messages[language];
  const actionData = useActionData<typeof action>();
  const {
    managedStudents,
    availableStudents,
    namesUnavailable: studentNamesUnavailable,
    resourceInventoryFilter,
    setResourceInventoryFilter,
  } = useOutletContext<ResourcePlannerOutletContext>();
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
          nameLanguage: student.nameLanguage,
          resourceRequirements: student.resourceRequirements,
        })),
        relationshipGifts: relationshipGiftRequirementsByStudent,
        // Gift plans can belong to students outside the growth planner; the planner's add list names every other one.
        otherStudentNames: new Map(availableStudents.map((student) => [student.uid, student.name])),
        otherStudentNameLanguages: new Map(
          availableStudents.flatMap(
            (student): Array<[string, GameTextLanguage]> =>
              student.nameLanguage ? [[student.uid, student.nameLanguage]] : [],
          ),
        ),
      }),
    [availableStudents, managedStudents, relationshipGiftRequirementsByStudent],
  );
  const hasGrowthGoals = managedStudents.some(hasAnyGrowthTarget);

  const searchResultCount = resources.filter((resource) =>
    matchesResourceName(resource, resourceInventoryFilter.search.trim().toLowerCase()),
  ).length;
  useTrackGoogleAnalyticsSearch(resourceInventoryFilter.search, "resources", searchResultCount);

  const links = getResourcePlannerPageLinks(language).map(({ to, title, description, Icon }) => ({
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
        title={t.title}
        description={t.description}
        // Stacked layouts open the 검색 및 필터 sheet from beside the title; the Aside shows the panel itself.
        trailing={
          <Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={() => openSheet(FILTER_PANEL_ID)}>
            <FunnelIcon className="size-4" aria-hidden="true" />
            {t.filter}
            {/* A saved grade filter, 부족 재화만, or a search narrows the view: the dot says so before the sheet opens. */}
            {filterApplied ? (
              <>
                <span className="size-1.5 rounded-full bg-v2-accent" aria-hidden="true" />
                <span className="sr-only">{t.filterApplied}</span>
              </>
            ) : null}
          </Button>
        }
        trailingInline
        trailingClassName="@min-[48rem]/page-available:hidden"
      />
      <PageAside>
        <PanelSheet panelId={FILTER_PANEL_ID} title={t.filter} Icon={FunnelIcon}>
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
        {namesUnavailable || studentNamesUnavailable ? <NamesUnavailableNotice className="mb-4" /> : null}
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
  language: SiteLanguage,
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
    throw new Response(messages[language].catalogFailed, { status: 503 });
  }
  if (!hasValidUniversalEquipmentBlueprintCatalog(refreshedCatalogResources)) {
    throw new Response(messages[language].catalogFailed, { status: 503 });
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
