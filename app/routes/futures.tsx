import { Bars3BottomLeftIcon, CalendarDaysIcon, TableCellsIcon } from "@heroicons/react/24/outline";
import { FunnelIcon } from "@heroicons/react/24/solid";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type ClientLoaderFunctionArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
  useFetcher,
  useLoaderData,
  useLocation,
  useNavigate,
  useRevalidator,
  useRouteError,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { AronaMark } from "~/components/v2/features/ai/AronaMark";
import type { CommentVisibility } from "~/components/v2/features/comments/CommentComposer";
import { OpinionSheet } from "~/components/v2/features/comments/OpinionSheet";
import { ContentName } from "~/components/v2/features/futures/ContentName";
import {
  FeaturedContentAsideBlock,
  FeaturedContentFloatingBanner,
} from "~/components/v2/features/futures/FeaturedContentBanner";
import { FutureFilterPanel } from "~/components/v2/features/futures/FutureFilterPanel";
import { FutureList } from "~/components/v2/features/futures/FutureList";
import { FutureSchedule } from "~/components/v2/features/futures/FutureSchedule";
import {
  FilterEmptyState,
  FutureSkeleton,
  LoadFailureState,
  ViewerFailureNotice,
} from "~/components/v2/features/futures/FutureStates";
import { FutureTimeline } from "~/components/v2/features/futures/FutureTimeline";
import { eventFilterOptions, raidFilterOptions } from "~/components/v2/features/futures/filter-options";
import { futuresMessages } from "~/components/v2/features/futures/futures-messages";
import { RecruitRecommendationBanner } from "~/components/v2/features/futures/RecruitRecommendationBanner";
import type { FutureBannerId, FutureOpinionState, FutureViewContent } from "~/components/v2/features/futures/types";
import type { FutureStudentEntry } from "~/components/v2/features/students/types";
import {
  MobileActionBar,
  PageAside,
  PageHeader,
  PageMain,
  PageToolbar,
  PanelAction,
  PanelSheet,
  ScreenTabs,
  V2Page,
  type V2PanelRequest,
} from "~/components/v2/layout";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { type ContentNameSegments, contentNameText } from "~/domain/english-content-name";
import { type EventImage, timelineContentEventImage } from "~/domain/event-image";
import { type ContentFilterState, defaultContentFilterState } from "~/domain/futures/content-filter-state";
import { groupFutureContents } from "~/domain/futures/content-timeline-grouping";
import { selectFeaturedContent } from "~/domain/futures/featured-content";
import {
  formatThousands,
  getFilterSummary,
  getFutureContentLink,
  getFutureFavoriteKeyForStudentAnalysis,
  getFuturePendingStudentFavoriteKey,
  isContentFilterActive,
  isFutureContentLinkable,
  matchesContentFilter,
} from "~/domain/futures/futures-view-model";
import { isRecruitGoal, RECRUIT_GOAL_STORAGE_KEY } from "~/domain/recruit-recommendation";
import { isRecruitPickupMarked, recruitPickupKey } from "~/domain/recruit-recommendation-timeline";
import {
  applyRecruitmentResultStudentCompletion,
  canCompleteRecruitmentStudent,
  isRecordedRecruitmentResult,
} from "~/domain/recruitment-result";
import { compareInstantAsc, isInstantAfter, nowUtcIso } from "~/lib/date-time";
import { futuresRevealedSpoilerKey, parseRevealedSpoilerContentUids } from "~/lib/future-spoilers";
import type { GameTextLanguage } from "~/lib/game-text";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import { captureClientError } from "~/lib/observability.client";
import { captureServerError, getLogger } from "~/lib/observability.server";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import type { ContentCommentSummary, NestedComment } from "~/models/content";
import type { EventType, RaidType } from "~/models/content.d";
import { getContentsCommentSummaries } from "~/models/content.server";
import { COMMENT_ENABLED_WITHOUT_RECRUITMENT_CONTENT_TYPES } from "~/models/content-rules";
import { englishStudentName } from "~/models/english-recruitment-name";
import { getFavoritedCounts, getUserFavoritedStudents } from "~/models/favorite-students";
import type { RecruitmentCompletionMeta } from "~/models/recruitment-result";
import { getRecruitmentResultsByRecruitmentGroupUids } from "~/models/recruitment-result.server";
import { getHideRecruitmentOpinions } from "~/models/sensei";
import { getEnglishStudentNamesByUid } from "~/models/student-directory";
import { getEnglishContentNamer } from "~/models/english-content-namer";
import { type FutureContent, getFutureContents } from "~/views/futures";
import type { ActionData as ContentsActionData } from "./api.contents";
import type { ActionData as CommentActionData, CommentResponse } from "./api.contents.$uid.comments";
import type { RecruitMarksLoaderData } from "./api.recruit-recommendations";
import type { ActionData as RecruitmentResultActionData } from "./api.recruitment-results";
import {
  applyFavoriteCountChange,
  equalFavorites,
  type FavoriteCountsSync,
  type FavoritedCountEntry,
  syncFavoriteCounts,
} from "./futures._components/favorited-counts";
import { createFutureDetailNavigationState, getFutureDetailContentUid } from "./futures._components/futures-navigation";
import { useFuturesViewState } from "./futures._components/futures-view-state";
import { useRecruitmentOpinionSetting } from "./futures._components/recruitment-opinion-setting";
import {
  getRecruitmentOpinionTutorialDismissalAction,
  isRecruitmentOpinionTutorialDismissedForCurrentVisit,
  isRecruitmentOpinionTutorialEligible,
  notifyRecruitmentOpinionTutorialDismissed,
  recruitmentOpinionTutorialStorageKey,
  subscribeToRecruitmentOpinionTutorialDismissal,
} from "./futures._components/recruitment-opinion-tutorial";
import { useFuturesNavigation } from "./futures._components/use-futures-navigation";
import {
  resolveViewerStatus,
  settleViewerPair,
  settleViewerState,
  useSettledValue,
  type ViewerLoaded,
  type ViewerStatus,
} from "./futures._components/viewer-state";

const messages = defineMessages({
  ko: {
    metaTitle: "블루 아카이브 이벤트, 픽업 미래시",
    metaDescription: "블루 아카이브 한국 서버의 이벤트 및 총력전, 픽업 미래시 정보 모음",
    title: "미래시",
    headerDescription: "일본 서버를 기준으로 추정한 일정이라 추후 변경될 수 있어요",
    filterTitle: "컨텐츠 필터",
    filter: "필터",
    reset: "초기화",
    timeline: "타임라인",
    list: "목록",
    schedule: "일정표",
    totalCount: (total: string, _value: number) => `전체 ${total}건`,
    shownCount: (total: string, shown: string) => `${total}건 중 ${shown}건 표시`,
  },
  en: {
    metaTitle: "Content Forecast",
    metaDescription: "Forecast of Blue Archive events, Total Assaults and Pick-Ups on the Korean server.",
    title: "Content Forecast",
    headerDescription: "Korean server dates estimated from the Japanese server, so they may change",
    filterTitle: "Content Filters",
    filter: "Filters",
    reset: "Reset",
    timeline: "Timeline",
    list: "List",
    schedule: "Schedule",
    totalCount: (total: string, value: number) => `${total} ${value === 1 ? "item" : "items"}`,
    shownCount: (total: string, shown: string) => `Showing ${shown} of ${total}`,
  },
});

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const { metaTitle: title, metaDescription: description } = messages[language];
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

/** The names the English page writes over the Korean schedule: its content titles and recruited students. */
async function readEnglishNames(env: Env) {
  const [nameContent, students] = await Promise.all([getEnglishContentNamer(env), getEnglishStudentNamesByUid(env)]);
  return { nameContent, students };
}

function toEnglishContent(
  content: FutureContent,
  { nameContent, students }: Awaited<ReturnType<typeof readEnglishNames>>,
): Pick<FutureContentsLoaderContent, "name" | "nameSegments" | "recruitments" | "raidInfo"> {
  const nameSegments = nameContent({ ...content, raidBossUid: content.raidInfo?.boss });
  const name = contentNameText(nameSegments);
  return {
    name,
    nameSegments,
    recruitments: content.recruitments.map((recruitment) => ({
      ...recruitment,
      ...englishStudentName(recruitment.student?.uid, recruitment.studentName, students),
    })),
    raidInfo: content.raidInfo ? { ...content.raidInfo, name } : undefined,
  };
}

const featureBannerDismissalStorageKey = "futures::dismissed-feature-banners";
const featuredContentDismissalStorageKey = "futures::dismissed-featured-content";
const featureBannerIds: FutureBannerId[] = ["student-analysis", "pending-student-favorite"];
const FILTER_PANEL_ID = "content-filter";
const EMPTY_COMMENT_SUMMARY: ContentCommentSummary = { count: 0, hasRecentComment: false, pinnedPreviewBody: null };
const UNAVAILABLE_VIEWER: ViewerPair = { favorites: { status: "unavailable" }, results: { status: "unavailable" } };
const UNAVAILABLE_COMMENT_SUMMARIES: CommentSummariesState = { status: "unavailable" };

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env } = context.cloudflare;
  const ctx: ExecutionContext = context.cloudflare.ctx;
  const logger = getLogger(env, ctx, { route: "futures.loader" });

  const { language } = parseSiteAddress(new URL(request.url).pathname);

  return ctx.tracing.enterSpan("futures.loader", async (span) => {
    // A contents failure is an explicit state. The page keeps its header and shows a failure message, never an empty list.
    const rawContentsPromise = ctx.tracing
      .enterSpan("future_contents", () =>
        // The English page is not shown with Korean names, so a failed read of its names fails the contents.
        Promise.all([getFutureContents(env, false, ctx), language === "en" ? readEnglishNames(env) : null]),
      )
      .then(
        ([rawContents, englishNames]) => ({ status: "available" as const, rawContents, englishNames }),
        (error: unknown) => {
          const errorContext = { route: "futures.loader", operation: "future_contents" };
          logger.error("Failed to load futures contents", error, errorContext);
          captureServerError(error, errorContext);
          return { status: "unavailable" as const, rawContents: [] as FutureContent[], englishNames: null };
        },
      );
    // The page's own reads (auth, favorite counts) fail as the contents do: an explicit failed page state, with the header
    // kept. The raw error is reported, never sent to the page.
    const reportLoadFailure = (error: unknown, operation: string) => {
      const errorContext = { route: "futures.loader", operation };
      logger.error("Failed to load futures page data", error, errorContext);
      captureServerError(error, errorContext);
    };
    const currentUserPromise = ctx.tracing
      .enterSpan("auth", () => getActiveSensei(env, request, ctx))
      .then(
        (user) => ({ status: "available" as const, user }),
        (error: unknown) => {
          reportLoadFailure(error, "auth");
          return { status: "unavailable" as const, user: null };
        },
      );
    const [{ status: contentsReadStatus, rawContents, englishNames }, currentUserResult] = await Promise.all([
      rawContentsPromise,
      currentUserPromise,
    ]);
    const currentUser = currentUserResult.user;
    const hideRecruitmentOpinionsResult = await ctx.tracing
      .enterSpan("recruitment_opinion_setting", () => getHideRecruitmentOpinions(env, currentUser, { ctx }))
      .then(
        (value) => ({ status: "available" as const, value }),
        (error: unknown) => {
          reportLoadFailure(error, "recruitment_opinion_setting");
          return { status: "unavailable" as const, value: true };
        },
      );
    const hideRecruitmentOpinions = hideRecruitmentOpinionsResult.value;
    // The event image depends on whether a first run has started, so it is decided here, once, from the server's clock:
    // the server render and the hydration then read the same files.
    const now = nowUtcIso();
    const contents: FutureContentsLoaderContent[] = rawContents.map((content: FutureContent) => ({
      uid: content.uid,
      name: content.name,
      startAt: content.startAt,
      endAt: content.endAt,
      featuredUntil: content.featuredUntil,
      endless: content.endless,
      contentType: content.contentType,
      runType: content.runType,
      contentUid: content.contentUid,
      shopContentUid: content.shopContentUid,
      recruitmentGroupUid: content.recruitmentGroupUid,
      recruitmentPeriod: content.recruitmentPeriod,
      confirmed: content.confirmed,
      isSpoiler: content.isSpoiler,
      tags: content.tags,
      minigameType: content.minigameType,
      recruitments: content.recruitments,
      raidInfo: content.raidInfo,
      raidSeasonUid: content.raidSeasonUid ?? null,
      eventImage: content.contentType !== "raid" ? timelineContentEventImage(content, now, language) : null,
      ...(englishNames ? toEnglishContent(content, englishNames) : {}),
    }));

    const allStudentUids = contents
      .flatMap((content: FutureContentsLoaderContent) =>
        content.recruitments.map((recruitment: FutureRecruitment) => recruitment.favoriteKey),
      )
      .filter((uid): uid is string => typeof uid === "string" && uid.length > 0);

    const currentUserId = currentUser?.id;
    const signedIn = currentUser !== null;
    // The BAQL groups the shown recruitments belong to: a content's own, and the groups its forecast periods confirm.
    const recruitmentGroupUids = [
      ...new Set(
        contents.flatMap((content) =>
          content.recruitments.flatMap((recruitment) =>
            recruitment.recruitmentGroupUid ? [recruitment.recruitmentGroupUid] : [],
          ),
        ),
      ),
    ];
    const commentSummariesPromise: Promise<CommentSummariesState> = ctx.tracing
      .enterSpan("comment_summaries", () =>
        getContentsCommentSummaries(
          env,
          contents.map((content: FutureContentsLoaderContent) => content.uid),
          currentUserId,
          undefined,
          {
            hideRecruitmentOpinions,
            ctx,
          },
        ),
      )
      .then<CommentSummariesState>((summaries) => ({ status: "available", summaries }))
      .catch((error): CommentSummariesState => {
        const errorContext = {
          route: "futures.loader",
          operation: "comment_summaries",
          signedIn,
          contentCount: contents.length,
        };
        logger.error("Failed to load futures comment summaries", error, errorContext);
        captureServerError(error, errorContext);
        return { status: "unavailable" };
      });

    // Favorites, results and comment summaries are deferred: the page renders from the awaited values above, and each
    // deferred value streams in later. A failed viewer read settles to an explicit unavailable state.
    const reportViewerFailure = (error: unknown, operation: string) => {
      const errorContext = { route: "futures.loader", operation, signedIn };
      logger.error("Failed to load futures viewer state", error, errorContext);
      captureServerError(error, errorContext);
    };
    const favoritedStudentsPromise = settleViewerState<FavoriteStudentLoaderData[] | null>(
      currentUserId
        ? ctx.tracing.enterSpan("favorited_students", () =>
            getUserFavoritedStudents(env, currentUserId, undefined, { ctx }),
          )
        : Promise.resolve(null),
      "favorited_students",
      reportViewerFailure,
    );
    const recruitmentResultsPromise = settleViewerState<RecruitmentResultState[]>(
      currentUserId
        ? ctx.tracing.enterSpan("recruitment_results", () =>
            getRecruitmentResultsByRecruitmentGroupUids(env, currentUserId, recruitmentGroupUids),
          )
        : Promise.resolve([]),
      "recruitment_results",
      reportViewerFailure,
    );
    const favoritedCountsResult = await ctx.tracing
      .enterSpan("favorited_counts", () => getFavoritedCounts(env, allStudentUids, { ctx }))
      .then(
        (counts) => ({ status: "available" as const, counts }),
        (error: unknown) => {
          reportLoadFailure(error, "favorited_counts");
          return { status: "unavailable" as const, counts: [] as FavoritedCountLoaderData[] };
        },
      );
    const contentsStatus: FutureContentsLoaderData["contentsStatus"] =
      contentsReadStatus === "available" &&
      currentUserResult.status === "available" &&
      hideRecruitmentOpinionsResult.status === "available" &&
      favoritedCountsResult.status === "available"
        ? "available"
        : "unavailable";

    const payload: FutureContentsLoaderData = {
      contentsStatus,
      signedIn,
      hideRecruitmentOpinions,
      contents,
      favoritedCounts: favoritedCountsResult.counts,
      viewer: settleViewerPair(favoritedStudentsPromise, recruitmentResultsPromise),
      commentSummaries: commentSummariesPromise,
    };

    span.setAttribute("signedIn", signedIn);
    span.setAttribute("contentsAvailable", contentsStatus === "available");

    return payload;
  });
};

// The server result, handed over un-awaited. React Router commits client navigation at once with this shape, so the page
// shows its full skeleton until the result settles. clientLoader.hydrate stays unset, so the initial SSR load keeps the
// data shape. Revalidation also gets this shape and suspends inside React Router's transition, so the current screen
// stays until the new data arrives.
type PendingFutureContents = { pending: Promise<FutureContentsLoaderData> };
type FutureContentsRouteData = FutureContentsLoaderData | PendingFutureContents;

function isPendingFutureContents(data: FutureContentsRouteData): data is PendingFutureContents {
  return "pending" in data;
}

// The failure state for data that could not be read. The header stays, and the page shows LoadFailureState.
function unavailableFutureContents(): FutureContentsLoaderData {
  return {
    contentsStatus: "unavailable",
    signedIn: false,
    hideRecruitmentOpinions: false,
    contents: [],
    favoritedCounts: [],
    viewer: Promise.resolve(UNAVAILABLE_VIEWER),
    commentSummaries: Promise.resolve(UNAVAILABLE_COMMENT_SUMMARIES),
  };
}

// A rejected server result becomes the page's failure state, not a throw to the root boundary.
export const clientLoader = ({ serverLoader }: ClientLoaderFunctionArgs): PendingFutureContents => ({
  pending: (serverLoader() as Promise<FutureContentsLoaderData>).catch((error: unknown) => {
    captureClientError(error, { source: "futures.client_loader" });
    return unavailableFutureContents();
  }),
});

function toFavoritedCountEntries(counts: FavoritedCountLoaderData[]): FavoritedCountEntry[] {
  return counts.map((favorite) => ({
    contentUid: favorite.contentId,
    studentUid: favorite.studentId,
    count: favorite.count,
  }));
}

type FavoritedStudentState = { contentUid: string; studentUid: string };
type FutureContentForView = Pick<
  FutureContent,
  | "uid"
  | "name"
  | "startAt"
  | "endAt"
  | "featuredUntil"
  | "endless"
  | "contentType"
  | "runType"
  | "confirmed"
  | "isSpoiler"
  | "tags"
  | "minigameType"
  | "recruitments"
  | "recruitmentPeriod"
  | "raidInfo"
>;
type FutureContentsLoaderContent = Omit<FutureContentForView, "recruitments"> &
  Pick<FutureContent, "contentUid" | "shopContentUid" | "recruitmentGroupUid" | "raidSeasonUid"> & {
    eventImage: EventImage | null;
    /** Set on the English site, where `name` and the student names are English or Japanese. */
    nameSegments?: ContentNameSegments;
    recruitments: (FutureContent["recruitments"][number] & { studentNameLanguage?: GameTextLanguage })[];
  };
type RecruitmentResultState = {
  uid: string;
  recruitmentGroupUid: string;
  contentUid: string | null;
  completedAt: string | null;
  recruitedStudents: { studentUid: string; tier: number; pickup: boolean }[];
  exchangedStudents: { studentUid: string; tier: number; pickup: boolean }[];
};
type FavoriteStudentLoaderData = { contentId: string; studentId: string };
type FavoritedCountLoaderData = FavoriteStudentLoaderData & { count: number };
type CommentSummariesState =
  | { status: "available"; summaries: Record<string, ContentCommentSummary> }
  | { status: "unavailable" };
// The viewer's own reads of one load, as one pair. Each read keeps its own failed state.
type ViewerPair = {
  favorites: ViewerLoaded<FavoriteStudentLoaderData[] | null>;
  results: ViewerLoaded<RecruitmentResultState[]>;
};
type FutureContentsLoaderData = {
  contentsStatus: "available" | "unavailable";
  signedIn: boolean;
  hideRecruitmentOpinions: boolean;
  contents: FutureContentsLoaderContent[];
  favoritedCounts: FavoritedCountLoaderData[];
  // Deferred: each value resolves after the page renders. The viewer pair settles together, from one load.
  viewer: Promise<ViewerPair>;
  commentSummaries: Promise<CommentSummariesState>;
};
type AllCommentsState = Record<string, NestedComment[]>;
type FutureRecruitment = FutureContent["recruitments"][number];
type CompletedRecruitmentStudentState = { recruitmentGroupUid: string; studentUid: string };
type RecruitmentResultEditLinkState = { recruitmentGroupUid: string; link: string };
type RecruitmentResultFetcherData = { success?: boolean; result?: RecruitmentResultState | null };

function getEarliestUpcomingPickupAt(content: FutureContentsLoaderContent, now: string): string | null {
  const upcomingPickup = content.recruitments
    .filter(
      (recruitment) => recruitment.pickup && recruitment.student !== null && isInstantAfter(recruitment.since, now),
    )
    .sort((a, b) => compareInstantAsc(a.since, b.since))[0];

  return upcomingPickup?.since ?? null;
}

// Only one content shows the student-analysis banner: the one with the earliest upcoming pickup.
function getStudentAnalysisFeatureBannerContentUid(
  contents: FutureContentsLoaderContent[],
  now: string,
): string | null {
  const target = contents
    .map((content) => ({
      content,
      upcomingPickupAt: getEarliestUpcomingPickupAt(content, now),
    }))
    .filter((item): item is { content: FutureContentsLoaderContent; upcomingPickupAt: string } =>
      Boolean(item.upcomingPickupAt),
    )
    .sort((a, b) => compareInstantAsc(a.upcomingPickupAt, b.upcomingPickupAt))[0];

  return target?.content.uid ?? null;
}

function readDismissedFeatureBanners(): FutureBannerId[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(featureBannerDismissalStorageKey) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((item): item is FutureBannerId => featureBannerIds.includes(item as FutureBannerId))
      : [];
  } catch {
    return [];
  }
}

function readDismissedFeaturedContentUid(): string | null {
  try {
    return localStorage.getItem(featuredContentDismissalStorageKey);
  } catch {
    return null;
  }
}

function findFeaturedContentTarget(
  container: HTMLElement,
  uid: string,
  view: "timeline" | "compact" | "table",
): HTMLElement | null {
  const isVisible = (element: HTMLElement) =>
    element.getClientRects().length > 0 && element.getBoundingClientRect().height > 0;
  const heldTarget = Array.from(container.querySelectorAll<HTMLElement>("[data-futures-content-uid]")).find(
    (element) => element.dataset.futuresContentUid === uid && isVisible(element),
  );
  if (heldTarget || view !== "table") {
    return heldTarget ?? null;
  }
  return (
    Array.from(container.querySelectorAll<HTMLElement>("[data-futures-schedule-group-uid]")).find(
      (element) => element.dataset.futuresScheduleGroupUid === uid && isVisible(element),
    ) ?? null
  );
}

function getFeaturedContentScrollMargin(container: HTMLElement, target: HTMLElement): number {
  const currentMargin = Number.parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  const toolbar = container.querySelector<HTMLElement>(".v2-toolbar");
  const containerRect = container.getBoundingClientRect();
  const header = document.querySelector<HTMLElement>("header.fixed.top-0:not([data-v2-layout] *)");
  const headerRect = header?.getBoundingClientRect();
  const visibleHeaderBottom =
    header && header.getClientRects().length > 0 && headerRect && headerRect.height > 0
      ? headerRect.bottom
      : containerRect.top;
  const toolbarStyle = toolbar ? getComputedStyle(toolbar) : null;
  const isStickyToolbar = toolbarStyle?.position === "sticky";
  if (!isStickyToolbar && visibleHeaderBottom <= containerRect.top) {
    return currentMargin;
  }

  const containerPaddingTop = Number.parseFloat(getComputedStyle(container).paddingTop) || 0;
  const toolbarTop = isStickyToolbar
    ? containerRect.top + containerPaddingTop + (Number.parseFloat(toolbarStyle?.top ?? "0") || 0)
    : containerRect.top;
  const stickyToolbarBottom = isStickyToolbar
    ? toolbarTop + (toolbar?.getBoundingClientRect().height ?? 0)
    : containerRect.top;
  const overlayBottom = Math.max(containerRect.top, visibleHeaderBottom, stickyToolbarBottom);
  const gap = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.75;

  return Math.max(currentMargin, overlayBottom - containerRect.top + gap);
}

function describeSelectedFilters(filter: ContentFilterState, language: SiteLanguage): string[] {
  const labels: string[] = [];
  for (const option of [...eventFilterOptions(language), ...raidFilterOptions(language)]) {
    if (option.types.some((type) => filter.types.includes(type))) {
      labels.push(option.label);
    }
  }
  if (filter.onlyPickups) {
    labels.push(futuresMessages[language].onlyRecruitments);
  }
  return labels;
}

// Tabs for the three views, and on the stacked layout a link to 모집 추천, which the side-by-side layout offers in the
// Aside. The skeleton and the screen share this, so the tab bar never changes shape.
type FutureTabView = "timeline" | "compact" | "table";
function buildFutureTabs(
  view: FutureTabView,
  onViewChange: (next: FutureTabView) => void,
  language: SiteLanguage,
): Parameters<typeof ScreenTabs>[0]["items"] {
  const t = messages[language];
  return [
    {
      key: "timeline",
      text: t.timeline,
      Icon: CalendarDaysIcon,
      active: view === "timeline",
      onClick: () => onViewChange("timeline"),
    },
    {
      key: "compact",
      text: t.list,
      Icon: Bars3BottomLeftIcon,
      active: view === "compact",
      onClick: () => onViewChange("compact"),
    },
    {
      key: "table",
      text: t.schedule,
      Icon: TableCellsIcon,
      active: view === "table",
      onClick: () => onViewChange("table"),
      hiddenStacked: true,
    },
    {
      key: "recruit-recommendation",
      text: futuresMessages[language].recommendation,
      Icon: AronaMark,
      link: "/ai/recruit",
      stackedOnly: true,
      accentIcon: true,
    },
  ];
}

// Moves focus to the visible title of a panel. The desktop Aside and the stacked sheet both carry the title, and only
// one of them is laid out at a time.
function focusVisiblePanelTitle(panelId: string) {
  const titles = Array.from(document.querySelectorAll<HTMLElement>(`[data-panel-title="${panelId}"]`));
  titles.find((title) => title.getClientRects().length > 0)?.focus({ preventScroll: true });
}

// Key of one viewer-state entry: a content and a student (or favorite key) inside it.
function favoriteKeyOf(contentUid: string, studentKey: string): string {
  return `${contentUid}\u0000${studentKey}`;
}

type FutureViewState = ReturnType<typeof useFuturesViewState>;

// Route error boundary. A failed render keeps the header and shows the page's failure state, rather than the root
// boundary. The retry navigates to the same URL, which resets the boundary and runs the loaders again.
export function ErrorBoundary() {
  const t = messages[useSiteLanguage()];
  const error = useRouteError();
  const location = useLocation();
  const navigate = useNavigate();
  const pathWithSearch = `${location.pathname}${location.search}${location.hash}`;

  useEffect(() => {
    captureClientError(error, { source: "futures.error_boundary", location: location.pathname });
  }, [error, location.pathname]);

  return (
    <V2Page width="wide">
      <PageHeader title={t.title} description={t.headerDescription} />
      <LoadFailureState onRetry={() => navigate(pathWithSearch, { replace: true })} />
    </V2Page>
  );
}

export default function FutureContents() {
  const location = useLocation();
  const loaderData = useLoaderData() as FutureContentsRouteData;
  // The view state sits above the boundary, so the skeleton and the screen share the same tabs and filter.
  const viewState = useFuturesViewState(location.key);
  return (
    <Suspense fallback={<FutureSkeletonPage viewState={viewState} />}>
      {/* A new visit remounts the screen, so the deferred viewer state of one visit never carries over to the next. */}
      <FutureContentsResolved key={location.key} loaderData={loaderData} viewState={viewState} />
    </Suspense>
  );
}

// Passes the data through, or suspends on a pending client-navigation result until it settles.
function FutureContentsResolved({
  loaderData,
  viewState,
}: {
  loaderData: FutureContentsRouteData;
  viewState: FutureViewState;
}) {
  const data = isPendingFutureContents(loaderData) ? use(loaderData.pending) : loaderData;
  return <FutureContentsScreen loaderData={data} viewState={viewState} />;
}

// Full skeleton for client navigation. The header and tabs are real. The meta, the main feed, and the aside's count and
// switch show skeletons, because their values arrive with the data.
function FutureSkeletonPage({ viewState }: { viewState: FutureViewState }) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <V2Page width="wide" onStackedChange={viewState.onStackedChange}>
      <PageHeader title={t.title} description={t.headerDescription} />
      <PageToolbar>
        <ScreenTabs items={buildFutureTabs(viewState.view, viewState.setView, language)} />
      </PageToolbar>
      <PageAside>
        <PanelSheet
          panelId={FILTER_PANEL_ID}
          title={t.filterTitle}
          description={<Skeleton className="h-3 w-24" />}
          Icon={FunnelIcon}
        >
          {/* The chips and labels are real. Only the opinion switch value waits for the data. */}
          <FutureFilterPanel
            filter={viewState.filter}
            onFilterChange={viewState.setFilter}
            opinionSetting={null}
            opinionSettingFocusRequest={0}
          />
        </PanelSheet>
        <RecruitRecommendationBanner />
      </PageAside>
      <MobileActionBar panels={[{ panelId: FILTER_PANEL_ID, title: t.filter, Icon: FunnelIcon }]} />
      <PageMain>
        <FutureSkeleton />
      </PageMain>
    </V2Page>
  );
}

function FutureContentsScreen({
  loaderData,
  viewState,
}: {
  loaderData: FutureContentsLoaderData;
  viewState: FutureViewState;
}) {
  const location = useLocation();
  const language = useSiteLanguage();
  const t = messages[language];
  const { filter, setFilter, view, setView, isMobile, visitState } = viewState;
  const [revealedSpoilerContentUids, setRevealedSpoilerContentUids] = useState<string[]>([]);
  const [isSpoilerHydrated, setIsSpoilerHydrated] = useState(false);
  const [dismissedBanners, setDismissedBanners] = useState<FutureBannerId[]>([]);
  const [isBannerHydrated, setIsBannerHydrated] = useState(false);
  const [dismissedFeaturedContentUid, setDismissedFeaturedContentUid] = useState<string | null>(null);
  const [featuredTarget, setFeaturedTarget] = useState<{
    uid: string;
    view: "timeline" | "compact" | "table";
  } | null>(null);
  const [featuredHighlight, setFeaturedHighlight] = useState<{
    uid: string;
    targetKey: string | null;
    animationKey: number;
    view: "timeline" | "compact" | "table";
  } | null>(null);
  const featuredHighlightSequenceRef = useRef(0);
  const featuredScrollCleanupRef = useRef<(() => void) | null>(null);

  const { showSignIn } = useSignIn();
  const timeZone = useDisplayTimeZone();

  useEffect(() => {
    setIsSpoilerHydrated(true);
    try {
      const savedSpoilers = localStorage.getItem(futuresRevealedSpoilerKey);
      setRevealedSpoilerContentUids(parseRevealedSpoilerContentUids(savedSpoilers));
    } catch {
      setRevealedSpoilerContentUids([]);
    }
  }, []);

  useEffect(() => {
    if (!isSpoilerHydrated) {
      return;
    }

    try {
      localStorage.setItem(futuresRevealedSpoilerKey, JSON.stringify(revealedSpoilerContentUids));
    } catch {
      // A blocked local store must not prevent spoiler controls from working in memory.
    }
  }, [isSpoilerHydrated, revealedSpoilerContentUids]);

  useEffect(() => {
    setDismissedBanners(readDismissedFeatureBanners());
    setDismissedFeaturedContentUid(readDismissedFeaturedContentUid());
    setIsBannerHydrated(true);
  }, []);

  useEffect(() => {
    if (!isBannerHydrated) {
      return;
    }
    try {
      localStorage.setItem(featureBannerDismissalStorageKey, JSON.stringify(dismissedBanners));
    } catch {
      // Keep the banners usable when local storage is blocked.
    }
  }, [dismissedBanners, isBannerHydrated]);

  useEffect(() => {
    if (!isBannerHydrated) {
      return;
    }
    try {
      if (dismissedFeaturedContentUid) {
        localStorage.setItem(featuredContentDismissalStorageKey, dismissedFeaturedContentUid);
      } else {
        localStorage.removeItem(featuredContentDismissalStorageKey);
      }
    } catch {
      // Keep the banner usable when local storage is blocked.
    }
  }, [dismissedFeaturedContentUid, isBannerHydrated]);

  useEffect(() => () => featuredScrollCleanupRef.current?.(), []);

  const { contents, signedIn, contentsStatus } = loaderData;
  const revalidator = useRevalidator();

  // Feature-panel requests. A request id changes each time, so repeated requests still reach the panel.
  const [filterPanelRequest, setFilterPanelRequest] = useState<V2PanelRequest | null>(null);
  const [filterPanelCloseRequest, setFilterPanelCloseRequest] = useState<number | null>(null);
  const [opinionSettingFocusRequest, setOpinionSettingFocusRequest] = useState(0);
  const requestCounterRef = useRef(0);
  const openContentFilter = useCallback(() => {
    requestCounterRef.current += 1;
    setFilterPanelRequest({ panelId: FILTER_PANEL_ID, requestId: requestCounterRef.current });
  }, []);
  const openContentFilterForOpinionSetting = useCallback(() => {
    setOpinionSettingFocusRequest((request) => request + 1);
    openContentFilter();
  }, [openContentFilter]);
  const requestGuestOpinionSignIn = useCallback(() => {
    requestCounterRef.current += 1;
    setFilterPanelCloseRequest(requestCounterRef.current);
  }, []);

  // Viewer state and comment summaries stream in after the page renders. Own-state labels and actions wait for them.
  const resolvedViewer = useSettledValue(loaderData.viewer, UNAVAILABLE_VIEWER);
  const resolvedCommentSummaries = useSettledValue(loaderData.commentSummaries, UNAVAILABLE_COMMENT_SUMMARIES);
  const [viewerStatus, setViewerStatus] = useState<ViewerStatus>("pending");
  const viewerStateReady = viewerStatus === "ready";
  const [favoritedStudents, setFavoritedStudents] = useState<FavoritedStudentState[] | undefined>(undefined);
  const favoriteFetcher = useFetcher<ContentsActionData>();
  const submitFavorite = (data: ContentsActionData) =>
    favoriteFetcher.submit(data, { action: "/api/contents", method: "post", encType: "application/json" });
  // The counts follow each loader result while no favorite call is in flight. See syncFavoriteCounts.
  const loadedCounts = useMemo(() => toFavoritedCountEntries(loaderData.favoritedCounts), [loaderData.favoritedCounts]);
  const [favoritedCountsSync, setFavoritedCountsSync] = useState<FavoriteCountsSync>(() => ({
    source: loaderData.favoritedCounts,
    counts: loadedCounts,
  }));
  // Runs during render, so the stale counts never reach the screen.
  const nextFavoritedCountsSync = syncFavoriteCounts(
    favoritedCountsSync,
    { source: loaderData.favoritedCounts, counts: loadedCounts },
    favoriteFetcher.state,
  );
  if (nextFavoritedCountsSync !== favoritedCountsSync) {
    setFavoritedCountsSync(nextFavoritedCountsSync);
  }
  const favoritedCounts = nextFavoritedCountsSync.counts;
  const [allComments, setAllComments] = useState<AllCommentsState>({});
  const [commentUnavailable, setCommentUnavailable] = useState<Record<string, boolean>>({});
  const [loadedCommentContentUids, setLoadedCommentContentUids] = useState<string[]>([]);
  const [commentLoadRequest, setCommentLoadRequest] = useState<{
    uid: string;
    started: boolean;
  } | null>(null);
  const [recruitmentResults, setRecruitmentResults] = useState<RecruitmentResultState[]>([]);

  // Both viewer reads arrive as one pair from the same load, so the own-state labels never mix a fresh read with a stale
  // one. One failed read marks the own state failed, and nothing from the other read is applied.
  useEffect(() => {
    const favorites = resolvedViewer?.favorites;
    const results = resolvedViewer?.results;
    setViewerStatus(resolveViewerStatus(favorites, results));
    if (favorites?.status !== "available" || results?.status !== "available") return;
    setFavoritedStudents(
      favorites.value?.map(
        (favorite: { contentId: string; studentId: string }): FavoritedStudentState => ({
          contentUid: favorite.contentId,
          studentUid: favorite.studentId,
        }),
      ) ?? undefined,
    );
    setRecruitmentResults(results.value);
  }, [resolvedViewer]);

  // The "AI 추천" marks of the Sensei's 모집 추천 goal. A signed-in Sensei's goal is saved, so the request leaves it out;
  // a guest's is in this browser, and a guest without one asks for nothing. Without a goal, or when a read failed, no
  // mark shows.
  const marksFetcher = useFetcher<RecruitMarksLoaderData>();
  const loadMarksRef = useRef(marksFetcher.load);
  loadMarksRef.current = marksFetcher.load;
  useEffect(() => {
    let goal: string | null = null;
    if (!signedIn) {
      try {
        goal = localStorage.getItem(RECRUIT_GOAL_STORAGE_KEY);
      } catch {
        goal = null;
      }
      if (!isRecruitGoal(goal)) return;
    }
    void loadMarksRef.current(`/api/recruit-recommendations?view=marks${goal ? `&goal=${goal}` : ""}`);
  }, [signedIn]);

  const commentFetcher = useFetcher<CommentResponse>();
  const submitComment = (contentUid: string, data: CommentActionData) =>
    commentFetcher.submit(data, {
      action: `/api/contents/${contentUid}/comments`,
      method: "post",
      encType: "application/json",
    });
  const commentThreadFetcher = useFetcher<CommentResponse>();
  const previousCommentThreadDataRef = useRef<unknown>(null);
  const [openCommentContentUid, setOpenCommentContentUid] = useState<string | null>(null);
  // The opinion content stays in the sheet while it animates out, so its text does not blank during the exit.
  const [retainedOpinionContentUid, setRetainedOpinionContentUid] = useState<string | null>(null);
  const sheetCommentContentUid = openCommentContentUid ?? retainedOpinionContentUid;

  const loadCommentThread = (contentUid: string, force = false) => {
    setOpenCommentContentUid(contentUid);
    setRetainedOpinionContentUid(contentUid);
    if (!force && (loadedCommentContentUids.includes(contentUid) || commentLoadRequest?.uid === contentUid)) {
      return;
    }

    previousCommentThreadDataRef.current = commentThreadFetcher.data;
    setCommentLoadRequest({ uid: contentUid, started: false });
    commentThreadFetcher.load(`/api/contents/${contentUid}/comments`);
  };

  const refreshCommentsAfterFilterSave = useCallback(
    (_nextValue: boolean) => {
      setAllComments({});
      setCommentUnavailable({});
      setLoadedCommentContentUids([]);
      setCommentLoadRequest(null);
      revalidator.revalidate();

      if (!openCommentContentUid) return;
      previousCommentThreadDataRef.current = commentThreadFetcher.data;
      setCommentLoadRequest({ uid: openCommentContentUid, started: false });
      commentThreadFetcher.load(`/api/contents/${openCommentContentUid}/comments`);
    },
    [commentThreadFetcher, openCommentContentUid, revalidator],
  );

  // The opinion setting saves here, above the filter panel. The panel moves between the aside and the stacked sheet, so a
  // save held in the panel would be lost when it remounts. A saved value clears the opinion comments and reloads them.
  const opinionSetting = useRecruitmentOpinionSetting({
    initialValue: loaderData.hideRecruitmentOpinions,
    signedIn,
    onSaved: refreshCommentsAfterFilterSave,
    onSignedOut: requestGuestOpinionSignIn,
  });
  const hideRecruitmentOpinions = opinionSetting.value;

  const [pendingContentUid, setPendingContentUid] = useState<string | null>(null);

  const recruitmentResultFetcher = useFetcher<RecruitmentResultFetcherData>();
  const submitRecruitmentResult = (data: RecruitmentResultActionData) =>
    recruitmentResultFetcher.submit(data, {
      action: "/api/recruitment-results",
      method: "post",
      encType: "application/json",
    });

  useEffect(() => {
    const response = recruitmentResultFetcher.data;
    if (recruitmentResultFetcher.state !== "idle" || !response) return;

    if (!response.success || !response.result) {
      return;
    }

    const nextResult = response.result;
    setRecruitmentResults((prev) => {
      const existing = prev.find((result) => result.recruitmentGroupUid === nextResult.recruitmentGroupUid);
      if (existing) {
        return prev.map((result) =>
          result.recruitmentGroupUid === nextResult.recruitmentGroupUid ? nextResult : result,
        );
      }
      return [...prev, nextResult];
    });
  }, [recruitmentResultFetcher.state, recruitmentResultFetcher.data]);

  useEffect(() => {
    const response = commentFetcher.data;
    if (
      (commentFetcher.state === "idle" || commentFetcher.state === "loading") &&
      response &&
      Array.isArray(response.comments) &&
      pendingContentUid
    ) {
      setAllComments(
        (prev: AllCommentsState): AllCommentsState => ({
          ...prev,
          [pendingContentUid]: response.comments,
        }),
      );
      setCommentUnavailable((prev) => ({ ...prev, [pendingContentUid]: response.unavailable }));
      setLoadedCommentContentUids((prev) => (prev.includes(pendingContentUid) ? prev : [...prev, pendingContentUid]));
      if (commentLoadRequest?.uid === pendingContentUid) {
        previousCommentThreadDataRef.current = commentThreadFetcher.data;
        setCommentLoadRequest(null);
      }
      setPendingContentUid(null);
    }
  }, [
    commentFetcher.state,
    commentFetcher.data,
    commentLoadRequest?.uid,
    commentThreadFetcher.data,
    pendingContentUid,
  ]);

  useEffect(() => {
    if (!commentLoadRequest || commentLoadRequest.started || commentThreadFetcher.state !== "loading") {
      return;
    }

    setCommentLoadRequest({ ...commentLoadRequest, started: true });
  }, [commentLoadRequest, commentThreadFetcher.state]);

  useEffect(() => {
    const hasFreshData = commentThreadFetcher.data !== previousCommentThreadDataRef.current;
    if (
      !commentLoadRequest ||
      commentThreadFetcher.state !== "idle" ||
      !hasFreshData ||
      !commentThreadFetcher.data ||
      !Array.isArray(commentThreadFetcher.data.comments)
    ) {
      return;
    }

    const contentUid = commentLoadRequest.uid;
    const response = commentThreadFetcher.data;
    if (!response) return;
    setAllComments((prev) => ({
      ...prev,
      [contentUid]: response.comments,
    }));
    setCommentUnavailable((prev) => ({
      ...prev,
      [contentUid]: response.unavailable,
    }));
    setLoadedCommentContentUids((prev) => (prev.includes(contentUid) ? prev : [...prev, contentUid]));
    setCommentLoadRequest(null);
  }, [commentLoadRequest, commentThreadFetcher.state, commentThreadFetcher.data]);

  // Opinion tutorial: shown once per visit and remembered in storage, as in the 1.x timeline.
  const [tutorialDismissalLoaded, setTutorialDismissalLoaded] = useState(false);
  const [tutorialDismissed, setTutorialDismissed] = useState(false);
  useEffect(() => {
    const unsubscribe = subscribeToRecruitmentOpinionTutorialDismissal(() => setTutorialDismissed(true));
    try {
      setTutorialDismissed(
        isRecruitmentOpinionTutorialDismissedForCurrentVisit() ||
          localStorage.getItem(recruitmentOpinionTutorialStorageKey) === "dismissed",
      );
    } catch {
      setTutorialDismissed(isRecruitmentOpinionTutorialDismissedForCurrentVisit());
    } finally {
      setTutorialDismissalLoaded(true);
    }
    return unsubscribe;
  }, []);

  // The tutorial's settings action hands off to the filter panel after the comment sheet has exited.
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const settingsHandoffRef = useRef(false);

  const dismissRecruitmentOpinionTutorial = (openFilter: boolean) => {
    const action = getRecruitmentOpinionTutorialDismissalAction(openFilter);
    setTutorialDismissed(true);
    try {
      localStorage.setItem(recruitmentOpinionTutorialStorageKey, "dismissed");
    } catch {
      // The state above keeps the current visit dismissed when storage is unavailable.
    }
    notifyRecruitmentOpinionTutorialDismissed();
    if (action.openFilter) {
      settingsHandoffRef.current = true;
    }
    if (action.closeCommentSheet) {
      setOpenCommentContentUid(null);
    }
    if (action.focusCommentEditor) {
      composerRef.current?.focus();
    }
  };

  const handleOpinionSheetExited = () => {
    setRetainedOpinionContentUid(null);
    if (!settingsHandoffRef.current) return;
    settingsHandoffRef.current = false;
    openContentFilterForOpinionSetting();
  };

  const revealSpoiler = (contentUid: string) => {
    if (revealedSpoilerContentUids.includes(contentUid)) return;
    setRevealedSpoilerContentUids((prev) => (prev.includes(contentUid) ? prev : [...prev, contentUid]));
    trackGoogleAnalyticsEvent("futures_spoiler_toggled", { state: "revealed" });
  };

  const hideSpoiler = (contentUid: string) => {
    if (!revealedSpoilerContentUids.includes(contentUid)) return;
    setRevealedSpoilerContentUids((prev) => prev.filter((uid) => uid !== contentUid));
    trackGoogleAnalyticsEvent("futures_spoiler_toggled", { state: "hidden" });
  };

  const dismissBanner = (bannerId: FutureBannerId) => {
    setDismissedBanners((prev) => (prev.includes(bannerId) ? prev : [...prev, bannerId]));
  };

  const setRecruitmentCompleted = (
    contentUid: string,
    recruitmentGroupUid: string,
    studentUid: string,
    completed: boolean,
    recruitment: RecruitmentCompletionMeta,
  ) => {
    if (!signedIn) {
      showSignIn();
      return;
    }

    if (!viewerStateReady) return;

    if (completed) {
      submitRecruitmentResult({
        action: "completeStudent",
        contentUid,
        recruitmentGroupUid,
        studentUid,
        tier: recruitment.tier,
        pickup: recruitment.pickup,
      });
    } else {
      submitRecruitmentResult({
        action: "uncompleteStudent",
        recruitmentGroupUid,
        studentUid,
      });
    }

    setRecruitmentResults((prev) => {
      const existing = prev.find((result) => result.recruitmentGroupUid === recruitmentGroupUid);
      if (existing) {
        return prev.map((result) => {
          if (result.recruitmentGroupUid !== recruitmentGroupUid) {
            return result;
          }

          return applyRecruitmentResultStudentCompletion(result, {
            contentUid,
            studentUid,
            completed,
            recruitment,
            now: new Date().toISOString(),
          });
        });
      }

      if (!completed) {
        return prev;
      }

      return [
        ...prev,
        {
          uid: `optimistic-${recruitmentGroupUid}`,
          recruitmentGroupUid,
          contentUid,
          completedAt: new Date().toISOString(),
          recruitedStudents: [{ studentUid, tier: recruitment.tier, pickup: recruitment.pickup }],
          exchangedStudents: [],
        },
      ];
    });
  };

  const toggleFavorite = (contentUid: string, studentUid: string, favorited: boolean) => {
    if (!signedIn) {
      showSignIn();
      return;
    }

    if (!viewerStateReady) return;
    submitFavorite({ favorite: { contentUid, studentUid, favorited } });

    setFavoritedStudents((prev: FavoritedStudentState[] | undefined): FavoritedStudentState[] | undefined => {
      const currentFavorites = prev ?? [];
      const alreadyFavorited = currentFavorites.some((favorite: FavoritedStudentState) =>
        equalFavorites(favorite, { contentUid, studentUid }),
      );
      if (favorited && !alreadyFavorited) {
        return [...currentFavorites, { contentUid, studentUid }];
      }
      if (!favorited && alreadyFavorited) {
        return currentFavorites.filter(
          (favorite: FavoritedStudentState) => !equalFavorites(favorite, { contentUid, studentUid }),
        );
      }
      return prev;
    });

    setFavoritedCountsSync((prev: FavoriteCountsSync) => ({
      ...prev,
      counts: applyFavoriteCountChange(prev.counts, { contentUid, studentUid, favorited }),
    }));
  };

  const now = nowUtcIso();
  const filteredContents = useMemo<FutureContentsLoaderContent[]>(
    () => contents.filter((content) => matchesContentFilter(content, filter)),
    [contents, filter],
  );
  const featuredContent = selectFeaturedContent(contents, filter, now);
  const studentAnalysisBannerContentUid = getStudentAnalysisFeatureBannerContentUid(filteredContents, now);

  const completedRecruitmentStudents = useMemo<CompletedRecruitmentStudentState[]>(() => {
    return recruitmentResults
      .filter((result) => result.completedAt !== null)
      .flatMap((result) => {
        const storedStudents = [...result.recruitedStudents, ...result.exchangedStudents];
        return storedStudents.map((student) => ({
          recruitmentGroupUid: result.recruitmentGroupUid,
          studentUid: student.studentUid,
        }));
      });
  }, [recruitmentResults]);

  const recruitmentResultEditLinks = useMemo<RecruitmentResultEditLinkState[]>(
    () =>
      recruitmentResults.filter(isRecordedRecruitmentResult).map((result) => ({
        recruitmentGroupUid: result.recruitmentGroupUid,
        link: result.uid.startsWith("optimistic-")
          ? `/my?path=pickups/edit/new?eventId=${encodeURIComponent(result.recruitmentGroupUid)}`
          : `/my?path=pickups/edit/${result.uid}`,
      })),
    [recruitmentResults],
  );

  const favoritedSet = useMemo(
    () => new Set((favoritedStudents ?? []).map((favorite) => favoriteKeyOf(favorite.contentUid, favorite.studentUid))),
    [favoritedStudents],
  );
  const favoriteCountByKey = useMemo(
    () =>
      new Map(
        favoritedCounts.map((favorite) => [favoriteKeyOf(favorite.contentUid, favorite.studentUid), favorite.count]),
      ),
    [favoritedCounts],
  );
  const completedSet = useMemo(
    () => new Set(completedRecruitmentStudents.map((item) => `${item.recruitmentGroupUid}\u0000${item.studentUid}`)),
    [completedRecruitmentStudents],
  );
  // The marks wait for the viewer's own records, and stay hidden when they failed, so a recruited student is never
  // marked. A student recruited on this screen loses the mark at once, before the marks are read again.
  const aiMarkKeys = useMemo(() => {
    const marks = marksFetcher.data;
    if (!viewerStateReady || marks?.status !== "ok") return null;
    const recruitedHere = new Set(completedRecruitmentStudents.map((item) => item.studentUid));
    return new Set(
      marks.marks
        .filter((mark) => !recruitedHere.has(mark.studentUid))
        .map((mark) => recruitPickupKey(mark.studentUid, mark.startAt)),
    );
  }, [marksFetcher.data, viewerStateReady, completedRecruitmentStudents]);
  const resultLinkByGroup = useMemo(
    () => new Map(recruitmentResultEditLinks.map((item) => [item.recruitmentGroupUid, item.link])),
    [recruitmentResultEditLinks],
  );

  const contentSignature = filteredContents.map((content) => content.uid).join("\u0000");
  const { preserveCurrentPosition, saveBeforeContentNavigation } = useFuturesNavigation({
    entryKey: location.key,
    surface: isMobile ? "mobile" : "desktop",
    view,
    filter,
    visitState,
    contentSignature,
  });
  const handleViewChange = useCallback(
    (nextView: "timeline" | "table" | "compact") => {
      preserveCurrentPosition();
      setView(nextView);
    },
    [preserveCurrentPosition, setView],
  );
  const handleFilterChange = useCallback(
    (nextFilter: ContentFilterState) => {
      preserveCurrentPosition();
      setFilter(nextFilter);
    },
    [preserveCurrentPosition, setFilter],
  );
  const resetFilter = () => {
    handleFilterChange(defaultContentFilterState);
    // The reset control leaves the page once the filter is clear, so focus moves to the visible filter panel title.
    focusVisiblePanelTitle(FILTER_PANEL_ID);
  };
  const getContentNavigationState = useCallback(
    (contentUid: string) => {
      const sourceContent = contents.find((content) => content.uid === contentUid);
      const detailContentUid = sourceContent ? getFutureDetailContentUid(sourceContent) : contentUid;
      return createFutureDetailNavigationState(location.key, detailContentUid);
    },
    [contents, location.key],
  );

  // Converts the loader content into the 2.0 view model. Viewer state comes from the local maps, so an optimistic update
  // shows at once.
  const viewContents: FutureViewContent[] = filteredContents.map((content): FutureViewContent => {
    const effectiveType = (content.raidInfo?.raidType ?? content.contentType) as EventType | RaidType;
    const students: FutureStudentEntry[] = content.recruitments.map((recruitment) => {
      const studentUid = recruitment.student?.uid ?? null;
      // A record belongs to the recruitment's BAQL group; a forecast has none, so it takes no completion.
      const recruitmentGroupUid = recruitment.recruitmentGroupUid ?? null;
      const favorited = favoritedSet.has(favoriteKeyOf(content.uid, recruitment.favoriteKey));
      const favoritedCount = favoriteCountByKey.get(favoriteKeyOf(content.uid, recruitment.favoriteKey)) ?? 0;
      const completed = Boolean(
        recruitmentGroupUid && studentUid && completedSet.has(`${recruitmentGroupUid}\u0000${studentUid}`),
      );
      // The loader carries no initial tier, so completion records the default tier, as the 1.x timeline did.
      const completionMeta: RecruitmentCompletionMeta = {
        tier: 3,
        pickup: recruitment.pickup && recruitment.recruitmentType !== "given",
        recruitmentType: recruitment.recruitmentType,
      };
      const canComplete = Boolean(
        completed ||
          (recruitmentGroupUid &&
            studentUid &&
            canCompleteRecruitmentStudent({
              recruitmentSince: recruitment.since,
              favorited,
              now,
            })),
      );
      return {
        favoriteKey: recruitment.favoriteKey,
        entryKey: recruitment.entryKey,
        studentUid,
        studentName: recruitment.studentName,
        studentNameLanguage: recruitment.studentNameLanguage,
        attackType: recruitment.student?.attackType,
        defenseType: recruitment.student?.defenseType,
        role: recruitment.student?.role,
        recruitmentLabel: gameTerms[language].recruitmentLabel(recruitment),
        recruitmentType: recruitment.recruitmentType,
        pickup: recruitment.pickup,
        rerun: recruitment.rerun,
        since: recruitment.since,
        until: recruitment.until,
        favoritedCount,
        favorited,
        completed,
        canComplete,
        viewerPending: viewerStatus === "pending",
        viewerUnavailable: viewerStatus === "failed",
        aiRecommended: isRecruitPickupMarked(aiMarkKeys, {
          studentUid,
          pickup: recruitment.pickup,
          recruitmentType: recruitment.recruitmentType,
          since: recruitment.since,
        }),
        completionMeta,
        // A student named only by name takes no record.
        resultEditLink: recruitmentGroupUid && studentUid ? (resultLinkByGroup.get(recruitmentGroupUid) ?? null) : null,
        onToggleFavorite: (next) => toggleFavorite(content.uid, recruitment.favoriteKey, next),
        onToggleComplete: (next) => {
          if (recruitmentGroupUid && studentUid) {
            setRecruitmentCompleted(content.uid, recruitmentGroupUid, studentUid, next, completionMeta);
          }
        },
      };
    });

    // A hidden spoiler is not linkable: the row gates that itself, so the link check only reads the type.
    const linkable = isFutureContentLinkable({
      contentType: effectiveType,
      raidInfo: content.raidInfo,
    });
    const opinion: FutureOpinionState | null =
      content.recruitments.length > 0 || COMMENT_ENABLED_WITHOUT_RECRUITMENT_CONTENT_TYPES.includes(effectiveType)
        ? {
            summary:
              resolvedCommentSummaries === undefined
                ? undefined
                : resolvedCommentSummaries.status === "available"
                  ? (resolvedCommentSummaries.summaries[content.uid] ?? EMPTY_COMMENT_SUMMARY)
                  : null,
          }
        : null;
    const resultEditLink = students.find((student) => student.completed)?.resultEditLink ?? null;

    return {
      uid: content.uid,
      // A boss BAQL has no name for leaves the MolluLog row's own name.
      name: content.raidInfo?.name ?? content.name,
      nameSegments: content.nameSegments,
      contentType: effectiveType,
      runType: content.runType,
      since: content.startAt,
      until: content.endAt,
      endless: content.endless,
      confirmed: content.confirmed,
      isSpoiler: content.isSpoiler,
      tags: content.tags,
      minigameType: content.minigameType ?? null,
      eventImage: content.eventImage,
      raid: content.raidInfo ?? null,
      link: getFutureContentLink({ contentType: content.contentType, raidInfo: content.raidInfo, uid: content.uid }),
      linkable,
      navigationState: getContentNavigationState(content.uid),
      recruitmentGroupUid: content.recruitmentGroupUid,
      recruitmentPeriod: content.recruitmentPeriod,
      students,
      opinion,
      resultEditLink,
      studentAnalysisFavoriteKey:
        content.uid === studentAnalysisBannerContentUid
          ? getFutureFavoriteKeyForStudentAnalysis(
              students.map((student) => ({
                pickup: student.pickup,
                since: student.since,
                favoriteKey: student.favoriteKey,
                student: student.studentUid,
              })),
              now,
            )
          : null,
      pendingFavoriteKey: getFuturePendingStudentFavoriteKey(
        students.map((student) => ({ student: student.studentUid, favoriteKey: student.favoriteKey })),
      ),
    };
  });

  const groups = groupFutureContents(viewContents, timeZone, now);
  const featuredViewContent = featuredContent
    ? (viewContents.find((content) => content.uid === featuredContent.uid) ?? null)
    : null;

  // The DOM target can change while the selected featured content object stays the same.
  // biome-ignore lint/correctness/useExhaustiveDependencies: this DOM query must rerun when rendered-row inputs change
  useEffect(() => {
    if (!viewState.isHydrated || !isBannerHydrated || contentsStatus !== "available" || !featuredContent) {
      setFeaturedTarget(null);
      return;
    }
    const container = document.querySelector<HTMLElement>(".mllg-content-area");
    const target = container ? findFeaturedContentTarget(container, featuredContent.uid, view) : null;
    if (!target) {
      setFeaturedTarget(null);
      return;
    }
    setFeaturedTarget((current) =>
      current?.uid === featuredContent.uid && current.view === view ? current : { uid: featuredContent.uid, view },
    );
  }, [
    contentsStatus,
    featuredContent,
    filter,
    isBannerHydrated,
    revealedSpoilerContentUids,
    timeZone,
    view,
    viewState.isHydrated,
  ]);

  const filterActive = isContentFilterActive(filter);
  const summary = getFilterSummary({
    total: contentsStatus === "available" ? contents.length : null,
    shown: filteredContents.length,
    active: filterActive,
  });
  const summaryText =
    summary === null
      ? undefined
      : summary.kind === "all"
        ? t.totalCount(formatThousands(summary.total), summary.total)
        : t.shownCount(formatThousands(summary.total), formatThousands(summary.shown));

  const openCommentContent = sheetCommentContentUid
    ? viewContents.find((content) => content.uid === sheetCommentContentUid)
    : undefined;
  const openCommentRecruitmentActive = Boolean(
    openCommentContent?.recruitmentPeriod &&
      !isInstantAfter(openCommentContent.recruitmentPeriod.startAt, now) &&
      (openCommentContent.recruitmentPeriod.endAt === null ||
        isInstantAfter(openCommentContent.recruitmentPeriod.endAt, now)),
  );
  const showOpinionTutorial =
    openCommentContent !== undefined &&
    isRecruitmentOpinionTutorialEligible({
      hideRecruitmentOpinions,
      contentType: openCommentContent.contentType,
      tutorialDismissalLoaded,
      tutorialDismissed,
      recruitmentActive: openCommentRecruitmentActive,
    });
  const openCommentThread = sheetCommentContentUid ? allComments[sheetCommentContentUid] : undefined;
  const openCommentUnavailable =
    resolvedCommentSummaries?.status === "unavailable" ||
    (sheetCommentContentUid ? commentUnavailable[sheetCommentContentUid] === true : false);

  const tabs = buildFutureTabs(view, handleViewChange, language);

  const emptyFiltered = contentsStatus === "available" && filteredContents.length === 0;
  const revealedSpoilerSet = new Set(revealedSpoilerContentUids);
  const showFeaturedContent = Boolean(
    viewState.isHydrated &&
      isBannerHydrated &&
      contentsStatus === "available" &&
      featuredContent &&
      featuredViewContent &&
      featuredTarget?.uid === featuredContent.uid &&
      featuredTarget.view === view,
  );
  const highlightedFeaturedUid = featuredHighlight?.view === view ? featuredHighlight.uid : null;

  const jumpToFeaturedContent = useCallback(
    (uid: string) => {
      const container = document.querySelector<HTMLElement>(".mllg-content-area");
      const target = container ? findFeaturedContentTarget(container, uid, view) : null;
      if (!container || !target) return;

      featuredScrollCleanupRef.current?.();
      const scrollMarginTop = getFeaturedContentScrollMargin(container, target);
      const targetTop =
        container.scrollTop +
        target.getBoundingClientRect().top -
        container.getBoundingClientRect().top -
        scrollMarginTop;
      const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight);
      const clampedTargetTop = Math.max(0, Math.min(targetTop, maxScrollTop));
      let timer: number | undefined;
      let completed = false;
      const cleanup = () => {
        if (timer !== undefined) window.clearTimeout(timer);
        container.removeEventListener("scroll", scheduleFallback);
        container.removeEventListener("scrollend", complete);
        if (featuredScrollCleanupRef.current === cleanup) featuredScrollCleanupRef.current = null;
      };
      const complete = () => {
        if (completed) return;
        completed = true;
        cleanup();
        target.focus({ preventScroll: true });
        featuredHighlightSequenceRef.current += 1;
        setFeaturedHighlight({
          uid,
          targetKey: target.dataset.futuresScheduleGroupKey ?? null,
          animationKey: featuredHighlightSequenceRef.current,
          view,
        });
      };
      const scheduleFallback = () => {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = window.setTimeout(complete, 180);
      };
      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      container.addEventListener("scroll", scheduleFallback, { passive: true });
      container.addEventListener("scrollend", complete, { once: true });
      featuredScrollCleanupRef.current = cleanup;
      container.scrollTo({ top: clampedTargetTop, behavior: prefersReducedMotion ? "auto" : "smooth" });
      if (prefersReducedMotion || Math.abs(container.scrollTop - clampedTargetTop) < 1) {
        window.requestAnimationFrame(complete);
      }
    },
    [view],
  );

  const dismissFeaturedContent = useCallback((uid: string) => {
    setDismissedFeaturedContentUid(uid);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>('.v2-action-bar button[aria-haspopup="dialog"]')?.focus();
    });
  }, []);

  return (
    <V2Page
      width="wide"
      panelRequest={filterPanelRequest}
      panelCloseRequest={filterPanelCloseRequest}
      onPanelCloseRequestHandled={showSignIn}
      onStackedChange={viewState.onStackedChange}
    >
      <PageHeader title={t.title} description={t.headerDescription} />
      <PageToolbar>
        <ScreenTabs items={tabs} />
      </PageToolbar>
      <PageAside>
        <PanelSheet
          panelId={FILTER_PANEL_ID}
          title={t.filterTitle}
          description={summaryText}
          Icon={FunnelIcon}
          headerAction={
            filterActive ? (
              <PanelAction variant="danger" onClick={resetFilter}>
                {t.reset}
              </PanelAction>
            ) : undefined
          }
        >
          <FutureFilterPanel
            filter={filter}
            onFilterChange={handleFilterChange}
            opinionSetting={opinionSetting}
            opinionSettingFocusRequest={opinionSettingFocusRequest}
          />
        </PanelSheet>
        <RecruitRecommendationBanner />
        {showFeaturedContent && featuredViewContent ? (
          <FeaturedContentAsideBlock
            content={featuredViewContent}
            onJump={() => jumpToFeaturedContent(featuredViewContent.uid)}
          />
        ) : null}
      </PageAside>
      <MobileActionBar
        panels={[{ panelId: FILTER_PANEL_ID, title: t.filter, Icon: FunnelIcon }]}
        leading={
          showFeaturedContent &&
          featuredViewContent &&
          isMobile &&
          dismissedFeaturedContentUid !== featuredViewContent.uid ? (
            <FeaturedContentFloatingBanner
              content={featuredViewContent}
              onJump={() => jumpToFeaturedContent(featuredViewContent.uid)}
              onDismiss={() => dismissFeaturedContent(featuredViewContent.uid)}
            />
          ) : undefined
        }
      />
      <PageMain>
        {viewerStatus === "failed" ? <ViewerFailureNotice onRetry={() => revalidator.revalidate()} /> : null}
        {contentsStatus === "unavailable" ? (
          <LoadFailureState onRetry={() => revalidator.revalidate()} />
        ) : emptyFiltered ? (
          <FilterEmptyState
            selectedLabels={describeSelectedFilters(filter, language)}
            filterActive={filterActive}
            onReset={resetFilter}
          />
        ) : view === "timeline" ? (
          <FutureTimeline
            groups={groups}
            now={now}
            timeZone={timeZone}
            signedIn={signedIn}
            revealedSpoilers={revealedSpoilerSet}
            dismissedBanners={isBannerHydrated ? new Set(dismissedBanners) : null}
            highlightedContentUid={highlightedFeaturedUid}
            highlightAnimationKey={featuredHighlight?.animationKey ?? 0}
            onRevealSpoiler={revealSpoiler}
            onHideSpoiler={hideSpoiler}
            onDismissBanner={dismissBanner}
            onOpenOpinion={loadCommentThread}
            onOpenContent={saveBeforeContentNavigation}
          />
        ) : view === "compact" ? (
          <FutureList
            groups={groups}
            now={now}
            timeZone={timeZone}
            revealedSpoilers={revealedSpoilerSet}
            highlightedContentUid={highlightedFeaturedUid}
            highlightAnimationKey={featuredHighlight?.animationKey ?? 0}
            onRevealSpoiler={revealSpoiler}
            onOpenContent={saveBeforeContentNavigation}
          />
        ) : (
          <FutureSchedule
            contents={viewContents}
            now={now}
            timeZone={timeZone}
            signedIn={signedIn}
            revealedSpoilers={revealedSpoilerSet}
            highlightedContentUid={highlightedFeaturedUid}
            highlightedScheduleTargetKey={featuredHighlight?.view === view ? featuredHighlight.targetKey : null}
            highlightAnimationKey={featuredHighlight?.animationKey ?? 0}
            onRevealSpoiler={revealSpoiler}
            onOpenContent={saveBeforeContentNavigation}
          />
        )}
      </PageMain>
      <OpinionSheet
        open={openCommentContentUid !== null}
        contentUid={sheetCommentContentUid}
        isLive={openCommentContent?.contentType === "live"}
        contentName={openCommentContent?.name.replaceAll("\n", " ") ?? ""}
        contentNameLabel={
          openCommentContent?.nameSegments ? (
            <ContentName name={openCommentContent.name} segments={openCommentContent.nameSegments} singleLine />
          ) : undefined
        }
        commentCount={openCommentContent?.opinion?.summary?.count ?? 0}
        comments={openCommentThread}
        loading={commentLoadRequest?.uid === sheetCommentContentUid}
        unavailable={openCommentUnavailable}
        now={now}
        signedIn={signedIn}
        hideRecruitmentOpinions={hideRecruitmentOpinions}
        submitting={commentFetcher.state === "submitting"}
        tutorial={
          showOpinionTutorial
            ? {
                onOpenSettings: () => dismissRecruitmentOpinionTutorial(true),
                onDismiss: () => dismissRecruitmentOpinionTutorial(false),
              }
            : null
        }
        actions={{
          canReply: signedIn,
          onCreate: (body: string, visibility: CommentVisibility) => {
            if (!openCommentContentUid) return;
            setPendingContentUid(openCommentContentUid);
            submitComment(openCommentContentUid, { action: "create", body, visibility });
          },
          onReply: (parentCommentUid, body, visibility) => {
            if (!openCommentContentUid) return;
            setPendingContentUid(openCommentContentUid);
            submitComment(openCommentContentUid, { action: "createSubcomment", parentCommentUid, body, visibility });
          },
          onUpdate: (commentUid, body, visibility) => {
            if (!openCommentContentUid) return;
            setPendingContentUid(openCommentContentUid);
            submitComment(openCommentContentUid, { action: "update", commentUid, body, visibility });
          },
          onDelete: (commentUid) => {
            if (!openCommentContentUid) return;
            setPendingContentUid(openCommentContentUid);
            submitComment(openCommentContentUid, { action: "delete", commentUid });
          },
          onPin: (commentUid) => {
            if (!openCommentContentUid) return;
            setPendingContentUid(openCommentContentUid);
            submitComment(openCommentContentUid, { action: "pin", commentUid });
          },
          onUnpin: () => {
            if (!openCommentContentUid) return;
            setPendingContentUid(openCommentContentUid);
            submitComment(openCommentContentUid, { action: "unpin" });
          },
        }}
        onRetry={() => {
          if (openCommentContentUid) loadCommentThread(openCommentContentUid, true);
        }}
        onRequestSignIn={showSignIn}
        onClose={() => setOpenCommentContentUid(null)}
        onExited={handleOpinionSheetExited}
        composerRef={composerRef}
      />
    </V2Page>
  );
}
