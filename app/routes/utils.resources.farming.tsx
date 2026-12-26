import { EyeIcon, EyeSlashIcon } from "@heroicons/react/16/solid";
import { ChartBarIcon } from "@heroicons/react/24/outline";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { redirect, useLoaderData, useOutletContext } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { Page } from "~/components/features/layout";
import { PanelActionRow, PanelBody, PanelOptionChip } from "~/components/primitives";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { buildEquipmentFarmingNeeded, buildEquipmentFarmingRequirements } from "~/domain/farming-recommendation";
import { aggregateGrowthResourceRequirements } from "~/domain/growth-resource";
import type { GameText } from "~/lib/game-text";
import { getLogger } from "~/lib/observability.server";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { messages } from "~/messages/resource-planner/farming";
import { getCampaignFarmingStages, getEnglishCampaignStageNames } from "~/models/stage";
import { getUserResourceInventoryMap } from "~/models/user-resource-inventory";
import { loadEnglishResourceNaming, type PlannerName } from "~/views/planner-names";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";
import FarmingRecommendationPanel from "./utils.growth.farming._components/FarmingRecommendationPanel";
import type { ResourcePlannerOutletContext } from "./utils.resources";
import { getFarmingCalculatorPageLinks } from "./utils.resources._components/resource-page-links";

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  return [
    { title: `${messages[language].title} | ${SITE_NAMES[language]}` },
    ...localizedPageLinks(location.pathname, language),
  ];
};

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const env = context.cloudflare.env;
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) {
    return redirect("/unauthorized");
  }

  const [ownedQuantities, stages] = await Promise.all([
    getUserResourceInventoryMap(env, currentUser.id),
    getCampaignFarmingStages(env),
  ]);

  const { language } = parseSiteAddress(new URL(request.url).pathname);
  if (language !== "en") return { ownedQuantities, stages };

  const logger = getLogger(env, context.cloudflare.ctx, { route: "utils.resources.farming.loader" });
  let namesUnavailable = false;
  const onError = (error: unknown) => {
    namesUnavailable = true;
    logger.error("Failed to load English farming names", error);
  };
  const [stageNames, naming] = await Promise.all([
    getEnglishCampaignStageNames(env).catch((error): Record<string, GameText | null> => {
      onError(error);
      return {};
    }),
    loadEnglishResourceNaming(env, onError),
  ]);
  const equipmentNames: Record<string, Omit<PlannerName, "searchNames">> = Object.fromEntries(
    stages
      .flatMap((stage) => stage.rewards)
      .map((reward) => {
        const { name, nameLanguage } = naming({ uid: reward.uid, type: "equipment", name: reward.name ?? "" });
        return [reward.uid, { name, ...(nameLanguage ? { nameLanguage } : {}) }];
      }),
  );

  return { ownedQuantities, stages, english: { stageNames, equipmentNames, namesUnavailable } };
};

export default function ResourceFarmingPage() {
  const { ownedQuantities, stages, english } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const t = messages[language];
  const { farmingStageFilter, managedStudents, setFarmingSettings } =
    useOutletContext<ResourcePlannerOutletContext>();
  const stageFilter = farmingStageFilter ?? {
    showNormal: true,
    showHard: false,
    prioritizeHighTier: false,
  };
  const aggregatedRequirements = aggregateGrowthResourceRequirements(
    managedStudents.flatMap((student) => (student.resourceRequirements ? [student.resourceRequirements] : [])),
  );
  const farmingNeeded = buildEquipmentFarmingNeeded(aggregatedRequirements, ownedQuantities);
  const farmingRequirements = buildEquipmentFarmingRequirements(aggregatedRequirements, ownedQuantities);

  return (
    <Page
      title={t.title}
      description={t.description}
      contentWidth="full"
      panels={[
        {
          title: t.settings,
          Icon: ChartBarIcon,
          children: (
            <FarmingPlannerSettingsPanel
              showNormal={stageFilter.showNormal}
              showHard={stageFilter.showHard}
              prioritizeHighTier={stageFilter.prioritizeHighTier}
              onShowNormalChange={(showNormal) => setFarmingSettings((prev) => ({ ...prev, showNormal }))}
              onShowHardChange={(showHard) => setFarmingSettings((prev) => ({ ...prev, showHard }))}
              onPrioritizeHighTierChange={(prioritizeHighTier) =>
                setFarmingSettings((prev) => ({ ...prev, prioritizeHighTier }))
              }
            />
          ),
        },
      ]}
      links={getFarmingCalculatorPageLinks(language)}
    >
      {english?.namesUnavailable ? <NamesUnavailableNotice className="mb-4" /> : null}
      <FarmingRecommendationPanel
        managedStudentCount={managedStudents.length}
        farmingNeeded={farmingNeeded}
        farmingRequirements={farmingRequirements}
        stages={stages}
        showNormal={stageFilter.showNormal}
        showHard={stageFilter.showHard}
        prioritizeHighTier={stageFilter.prioritizeHighTier}
        stageNames={english?.stageNames}
        equipmentNames={english?.equipmentNames}
      />
    </Page>
  );
}

function FarmingPlannerSettingsPanel({
  showNormal,
  showHard,
  prioritizeHighTier,
  onShowNormalChange,
  onShowHardChange,
  onPrioritizeHighTierChange,
}: {
  showNormal: boolean;
  showHard: boolean;
  prioritizeHighTier: boolean;
  onShowNormalChange: (value: boolean) => void;
  onShowHardChange: (value: boolean) => void;
  onPrioritizeHighTierChange: (value: boolean) => void;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <PanelBody className="space-y-2">
      <PanelActionRow
        title={t.difficulty}
        actions={
          <div className="ml-auto flex shrink-0 items-center justify-end gap-1">
            <PanelOptionChip
              label={t.normal}
              active={showNormal}
              Icon={showNormal ? EyeIcon : EyeSlashIcon}
              onClick={() => onShowNormalChange(!showNormal)}
            />
            <PanelOptionChip
              label={t.hard}
              active={showHard}
              Icon={showHard ? EyeIcon : EyeSlashIcon}
              onClick={() => onShowHardChange(!showHard)}
            />
          </div>
        }
      />

      <PanelActionRow
        title={t.highTierFirst}
        description={t.highTierFirstDescription}
        actions={
          <PanelOptionChip
            label={t.apply}
            active={prioritizeHighTier}
            Icon={prioritizeHighTier ? EyeIcon : EyeSlashIcon}
            onClick={() => onPrioritizeHighTierChange(!prioritizeHighTier)}
          />
        }
      />
    </PanelBody>
  );
}
