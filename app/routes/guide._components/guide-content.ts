import { getNavigationCatalog } from "~/components/v2/layout/navigation/navigation-menu";
import type { NavigationMenuId } from "~/domain/navigation-menu-badges";

export type GuideStageId = "info" | "plan" | "farming" | "strategy" | "record";

export type GuideDiagramId =
  | "futures"
  | "events"
  | "raids"
  | "recruit-recommendation"
  | "pyroxene-planner"
  | "integrated-planner"
  | "students"
  | "student-growth-planner"
  | "resource-planner"
  | "relationship-calculator"
  | "event-shop-calculator"
  | "ap-planner"
  | "farming-calculator"
  | "coupons"
  | "screen-scanner"
  | "pickup-history"
  | "raid-records"
  | "community-timelines"
  | "raid-score-calculator";

export type GuideCardDefinition = {
  // The menu the card opens. Its name and route come from the navigation catalog, so they follow the menus.
  menuId: NavigationMenuId & GuideDiagramId;
  description: string;
  // The screen's loader sends a signed-out visitor away (to /unauthorized), so the guide asks for a sign-in first.
  requiresSignIn?: boolean;
};

export type GuideStageDefinition = {
  id: GuideStageId;
  number: number;
  // The short name and the one-line summary in the flow map.
  name: string;
  summary: string;
  title: string;
  context: string;
  cards: readonly GuideCardDefinition[];
};

export const GUIDE_STAGES: readonly GuideStageDefinition[] = [
  {
    id: "info",
    number: 1,
    name: "정보 확인",
    summary: "계획 전 게임 정보 살펴보기",
    title: "게임 정보를 확인하세요",
    context: "본격적인 계획을 세우기 전에 필요한 내용을 미리 살펴보세요.",
    cards: [
      { menuId: "futures", description: "일본 서버 일정을 바탕으로 예상한 이벤트·픽업·총력전 일정" },
      { menuId: "events", description: "이벤트별 개최·복각·상설 일정" },
      { menuId: "students", description: "학생 프로필과 평가" },
    ],
  },
  {
    id: "plan",
    number: 2,
    name: "계획",
    summary: "목표 정하고 필요 재화 계산하기",
    title: "목표를 정하고 계획을 세우세요",
    context: "원하는 목표에 맞춰 필요한 재화를 계산하고, 날짜별 일정으로 정리할 수 있어요.",
    cards: [
      { menuId: "recruit-recommendation", description: "다가오는 픽업 학생의 모집 우선순위" },
      { menuId: "pyroxene-planner", description: "관심 학생 모집 시점의 예상 청휘석 계산" },
      { menuId: "integrated-planner", description: "날짜별 모집·청휘석·이벤트 상점 계획" },
      {
        menuId: "student-growth-planner",
        description: "현재 성장 상태에서 목표까지 필요한 재화 계산",
        requiresSignIn: true,
      },
      { menuId: "resource-planner", description: "재화별 보유·필요 수량 관리", requiresSignIn: true },
      { menuId: "relationship-calculator", description: "목표 인연 랭크까지 필요한 선물 개수" },
    ],
  },
  {
    id: "farming",
    number: 3,
    name: "재화 획득",
    summary: "어디서 얼마나 모을지 계산하기",
    title: "필요한 재화를 모으세요",
    context: "효율적인 수급 경로를 계산하고, 바로 받을 수 있는 보상도 함께 챙길 수 있어요.",
    cards: [
      { menuId: "event-shop-calculator", description: "이벤트 상점 구매 목표에 필요한 소탕 횟수" },
      { menuId: "ap-planner", description: "이벤트 상점 목표에 필요한 AP와 모으기 순서" },
      { menuId: "farming-calculator", description: "필요한 장비 설계도를 모을 스테이지 추천", requiresSignIn: true },
      { menuId: "coupons", description: "사용 가능한 쿠폰 확인과 등록" },
    ],
  },
  {
    id: "strategy",
    number: 4,
    name: "공략",
    summary: "편성과 공략 찾아보기",
    title: "공략을 준비하세요",
    context: "상위권 편성과 택틱 영상을 참고해 전략을 세우고, 목표 점수도 가늠해 보세요.",
    cards: [
      { menuId: "raids", description: "시즌 일정과 통계, 상위권 편성" },
      { menuId: "community-timelines", description: "보스·지형·방어 타입별 편성과 택틱 영상" },
      { menuId: "raid-score-calculator", description: "클리어 시간과 점수 변환" },
    ],
  },
  {
    id: "record",
    number: 5,
    name: "기록",
    summary: "보유 현황과 결과 남기기",
    title: "플레이 결과와 보유 현황을 기록하세요",
    context: "남겨 둔 데이터는 다음 계획을 세울 때 바로 이어서 활용할 수 있어요.",
    cards: [
      {
        menuId: "screen-scanner",
        description: "스크린샷이나 녹화 영상으로 보유 아이템과 학생 성장 상태를 계정에 반영",
        requiresSignIn: true,
      },
      { menuId: "pickup-history", description: "픽업별 모집 횟수와 모집한 ★3 학생", requiresSignIn: true },
      { menuId: "raid-records", description: "시즌별 순위와 점수, 편성", requiresSignIn: true },
    ],
  },
];

export function guideStageAnchorId(stageId: GuideStageId): string {
  return `step-${stageId}`;
}

// A card either links to its screen, or, for a signed-out visitor on a screen that needs a sign-in, opens the sign-in
// dialog instead of sending the visitor to /unauthorized.
export type GuideCardAction = { kind: "link"; to: string } | { kind: "sign-in" };

export type GuideCard = {
  menuId: GuideCardDefinition["menuId"];
  name: string;
  description: string;
  requiresSignIn: boolean;
  action: GuideCardAction;
};

export type GuideStage = Omit<GuideStageDefinition, "cards"> & { cards: GuideCard[] };

function getGuideMenuItems(username: string | null) {
  const catalog = getNavigationCatalog({
    pathname: "/guide",
    upcomingEvent: null,
    hasOngoingRaid: false,
    hasUnconsumedCoupons: false,
    isSignedIn: username !== null,
    currentUsername: username,
  });
  return new Map(catalog.flatMap((item) => (item.menuId ? [[item.menuId, item] as const] : [])));
}

function resolveGuideCard(
  itemsById: ReturnType<typeof getGuideMenuItems>,
  card: GuideCardDefinition,
  username: string | null,
): GuideCard {
  const item = itemsById.get(card.menuId);
  if (!item) throw new Error(`Navigation catalog is missing the guide card menu ${card.menuId}`);
  const requiresSignIn = Boolean(card.requiresSignIn || item.requiresSignIn);
  return {
    menuId: card.menuId,
    name: item.name,
    description: card.description,
    requiresSignIn,
    action: requiresSignIn && username === null ? { kind: "sign-in" } : { kind: "link", to: item.to },
  };
}

/** Cards for menus a guide topic points to, named and routed by the navigation catalog like the stage cards. */
export function getGuideFeatureCards(
  username: string | null,
  definitions: readonly GuideCardDefinition[],
): GuideCard[] {
  const itemsById = getGuideMenuItems(username);
  return definitions.map((definition) => resolveGuideCard(itemsById, definition, username));
}

export function getGuideStages(username: string | null): GuideStage[] {
  const itemsById = getGuideMenuItems(username);
  return GUIDE_STAGES.map((stage) => ({
    ...stage,
    cards: stage.cards.map((card) => resolveGuideCard(itemsById, card, username)),
  }));
}
