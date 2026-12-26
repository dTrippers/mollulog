import { getNavigationCatalog } from "~/components/v2/layout/navigation/navigation-menu";
import type { NavigationMenuId } from "~/domain/navigation-menu-badges";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";
import { messages as cardMessages } from "~/messages/guide/card";
import { messages as stageMessages } from "~/messages/guide/stage";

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
