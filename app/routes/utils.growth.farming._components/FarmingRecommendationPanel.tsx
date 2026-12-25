import { BoltIcon } from "@heroicons/react/16/solid";
import { ArchiveBoxIcon, BeakerIcon, ClipboardDocumentListIcon } from "@heroicons/react/24/outline";
import { useMemo } from "react";
import { EmptyView, ResourceCard, Section, SectionCard } from "~/components/primitives";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  buildFarmingRecommendations,
  type FarmingRequirement,
  type FarmingStage,
  type FarmingStageRecommendation,
} from "~/domain/farming-recommendation";
import { EQUIPMENT_TYPE_ORDER, getEquipmentTierLabel, getEquipmentTypeKey } from "~/domain/growth-resource";
import { ResourceTypeEnum } from "~/graphql/graphql";
import { type GameText, type GameTextLanguage, gameTextLang, gameTextValue } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";

const messages = defineMessages({
  ko: {
    noStudents: "관리 중인 학생이 없어요",
    noStudentsDescription:
      "성장 목표 탭에서 학생을 추가하면 필요한 장비 설계도를 기준으로 파밍 스테이지를 계산할 수 있어요.",
    nothingToFarm: "파밍이 필요한 장비 설계도가 없어요",
    nothingToFarmDescription: "관리 중인 학생들의 장비 설계도 필요량이 이미 보유량으로 충족되어 있어요.",
    recommended: "추천 파밍 임무",
    recommendedDescription:
      "필요한 장비를 모으기 위해 소탕 우선순위를 추천해요. 우선순위는 판단 기준에 따라 다를 수 있으니 참고로만 사용해주세요.",
    noRecommendation: "'학생 성장 플래너'에서 목표를 입력하거나 난이도를 선택해주세요",
    normal: "노말",
    hard: "하드",
    otherDifficulty: (difficulty: number) => `난이도 ${difficulty}`,
  },
  en: {
    noStudents: "No students in your planner yet",
    noStudentsDescription:
      "Add students in the Student Growth Planner to find stages for the equipment blueprints they need.",
    nothingToFarm: "No equipment blueprints to farm",
    nothingToFarmDescription: "You already own the equipment blueprints your planned students need.",
    recommended: "Recommended Stages",
    recommendedDescription:
      "Stages to Sweep first for the equipment you need. The best order depends on what you value, so treat it as a guide.",
    noRecommendation: "Enter goals in the Student Growth Planner or choose a difficulty.",
    normal: "Normal",
    hard: "Hard",
    otherDifficulty: (difficulty: number) => `Difficulty ${difficulty}`,
  },
});

/** The names an English page shows in place of the Korean ones, by stage and equipment UID. */
type EnglishNames = {
  stageNames?: Record<string, GameText | null>;
  equipmentNames?: Record<string, { name: string; nameLanguage?: GameTextLanguage }>;
};

type FarmingRecommendationPanelProps = {
  managedStudentCount: number;
  farmingNeeded: Record<string, number>;
  farmingRequirements: FarmingRequirement[];
  stages: FarmingStage[];
  showNormal: boolean;
  showHard: boolean;
  prioritizeHighTier: boolean;
} & EnglishNames;

export default function FarmingRecommendationPanel({
  managedStudentCount,
  farmingNeeded,
  farmingRequirements,
  stages,
  showNormal,
  showHard,
  prioritizeHighTier,
  stageNames,
  equipmentNames,
}: FarmingRecommendationPanelProps) {
  const t = messages[useSiteLanguage()];
  const filteredStages = useMemo(
    () => stages.filter((stage) => (showNormal && stage.difficulty === 0) || (showHard && stage.difficulty === 1)),
    [showHard, showNormal, stages],
  );
  const recommendations = useMemo(
    () => buildFarmingRecommendations(farmingNeeded, filteredStages, { prioritizeHighTier }),
    [farmingNeeded, filteredStages, prioritizeHighTier],
  );

  if (managedStudentCount === 0) {
    return (
      <SectionCard className="p-8 md:p-8">
        <EmptyView Icon={ClipboardDocumentListIcon} text={t.noStudents} description={t.noStudentsDescription} />
      </SectionCard>
    );
  }

  if (farmingRequirements.length === 0) {
    return (
      <SectionCard className="p-8 md:p-8">
        <EmptyView Icon={ArchiveBoxIcon} text={t.nothingToFarm} description={t.nothingToFarmDescription} />
      </SectionCard>
    );
  }

  return (
    <Section title={t.recommended} description={t.recommendedDescription}>
      {recommendations.length === 0 ? (
        <SectionCard className="p-8 md:p-8">
          <EmptyView Icon={BeakerIcon} text={t.noRecommendation} />
        </SectionCard>
      ) : (
        <div className="space-y-3">
          {recommendations.map((recommendation) => (
            <StageRecommendationRow
              key={recommendation.stage.uid}
              recommendation={recommendation}
              stageNames={stageNames}
              equipmentNames={equipmentNames}
            />
          ))}
        </div>
      )}
    </Section>
  );
}

function StageRecommendationRow({
  recommendation,
  stageNames,
  equipmentNames,
}: { recommendation: FarmingStageRecommendation } & EnglishNames) {
  const language = useSiteLanguage();
  const { stage, drops } = recommendation;
  const dropGroups = groupDropsByEquipmentType(drops, language);
  // A stage without a name in the page's languages shows its difficulty and number only.
  const stageName = stageNames ? (stageNames[stage.uid] ?? null) : stage.name;

  return (
    <SectionCard className="flex flex-col gap-3 space-y-0 p-3 md:p-4 lg:flex-row lg:items-center">
      <div className="min-w-0 lg:w-52">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-foreground">{formatStageLabel(stage, language)}</h2>
          <span className="flex items-center gap-0.5 rounded-sm bg-green-500/10 px-1 text-xs font-medium text-green-600">
            <BoltIcon className="size-2.5" />
            <span>{stage.apCost.toLocaleString(language === "en" ? NUMBER_LOCALES.en : undefined)}</span>
          </span>
        </div>
        <p className="mt-0.5 truncate text-xs text-muted-foreground" lang={gameTextLang(stageName)}>
          {gameTextValue(stageName)}
        </p>
      </div>

      <div className="flex flex-1 flex-wrap gap-2">
        {dropGroups.map((group) => (
          <section key={group.typeKey} className="grid min-w-0 gap-1">
            <h3 className="text-xs font-semibold leading-none text-foreground">{group.label}</h3>
            <div className="flex flex-wrap gap-1">
              {group.drops.map((drop) => (
                <ResourceCard
                  key={drop.uid}
                  itemUid={drop.uid}
                  resourceType={ResourceTypeEnum.Equipment}
                  name={formatEquipmentLabel(drop.uid, equipmentNames?.[drop.uid]?.name ?? drop.name, language)}
                  nameLanguage={equipmentNames?.[drop.uid]?.nameLanguage}
                  label={formatEquipmentTierBadge(drop.uid)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </SectionCard>
  );
}

type EquipmentDropGroup = {
  typeKey: string;
  label: string;
  drops: FarmingStageRecommendation["drops"];
};

function groupDropsByEquipmentType(
  drops: FarmingStageRecommendation["drops"],
  language: SiteLanguage,
): EquipmentDropGroup[] {
  const groups = new Map<string, EquipmentDropGroup>();

  for (const drop of drops) {
    const typeKey = getEquipmentTypeKey(drop.uid);
    if (!typeKey) {
      continue;
    }

    const group = groups.get(typeKey) ?? {
      typeKey,
      label: gameTerms[language].equipmentType[typeKey] ?? typeKey,
      drops: [],
    };
    group.drops.push(drop);
    groups.set(typeKey, group);
  }

  return Array.from(groups.values()).sort((a, b) => {
    const typeDelta = getEquipmentTypeSortOrder(a.typeKey) - getEquipmentTypeSortOrder(b.typeKey);
    if (typeDelta !== 0) return typeDelta;

    return a.label.localeCompare(b.label);
  });
}

function getEquipmentTypeSortOrder(typeKey: string): number {
  const index = EQUIPMENT_TYPE_ORDER.indexOf(typeKey);
  return index === -1 ? EQUIPMENT_TYPE_ORDER.length : index;
}

function formatStageLabel(stage: FarmingStage, language: SiteLanguage): string {
  return `${formatDifficulty(stage.difficulty, language)} ${stage.area}-${stage.stageNumber}`;
}

function formatDifficulty(difficulty: number, language: SiteLanguage): string {
  const t = messages[language];
  if (difficulty === 0) return t.normal;
  if (difficulty === 1) return t.hard;
  return t.otherDifficulty(difficulty);
}

function formatEquipmentTierBadge(uid: string): string | undefined {
  return getEquipmentTierLabel(uid) ?? undefined;
}

function formatEquipmentLabel(uid: string, name: string | undefined, language: SiteLanguage): string {
  const typeKey = getEquipmentTypeKey(uid);
  const tierLabel = getEquipmentTierLabel(uid);
  const fallback = typeKey && tierLabel ? `${gameTerms[language].equipmentType[typeKey] ?? typeKey} ${tierLabel}` : uid;
  return name && name.length > 0 ? name : fallback;
}
