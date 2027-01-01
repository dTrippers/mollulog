import type { Dispatch, SetStateAction } from "react";
import { useEffect, useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { Outlet, redirect, useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getLogger } from "~/lib/observability.server";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { parseSiteAddress } from "~/lib/site-language";
import { loadGrowthPlannerData } from "./utils.growth._components/growth-data.server";
import type { GrowthLayoutContext } from "./utils.growth._components/types";
import {
  createResourceInventoryFilterState,
  normalizeStoredResourceInventoryFilter,
  type ResourceInventoryFilterState,
  type StoredResourceInventoryFilter,
} from "./utils.resources._components/ResourceInventoryFilterPanel";

const FARMING_SETTINGS_STORAGE_KEY = "mollulog::resources::farming-settings";
const RESOURCE_INVENTORY_FILTER_STORAGE_KEY = "mollulog::resources::inventory-filter";

export type FarmingPlannerSettings = {
  showNormal: boolean;
  showHard: boolean;
  prioritizeHighTier: boolean;
};

const DEFAULT_FARMING_SETTINGS: FarmingPlannerSettings = {
  showNormal: true,
  showHard: false,
  prioritizeHighTier: false,
};

export type ResourcePlannerOutletContext = Pick<
  GrowthLayoutContext,
  "managedStudents" | "availableStudents" | "namesUnavailable" | "farmingStageFilter"
> & {
  resourceInventoryFilter: ResourceInventoryFilterState;
  setResourceInventoryFilter: Dispatch<SetStateAction<ResourceInventoryFilterState>>;
  setFarmingSettings: Dispatch<SetStateAction<FarmingPlannerSettings>>;
};

// The signed-in person's own resource plans; every screen under it needs sign-in.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const env = context.cloudflare.env;
  const logger = getLogger(env, context.cloudflare.ctx, { route: "utils.resources.loader" });
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) {
    return redirect("/unauthorized");
  }

  const { language } = parseSiteAddress(new URL(request.url).pathname);
  return loadGrowthPlannerData(env, currentUser.id, { logger, language });
};

export default function ResourcePlannerLayout() {
  const loaderData = useLoaderData<typeof loader>();

  const [farmingSettings, setFarmingSettings] = useState(DEFAULT_FARMING_SETTINGS);
  const [resourceInventoryFilter, setResourceInventoryFilter] = useState(createResourceInventoryFilterState);
  const [farmingSettingsHydrated, setFarmingSettingsHydrated] = useState(false);
  const [resourceInventoryFilterHydrated, setResourceInventoryFilterHydrated] = useState(false);

  useEffect(() => {
    setFarmingSettings(readStoredFarmingSettings);
    setFarmingSettingsHydrated(true);
  }, []);

  useEffect(() => {
    if (!farmingSettingsHydrated) return;
    try {
      localStorage.setItem(FARMING_SETTINGS_STORAGE_KEY, JSON.stringify(farmingSettings));
    } catch {
      // Ignore localStorage errors.
    }
  }, [farmingSettings, farmingSettingsHydrated]);

  useEffect(() => {
    const storedFilter = readStoredResourceInventoryFilter();
    // The search text is not remembered; keep whatever the user typed before hydration.
    setResourceInventoryFilter((current) => ({ ...current, ...storedFilter }));
    setResourceInventoryFilterHydrated(true);
  }, []);

  const { rarities: filterRarities, shortageOnly: filterShortageOnly } = resourceInventoryFilter;
  useEffect(() => {
    if (!resourceInventoryFilterHydrated) return;
    try {
      const stored: StoredResourceInventoryFilter = { rarities: filterRarities, shortageOnly: filterShortageOnly };
      localStorage.setItem(RESOURCE_INVENTORY_FILTER_STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Ignore localStorage errors.
    }
  }, [filterRarities, filterShortageOnly, resourceInventoryFilterHydrated]);

  const contextValue: ResourcePlannerOutletContext = {
    // Read the loader data directly so a growth save that finishes after navigating here, which revalidates this
    // route, updates the totals.
    managedStudents: loaderData.managedStudents,
    availableStudents: loaderData.availableStudents,
    namesUnavailable: loaderData.namesUnavailable,
    resourceInventoryFilter,
    setResourceInventoryFilter,
    setFarmingSettings,
    farmingStageFilter: {
      showNormal: farmingSettings.showNormal,
      showHard: farmingSettings.showHard,
      prioritizeHighTier: farmingSettings.prioritizeHighTier,
    },
  };

  return <Outlet context={contextValue} />;
}

function readStoredFarmingSettings(): FarmingPlannerSettings {
  try {
    const saved = localStorage.getItem(FARMING_SETTINGS_STORAGE_KEY);
    if (!saved) return DEFAULT_FARMING_SETTINGS;
    return normalizeFarmingSettings(JSON.parse(saved));
  } catch {
    return DEFAULT_FARMING_SETTINGS;
  }
}

function normalizeFarmingSettings(value: unknown): FarmingPlannerSettings {
  if (!value || typeof value !== "object") {
    return DEFAULT_FARMING_SETTINGS;
  }

  const settings = value as Partial<Record<keyof FarmingPlannerSettings, unknown>>;
  return {
    showNormal: typeof settings.showNormal === "boolean" ? settings.showNormal : DEFAULT_FARMING_SETTINGS.showNormal,
    showHard: typeof settings.showHard === "boolean" ? settings.showHard : DEFAULT_FARMING_SETTINGS.showHard,
    prioritizeHighTier:
      typeof settings.prioritizeHighTier === "boolean"
        ? settings.prioritizeHighTier
        : DEFAULT_FARMING_SETTINGS.prioritizeHighTier,
  };
}

function readStoredResourceInventoryFilter(): Partial<StoredResourceInventoryFilter> {
  try {
    const saved = localStorage.getItem(RESOURCE_INVENTORY_FILTER_STORAGE_KEY);
    return saved ? normalizeStoredResourceInventoryFilter(JSON.parse(saved)) : {};
  } catch {
    return {};
  }
}
