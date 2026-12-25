import { ArchiveBoxIcon, CameraIcon, MapIcon, TableCellsIcon } from "@heroicons/react/24/outline";
import type { PageLinkProps } from "~/components/features/layout/PageLink";
import { navigationMenuMessages } from "~/components/v2/layout/navigation/navigation-menu-messages";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";

const messages = defineMessages({
  ko: {
    resourcePlanner: "재화 플래너",
    resourcePlannerShort: "재화 플래너",
    resourcePlannerDescription: "재화별 보유·필요 수량 관리",
    farmingCalculator: "파밍 계산기",
    farmingCalculatorShort: "파밍 계산기",
    farmingCalculatorDescription: "필요 장비를 얻을 스테이지 계산",
    scanner: "스크린샷 인식기",
    scannerShort: "스크린샷 인식기",
    scannerDescription: "아이템 스크린샷에서 보유 재화 인식",
    studentGrowth: "학생 성장 플래너",
    studentGrowthShort: "학생 성장 플래너",
    studentGrowthDescription: "성장 목표에 필요한 재화 계산",
  },
  en: {
    resourcePlanner: navigationMenuMessages.en.menus.resourcePlanner.name,
    resourcePlannerShort: navigationMenuMessages.en.menus.resourcePlanner.mobileName,
    resourcePlannerDescription: "Manage owned and needed items",
    farmingCalculator: "Farming Calculator",
    farmingCalculatorShort: "Farming",
    farmingCalculatorDescription: "Find stages for the equipment you need",
    scanner: "Game Screen Scanner",
    scannerShort: "Scanner",
    scannerDescription: "Read your items from screenshots",
    studentGrowth: navigationMenuMessages.en.menus.studentGrowthPlanner.name,
    studentGrowthShort: navigationMenuMessages.en.menus.studentGrowthPlanner.mobileName,
    studentGrowthDescription: "Count the items your growth goals need",
  },
});

function resourcePageLinks(language: SiteLanguage) {
  const t = messages[language];
  return {
    resourcePlanner: {
      title: t.resourcePlanner,
      shortTitle: t.resourcePlannerShort,
      description: t.resourcePlannerDescription,
      to: "/utils/resources/inventory",
      Icon: ArchiveBoxIcon,
    },
    farmingCalculator: {
      title: t.farmingCalculator,
      shortTitle: t.farmingCalculatorShort,
      description: t.farmingCalculatorDescription,
      to: "/utils/resources/farming",
      Icon: MapIcon,
    },
    scanner: {
      title: t.scanner,
      shortTitle: t.scannerShort,
      description: t.scannerDescription,
      to: "/scanner/resource",
      Icon: CameraIcon,
    },
    studentGrowth: {
      title: t.studentGrowth,
      shortTitle: t.studentGrowthShort,
      description: t.studentGrowthDescription,
      to: "/utils/growth/students",
      Icon: TableCellsIcon,
    },
  } satisfies Record<string, PageLinkProps>;
}

export function getResourcePlannerPageLinks(language: SiteLanguage = "ko"): PageLinkProps[] {
  const links = resourcePageLinks(language);
  return [links.farmingCalculator, links.scanner, links.studentGrowth];
}

export function getFarmingCalculatorPageLinks(language: SiteLanguage = "ko"): PageLinkProps[] {
  const links = resourcePageLinks(language);
  return [links.resourcePlanner, links.scanner, links.studentGrowth];
}

export function getGrowthPlannerPageLinks(language: SiteLanguage = "ko"): PageLinkProps[] {
  const links = resourcePageLinks(language);
  return [links.resourcePlanner, links.farmingCalculator];
}
