import { ArchiveBoxIcon, GiftIcon, UserIcon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";
import { AsideLinks, PageAside, ScreenNavigation, type ScreenTabItem } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";

export const RELATIONSHIP_STUDENT_PATH = "/utils/relationship";
export const RELATIONSHIP_ITEM_SEARCH = "?mode=item";
export const RESOURCE_PLANNER_LINK = "/utils/growth/resources?category=favor";

const messages = defineMessages({
  ko: {
    byStudent: "학생별",
    byGift: "선물별",
    resourcePlanner: "재화 플래너",
    resourcePlannerDescription: "보유 아이템 수량을 관리할 수 있어요",
  },
  en: {
    byStudent: "By Student",
    byGift: "By Gift",
    resourcePlanner: "Resource Planner",
    resourcePlannerDescription: "Manage how many of each item you own.",
  },
});

export function getRelationshipScreens(isItemScreen: boolean, language: SiteLanguage = "ko"): ScreenTabItem[] {
  const t = messages[language];
  return [
    { key: "student", text: t.byStudent, Icon: UserIcon, link: RELATIONSHIP_STUDENT_PATH, active: !isItemScreen },
    {
      key: "gift",
      text: t.byGift,
      Icon: GiftIcon,
      link: `${RELATIONSHIP_STUDENT_PATH}${RELATIONSHIP_ITEM_SEARCH}`,
      active: isItemScreen,
    },
  ];
}

export function getResourcePlannerItem(language: SiteLanguage = "ko") {
  return {
    key: "resource-planner",
    title: messages[language].resourcePlanner,
    Icon: ArchiveBoxIcon,
    to: RESOURCE_PLANNER_LINK,
    preventScrollReset: true,
  } as const;
}

// The Aside of both tabs: the two screens, the tab's own panel, and the link to the resource planner.
export function RelationshipAside({ screens, children }: { screens: ScreenTabItem[]; children: ReactNode }) {
  const language = useSiteLanguage();
  return (
    <PageAside>
      <ScreenNavigation items={screens} />
      {children}
      <AsideLinks
        items={[{ ...getResourcePlannerItem(language), description: messages[language].resourcePlannerDescription }]}
      />
    </PageAside>
  );
}
