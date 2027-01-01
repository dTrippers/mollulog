import type { ActionFunctionArgs } from "react-router";
import { getPreference, type Preference, serializePreference } from "~/auth/preference.server";
import { normalizeDesktopNavigationExpandedGroups } from "~/domain/desktop-navigation-preference";
import { normalizeMobileNavigationIds } from "~/domain/mobile-navigation";
import { normalizeNavigationFavoriteIds } from "~/domain/navigation-favorites";
import { addDismissedSiteBannerUid } from "~/domain/site-banner";
import { normalizeTimeZone } from "~/lib/date-time";
import { isSiteLanguage } from "~/lib/site-language";

export async function action({ request, context }: ActionFunctionArgs) {
  const env = context.cloudflare.env;
  const currentPreference = await getPreference(env, request);

  let submittedPreference: Record<string, unknown>;
  try {
    const parsed = await request.json<unknown>();
    submittedPreference = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return new Response(JSON.stringify({ ok: false }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const submittedFavoriteIds = submittedPreference.favoriteNavigationIds;
  const submittedMobileNavigationIds = submittedPreference.mobileNavigationIds;
  const newPreference: Preference = {
    ...currentPreference,
    darkMode:
      typeof submittedPreference.darkMode === "boolean" ? submittedPreference.darkMode : currentPreference.darkMode,
    haloMode:
      typeof submittedPreference.haloMode === "boolean" ? submittedPreference.haloMode : currentPreference.haloMode,
    favoriteNavigationIds: Array.isArray(submittedFavoriteIds)
      ? normalizeNavigationFavoriteIds(submittedFavoriteIds)
      : currentPreference.favoriteNavigationIds,
    mobileNavigationIds:
      submittedMobileNavigationIds === undefined
        ? currentPreference.mobileNavigationIds
        : normalizeMobileNavigationIds(submittedMobileNavigationIds),
    desktopNavigationCollapsed:
      typeof submittedPreference.desktopNavigationCollapsed === "boolean"
        ? submittedPreference.desktopNavigationCollapsed
        : currentPreference.desktopNavigationCollapsed,
    desktopNavigationExpandedGroups:
      submittedPreference.desktopNavigationExpandedGroups === undefined
        ? currentPreference.desktopNavigationExpandedGroups
        : normalizeDesktopNavigationExpandedGroups(submittedPreference.desktopNavigationExpandedGroups),
    dismissedSiteBannerUids:
      submittedPreference.dismissedSiteBannerUid === undefined
        ? currentPreference.dismissedSiteBannerUids
        : addDismissedSiteBannerUid(
            currentPreference.dismissedSiteBannerUids ?? [],
            submittedPreference.dismissedSiteBannerUid,
          ),
    siteLanguageSettled: submittedPreference.siteLanguageSettled === true || currentPreference.siteLanguageSettled,
    siteLanguage:
      typeof submittedPreference.siteLanguage === "string" && isSiteLanguage(submittedPreference.siteLanguage)
        ? submittedPreference.siteLanguage
        : currentPreference.siteLanguage,
    timeZone:
      submittedPreference.timeZone === undefined
        ? currentPreference.timeZone
        : normalizeTimeZone(
            typeof submittedPreference.timeZone === "string" ? submittedPreference.timeZone : undefined,
          ),
  };

  try {
    return new Response(JSON.stringify({ ok: true }), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Set-Cookie": await serializePreference(env, newPreference),
      },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
}
