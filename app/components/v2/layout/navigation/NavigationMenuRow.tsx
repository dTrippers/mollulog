import { StarIcon as StarOutlineIcon } from "@heroicons/react/24/outline";
import { StarIcon as StarSolidIcon } from "@heroicons/react/24/solid";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { type NavMenuClickSurface, trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../styles";
import { NavigationDotMark, navigationDotMessages } from "./NavigationDotMark";
import type { NavigationItem } from "./navigation-menu";

const messages = defineMessages({
  ko: {
    addFavorite: "즐겨찾기에 추가",
    removeFavorite: "즐겨찾기에서 제거",
    addMenuFavorite: (menu: string) => `${menu} 즐겨찾기에 추가`,
    removeMenuFavorite: (menu: string) => `${menu} 즐겨찾기에서 제거`,
  },
  en: {
    addFavorite: "Add to favorites",
    removeFavorite: "Remove from favorites",
    addMenuFavorite: (menu: string) => `Add ${menu} to favorites`,
    removeMenuFavorite: (menu: string) => `Remove ${menu} from favorites`,
  },
});

type NavigationMenuRowProps = NavigationItem & {
  isFavorite?: boolean;
  onFavoriteToggle?: (favoriteId: string) => void;
  compact?: boolean;
  // A cell of the two-column part of a group: no icon, a lighter color, and the name starts where the one-column names do.
  twoColumn?: boolean;
  // Where the row stands, for the click event: the group lists, the favorites list, or a rail flyout.
  surface?: Extract<NavMenuClickSurface, "menu" | "favorite" | "flyout">;
};

export function NavigationMenuRow({
  to,
  name,
  OutlineIcon,
  SolidIcon,
  isActive,
  isFavorite = false,
  onFavoriteToggle,
  dot,
  badgeLabel,
  favoriteId,
  menuId,
  disabled,
  compact = false,
  twoColumn = false,
  surface = "menu",
}: NavigationMenuRowProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const Icon = isActive ? SolidIcon : OutlineIcon;
  const favoriteAction = favoriteId && onFavoriteToggle && !disabled ? { favoriteId, onFavoriteToggle } : null;
  const hasFavoriteStar = favoriteAction !== null;
  // The label is not shown beside the name; it stays in the accessible name and in the hover title.
  const accessibleName = [name, badgeLabel, dot ? navigationDotMessages[language][dot] : null].filter(Boolean).join(", ");
  const rowClassName = cn(
    "group relative flex min-h-6.5 min-w-0 items-center rounded-md text-xs v2-interaction-transition",
    twoColumn ? "pr-0.5 pl-2" : "px-2",
    isActive
      ? "bg-v2-nav-active font-semibold text-v2-fg"
      : cn("font-normal hover:bg-v2-hover hover:text-v2-fg", twoColumn ? "text-v2-fg-secondary" : "text-v2-fg"),
    compact && "min-h-9",
    disabled && "cursor-default opacity-50",
  );

  const content = (
    <span
      className={cn(
        "pointer-events-none relative z-[1] flex min-w-0 flex-1 items-center pr-1",
        !twoColumn && "gap-3",
        // A long name in a narrow cell ends before the star while the star shows, instead of running under it.
        twoColumn && hasFavoriteStar && "group-hover:pr-7 group-has-[button:focus-visible]:pr-7",
      )}
    >
      {twoColumn ? null : <Icon className="size-4 shrink-0 text-current" aria-hidden="true" />}
      <span className="flex min-w-0 items-start gap-[3px]">
        <span className="min-w-0 truncate">{name}</span>
        {dot ? <NavigationDotMark dot={dot} className="mt-px shrink-0" /> : null}
        {disabled && badgeLabel ? <span className="sr-only">, {badgeLabel}</span> : null}
      </span>
    </span>
  );

  if (disabled) {
    return (
      <div className={rowClassName} title={badgeLabel}>
        {content}
      </div>
    );
  }

  return (
    <div className={rowClassName}>
      <Link
        to={to}
        aria-current={isActive ? "page" : undefined}
        aria-label={accessibleName}
        // A narrow cell can cut its name while the star shows, so its hover title gives the whole name.
        title={twoColumn ? [name, badgeLabel].filter(Boolean).join(", ") : badgeLabel}
        className={cn("absolute inset-0 z-0 rounded-md", v2FocusRing)}
        onClick={() => {
          if (menuId) trackGoogleAnalyticsEvent("nav_menu_click", { menu_id: menuId, surface });
        }}
      />
      {content}
      {hasFavoriteStar ? (
        <button
          type="button"
          className={cn(
            "absolute top-0 right-1 bottom-0 z-10 my-auto inline-flex size-6 items-center justify-center rounded-md text-v2-fg-secondary opacity-0 group-hover:opacity-100 focus-visible:opacity-100 v2-interaction-transition",
            "hover:bg-v2-hover hover:text-v2-fg",
            v2FocusRing,
          )}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            favoriteAction?.onFavoriteToggle(favoriteAction.favoriteId);
          }}
          aria-label={isFavorite ? t.removeMenuFavorite(name) : t.addMenuFavorite(name)}
          aria-pressed={isFavorite}
          title={isFavorite ? t.removeFavorite : t.addFavorite}
        >
          {isFavorite ? (
            <StarSolidIcon className="size-4" aria-hidden="true" />
          ) : (
            <StarOutlineIcon className="size-4" aria-hidden="true" />
          )}
        </button>
      ) : null}
    </div>
  );
}

export function NavigationFavoriteMenuRow(props: NavigationMenuRowProps) {
  return <NavigationMenuRow surface="favorite" {...props} isActive={false} />;
}
