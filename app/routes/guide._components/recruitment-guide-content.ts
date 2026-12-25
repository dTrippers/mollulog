import { defineMessages } from "~/lib/messages";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";
import { GUIDE_STAGES, type GuideCardDefinition } from "./guide-content";

export const RECRUITMENT_GUIDE_PATH = "/guide/recruitment";

export type RecruitmentQuestionId = "types" | "rate" | "stack-mileage" | "carry-over" | "cost";

const questionMessages = defineMessages({
  ko: {
    types: { title: "모집 종류에는 무엇이 있나요?", shortTitle: "모집 종류" },
    rate: { title: "픽업 학생은 얼마나 자주 나오나요?", shortTitle: "픽업 확률" },
    "stack-mileage": { title: "스택과 마일리지는 어떻게 다른가요?", shortTitle: "스택과 마일리지" },
    "carry-over": { title: "쌓은 스택은 다음에 어떤 모집에서 쓸 수 있나요?", shortTitle: "스택 이월" },
    cost: { title: "픽업 학생을 모집하려면 청휘석이 얼마나 필요한가요?", shortTitle: "필요한 청휘석" },
  },
  en: {
    types: { title: "What kinds of recruitment are there?", shortTitle: "Recruitment Types" },
    rate: { title: "How often does the Pick-Up student appear?", shortTitle: "Pick-Up Rate" },
    "stack-mileage": { title: "How are Recruitment Charge and Mileage different?", shortTitle: "Charge and Mileage" },
    "carry-over": { title: "Which recruitments can use saved Charges later?", shortTitle: "Charge Carry-Over" },
    cost: { title: "How many Pyroxenes do I need to get the Pick-Up student?", shortTitle: "Pyroxenes Needed" },
  },
});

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
