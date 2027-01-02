import { InformationCircleIcon } from "@heroicons/react/16/solid";
import {
  CalendarIcon as CalendarIconOutline,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  MagnifyingGlassIcon,
  RectangleGroupIcon as RectangleGroupIconOutline,
} from "@heroicons/react/24/outline";
import { type ComponentProps, type ComponentType, type MouseEvent as ReactMouseEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useMatches, useNavigate } from "react-router";
import { SenseiAvatar } from "~/components/v2/features/comments/SenseiAvatar";
import { FeatureHint } from "~/components/v2/features/feature-hint";
import StudentPortrait from "~/components/v2/features/students/StudentPortrait";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { GameTextSpan } from "~/components/v2/primitives/GameTextSpan";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  type DesktopNavigationExpandedGroups,
  type DesktopNavigationPreferenceGroupId,
  normalizeDesktopNavigationExpandedGroups,
} from "~/domain/desktop-navigation-preference";
import { DEFAULT_MOBILE_NAVIGATION_IDS, type MobileNavigationPair } from "~/domain/mobile-navigation";
import {
  getAvailableNavigationFavorites,
  normalizeNavigationFavoriteIds,
  toggleNavigationFavoriteId,
} from "~/domain/navigation-favorites";
import type { NavigationDot, NavigationMenuId, ResolvedMenuBadgeOverride } from "~/domain/navigation-menu-badges";
import type { NavigationNowCard } from "~/domain/navigation-now-card";
import type { SiteBanner as SiteBannerData } from "~/domain/site-banner";
import { parseUtcTimestamp, type UtcIsoString } from "~/lib/date-time";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { submitPreference } from "~/lib/preference-submission.client";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { messages as navigationDotMessages } from "~/messages/layout/navigation-dot";
import { messages } from "~/messages/layout/navigation-bar";
import type { SearchResponse, SearchResult } from "~/routes/api.search";
import { v2FocusRing } from "../styles";
import { fullLogoDark, fullLogoLight } from "./logo-images";
import { MobilePageShareButton } from "./MobilePageShareButton";
import {
  mobileNavigationSettingsPath,
  mobileNavigationTutorialStorageKey,
  useMobileNavigationSettingsArrival,
} from "./mobile-navigation-tutorial";
import { NavigationAccountPopover } from "./NavigationAccountPopover";
import { NavigationDotMark  } from "./NavigationDotMark";
import { NavigationFlyout } from "./NavigationFlyout";
import { NavigationFavoriteMenuRow, NavigationMenuRow } from "./NavigationMenuRow";
import { NavigationNowCardView } from "./NavigationNowCard";
import { NavigationRail, type NavigationRailGroup } from "./NavigationRail";
import { NavigationSettingsPopover } from "./NavigationSettingsPopover";
import NotificationHistoryPopover from "./NotificationHistoryPopover";
import {
  getAccountNavigationActions,
  getDesktopNavigation,
  getMobileNavigationItems,
  getNavigationFavoriteItems,
  getNavigationGroupBadgeSummary,
  getNavigationGroups,
  isAccountNavigationActive,
  type NavigationGroup,
  type NavigationItem,
} from "./navigation-menu";
import { OverlayScrollArea } from "./OverlayScrollArea";
import { SiteBanner, shouldRenderGlobalSiteBanner } from "./SiteBanner";
import { SiteLanguageHint } from "./SiteLanguageHint";
import { TranslationScopeDialog } from "./TranslationScopeDialog";
import { useSiteLanguageChoice } from "./use-site-language-choice";

type NavigationBarProps = {
  currentUsername: string | null;
  isAdmin: boolean;
  canUseChat: boolean;
  canUseTimelineExtractor: boolean;
  currentProfileStudentId: string | null;
  favoriteNavigationIds: string[];
  mobileNavigationIds: MobileNavigationPair;
  desktopNavigationCollapsed?: boolean;
  desktopNavigationExpandedGroups?: DesktopNavigationExpandedGroups;
  darkMode: boolean;
  setDarkMode: (fn: (prev: boolean) => boolean) => void;
  upcomingEvent: { uid: string; since: UtcIsoString; until: UtcIsoString } | null;
  hasRecentNews: boolean;
  hasOngoingRaid: boolean;
  hasUnconsumedCoupons: boolean;
  hasUnreadFeedbackReplies: boolean;
  unreadNotificationCount: number;
  menuBadgeOverrides: Partial<Record<NavigationMenuId, ResolvedMenuBadgeOverride>>;
  nowCard: NavigationNowCard;
  displayTimeZone: string;
  siteBanner: SiteBannerData | null;
  onDismissSiteBanner: (uid: string) => void;
  // Whether the visitor has chosen a site language or closed the English hint before.
  siteLanguageSettled: boolean;
};

// One popover of the desktop navigation is open at a time. The expanded sidebar and the rail are both in the document,
// so each has its own name.
type DesktopNavigationPopover = `${"expanded" | "rail"}-${"notifications" | "account" | "settings"}`;

type NavigationSettingsProps = {
  darkMode: boolean;
  onDarkModeChange: (darkMode: boolean) => void;
  onLanguageLinkClick: (event: ReactMouseEvent<HTMLAnchorElement>) => void;
  switchingTo: SiteLanguage | null;
};

type NavigationSearchVariant = "desktop" | "mobile" | "rail";

export function NavigationFavoriteEmptyHint() {
  const t = messages[useSiteLanguage()];
  return <p className="px-v2-row-x py-v2-row-y text-xs text-v2-fg-secondary">{t.favoritesEmpty}</p>;
}

// The endpoint has one address for every language, so another language than Korean is named in the request.
function searchAddress(query: string, language: SiteLanguage): string {
  const languageParameter = language === DEFAULT_SITE_LANGUAGE ? "" : `&language=${language}`;
  return `/api/search?q=${encodeURIComponent(query)}${languageParameter}`;
}

export function NavigationSearch({ variant }: { variant: NavigationSearchVariant }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestIdRef = useRef(0);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [searchResult, setSearchResult] = useState<{
    query: string;
    state: "loading" | "loaded" | "error";
    results: SearchResult[];
  } | null>(null);

  useEffect(() => {
    if (variant === "mobile" || variant === "rail") {
      inputRef.current?.focus();
    }
  }, [variant]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 200);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!debouncedQuery) {
      setSearchResult(null);
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const controller = new AbortController();
    setSearchResult({ query: debouncedQuery, state: "loading", results: [] });

    void fetch(searchAddress(debouncedQuery, language), { signal: controller.signal })
      .then(async (response) => {
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok || !isSearchResponse(body)) {
          throw new Error("Search request failed");
        }
        return body;
      })
      .then((response) => {
        if (requestIdRef.current !== requestId) return;
        setSearchResult({ query: debouncedQuery, state: "loaded", results: response.results });
        const resultCount = response.results.length;
        const resultBucket = resultCount === 0 ? "0" : resultCount <= 5 ? "1-5" : "6+";
        trackGoogleAnalyticsEvent("search", { scope: "global", result_bucket: resultBucket });
      })
      .catch(() => {
        if (controller.signal.aborted || requestIdRef.current !== requestId) return;
        setSearchResult({ query: debouncedQuery, state: "error", results: [] });
      });

    return () => controller.abort();
  }, [debouncedQuery, language]);

  useEffect(() => {
    if (!isPopupOpen) {
      return;
    }

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsPopupOpen(false);
      }
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && variant !== "rail") {
        setIsPopupOpen(false);
        inputRef.current?.blur();
      }
    };

    window.addEventListener("mousedown", closeOnOutsideClick);
    window.addEventListener("keydown", closeOnEscape);

    return () => {
      window.removeEventListener("mousedown", closeOnOutsideClick);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [isPopupOpen, variant]);

  const hasQuery = Boolean(query.trim());
  const matchingSearchResult = searchResult?.query === query.trim() ? searchResult : null;

  const inputClassName = cn(
    "w-full rounded-md bg-v2-surface py-2 pr-3 pl-9 text-v2-fg placeholder:text-v2-fg-tertiary",
    variant === "desktop" ? "text-xs" : "text-sm",
    v2FocusRing,
  );

  return (
    <div ref={rootRef} className={variant === "mobile" ? "relative w-full" : "relative"}>
      <div className="pointer-events-none absolute inset-y-0 left-2.5 my-auto flex size-4 items-center justify-center text-v2-fg-tertiary">
        <MagnifyingGlassIcon className="size-4" strokeWidth={2} />
      </div>
      <input
        ref={inputRef}
        type="search"
        value={query}
        placeholder={t.search}
        className={inputClassName}
        onChange={(event) => {
          setQuery(event.target.value);
          setIsPopupOpen(true);
        }}
        onFocus={() => {
          setIsPopupOpen(true);
        }}
        aria-label={t.siteSearch}
      />

      {isPopupOpen && hasQuery && matchingSearchResult && (
        <SearchResultPopup
          results={matchingSearchResult.results}
          state={matchingSearchResult.state}
          onResultClick={() => setIsPopupOpen(false)}
          className={
            variant === "rail"
              ? "relative -mx-2 mt-2 max-h-[calc(100dvh-8rem)] w-96 overflow-y-auto"
              : variant === "desktop"
                ? "absolute top-full left-0 z-layer-navigation-menu mt-1 w-96 overflow-hidden rounded-lg bg-v2-popover-surface shadow-v2-popover backdrop-blur-md"
                : "absolute top-full left-0 right-0 z-layer-navigation-menu mt-1 overflow-hidden rounded-lg bg-v2-popover-surface shadow-v2-popover backdrop-blur-md"
          }
        />
      )}
    </div>
  );
}

function SearchResultPopup({
  results,
  state,
  onResultClick,
  className,
}: {
  results: SearchResult[];
  state: "loading" | "loaded" | "error";
  onResultClick: () => void;
  className: string;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <div className={className}>
      {state === "loading" ? (
        <SearchLoadingView />
      ) : state === "error" ? (
        <StatusNotice tone="danger" className="p-v2-row-y px-v2-block-p">
          {t.searchFailed}
        </StatusNotice>
      ) : results.length > 0 ? (
        results.map((result) => (
          <Link
            key={`${result.type}:${result.to}`}
            to={result.to}
            className={cn(
              "flex items-center gap-2 px-v2-row-x py-v2-row-y text-sm text-v2-fg hover:bg-v2-hover v2-interaction-transition",
              v2FocusRing,
            )}
            onClick={onResultClick}
          >
            <SearchResultBadge result={result} />
            <div className="min-w-0 flex-1">
              {result.type === "event" ? (
                <div className="text-xs text-v2-fg-tertiary">{getSearchResultLabel(result, language)}</div>
              ) : null}
              <div className="whitespace-pre-line">
                {result.type === "event" ? (
                  <ForeignText>{result.name}</ForeignText>
                ) : result.name === null ? (
                  t.nameUnavailable
                ) : (
                  <GameTextSpan text={result.name} />
                )}
              </div>
            </div>
          </Link>
        ))
      ) : (
        <p className="px-v2-block-p py-v2-row-y text-sm text-v2-fg-secondary">{t.searchEmpty}</p>
      )}
    </div>
  );
}

function SearchLoadingView() {
  const t = messages[useSiteLanguage()];
  return (
    <div className="space-y-v2-list-gap p-v2-row-x" role="status" aria-label={t.searching}>
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-3 w-2/5" />
    </div>
  );
}

function SearchResultBadge({ result }: { result: SearchResult }) {
  if (result.type === "student") {
    return (
      <StudentPortrait
        uid={result.uid}
        alt=""
        className="size-6 shrink-0 rounded-md bg-v2-inset object-cover object-center"
        loading="lazy"
        haloScale="72%"
      />
    );
  }

  const Icon = result.type === "menu" ? RectangleGroupIconOutline : CalendarIconOutline;

  return (
    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-v2-inset text-v2-fg-tertiary">
      <Icon className="size-4" strokeWidth={2} />
    </span>
  );
}

function getSearchResultLabel(result: Extract<SearchResult, { type: "event" }>, language: SiteLanguage): string {
  return `${gameTerms[language].timelineContentType[result.contentType]} · ${parseUtcTimestamp(result.startAt).format("YYYY-MM-DD")}`;
}

function isSearchResponse(value: unknown): value is SearchResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Array.isArray((value as SearchResponse).results)
  );
}

function useNavigationFavorites(initialFavoriteIds: string[]) {
  const [favoriteIds, setFavoriteIds] = useState(() => normalizeNavigationFavoriteIds(initialFavoriteIds));
  const favoriteIdsRef = useRef(favoriteIds);
  const pendingFavoriteIdsRef = useRef<string[] | null>(null);
  const isPersistingRef = useRef(false);

  const flushPendingFavoriteIds = () => {
    if (isPersistingRef.current || pendingFavoriteIdsRef.current === null) {
      return;
    }

    const favoriteNavigationIds = pendingFavoriteIdsRef.current;
    pendingFavoriteIdsRef.current = null;
    isPersistingRef.current = true;

    void submitPreference({ favoriteNavigationIds })
      .catch(() => undefined)
      .finally(() => {
        isPersistingRef.current = false;
        flushPendingFavoriteIds();
      });
  };

  const toggleFavorite = (favoriteId: string) => {
    const nextFavoriteIds = toggleNavigationFavoriteId(favoriteIdsRef.current, favoriteId);
    favoriteIdsRef.current = nextFavoriteIds;
    pendingFavoriteIdsRef.current = nextFavoriteIds;
    setFavoriteIds(nextFavoriteIds);
    flushPendingFavoriteIds();
  };

  return [favoriteIds, toggleFavorite] as const;
}

export default function NavigationBar({
  currentUsername,
  isAdmin,
  canUseChat,
  canUseTimelineExtractor,
  currentProfileStudentId,
  favoriteNavigationIds,
  mobileNavigationIds,
  desktopNavigationCollapsed,
  desktopNavigationExpandedGroups,
  darkMode,
  setDarkMode,
  upcomingEvent,
  hasRecentNews,
  hasOngoingRaid,
  hasUnconsumedCoupons,
  hasUnreadFeedbackReplies,
  unreadNotificationCount,
  menuBadgeOverrides,
  nowCard,
  displayTimeZone,
  siteBanner,
  onDismissSiteBanner,
  siteLanguageSettled,
}: NavigationBarProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const matches = useMatches();
  const location = useLocation();
  const pathname = matches[matches.length - 1]?.pathname ?? location.pathname;
  const searchResetKey = `${location.pathname}\n${location.search}`;
  const { showSignIn } = useSignIn();
  const navigationOptions = {
    pathname,
    upcomingEvent,
    hasOngoingRaid,
    hasUnconsumedCoupons,
    isSignedIn: currentUsername !== null,
    isAdmin,
    canUseChat,
    canUseTimelineExtractor,
    currentUsername,
    hasRecentNews,
    hasUnreadFeedbackReplies,
    menuBadgeOverrides,
    language,
  };
  const desktopNavigation = getDesktopNavigation(navigationOptions);
  const accountActions = getAccountNavigationActions(navigationOptions);
  const favoriteNavigationItems = getNavigationFavoriteItems(navigationOptions);
  const [localFavoriteNavigationIds, onFavoriteToggle] = useNavigationFavorites(favoriteNavigationIds);
  const [localUnreadNotificationCount, setLocalUnreadNotificationCount] = useState(unreadNotificationCount);
  const [expandedGroups, setExpandedGroups] = useState<DesktopNavigationExpandedGroups>(
    () => normalizeDesktopNavigationExpandedGroups(desktopNavigationExpandedGroups) ?? {},
  );
  const [collapsedPreference, setCollapsedPreference] = useState(desktopNavigationCollapsed);
  const [activeFlyout, setActiveFlyout] = useState<{
    id: string;
    title: string;
    kind: "group" | "search" | "banner";
    anchorEl: HTMLElement;
    group?: NavigationRailGroup;
  } | null>(null);
  const [openPopover, setOpenPopover] = useState<DesktopNavigationPopover | null>(null);
  const [isMobileSettingsOpen, setIsMobileSettingsOpen] = useState(false);
  // All three layouts are in the document and CSS shows one of them, so the settings button on screen says which opens.
  const showSettings = useCallback(() => {
    const shown = [...document.querySelectorAll<HTMLElement>("[data-settings-placement]")].find(
      (element) => element.getClientRects().length > 0,
    );
    const placement = shown?.dataset.settingsPlacement;
    if (placement === "mobile") setIsMobileSettingsOpen(true);
    if (placement === "expanded" || placement === "rail") {
      setActiveFlyout(null);
      setOpenPopover(`${placement}-settings`);
    }
  }, []);
  const {
    hintLanguage,
    closeHint,
    handleLanguageLinkClick,
    handleHintSwitch,
    switchingTo,
    showScopeNotice,
    closeScopeNotice,
  } = useSiteLanguageChoice(siteLanguageSettled, showSettings);

  useEffect(() => {
    setLocalUnreadNotificationCount(unreadNotificationCount);
  }, [unreadNotificationCount]);

  const navigationMode = collapsedPreference === undefined ? "auto" : collapsedPreference ? "collapsed" : "expanded";
  const allFavoriteItems = getAvailableNavigationFavorites(localFavoriteNavigationIds, favoriteNavigationItems);
  const favoriteIdSet = new Set(localFavoriteNavigationIds);
  const groupById = new Map(getNavigationGroups(language).map((group) => [group.id, group]));
  // The rail and its flyouts follow the desktop order of groups and menus.
  const railGroups: NavigationRailGroup[] = desktopNavigation.groups.flatMap((section) => {
    const group = groupById.get(section.id as NavigationGroup["id"]);
    return group ? [{ ...group, items: section.items }] : [];
  });
  const railNewsGroup = railGroups.find((group) => group.id === "news") ?? null;
  const railScrollingGroups = railGroups.filter((group) => group.id !== "news");
  const desktopBannerVisible =
    siteBanner !== null && shouldRenderGlobalSiteBanner(siteBanner, "desktop_navigation", pathname);

  const openFlyout = useCallback((flyout: NonNullable<typeof activeFlyout>) => {
    setOpenPopover(null);
    setActiveFlyout((current) => (current?.id === flyout.id ? null : flyout));
  }, []);
  const closeFlyout = useCallback(
    (returnFocus = false) => {
      const anchorEl = activeFlyout?.anchorEl;
      setActiveFlyout(null);
      if (returnFocus) window.requestAnimationFrame(() => anchorEl?.focus());
    },
    [activeFlyout],
  );
  const handleOpenGroup = useCallback(
    (group: NavigationRailGroup, anchorEl: HTMLButtonElement) =>
      openFlyout({ id: group.id, title: group.name, kind: "group", anchorEl, group }),
    [openFlyout],
  );
  const handleOpenSearch = useCallback(
    (anchorEl: HTMLButtonElement) => openFlyout({ id: "search", title: t.search, kind: "search", anchorEl }),
    [openFlyout, t],
  );
  const handleOpenBanner = useCallback(
    (anchorEl: HTMLButtonElement) => openFlyout({ id: "site-banner", title: t.siteBanner, kind: "banner", anchorEl }),
    [openFlyout, t],
  );
  const handleDismissSiteBanner = useCallback(
    (uid: string) => {
      // The rail trigger disappears with the banner, so there is nothing to return focus to.
      setActiveFlyout((current) => (current?.kind === "banner" ? null : current));
      onDismissSiteBanner(uid);
    },
    [onDismissSiteBanner],
  );
  const popoverState = (popover: DesktopNavigationPopover) => ({
    isOpen: openPopover === popover,
    onOpenChange: (isOpen: boolean) => {
      // A popover that closes because another one opened must not close the new one.
      setOpenPopover((current) => (isOpen ? popover : current === popover ? null : current));
      if (isOpen) setActiveFlyout(null);
    },
  });

  const expandedToggleCollapsed = navigationMode === "auto" ? false : Boolean(collapsedPreference);
  const railToggleCollapsed = navigationMode === "auto" ? true : Boolean(collapsedPreference);

  const handleCollapseToggle = (displayedCollapsed: boolean) => {
    const nextCollapsed = !displayedCollapsed;
    setCollapsedPreference(nextCollapsed);
    setActiveFlyout(null);
    setOpenPopover(null);
    void submitPreference({ desktopNavigationCollapsed: nextCollapsed }).catch(() => undefined);
  };

  const setGroupExpanded = (groupId: DesktopNavigationPreferenceGroupId, expanded: boolean) => {
    const nextExpandedGroups = { ...expandedGroups, [groupId]: expanded };
    setExpandedGroups(nextExpandedGroups);
    void submitPreference({ desktopNavigationExpandedGroups: nextExpandedGroups }).catch(() => undefined);
  };

  const groupIsExpanded = (groupId: DesktopNavigationPreferenceGroupId) => expandedGroups[groupId] ?? true;

  const favoriteRows = allFavoriteItems;
  const FlyoutNavigationRow = activeFlyout?.group?.id === "favorites" ? NavigationFavoriteMenuRow : NavigationMenuRow;

  const settingsProps: NavigationSettingsProps = {
    darkMode,
    onDarkModeChange: (next) => setDarkMode(() => next),
    onLanguageLinkClick: handleLanguageLinkClick,
    switchingTo,
  };

  const accountFooter = (
    <>
      <div className="min-w-0 flex-1">
        <NavigationAccountPopover
          variant="expanded"
          username={currentUsername}
          profileStudentId={currentProfileStudentId}
          isActive={isAccountNavigationActive(pathname, currentUsername)}
          actions={accountActions}
          {...popoverState("expanded-account")}
          onShowSignIn={showSignIn}
        />
      </div>
      <NavigationSettingsPopover placement="expanded" {...settingsProps} {...popoverState("expanded-settings")} />
      <button
        type="button"
        className={cn(
          "inline-flex size-6 shrink-0 items-center justify-center rounded-md text-v2-fg-tertiary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
          v2FocusRing,
        )}
        aria-label={t.toggleMenu}
        aria-expanded={!expandedToggleCollapsed}
        title={expandedToggleCollapsed ? t.expandMenu : t.collapseMenu}
        data-navigation-toggle-variant="expanded"
        onClick={() => handleCollapseToggle(expandedToggleCollapsed)}
      >
        {expandedToggleCollapsed ? (
          <ChevronDoubleRightIcon className="size-3.5" aria-hidden="true" />
        ) : (
          <ChevronDoubleLeftIcon className="size-3.5" aria-hidden="true" />
        )}
      </button>
    </>
  );

  const railAccountFooter = (
    <>
      <NavigationAccountPopover
        variant="rail"
        username={currentUsername}
        profileStudentId={currentProfileStudentId}
        isActive={isAccountNavigationActive(pathname, currentUsername)}
        actions={accountActions}
        {...popoverState("rail-account")}
        onShowSignIn={showSignIn}
      />
      <NavigationSettingsPopover placement="rail" {...settingsProps} {...popoverState("rail-settings")} />
      <button
        type="button"
        className={cn(
          "flex min-h-11 w-[60px] flex-col items-center justify-center gap-0.5 rounded-md text-v2-fg-tertiary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
          v2FocusRing,
        )}
        aria-label={t.toggleMenu}
        aria-expanded={!railToggleCollapsed}
        title={railToggleCollapsed ? t.expandMenu : t.collapseMenu}
        data-navigation-toggle-variant="rail"
        onClick={() => handleCollapseToggle(railToggleCollapsed)}
      >
        {railToggleCollapsed ? (
          <ChevronDoubleRightIcon className="size-5" aria-hidden="true" />
        ) : (
          <ChevronDoubleLeftIcon className="size-5" aria-hidden="true" />
        )}
      </button>
    </>
  );

  return (
    <>
      {/* As tall as the page's own row (`h-dvh`). With `h-screen`, Safari made it taller than the visible page: the account
          row fell below the screen and the page scrolled past its content. */}
      <aside
        data-desktop-navigation-mode={navigationMode}
        className="mllg-navigation-shell hidden h-full shrink-0 flex-col overflow-visible bg-v2-nav lg:relative lg:z-layer-navigation lg:flex"
      >
        <div
          data-navigation-variant="expanded"
          className="mllg-navigation-expanded flex h-full min-h-0 min-w-0 flex-col"
        >
          <Link
            to="/"
            className={cn(
              "flex h-14 shrink-0 items-center gap-1 px-3 hover:opacity-80 v2-interaction-transition",
              v2FocusRing,
            )}
            aria-label={t.goHome}
          >
            <img
              src={darkMode ? fullLogoDark : fullLogoLight}
              alt={t.logo}
              className="h-9 object-cover"
            />
            {/* The logo image already reads "MolluLog", so only the Korean site shows its name beside it. */}
            {language === "ko" ? (
              <span className="pt-1 font-ingame text-sm font-light text-v2-fg">몰루로그</span>
            ) : null}
          </Link>

          <div className="flex shrink-0 items-center gap-2 px-3 pt-3 pb-2">
            <div className="min-w-0 flex-1">
              <NavigationSearch key={`desktop:${searchResetKey}`} variant="desktop" />
            </div>
            {currentUsername ? (
              <NotificationHistoryPopover
                placement="desktop"
                unreadCount={localUnreadNotificationCount}
                onUnreadCountChange={setLocalUnreadNotificationCount}
                {...popoverState("expanded-notifications")}
              />
            ) : null}
          </div>

          {desktopBannerVisible && siteBanner ? (
            <div className="shrink-0 px-3 pb-2">
              <SiteBanner banner={siteBanner} slot="desktop_navigation" onDismiss={handleDismissSiteBanner} />
            </div>
          ) : null}

          <OverlayScrollArea aria-label={t.desktopMenu} className="flex-1" contentClassName="px-3 py-2">
            <NavigationNowCardView card={nowCard} timeZone={displayTimeZone} />
            <div className="space-y-0.5">
              <NavigationMenuRow {...desktopNavigation.homeItem} />
              <NavigationMenuRow {...desktopNavigation.guideItem} />
              {favoriteRows.length > 0 ? (
                <ul aria-label={t.favorites} className="m-0 list-none space-y-0.5 p-0">
                  {favoriteRows.map((item) => (
                    <li key={`${item.menuId ?? item.to}:${item.favoriteId ?? ""}`} className="list-none">
                      <NavigationFavoriteMenuRow
                        {...item}
                        isFavorite={[item.favoriteId, ...(item.legacyFavoriteIds ?? [])].some((id) =>
                          Boolean(id && favoriteIdSet.has(id)),
                        )}
                        onFavoriteToggle={onFavoriteToggle}
                      />
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            {desktopNavigation.groups.map((section) => (
              <DesktopNavigationGroup
                key={section.id}
                id={section.id as DesktopNavigationPreferenceGroupId}
                title={section.name}
                TitleMark={section.TitleMark}
                items={section.items}
                primaryCount={section.primaryCount}
                expanded={groupIsExpanded(section.id as DesktopNavigationPreferenceGroupId)}
                dot={getNavigationGroupBadgeSummary(section.items)}
                active={section.items.some((item) => item.isActive)}
                favoriteIdSet={favoriteIdSet}
                onFavoriteToggle={onFavoriteToggle}
                onToggle={(next) => setGroupExpanded(section.id as DesktopNavigationPreferenceGroupId, next)}
              />
            ))}
          </OverlayScrollArea>

          <div className="flex shrink-0 items-center gap-1.5 px-3 py-2">{accountFooter}</div>
        </div>

        <div className="mllg-navigation-rail h-full min-h-0 min-w-0 flex-1">
          <NavigationRail
            darkMode={darkMode}
            homeItem={desktopNavigation.homeItem}
            guideItem={desktopNavigation.guideItem}
            groups={railScrollingGroups}
            bottomGroup={railNewsGroup}
            favoriteItems={allFavoriteItems}
            activeFlyoutId={activeFlyout?.id ?? null}
            siteBannerVisible={desktopBannerVisible}
            onOpenSearch={handleOpenSearch}
            onOpenGroup={handleOpenGroup}
            onOpenBanner={handleOpenBanner}
            notificationControl={
              currentUsername ? (
                <NotificationHistoryPopover
                  placement="rail"
                  unreadCount={localUnreadNotificationCount}
                  onUnreadCountChange={setLocalUnreadNotificationCount}
                  {...popoverState("rail-notifications")}
                />
              ) : null
            }
            accountFooter={railAccountFooter}
          />
          {activeFlyout ? (
            <NavigationFlyout
              id={`navigation-flyout-${activeFlyout.id}`}
              title={activeFlyout.title}
              anchorEl={activeFlyout.anchorEl}
              onClose={closeFlyout}
              width={activeFlyout.kind === "search" ? "search" : "menu"}
              autoFocusFirstLink={activeFlyout.kind !== "search"}
            >
              {activeFlyout.kind === "search" ? (
                <NavigationSearch key={`rail:${searchResetKey}`} variant="rail" />
              ) : activeFlyout.kind === "banner" ? (
                siteBanner ? (
                  <SiteBanner banner={siteBanner} slot="desktop_navigation" onDismiss={handleDismissSiteBanner} />
                ) : null
              ) : activeFlyout.group ? (
                activeFlyout.group.items.length === 0 && activeFlyout.group.id === "favorites" ? (
                  <NavigationFavoriteEmptyHint />
                ) : (
                  activeFlyout.group.items.map((item) => (
                    <FlyoutNavigationRow
                      key={`${item.menuId ?? item.to}:${item.favoriteId ?? ""}`}
                      surface="flyout"
                      {...item}
                      isFavorite={[item.favoriteId, ...(item.legacyFavoriteIds ?? [])].some((id) =>
                        Boolean(id && favoriteIdSet.has(id)),
                      )}
                      onFavoriteToggle={onFavoriteToggle}
                    />
                  ))
                )
              ) : null}
            </NavigationFlyout>
          ) : null}
        </div>
        {hintLanguage ? (
          <SiteLanguageHint
            language={hintLanguage}
            onSwitch={handleHintSwitch}
            onClose={closeHint}
            className="bottom-3 left-full ml-3"
          />
        ) : null}
      </aside>

      <MobileBrandHeader
        currentUsername={currentUsername}
        unreadNotificationCount={localUnreadNotificationCount}
        onUnreadCountChange={setLocalUnreadNotificationCount}
        searchResetKey={searchResetKey}
        pathname={pathname}
        siteBanner={siteBanner}
        onDismissSiteBanner={onDismissSiteBanner}
        settingsProps={settingsProps}
        isSettingsOpen={isMobileSettingsOpen}
        setIsSettingsOpen={setIsMobileSettingsOpen}
        languageHint={hintLanguage}
        onLanguageHintSwitch={handleHintSwitch}
        onCloseLanguageHint={closeHint}
      />

      <MobileBottomNavigation
        currentUsername={currentUsername}
        currentProfileStudentId={currentProfileStudentId}
        pathname={pathname}
        upcomingEvent={upcomingEvent}
        mobileNavigationIds={mobileNavigationIds}
        menuBadgeOverrides={menuBadgeOverrides}
      />
      <MobileNavigationPersonalizationTutorial
        mobileNavigationIds={mobileNavigationIds}
        isSignedIn={currentUsername !== null}
      />
      <TranslationScopeDialog open={showScopeNotice} onClose={closeScopeNotice} />
    </>
  );
}

function DesktopNavigationGroup({
  id,
  title,
  TitleMark,
  items,
  primaryCount,
  expanded,
  dot,
  active,
  favoriteIdSet,
  onFavoriteToggle,
  onToggle,
}: {
  id: DesktopNavigationPreferenceGroupId;
  title: string;
  TitleMark?: ComponentType<ComponentProps<"svg">>;
  items: NavigationItem[];
  // The first menus stand in one column with icons; the rest follow in two columns.
  primaryCount: number;
  expanded: boolean;
  dot: NavigationDot | undefined;
  active: boolean;
  favoriteIdSet: Set<string>;
  onFavoriteToggle: (favoriteId: string) => void;
  onToggle?: (expanded: boolean) => void;
}) {
  const language = useSiteLanguage();
  const dotLabels = navigationDotMessages[language];
  const controlsId = `desktop-navigation-group-${id}`;
  const renderRow = (item: NavigationItem, twoColumn: boolean) => (
    <NavigationMenuRow
      key={`${item.menuId ?? item.to}:${item.favoriteId ?? ""}`}
      {...item}
      twoColumn={twoColumn}
      isFavorite={[item.favoriteId, ...(item.legacyFavoriteIds ?? [])].some((id) =>
        Boolean(id && favoriteIdSet.has(id)),
      )}
      onFavoriteToggle={onFavoriteToggle}
    />
  );
  const secondaryItems = items.slice(primaryCount);

  return (
    <section className="mt-3">
      <button
        type="button"
        className={cn(
          "flex min-h-6 w-full items-center gap-2 rounded-md px-2 text-left text-xs font-semibold text-v2-fg-tertiary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
          active && !expanded && "bg-v2-nav-active text-v2-fg",
          v2FocusRing,
        )}
        aria-expanded={expanded}
        aria-controls={controlsId}
        onClick={() => onToggle?.(!expanded)}
      >
        {TitleMark ? <TitleMark className="size-4" aria-hidden="true" /> : null}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {!expanded && dot ? <span className="sr-only">, {dotLabels[dot]}</span> : null}
        {!expanded && dot ? <NavigationDotMark dot={dot} className="shrink-0" /> : null}
        {expanded ? (
          <ChevronDownIcon className="size-3 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronRightIcon className="size-3 shrink-0" aria-hidden="true" />
        )}
      </button>
      <div id={controlsId} hidden={!expanded} className="mt-0.5">
        <div className="space-y-0.5">{items.slice(0, primaryCount).map((item) => renderRow(item, false))}</div>
        {secondaryItems.length > 0 ? (
          // Two columns in reading order: the DOM and the keyboard order are the same as the order on screen.
          // Translated names are longer, so the first column is wider there.
          <div
            className={cn(
              "mt-0.5 grid gap-y-0.5 pl-7",
              language === "ko" && "grid-cols-[5.25rem_minmax(0,1fr)]",
              language === "en" && "grid-cols-[6.25rem_minmax(0,1fr)]",
              // Kana take their own width, so the names fit.
              language === "ja" && "grid-cols-[5.9375rem_minmax(0,1fr)] [font-feature-settings:'palt']",
            )}
          >
            {secondaryItems.map((item) => renderRow(item, true))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function MobileNavigationPersonalizationTutorial({
  mobileNavigationIds,
  isSignedIn,
}: {
  mobileNavigationIds: MobileNavigationPair;
  isSignedIn: boolean;
}) {
  const t = messages[useSiteLanguage()].tabTip;
  const [isVisible, setIsVisible] = useState(false);
  const tipRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const usesDefaultTabs = mobileNavigationIds.every((id, index) => id === DEFAULT_MOBILE_NAVIGATION_IDS[index]);

  // While the tip shows it takes the space above the tab bar, so floating bars (the action bar, a page's save bar,
  // toasts) rise above it through --mobile-nav-tip-space: its height plus the 0.5rem it sits above the tab bar.
  useEffect(() => {
    const tip = tipRef.current;
    if (!isVisible || !tip) {
      return;
    }
    const root = document.documentElement;
    const updateSpace = () => {
      const height = tip.getBoundingClientRect().height;
      if (height > 0) {
        root.style.setProperty("--mobile-nav-tip-space", `calc(${Math.ceil(height)}px + 0.5rem)`);
      } else {
        root.style.removeProperty("--mobile-nav-tip-space");
      }
    };
    updateSpace();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateSpace);
    observer?.observe(tip);
    return () => {
      observer?.disconnect();
      root.style.removeProperty("--mobile-nav-tip-space");
    };
  }, [isVisible]);

  useEffect(() => {
    const mobileMedia = window.matchMedia("(max-width: 1023px)");

    const showOnceOnMobile = () => {
      if (!isSignedIn || !mobileMedia.matches) {
        setIsVisible(false);
        return;
      }

      if (!usesDefaultTabs || hasSeenMobileNavigationTutorial()) {
        if (!usesDefaultTabs) {
          markMobileNavigationTutorialAsSeen();
        }
        setIsVisible(false);
        return;
      }

      setIsVisible(true);
    };

    const hideWhenSeenInAnotherTab = (event: StorageEvent) => {
      if (event.key === mobileNavigationTutorialStorageKey && event.newValue === "true") {
        setIsVisible(false);
      }
    };

    showOnceOnMobile();
    mobileMedia.addEventListener("change", showOnceOnMobile);
    window.addEventListener("storage", hideWhenSeenInAnotherTab);

    return () => {
      mobileMedia.removeEventListener("change", showOnceOnMobile);
      window.removeEventListener("storage", hideWhenSeenInAnotherTab);
    };
  }, [isSignedIn, usesDefaultTabs]);

  useEffect(() => {
    if (!isVisible) {
      return;
    }

    markMobileNavigationTutorialAsSeen();

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsVisible(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isVisible]);

  const close = () => {
    setIsVisible(false);
  };

  if (!isVisible) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--mobile-nav-height)+0.5rem)] z-layer-navigation-menu px-3 lg:hidden">
      <div
        ref={tipRef}
        className="pointer-events-auto mx-auto max-w-sm rounded-lg bg-v2-popover-surface p-2 shadow-lg backdrop-blur-md"
      >
        <div role="status" aria-live="polite">
          <FeatureHint
            Icon={InformationCircleIcon}
            message={t.message}
            actionLabel={t.action}
            onAction={() => {
              close();
              navigate(mobileNavigationSettingsPath);
            }}
            closeLabel={t.close}
            onClose={close}
            fullWidth
          />
        </div>
      </div>
    </div>
  );
}

function hasSeenMobileNavigationTutorial() {
  try {
    return localStorage.getItem(mobileNavigationTutorialStorageKey) === "true";
  } catch {
    return true;
  }
}

function markMobileNavigationTutorialAsSeen() {
  try {
    localStorage.setItem(mobileNavigationTutorialStorageKey, "true");
  } catch {
    // Storage access is unavailable, so the notice cannot safely be persisted.
  }
}

function MobileBrandHeader({
  currentUsername,
  unreadNotificationCount,
  onUnreadCountChange,
  searchResetKey,
  pathname,
  siteBanner,
  onDismissSiteBanner,
  settingsProps,
  isSettingsOpen,
  setIsSettingsOpen,
  languageHint,
  onLanguageHintSwitch,
  onCloseLanguageHint,
}: {
  currentUsername: string | null;
  unreadNotificationCount: number;
  onUnreadCountChange: (count: number) => void;
  searchResetKey: string;
  pathname: string;
  siteBanner: SiteBannerData | null;
  onDismissSiteBanner: (uid: string) => void;
  settingsProps: NavigationSettingsProps;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (isOpen: boolean) => void;
  languageHint: TranslatedLanguage | null;
  onLanguageHintSwitch: NavigationSettingsProps["onLanguageLinkClick"];
  onCloseLanguageHint: () => void;
}) {
  const t = messages[useSiteLanguage()];
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const bannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const shouldRenderBanner = siteBanner ? shouldRenderGlobalSiteBanner(siteBanner, "mobile_header", pathname) : false;
    const updateHeight = () => {
      if (!shouldRenderBanner) {
        // An explicit zero overrides the server's estimate after the banner is dismissed on the client.
        root.style.setProperty("--mobile-site-banner-measured-height", "0px");
        return;
      }
      const height = bannerRef.current?.getBoundingClientRect().height ?? 0;
      if (height > 0) {
        root.style.setProperty("--mobile-site-banner-measured-height", `${Math.ceil(height)}px`);
      } else {
        root.style.removeProperty("--mobile-site-banner-measured-height");
      }
    };

    updateHeight();
    const banner = bannerRef.current;
    const observer = typeof ResizeObserver === "undefined" || !banner ? null : new ResizeObserver(updateHeight);
    if (observer && banner) {
      observer.observe(banner);
    }
    window.addEventListener("resize", updateHeight);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateHeight);
      root.style.removeProperty("--mobile-site-banner-measured-height");
    };
  }, [pathname, siteBanner]);

  useEffect(() => {
    void searchResetKey;
    setIsSearchOpen(false);
    setIsNotificationOpen(false);
    setIsSettingsOpen(false);
  }, [searchResetKey, setIsSettingsOpen]);

  return (
    <header
      data-v2-fixed-bar="top"
      className="lg:hidden fixed inset-x-0 top-0 z-layer-navigation flex flex-col bg-v2-nav"
    >
      <div className="flex h-[var(--mobile-header-row-height)] w-full items-center justify-between px-4 pt-[env(safe-area-inset-top)]">
        <Link
          to="/"
          className={cn("-ml-1 flex w-fit items-center rounded-md px-1 py-1", v2FocusRing)}
          aria-label={t.goHome}
        >
          <img src={fullLogoLight} alt={t.logo} className="mr-1 h-7 dark:hidden" />
          <img src={fullLogoDark} alt="" aria-hidden="true" className="mr-1 hidden h-7 dark:block" />
        </Link>

        <div className="-mr-1 flex items-center gap-1">
          <MobilePageShareButton />
          <button
            type="button"
            className={cn(
              "inline-flex size-9 items-center justify-center rounded-md bg-transparent text-v2-fg hover:bg-v2-hover v2-interaction-transition",
              v2FocusRing,
            )}
            onClick={() => {
              setIsSearchOpen((prev) => !prev);
              setIsNotificationOpen(false);
              setIsSettingsOpen(false);
            }}
            aria-label={isSearchOpen ? t.closeSearch : t.openSearch}
            aria-expanded={isSearchOpen}
          >
            <MagnifyingGlassIcon className="size-5" strokeWidth={2} />
          </button>
          {currentUsername ? (
            <NotificationHistoryPopover
              placement="mobile"
              unreadCount={unreadNotificationCount}
              onUnreadCountChange={onUnreadCountChange}
              isOpen={isNotificationOpen}
              onOpenChange={(nextIsOpen) => {
                setIsNotificationOpen(nextIsOpen);
                if (nextIsOpen) {
                  setIsSearchOpen(false);
                  setIsSettingsOpen(false);
                }
              }}
            />
          ) : null}
          <NavigationSettingsPopover
            placement="mobile"
            {...settingsProps}
            isOpen={isSettingsOpen}
            onOpenChange={(nextIsOpen) => {
              setIsSettingsOpen(nextIsOpen);
              if (nextIsOpen) {
                setIsSearchOpen(false);
                setIsNotificationOpen(false);
              }
            }}
          />
        </div>
      </div>

      {isSearchOpen && (
        <div className="relative w-full px-4 pb-3">
          <NavigationSearch key={`mobile:${searchResetKey}`} variant="mobile" />
        </div>
      )}

      {siteBanner && shouldRenderGlobalSiteBanner(siteBanner, "mobile_header", pathname) ? (
        <div ref={bannerRef}>
          <SiteBanner banner={siteBanner} slot="mobile_header" onDismiss={onDismissSiteBanner} />
        </div>
      ) : null}

      {languageHint && !isSearchOpen ? (
        <SiteLanguageHint
          language={languageHint}
          onSwitch={onLanguageHintSwitch}
          onClose={onCloseLanguageHint}
          className="top-full right-3 mt-1"
        />
      ) : null}
    </header>
  );
}

function MobileBottomNavigation({
  currentUsername,
  currentProfileStudentId,
  pathname,
  upcomingEvent,
  mobileNavigationIds,
  menuBadgeOverrides,
}: {
  currentUsername: string | null;
  currentProfileStudentId: string | null;
  pathname: string;
  upcomingEvent: NavigationBarProps["upcomingEvent"];
  mobileNavigationIds: MobileNavigationPair;
  menuBadgeOverrides: NavigationBarProps["menuBadgeOverrides"];
}) {
  const language = useSiteLanguage();
  const items = getMobileNavigationItems({
    pathname,
    upcomingEvent,
    currentUsername,
    mobileNavigationIds,
    menuBadgeOverrides,
    language,
  });
  const settingsArrival = useMobileNavigationSettingsArrival();

  return (
    <nav
      data-v2-fixed-bar="bottom"
      className="lg:hidden fixed inset-x-0 bottom-0 z-layer-navigation h-[var(--mobile-nav-height)] bg-v2-nav pb-[max(env(safe-area-inset-bottom),0.375rem)] pt-1"
      aria-label={messages[language].mainMenu}
    >
      {settingsArrival > 0 ? (
        // Arriving at 하단 탭 고정 highlights the 3rd and 4th tabs, the ones that section changes. The layer sits apart
        // from the tabs, so a tab that a pin replaces does not replay it.
        <div
          key={settingsArrival}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1 mx-auto grid h-12 max-w-xl grid-cols-5"
        >
          <span className="col-start-3 mx-1.5 my-0.5 rounded-lg bg-v2-highlight opacity-0 v2-panel-highlight" />
          <span className="col-start-4 mx-1.5 my-0.5 rounded-lg bg-v2-highlight opacity-0 v2-panel-highlight" />
        </div>
      ) : null}
      <div className="mx-auto grid h-12 max-w-xl grid-cols-5">
        {items.map((item) => {
          const Icon = item.isActive ? item.SolidIcon : item.OutlineIcon;
          const className = cn(
            "relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-0 text-xs font-medium text-v2-fg-secondary hover:text-v2-fg v2-interaction-transition",
            item.isActive && "font-semibold text-v2-fg",
            v2FocusRing,
          );
          const content = (
            <>
              <span className="flex h-6 shrink-0 items-center justify-center">
                {currentUsername && item.to === "/more" ? (
                  <SenseiAvatar profileStudentId={currentProfileStudentId} size="compact" />
                ) : (
                  <Icon className="size-5 shrink-0" strokeWidth={2} />
                )}
              </span>
              <span className="block h-4 whitespace-nowrap text-[11px] leading-4 tracking-tighter sm:text-xs">
                {item.name}
              </span>
            </>
          );

          return (
            <Link
              key={item.name}
              to={item.to}
              className={className}
              onClick={() => {
                if (item.menuId)
                  trackGoogleAnalyticsEvent("nav_menu_click", { menu_id: item.menuId, surface: "mobile_tab" });
              }}
            >
              {content}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
