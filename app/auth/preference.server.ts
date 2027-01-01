import { type Cookie, createCookie } from "react-router";
import {
  type DesktopNavigationExpandedGroups,
  normalizeDesktopNavigationExpandedGroups,
} from "~/domain/desktop-navigation-preference";
import {
  DEFAULT_MOBILE_NAVIGATION_IDS,
  type MobileNavigationPair,
  normalizeMobileNavigationIds,
} from "~/domain/mobile-navigation";
import { normalizeNavigationFavoriteIds } from "~/domain/navigation-favorites";
import { normalizeDismissedSiteBannerUids } from "~/domain/site-banner";
import { isSiteLanguage, type SiteLanguage } from "~/lib/site-language";

let _preferenceCookie: Cookie;

export type Preference = {
  darkMode?: boolean;
  haloMode?: boolean;
  timeZone?: string;
  favoriteNavigationIds?: string[];
  mobileNavigationIds?: MobileNavigationPair;
  desktopNavigationCollapsed?: boolean;
  desktopNavigationExpandedGroups?: DesktopNavigationExpandedGroups;
  dismissedSiteBannerUids?: string[];
  // The visitor chose a site language or closed the English hint, so the hint is not shown again.
  siteLanguageSettled?: boolean;
  // The language the visitor chose. Only a page that every visitor opens at one address reads it.
  siteLanguage?: SiteLanguage;
};

// A submission names one newly dismissed banner; the server appends it to the stored history, so a stale list in
// another tab can never drop an earlier dismissal.
export type PreferenceSubmission = Omit<Preference, "dismissedSiteBannerUids"> & {
  dismissedSiteBannerUid?: string;
};

const defaultPreference = {
  darkMode: true,
  haloMode: false,
  timeZone: undefined,
  favoriteNavigationIds: [],
  mobileNavigationIds: DEFAULT_MOBILE_NAVIGATION_IDS,
};

export async function getPreference(env: Env, request: Request): Promise<Preference> {
  const cookie = getPreferenceCookie(env);
  const parsed = await cookie.parse(request.headers.get("Cookie"));
  return normalizePreference(parsed);
}

export function serializePreference(env: Env, newPreference: Preference): Promise<string> {
  const cookie = getPreferenceCookie(env);
  return cookie.serialize(normalizePreference(newPreference));
}

function normalizePreference(value: unknown): Preference {
  const parsed = value && typeof value === "object" ? (value as Record<string, unknown>) : {};

  return {
    darkMode: typeof parsed.darkMode === "boolean" ? parsed.darkMode : defaultPreference.darkMode,
    haloMode: typeof parsed.haloMode === "boolean" ? parsed.haloMode : defaultPreference.haloMode,
    timeZone: typeof parsed.timeZone === "string" ? parsed.timeZone : defaultPreference.timeZone,
    favoriteNavigationIds: normalizeNavigationFavoriteIds(parsed.favoriteNavigationIds),
    mobileNavigationIds: normalizeMobileNavigationIds(parsed.mobileNavigationIds),
    desktopNavigationCollapsed:
      typeof parsed.desktopNavigationCollapsed === "boolean" ? parsed.desktopNavigationCollapsed : undefined,
    desktopNavigationExpandedGroups: normalizeDesktopNavigationExpandedGroups(parsed.desktopNavigationExpandedGroups),
    dismissedSiteBannerUids: normalizeDismissedSiteBannerUids(parsed.dismissedSiteBannerUids),
    siteLanguageSettled: parsed.siteLanguageSettled === true ? true : undefined,
    siteLanguage:
      typeof parsed.siteLanguage === "string" && isSiteLanguage(parsed.siteLanguage) ? parsed.siteLanguage : undefined,
  };
}

function getPreferenceCookie(env: Env) {
  if (_preferenceCookie) {
    return _preferenceCookie;
  }

  _preferenceCookie = createCookie("preference", {
    path: "/",
    httpOnly: true,
    secure: true,
    secrets: [env.SESSION_SECRET],
    sameSite: "lax",
    maxAge: 400 * 24 * 60 * 60,
  });
  return _preferenceCookie;
}
