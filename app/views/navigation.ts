import {
  type NavigationMenuId,
  type ResolvedMenuBadgeOverride,
  resolveMenuBadgeOverrides,
} from "~/domain/navigation-menu-badges";
import {
  type NavigationNowCard,
  type NavigationNowEventCandidate,
  type NavigationNowPart,
  type NavigationNowRaidCandidate,
  selectNavigationNowEvent,
  selectNavigationNowRaid,
} from "~/domain/navigation-now-card";
import { cacheKey, fetchRouteCached } from "~/lib/cache";
import {
  compareInstantAsc,
  isInstantAfter,
  isInstantBefore,
  nowUtcIso,
  toUtcIso,
  type UtcIsoString,
} from "~/lib/date-time";
import { captureServerError, getLogger } from "~/lib/observability.server";
import { isTranslatedLanguage, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";
import { getAllCoupons } from "~/models/coupon";
import { getNavigationMenuBadges } from "~/models/navigation-menu-badges";
import { getPersonalNavigationState } from "~/models/personal-navigation";
import { getLatestPostTime } from "~/models/post";
import { getTranslatedRaidBossNames } from "~/models/raid";
import { getKoreanRaidSchedules } from "~/models/raid-season.server";
import type { TimelineContent } from "~/models/timeline-content";
import { getEventNamer } from "~/models/timeline-content-names";
import { getTimelineContentsByContentTypes } from "~/models/timeline-dates.server";
import { getNavigationNowEventCandidates, getNavigationNowRaidCandidates } from "./navigation-now";

export type NavigationBarContents = {
  upcomingEvent: {
    uid: string;
    since: UtcIsoString;
    until: UtcIsoString;
  } | null;
  hasRecentNews: boolean;
  hasOngoingRaid: boolean;
  hasActiveCoupons: boolean;
  hasUnconsumedCoupons: boolean;
  hasUnreadFeedbackReplies: boolean;
  unreadNotificationCount: number;
  canUseChat: boolean;
  canUseTimelineExtractor: boolean;
  menuBadgeOverrides: Partial<Record<NavigationMenuId, ResolvedMenuBadgeOverride>>;
  nowCard: NavigationNowCard;
};

export type NavigationBarContentsRaw = {
  eventCandidates: {
    uid: string;
    startAt: UtcIsoString;
    endAt: UtcIsoString | null;
    runType: TimelineContent["runType"];
    contentType: TimelineContent["contentType"];
    shopContentUid: string | null;
  }[];
  latestNewsTime: UtcIsoString | null;
  raidActivePeriods: { startAt: UtcIsoString | null; endAt: UtcIsoString | null }[];
  couponActivePeriods: { endAt: UtcIsoString | null }[];
};

const MENU_BADGE_CACHE_FRESH_TTL = 30;
const MENU_BADGE_CACHE_MAX_STALE_TTL = 5 * 60;
const MENU_BADGE_CACHE_EXPIRATION_TTL = 10 * 60;

async function getCachedNavigationMenuBadgeOverrides(
  env: Env,
  now: Date,
  ctx?: ExecutionContext,
): Promise<Partial<Record<NavigationMenuId, ResolvedMenuBadgeOverride>>> {
  let storedBadges: Awaited<ReturnType<typeof getNavigationMenuBadges>>;
  try {
    storedBadges = await fetchRouteCached(
      env,
      ctx,
      cacheKey("route", "navigation-menu-badges", 1, "all"),
      () => getNavigationMenuBadges(env, { ctx }),
      false,
      {
        freshTtl: MENU_BADGE_CACHE_FRESH_TTL,
        maxStaleTtl: MENU_BADGE_CACHE_MAX_STALE_TTL,
        expirationTtl: MENU_BADGE_CACHE_EXPIRATION_TTL,
      },
    );
  } catch (error) {
    getLogger(env, ctx, { view: "navigation_menu_badges" }).error("Failed to load navigation menu badges", error, {
      operation: "list",
    });
    captureServerError(error, { view: "navigation_menu_badges", operation: "list" });
    return {};
  }

  const { overrides, warnings } = resolveMenuBadgeOverrides(storedBadges, now);
  const logger = warnings.length > 0 ? getLogger(env, ctx, { view: "navigation_menu_badges" }) : null;
  for (const warning of warnings) {
    logger?.warn("Ignored invalid navigation menu badge data", {
      operation: "resolve",
      menuId: warning.menuId,
      reason: warning.reason,
    });
  }
  return overrides;
}

// One source of the "what is on now" card. A failure stays in its own part of the card: the rest of the navigation and the page
// load as usual, and the card shows the failure instead of looking like nothing is on.
async function loadNowCardPart<Source, Selected>(
  env: Env,
  ctx: ExecutionContext | undefined,
  name: "event" | "raid",
  load: () => Promise<Source>,
  select: (source: Source) => Selected | null,
): Promise<NavigationNowPart<Selected>> {
  try {
    return { status: "success", data: select(await load()) };
  } catch (error) {
    getLogger(env, ctx, { view: "navigation_now_card" }).error("Failed to load navigation now card", error, {
      part: name,
    });
    captureServerError(error, { view: "navigation_now_card", part: name });
    return { status: "error" };
  }
}

// Warms both sources of the card with the navigation's own cache refresh.
export async function refreshNavigationNowCardSources(env: Env, ctx?: ExecutionContext): Promise<void> {
  await Promise.all([getNavigationNowEventCandidates(env, true, ctx), getNavigationNowRaidCandidates(env, true, ctx)]);
}

// An English page's card names the raid boss in English. A failed name read fails the raid part of the card, as a failed
// candidate read does.
async function getTranslatedNowRaidCandidates(
  env: Env, language: TranslatedLanguage,
  candidates: Promise<NavigationNowRaidCandidate[]>,
): Promise<NavigationNowRaidCandidate[]> {
  // Read beside the candidates, so a cold cache does not wait for one after the other.
  const [raids, names] = await Promise.all([candidates, getTranslatedRaidBossNames(env, language)]);
  const nameByUid = new Map(names.map(({ uid, name }) => [uid, name]));
  return raids.map((raid) => ({ ...raid, translatedBossName: nameByUid.get(raid.bossUid) ?? undefined }));
}

// An English page's card names the event in English. A failed name read fails the event part of the card, as a failed
// candidate read does.
async function getTranslatedNowEventCandidates(
  env: Env, language: TranslatedLanguage,
  candidates: Promise<NavigationNowEventCandidate[]>,
): Promise<NavigationNowEventCandidate[]> {
  // Read beside the candidates, so a cold cache does not wait for one after the other.
  const [events, nameContent] = await Promise.all([candidates, getEventNamer(env, language)]);
  return events.map((event) => ({ ...event, translatedName: nameContent(event)[0] }));
}

export async function getNavigationBarContentsRaw(
  env: Env,
  forceRefresh = false,
  ctx?: ExecutionContext,
): Promise<NavigationBarContentsRaw> {
  return fetchRouteCached(
    env,
    ctx,
    cacheKey("route", "navigation-bar", 6, "raw"),
    async () => {
      const now = nowUtcIso();
      const [contents, latestNewsTime, raidSchedules, coupons] = await Promise.all([
        // Main stories can own an event shop, so include those as calculator candidates too.
        getTimelineContentsByContentTypes(env, ["event", "main_story"], { endAtOrAfter: now }, { forceRefresh, ctx }),
        getLatestPostTime(env, "news", { ctx }),
        getKoreanRaidSchedules(env, { forceRefresh, ctx }),
        getAllCoupons(env, { ctx }),
      ]);

      return {
        eventCandidates: contents
          .filter(
            (content) =>
              (content.contentType === "event" && content.runType !== "permanent") ||
              (content.contentType === "main_story" && content.shopContentUid !== null),
          )
          .map((content) => ({
            uid: content.uid,
            startAt: content.startAt,
            endAt: content.endAt,
            runType: content.runType,
            contentType: content.contentType,
            shopContentUid: content.shopContentUid,
          })),
        latestNewsTime: latestNewsTime ? toUtcIso(latestNewsTime) : null,
        raidActivePeriods: raidSchedules
          .filter((schedule) => schedule.raidType === "total_assault" || schedule.raidType === "elimination")
          .map((schedule) => ({
            startAt: schedule.startAt,
            endAt: schedule.endAt,
          })),
        couponActivePeriods: coupons.map((coupon) => ({
          endAt: coupon.expiresAt ? toUtcIso(coupon.expiresAt) : null,
        })),
      };
    },
    forceRefresh,
  );
}

export async function getNavigationBarContents(
  env: Env,
  forceRefresh = false,
  userId?: number,
  ctx?: ExecutionContext,
  publicReadEnv: Env = env,
  language: SiteLanguage = "ko",
): Promise<NavigationBarContents> {
  const now = nowUtcIso();
  const nowDate = new Date(now);
  const [raw, personalNavigation, menuBadgeOverrides, nowEvent, nowRaid] = await Promise.all([
    getNavigationBarContentsRaw(publicReadEnv, forceRefresh, ctx),
    userId
      ? getPersonalNavigationState(env, userId, { ctx })
      : Promise.resolve({
          hasUnconsumedCoupons: false,
          hasUnreadFeedbackReplies: false,
          unreadNotificationCount: 0,
          canUseChat: false,
          canUseTimelineExtractor: false,
        }),
    getCachedNavigationMenuBadgeOverrides(publicReadEnv, nowDate, ctx),
    loadNowCardPart(
      publicReadEnv,
      ctx,
      "event",
      () => {
        const candidates = getNavigationNowEventCandidates(publicReadEnv, forceRefresh, ctx);
        return isTranslatedLanguage(language) ? getTranslatedNowEventCandidates(publicReadEnv, language, candidates) : candidates;
      },
      (candidates) => selectNavigationNowEvent(candidates, now),
    ),
    loadNowCardPart(
      publicReadEnv,
      ctx,
      "raid",
      () => {
        const candidates = getNavigationNowRaidCandidates(publicReadEnv, forceRefresh, ctx);
        return isTranslatedLanguage(language) ? getTranslatedNowRaidCandidates(publicReadEnv, language, candidates) : candidates;
      },
      (candidates) => selectNavigationNowRaid(candidates, now),
    ),
  ]);
  const shopCandidates = raw.eventCandidates.filter(
    (content) =>
      content.endAt &&
      isInstantAfter(content.endAt, now) &&
      (content.contentType === "event" || content.shopContentUid !== null),
  );
  const ongoingEvent = shopCandidates
    .filter((content) => content.contentType === "event" && !isInstantAfter(content.startAt, now))
    .sort((a, b) => compareInstantAsc(a.startAt, b.startAt))[0];
  const ongoingMainStory = shopCandidates
    .filter((content) => content.contentType === "main_story" && !isInstantAfter(content.startAt, now))
    .sort((a, b) => compareInstantAsc(a.startAt, b.startAt))[0];
  const upcomingEventContent =
    ongoingEvent ?? ongoingMainStory ?? shopCandidates.sort((a, b) => compareInstantAsc(a.startAt, b.startAt))[0];
  const upcomingEvent = upcomingEventContent
    ? {
        uid: upcomingEventContent.uid,
        since: upcomingEventContent.startAt,
        until: upcomingEventContent.endAt ?? upcomingEventContent.startAt,
      }
    : null;

  const threeDaysAgo = new Date(now);
  threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

  return {
    upcomingEvent,
    hasRecentNews: raw.latestNewsTime !== null && !isInstantBefore(raw.latestNewsTime, threeDaysAgo),
    hasOngoingRaid: raw.raidActivePeriods.some(
      (period) =>
        period.startAt !== null &&
        period.endAt !== null &&
        !isInstantAfter(period.startAt, now) &&
        isInstantAfter(period.endAt, now),
    ),
    hasActiveCoupons: raw.couponActivePeriods.some(
      (period) => period.endAt === null || isInstantAfter(period.endAt, now),
    ),
    hasUnconsumedCoupons: personalNavigation.hasUnconsumedCoupons,
    hasUnreadFeedbackReplies: personalNavigation.hasUnreadFeedbackReplies,
    unreadNotificationCount: personalNavigation.unreadNotificationCount,
    canUseChat: personalNavigation.canUseChat,
    canUseTimelineExtractor: personalNavigation.canUseTimelineExtractor,
    menuBadgeOverrides,
    nowCard: { now, event: nowEvent, raid: nowRaid },
  };
}
