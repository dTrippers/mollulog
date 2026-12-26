import { Cog6ToothIcon, LanguageIcon, MoonIcon, SunIcon } from "@heroicons/react/24/outline";
import type { MouseEvent } from "react";
import { useLocation } from "react-router";
import { HaloModeIcon } from "~/components/media/HaloModeIcon";
import { Switch } from "~/components/v2/primitives/Switch";
import { useHaloMode } from "~/contexts/HaloModeContext";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { isEnglishSiteOpen } from "~/lib/english-site";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { submitPreference } from "~/lib/preference-submission.client";
import { localizedPath, SITE_LANGUAGES, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/layout/navigation-settings-popover";
import { v2FocusRing } from "../styles";
import { NavigationPopoverSurface } from "./NavigationPopoverSurface";
import { type NavigationPopoverPlacement, useNavigationPopover } from "./use-navigation-popover";

// Each language carries its own name, so a visitor finds it on a page they cannot read.
const LANGUAGE_NAMES: Record<SiteLanguage, string> = { ko: "한국어", en: "English" };

type NavigationSettingsPopoverProps = {
  placement: NavigationPopoverPlacement;
  darkMode: boolean;
  onDarkModeChange: (darkMode: boolean) => void;
  onLanguageLinkClick: (event: MouseEvent<HTMLAnchorElement>) => void;
  // The language the page is about to change to, marked as chosen before the new page loads.
  switchingTo: SiteLanguage | null;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

const triggerClassNames: Record<NavigationPopoverPlacement, string> = {
  expanded: "inline-flex size-7 shrink-0 items-center justify-center text-v2-fg-secondary hover:text-v2-fg",
  rail: "flex min-h-11 w-[60px] flex-col items-center justify-center gap-0.5 text-v2-fg-secondary hover:text-v2-fg",
  mobile: "inline-flex size-9 shrink-0 items-center justify-center text-v2-fg",
};

// The one place of the small site settings, signed in or out: the sidebar footer, the rail footer, and the right end of
// the mobile header.
export function NavigationSettingsPopover({
  placement,
  darkMode,
  onDarkModeChange,
  onLanguageLinkClick,
  switchingTo,
  isOpen,
  onOpenChange,
}: NavigationSettingsPopoverProps) {
  const t = messages[useSiteLanguage()];
  const { haloMode, setHaloMode } = useHaloMode();
  const { rootRef, triggerRef, popoverRef, position, idPrefix } = useNavigationPopover({
    placement,
    isOpen,
    onOpenChange,
  });
  const popoverId = `navigation-settings-${idPrefix}`;
  const ModeIcon = darkMode ? SunIcon : MoonIcon;

  const toggleDarkMode = (next: boolean) => {
    void submitPreference({ darkMode: next }).catch(() => undefined);
    onDarkModeChange(next);
  };
  const toggleHaloMode = (next: boolean) => {
    void submitPreference({ haloMode: next }).catch(() => undefined);
    setHaloMode(next);
    trackGoogleAnalyticsEvent("halo_mode_toggled", { state: next ? "on" : "off", source: "navigation" });
  };

  return (
    <div ref={rootRef} data-settings-placement={placement} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          "rounded-md hover:bg-v2-hover v2-interaction-transition",
          triggerClassNames[placement],
          isOpen && "bg-v2-nav-active text-v2-fg",
          v2FocusRing,
        )}
        aria-label={t.settings}
        title={placement === "rail" ? undefined : t.settings}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-controls={isOpen ? popoverId : undefined}
        onClick={() => onOpenChange(!isOpen)}
      >
        <Cog6ToothIcon
          className={placement === "expanded" ? "size-4" : "size-5"}
          strokeWidth={placement === "mobile" ? 2 : undefined}
          aria-hidden="true"
        />
        {placement === "rail" ? <span className="text-[11px] leading-4">{t.settings}</span> : null}
      </button>

      {isOpen ? (
        <NavigationPopoverSurface ref={popoverRef} id={popoverId} label={t.settings} position={position}>
          <div className="flex min-h-10 items-center gap-3 rounded-md px-2 py-2">
            <ModeIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <Switch
                id={`navigation-dark-mode-${idPrefix}`}
                checked={darkMode}
                onCheckedChange={toggleDarkMode}
                label={t.darkMode}
                size="sm"
              />
            </div>
          </div>
          <div className="flex min-h-12 items-center gap-3 rounded-md px-2 py-2">
            <HaloModeIcon className="size-4 shrink-0 text-v2-fg-tertiary" />
            <div className="min-w-0 flex-1">
              <Switch
                id={`navigation-halo-mode-${idPrefix}`}
                checked={haloMode}
                onCheckedChange={toggleHaloMode}
                label={t.haloMode}
                description={t.haloDescription}
                size="sm"
              />
            </div>
          </div>
          {isEnglishSiteOpen() ? (
            <div className="flex min-h-10 items-center gap-3 rounded-md px-2 py-2">
              <LanguageIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
              <span className="min-w-0 flex-1 text-sm text-v2-fg" aria-hidden="true">
                {t.language}
              </span>
              <LanguageLinks label={t.language} switchingTo={switchingTo} onLinkClick={onLanguageLinkClick} />
            </div>
          ) : null}
        </NavigationPopoverSurface>
      ) : null}
    </div>
  );
}

// The languages have different router basenames, so these are plain links that load the page again.
function LanguageLinks({
  label,
  switchingTo,
  onLinkClick,
}: {
  label: string;
  switchingTo: SiteLanguage | null;
  onLinkClick: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const currentLanguage = useSiteLanguage();
  const { pathname, search } = useLocation();
  return (
    <nav aria-label={label} className="inline-flex shrink-0 gap-0.5 rounded-md bg-v2-inset p-0.5">
      {SITE_LANGUAGES.map((language) => {
        const isMarked = language === (switchingTo ?? currentLanguage);
        return (
          <a
            key={language}
            href={localizedPath(`${pathname}${search}`, language)}
            lang={language}
            hrefLang={language}
            aria-current={language === currentLanguage ? "page" : undefined}
            className={cn(
              "inline-flex min-h-6 items-center rounded-md px-2 text-xs whitespace-nowrap v2-interaction-transition",
              isMarked
                ? "bg-v2-elevated font-semibold text-v2-fg shadow-sm"
                : "font-medium text-v2-fg-secondary hover:text-v2-fg",
              v2FocusRing,
            )}
            onClick={onLinkClick}
          >
            {LANGUAGE_NAMES[language]}
          </a>
        );
      })}
    </nav>
  );
}
