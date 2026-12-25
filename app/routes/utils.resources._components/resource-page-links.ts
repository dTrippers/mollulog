import { ArchiveBoxIcon, CameraIcon, MapIcon, TableCellsIcon } from "@heroicons/react/24/outline";
import type { PageLinkProps } from "~/components/features/layout/PageLink";
import type { SiteLanguage } from "~/lib/site-language";
import { messages as navigationMenuMessages } from "~/messages/layout/navigation-menu";
import { messages } from "~/messages/resource-planner/resource-page-links";

function resourcePageLinks(language: SiteLanguage) {
  const t = messages[language];
  const { menus } = navigationMenuMessages[language];
  return {
    resourcePlanner: {
      title: menus.resourcePlanner.name,
      shortTitle: menus.resourcePlanner.mobileName,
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
      title: menus.studentGrowthPlanner.name,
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
