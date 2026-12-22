import { GUIDE_STAGES, type GuideCardDefinition } from "./guide-content";

export const RECRUITMENT_GUIDE_PATH = "/guide/recruitment";

export type RecruitmentQuestionId = "types" | "rate" | "stack-mileage" | "carry-over" | "cost";

// The five questions of the recruitment topic, in the order the topic screen answers them. /guide links each of them to
// its place on the topic screen, and the screen's own question list jumps to the same ids.
export const RECRUITMENT_GUIDE_QUESTIONS: readonly { id: RecruitmentQuestionId; title: string; shortTitle: string }[] =
  [
    { id: "types", title: "모집 종류에는 무엇이 있나요?", shortTitle: "모집 종류" },
    { id: "rate", title: "픽업 학생은 얼마나 자주 나오나요?", shortTitle: "픽업 확률" },
    { id: "stack-mileage", title: "스택과 마일리지는 어떻게 다른가요?", shortTitle: "스택과 마일리지" },
    { id: "carry-over", title: "쌓은 스택은 다음에 어떤 모집에서 쓸 수 있나요?", shortTitle: "스택 이월" },
    { id: "cost", title: "픽업 학생을 모집하려면 청휘석이 얼마나 필요한가요?", shortTitle: "필요한 청휘석" },
  ];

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
