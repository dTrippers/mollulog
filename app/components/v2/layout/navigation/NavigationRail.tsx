import { MagnifyingGlassIcon, MegaphoneIcon, StarIcon as StarOutlineIcon } from "@heroicons/react/24/outline";
import { StarIcon as StarSolidIcon } from "@heroicons/react/24/solid";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { NavigationDot } from "~/domain/navigation-menu-badges";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../styles";
import { NavigationDotMark, navigationDotMessages } from "./NavigationDotMark";
import { getNavigationGroupBadgeSummary, type NavigationGroup, type NavigationItem } from "./navigation-menu";

const messages = defineMessages({
  ko: {
    goHome: "몰루로그 홈으로 이동",
    logo: "몰루로그",
    openSearch: "검색 열기",
    openBanner: "사이트 배너 열기",
    mainMenu: "주요 메뉴",
    favorites: "즐겨찾기",
  },
  en: {
    goHome: "Go to MolluLog home",
    logo: "MolluLog",
    openSearch: "Open search",
    openBanner: "Open site banner",
    mainMenu: "Main menu",
    favorites: "Favorites",
  },
});

export type NavigationRailGroup = Omit<
  Pick<NavigationGroup, "name" | "shortName" | "OutlineIcon" | "SolidIcon">,
  "id"
> & {
  id: string;
  items: NavigationItem[];
};

type NavigationRailProps = {
  darkMode: boolean;
  homeItem: NavigationItem;
  guideItem: NavigationItem;
  groups: NavigationRailGroup[];
  favoriteItems: NavigationItem[];
  bottomGroup: NavigationRailGroup | null;
  activeFlyoutId: string | null;
  siteBannerVisible: boolean;
  onOpenSearch: (trigger: HTMLButtonElement) => void;
  onOpenGroup: (group: NavigationRailGroup, trigger: HTMLButtonElement) => void;
  onOpenBanner: (trigger: HTMLButtonElement) => void;
  notificationControl: React.ReactNode;
  accountFooter: React.ReactNode;
};

export function NavigationRail({
  darkMode,
  homeItem,
  guideItem,
  groups,
  favoriteItems,
  bottomGroup,
  activeFlyoutId,
  siteBannerVisible,
  onOpenSearch,
  onOpenGroup,
  onOpenBanner,
  notificationControl,
  accountFooter,
}: NavigationRailProps) {
  const t = messages[useSiteLanguage()];
  return (
    <div data-navigation-variant="rail" className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col items-center gap-2 px-2 pt-3 pb-2">
        <Link
          to="/"
          className={cn(
            "flex h-10 w-full items-center justify-center rounded-md hover:opacity-80 v2-interaction-transition",
            v2FocusRing,
          )}
          aria-label={t.goHome}
        >
          <img
            src={darkMode ? "/mollulog-rectangle-dark.png" : "/mollulog-rectangle-light.png"}
            alt={t.logo}
            className="h-7 w-14 object-contain"
          />
        </Link>
        <button
          type="button"
          className={cn(
            "inline-flex size-10 items-center justify-center rounded-md text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
            v2FocusRing,
          )}
          aria-label={t.openSearch}
          aria-expanded={activeFlyoutId === "search"}
          aria-controls={activeFlyoutId === "search" ? "navigation-flyout-search" : undefined}
          onClick={(event) => onOpenSearch(event.currentTarget)}
        >
          <MagnifyingGlassIcon className="size-5" aria-hidden="true" />
        </button>
        {notificationControl}
        {siteBannerVisible ? (
          <button
            type="button"
            className={cn(
              "inline-flex size-10 items-center justify-center rounded-md text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
              v2FocusRing,
            )}
            aria-label={t.openBanner}
            aria-expanded={activeFlyoutId === "site-banner"}
            aria-controls={activeFlyoutId === "site-banner" ? "navigation-flyout-site-banner" : undefined}
            onClick={(event) => onOpenBanner(event.currentTarget)}
          >
            <MegaphoneIcon className="size-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav
        aria-label={t.mainMenu}
        className="no-scrollbar flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-y-auto px-1.5 py-2"
      >
        <RailMenuLink item={homeItem} label={homeItem.name} />
        <RailMenuLink item={guideItem} label={guideItem.railLabel ?? guideItem.name} />

        <RailGroupButton
          group={{
            id: "favorites",
            name: t.favorites,
            shortName: t.favorites,
            OutlineIcon: StarOutlineIcon,
            SolidIcon: StarSolidIcon,
            items: favoriteItems,
          }}
          active={false}
          dot={getNavigationGroupBadgeSummary(favoriteItems)}
          expanded={activeFlyoutId === "favorites"}
          onOpen={onOpenGroup}
        />
        {groups.map((group) => (
          <RailGroupButton
            key={group.id}
            group={group}
            active={group.items.some((item) => item.isActive)}
            dot={getNavigationGroupBadgeSummary(group.items)}
            expanded={activeFlyoutId === group.id}
            onOpen={onOpenGroup}
          />
        ))}
      </nav>

      <div className="flex shrink-0 flex-col items-center gap-1 px-1.5 pb-2">
        {bottomGroup ? (
          <RailGroupButton
            group={bottomGroup}
            active={bottomGroup.items.some((item) => item.isActive)}
            dot={getNavigationGroupBadgeSummary(bottomGroup.items)}
            expanded={activeFlyoutId === bottomGroup.id}
            onOpen={onOpenGroup}
          />
        ) : null}
        {accountFooter}
      </div>
    </div>
  );
}

// A menu that sits on the rail by itself, outside the groups: 홈 and 가이드.
function RailMenuLink({ item, label }: { item: NavigationItem; label: string }) {
  const dotLabels = navigationDotMessages[useSiteLanguage()];
  const Icon = item.isActive ? item.SolidIcon : item.OutlineIcon;
  const accessibleName = [item.name, item.badgeLabel, item.dot ? dotLabels[item.dot] : null]
    .filter(Boolean)
    .join(", ");
  return (
    <Link
      to={item.to}
      aria-current={item.isActive ? "page" : undefined}
      aria-label={accessibleName}
      className={cn(
        "flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
        item.isActive && "bg-v2-nav-active font-semibold text-v2-fg",
        v2FocusRing,
      )}
      onClick={() => {
        if (item.menuId) trackGoogleAnalyticsEvent("nav_menu_click", { menu_id: item.menuId, surface: "rail" });
      }}
    >
      <span className="relative flex size-5 items-center justify-center">
        <Icon className="size-5" aria-hidden="true" />
        {item.dot ? <NavigationDotMark dot={item.dot} className="absolute -top-0.5 -right-0.5" /> : null}
      </span>
      <span className="whitespace-nowrap text-[11px] leading-4 tracking-tighter">{label}</span>
    </Link>
  );
}

function RailGroupButton({
  group,
  active,
  dot,
  expanded,
  onOpen,
}: {
  group: NavigationRailGroup;
  active: boolean;
  dot: NavigationDot | undefined;
  expanded: boolean;
  onOpen: (group: NavigationRailGroup, trigger: HTMLButtonElement) => void;
}) {
  const dotLabels = navigationDotMessages[useSiteLanguage()];
  const Icon = active ? group.SolidIcon : group.OutlineIcon;
  const accessibleName = dot ? `${group.name}, ${dotLabels[dot]}` : group.name;

  return (
    <button
      type="button"
      className={cn(
        "relative flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
        active && "bg-v2-nav-active font-semibold text-v2-fg",
        v2FocusRing,
      )}
      aria-label={accessibleName}
      aria-expanded={expanded}
      aria-controls={expanded ? `navigation-flyout-${group.id}` : undefined}
      onClick={(event) => onOpen(group, event.currentTarget)}
    >
      <span className="relative flex size-5 items-center justify-center">
        <Icon className="size-5" aria-hidden="true" />
        {dot ? <NavigationDotMark dot={dot} className="absolute -top-0.5 -right-0.5" /> : null}
      </span>
      <span className="whitespace-nowrap text-[11px] leading-4 tracking-tighter">{group.shortName}</span>
    </button>
  );
}
