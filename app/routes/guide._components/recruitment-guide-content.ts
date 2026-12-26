import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";
import { messages as questionMessages } from "~/messages/guide/question";
import { GUIDE_STAGES, type GuideCardDefinition } from "./guide-content";

export const RECRUITMENT_GUIDE_PATH = "/guide/recruitment";

export type RecruitmentQuestionId = "types" | "rate" | "stack-mileage" | "carry-over" | "cost";

// The five questions of the recruitment topic, in the order the topic screen answers them. /guide links each of them to
// its place on the topic screen, and the screen's own question list jumps to the same ids.
const QUESTION_IDS: readonly RecruitmentQuestionId[] = ["types", "rate", "stack-mileage", "carry-over", "cost"];

export function getRecruitmentGuideQuestions(
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): { id: RecruitmentQuestionId; title: string; shortTitle: string }[] {
  return QUESTION_IDS.map((id) => ({ id, ...questionMessages[language][id] }));
}

export function recruitmentQuestionHref(id: RecruitmentQuestionId): string {
  return `${RECRUITMENT_GUIDE_PATH}#${id}`;
}

// The menus the topic leads to, described as the stage cards of /guide describe them.
function stageCardDefinition(menuId: GuideCardDefinition["menuId"]): GuideCardDefinition {
  const definition = GUIDE_STAGES.flatMap(({ cards }) => cards).find((card) => card.menuId === menuId);
  if (!definition) throw new Error(`The guide stages have no card for the menu ${menuId}`);
  return definition;
}

export const RECRUITMENT_GUIDE_QUESTION_FEATURES = {
  carryOver: stageCardDefinition("futures"),
  cost: stageCardDefinition("pyroxene-planner"),
} as const;

export const RECRUITMENT_GUIDE_NEXT_FEATURES: readonly GuideCardDefinition[] = [
  stageCardDefinition("recruit-recommendation"),
  stageCardDefinition("integrated-planner"),
  stageCardDefinition("pickup-history"),
];
