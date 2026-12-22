import { Suspense, useCallback } from "react";
import type {
  ClientLoaderFunctionArgs,
  LoaderFunctionArgs,
  MetaFunction,
  ShouldRevalidateFunction,
} from "react-router";
import { Await, isRouteErrorResponse, useLoaderData, useLocation, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { FeedFailed, FeedLoading, type FeedPageData, InfiniteFeed } from "~/components/v2/features/feed/InfiniteFeed";
import { PageHeader, PageMain, PageToolbar, V2Page } from "~/components/v2/layout";
import { nowUtcIso } from "~/lib/date-time";
import { getLogger } from "~/lib/observability.server";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { getCommunityFeedPage } from "~/models/community.server";
import { isCommunityEngagementActionResult } from "~/models/community-engagement";
import { getHideRecruitmentOpinions } from "~/models/sensei";
import { COMMUNITY_FEED_PAGE_SIZE } from "~/views/community";
import { enrichCommunityFeedPosts } from "~/views/community.server";
import { FeedTypeChips } from "./community._components/FeedTypeChips";
import {
  buildFeedPageUrl,
  type CommunityVisiblePostType,
  getFeedQueryPostTypes,
  parseFeedPage,
  parseSelectedPostTypes,
} from "./community._components/feed-type-filter";

// The first page is answered as data, with its own failure state, and not thrown: a failure must not read as an empty
// feed, and the next pages (`fetcher.load`) could not show a thrown error at the end of the list.
async function loadFeed(
  env: Env,
  ctx: ExecutionContext,
  logger: ReturnType<typeof getLogger>,
  options: {
    currentUserId: number | undefined;
    postTypes: CommunityVisiblePostType[];
    page: number;
    hideRecruitmentOpinions: boolean;
  },
): Promise<FeedPageData> {
  const signedIn = options.currentUserId !== undefined;
  try {
    const feedPage = await getCommunityFeedPage(env, {
      currentUserId: options.currentUserId,
      postTypes: options.postTypes,
      youtubeChannelKey: "kr",
      page: options.page,
      pageSize: COMMUNITY_FEED_PAGE_SIZE,
      hideRecruitmentOpinions: options.hideRecruitmentOpinions,
      ctx,
    });
    const enriched = await enrichCommunityFeedPosts(env, feedPage.items, { ctx, currentUserId: options.currentUserId });
    return {
      page: feedPage.page,
      totalPages: feedPage.totalPages,
      signedIn,
      studentsByUid: enriched.studentsByUid,
      posts: enriched.posts,
      failed: false,
    };
  } catch (error) {
    logger.error("Community feed failed to load", error);
    return { page: options.page, totalPages: options.page, signedIn, studentsByUid: {}, posts: [], failed: true };
  }
}

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request);
  const searchParams = new URL(request.url).searchParams;
  const postTypes = parseSelectedPostTypes(searchParams);
  const page = parseFeedPage(searchParams);
  const hideRecruitmentOpinions = await getHideRecruitmentOpinions(env, currentUser, { ctx });
  const logger = getLogger(env, ctx, { route: "community" });

  return {
    postTypes,
    hideRecruitmentOpinions,
    now: nowUtcIso(),
    // Not awaited: the page and its filter draw first, and the list streams in behind a loading state.
    feed: loadFeed(env, ctx, logger, {
      currentUserId: currentUser?.id,
      postTypes: getFeedQueryPostTypes(postTypes),
      page,
      hideRecruitmentOpinions,
    }),
  };
};

const FEED_FAILED_TEXT = "피드를 불러오지 못했어요.";

// A request that gets no answer at all (no connection) on a client navigation, on the next page or on a retry is answered as
// a feed that failed to load, which the page shows in place with its retry. A real answer that is an error (a thrown
// response) goes on to the error page as before. The first load of a visit is the server's and does not come here.
export const clientLoader = async ({ request, serverLoader }: ClientLoaderFunctionArgs) => {
  try {
    return await serverLoader<typeof loader>();
  } catch (error) {
    if (error instanceof Response || isRouteErrorResponse(error)) {
      throw error;
    }
    const searchParams = new URL(request.url).searchParams;
    const page = parseFeedPage(searchParams);
    const failedPage: FeedPageData = {
      page,
      totalPages: page,
      signedIn: false,
      studentsByUid: {},
      posts: [],
      failed: true,
    };
    return {
      postTypes: parseSelectedPostTypes(searchParams),
      hideRecruitmentOpinions: false,
      now: nowUtcIso(),
      feed: Promise.resolve(failedPage),
    };
  }
};

export const shouldRevalidate: ShouldRevalidateFunction = ({ actionResult, defaultShouldRevalidate }) => {
  if (isCommunityEngagementActionResult(actionResult)) {
    return false;
  }

  return defaultShouldRevalidate;
};

export const meta: MetaFunction = ({ location }) => {
  const title = "피드 | 몰루로그";
  const description = "선생님들의 학생 평가, 이벤트 의견, 모집 결과와 공략/타임라인을 확인해 보세요.";
  return [
    { title },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

export default function CommunityPage() {
  const { postTypes, hideRecruitmentOpinions, now, feed } = useLoaderData<typeof loader>();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const getPageUrl = useCallback((nextPage: number) => buildFeedPageUrl(searchParams, nextPage), [searchParams]);

  const listKey = `${location.pathname}${location.search}`;

  return (
    // centered: the approved prototype centres the feed's column; the reading width otherwise left-aligns a page.
    <V2Page width="reading" centered>
      <PageHeader title="피드" />
      <PageToolbar>
        <FeedTypeChips selected={postTypes} />
      </PageToolbar>
      <PageMain>
        {/* A new address (another type) is another list: it shows its own loading state and its own loaded pages. */}
        <Suspense key={listKey} fallback={<FeedLoading />}>
          {/* A stream that breaks before the first page arrives shows the same failure as a first page that failed. */}
          <Await resolve={feed} errorElement={<FeedFailed text={FEED_FAILED_TEXT} feed />}>
            {(firstPage) => (
              <InfiniteFeed
                {...firstPage}
                variant="feed"
                now={now}
                emptyText={hideRecruitmentOpinions ? "표시할 피드 컨텐츠가 없어요" : "아직 표시할 피드 컨텐츠가 없어요"}
                failedText={FEED_FAILED_TEXT}
                resetKey={listKey}
                getPageUrl={getPageUrl}
              />
            )}
          </Await>
        </Suspense>
      </PageMain>
    </V2Page>
  );
}
