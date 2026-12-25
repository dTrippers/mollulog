import { getNavigationCatalog } from "~/components/v2/layout/navigation/navigation-menu";
import type { NavigationMenuId } from "~/domain/navigation-menu-badges";
import { defineMessages } from "~/lib/messages";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";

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
  // The screen's loader sends a signed-out visitor away (to /unauthorized), so the guide asks for a sign-in first.
  requiresSignIn?: boolean;
};

export type GuideStageDefinition = {
  id: GuideStageId;
  number: number;
  cards: readonly GuideCardDefinition[];
};

export const GUIDE_STAGES: readonly GuideStageDefinition[] = [
  {
    id: "info",
    number: 1,
    cards: [{ menuId: "futures" }, { menuId: "events" }, { menuId: "students" }],
  },
  {
    id: "plan",
    number: 2,
    cards: [
      { menuId: "recruit-recommendation" },
      { menuId: "pyroxene-planner" },
      { menuId: "integrated-planner" },
      { menuId: "student-growth-planner", requiresSignIn: true },
      { menuId: "resource-planner", requiresSignIn: true },
      { menuId: "relationship-calculator" },
    ],
  },
  {
    id: "farming",
    number: 3,
    cards: [
      { menuId: "event-shop-calculator" },
      { menuId: "ap-planner" },
      { menuId: "farming-calculator", requiresSignIn: true },
      { menuId: "coupons" },
    ],
  },
  {
    id: "strategy",
    number: 4,
    cards: [{ menuId: "raids" }, { menuId: "community-timelines" }, { menuId: "raid-score-calculator" }],
  },
  {
    id: "record",
    number: 5,
    cards: [
      { menuId: "screen-scanner", requiresSignIn: true },
      { menuId: "pickup-history", requiresSignIn: true },
      { menuId: "raid-records", requiresSignIn: true },
    ],
  },
];

const stageMessages = defineMessages({
  ko: {
    info: {
      title: "게임 정보를 확인하세요",
      context: "본격적인 계획을 세우기 전에 필요한 내용을 미리 살펴보세요.",
    },
    plan: {
      title: "목표를 정하고 계획을 세우세요",
      context: "원하는 목표에 맞춰 필요한 재화를 계산하고, 날짜별 일정으로 정리할 수 있어요.",
    },
    farming: {
      title: "필요한 재화를 모으세요",
      context: "효율적인 수급 경로를 계산하고, 바로 받을 수 있는 보상도 함께 챙길 수 있어요.",
    },
    strategy: {
      title: "공략을 준비하세요",
      context: "상위권 편성과 택틱 영상을 참고해 전략을 세우고, 목표 점수도 가늠해 보세요.",
    },
    record: {
      title: "플레이 결과와 보유 현황을 기록하세요",
      context: "남겨 둔 데이터는 다음 계획을 세울 때 바로 이어서 활용할 수 있어요.",
    },
  },
  en: {
    info: {
      title: "Check the game information",
      context: "Look over what you need before you start planning.",
    },
    plan: {
      title: "Set a goal and make a plan",
      context: "Work out the resources your goal needs and lay them out by date.",
    },
    farming: {
      title: "Gather the resources you need",
      context: "Find efficient ways to get them, and pick up the rewards you can claim right away.",
    },
    strategy: {
      title: "Prepare your strategy",
      context: "Plan with top teams and strategy videos, and estimate the score to aim for.",
    },
    record: {
      title: "Record your results and what you own",
      context: "The data you save carries straight into your next plan.",
    },
  },
});

const cardMessages = defineMessages({
  ko: {
    futures: "일본 서버 일정을 바탕으로 예상한 이벤트·픽업·총력전 일정",
    events: "이벤트별 개최·복각·상설 일정",
    students: "학생 프로필과 평가",
    "recruit-recommendation": "다가오는 픽업 학생의 모집 우선순위",
    "pyroxene-planner": "관심 학생 모집 시점의 예상 청휘석 계산",
    "integrated-planner": "날짜별 모집·청휘석·이벤트 상점 계획",
    "student-growth-planner": "현재 성장 상태에서 목표까지 필요한 재화 계산",
    "resource-planner": "재화별 보유·필요 수량 관리",
    "relationship-calculator": "목표 인연 랭크까지 필요한 선물 개수",
    "event-shop-calculator": "이벤트 상점 구매 목표에 필요한 소탕 횟수",
    "ap-planner": "이벤트 상점 목표에 필요한 AP와 모으기 순서",
    "farming-calculator": "필요한 장비 설계도를 모을 스테이지 추천",
    coupons: "사용 가능한 쿠폰 확인과 등록",
    raids: "시즌 일정과 통계, 상위권 편성",
    "community-timelines": "보스·지형·방어 타입별 편성과 택틱 영상",
    "raid-score-calculator": "클리어 시간과 점수 변환",
    "screen-scanner": "스크린샷이나 녹화 영상으로 보유 아이템과 학생 성장 상태를 계정에 반영",
    "pickup-history": "픽업별 모집 횟수와 모집한 ★3 학생",
    "raid-records": "시즌별 순위와 점수, 편성",
  },
  en: {
    futures: "Expected events, Pick-Ups and Total Assaults, based on the Japanese server schedule",
    events: "When each event is first held, rerun or added to Event Recap",
    students: "Student profiles and reviews",
    "recruit-recommendation": "Which upcoming Pick-Up students to recruit first",
    "pyroxene-planner": "Estimated Pyroxenes when your favorite students arrive",
    "integrated-planner": "Recruitment, Pyroxene and event shop plans by date",
    "student-growth-planner": "Resources needed to reach your growth goals",
    "resource-planner": "Track what you have and need of each resource",
    "relationship-calculator": "Gifts needed to reach your target Relationship Rank",
    "event-shop-calculator": "Sweeps needed for your event shop goals",
    "ap-planner": "AP needed for your event shop goals and the order to save it",
    "farming-calculator": "Recommended stages for the equipment blueprints you need",
    coupons: "Check and redeem available coupons",
    raids: "Season schedules, stats and top teams",
    "community-timelines": "Teams and strategy videos by boss, terrain and defense type",
    "raid-score-calculator": "Convert between clear time and score",
    "screen-scanner": "Add your items and student growth to your account from screenshots or recordings",
    "pickup-history": "Recruit counts and the ★3 students you got in each Pick-Up",
    "raid-records": "Your rank, score and teams for each season",
  },
});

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

export type GuideStage = Omit<GuideStageDefinition, "cards"> & {
  title: string;
  context: string;
  cards: GuideCard[];
};

function getGuideMenuItems(username: string | null, language: SiteLanguage) {
  const catalog = getNavigationCatalog({
    pathname: "/guide",
    upcomingEvent: null,
    hasOngoingRaid: false,
    hasUnconsumedCoupons: false,
    isSignedIn: username !== null,
    currentUsername: username,
    language,
  });
  return new Map(catalog.flatMap((item) => (item.menuId ? [[item.menuId, item] as const] : [])));
}

function resolveGuideCard(
  itemsById: ReturnType<typeof getGuideMenuItems>,
  card: GuideCardDefinition,
  username: string | null,
  language: SiteLanguage,
): GuideCard {
  const item = itemsById.get(card.menuId);
  if (!item) throw new Error(`Navigation catalog is missing the guide card menu ${card.menuId}`);
  const requiresSignIn = Boolean(card.requiresSignIn || item.requiresSignIn);
  return {
    menuId: card.menuId,
    name: item.name,
    description: cardMessages[language][card.menuId],
    requiresSignIn,
    action: requiresSignIn && username === null ? { kind: "sign-in" } : { kind: "link", to: item.to },
  };
}

/** Cards for menus a guide topic points to, named and routed by the navigation catalog like the stage cards. */
export function getGuideFeatureCards(
  username: string | null,
  definitions: readonly GuideCardDefinition[],
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): GuideCard[] {
  const itemsById = getGuideMenuItems(username, language);
  return definitions.map((definition) => resolveGuideCard(itemsById, definition, username, language));
}

export function getGuideStages(username: string | null, language: SiteLanguage = DEFAULT_SITE_LANGUAGE): GuideStage[] {
  const itemsById = getGuideMenuItems(username, language);
  return GUIDE_STAGES.map((stage) => ({
    ...stage,
    ...stageMessages[language][stage.id],
    cards: stage.cards.map((card) => resolveGuideCard(itemsById, card, username, language)),
  }));
}
