import { Suspense, useCallback, useState } from "react";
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
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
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
    currentUser: Awaited<ReturnType<typeof getActiveSensei>>;
    postTypes: CommunityVisiblePostType[];
    page: number;
    hideRecruitmentOpinions: boolean;
  },
): Promise<FeedPageData> {
  const currentUserId = options.currentUser?.id;
  const signedIn = currentUserId !== undefined;
  try {
    const feedPage = await getCommunityFeedPage(env, {
      currentUserId,
      postTypes: options.postTypes,
      youtubeChannelKey: "kr",
      page: options.page,
      pageSize: COMMUNITY_FEED_PAGE_SIZE,
      hideRecruitmentOpinions: options.hideRecruitmentOpinions,
      ctx,
    });
    const enriched = await enrichCommunityFeedPosts(env, feedPage.items, { ctx, currentUserId });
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
    return failedFeedPage(options.page, signedIn);
  }
}

function failedFeedPage(page: number, signedIn: boolean): FeedPageData {
  return { page, totalPages: page, signedIn, studentsByUid: {}, posts: [], failed: true };
}

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request);
  const searchParams = new URL(request.url).searchParams;
  const postTypes = parseSelectedPostTypes(searchParams);
  const page = parseFeedPage(searchParams);
  const logger = getLogger(env, ctx, { route: "community" });
  // Whether the viewer hides recruitment results decides which chips there are, so it is read before the page draws. When
  // it cannot be read, the feed has failed: the posts are not queried with a guessed setting.
  const hideRecruitmentOpinions = await getHideRecruitmentOpinions(env, currentUser, { ctx }).catch(
    (error: unknown) => {
      logger.error("Community feed failed to read the recruitment setting", error);
      return null;
    },
  );

  return {
    postTypes,
    hideRecruitmentOpinions,
    now: nowUtcIso(),
    // Not awaited: the page and its filter draw first, and the list streams in behind a loading state.
    feed:
      hideRecruitmentOpinions === null
        ? Promise.resolve(failedFeedPage(page, currentUser !== null))
        : loadFeed(env, ctx, logger, {
            currentUser,
            postTypes: getFeedQueryPostTypes(postTypes, { recruitmentResultsVisible: !hideRecruitmentOpinions }),
            page,
            hideRecruitmentOpinions,
          }),
  };
};

// The approved prototype draws six placeholder posts for a first load and four after a type switch.
const FIRST_LOAD_ROWS = 6;
const TYPE_SWITCH_ROWS = 4;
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
    return {
      postTypes: parseSelectedPostTypes(searchParams),
      hideRecruitmentOpinions: null,
      now: nowUtcIso(),
      feed: Promise.resolve(failedFeedPage(parseFeedPage(searchParams), false)),
    };
  }
};

// A like or a comment does not load the list again. When it is answered while another type is loading, though, the router
// finishes that navigation with this revalidation, so the new address must load or it would show the previous list.
export const shouldRevalidate: ShouldRevalidateFunction = ({
  actionResult,
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}) => {
  if (isCommunityEngagementActionResult(actionResult) && currentUrl.href === nextUrl.href) {
    return false;
  }

  return defaultShouldRevalidate;
};

export const meta: MetaFunction = ({ location, matches }) => {
  const title = "피드 | 몰루로그";
  const description = "선생님들의 학생 평가, 이벤트 의견, 모집 결과와 공략/타임라인을 확인해 보세요.";
  return [
    { title: pageDocumentTitle(title, { location, matches }) },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

export default function CommunityPage() {
  const { postTypes, hideRecruitmentOpinions, now, feed } = useLoaderData<typeof loader>();
  // A load that failed does not know the setting: the chips stay as they were.
  const [knownHide, setKnownHide] = useState(hideRecruitmentOpinions);
  if (hideRecruitmentOpinions !== null && hideRecruitmentOpinions !== knownHide) {
    setKnownHide(hideRecruitmentOpinions);
  }
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const getPageUrl = useCallback((nextPage: number) => buildFeedPageUrl(searchParams, nextPage), [searchParams]);

  const listKey = `${location.pathname}${location.search}`;
  // The list this screen opened with is a first load; once another list has been picked on it, every load is a switch.
  const [listState, setListState] = useState({ key: listKey, switched: false });
  if (listState.key !== listKey) {
    setListState({ key: listKey, switched: true });
  }
  const loadingRows = listState.switched || listState.key !== listKey ? TYPE_SWITCH_ROWS : FIRST_LOAD_ROWS;

  return (
    // centered: the approved prototype centres the feed's column; the reading width otherwise left-aligns a page.
    <V2Page width="reading" centered>
      <PageHeader title="피드" />
      <PageToolbar>
        <FeedTypeChips selected={postTypes} recruitmentResultsVisible={knownHide === false} />
      </PageToolbar>
      <PageMain>
        {/* A new address (another type) is another list: it shows its own loading state and its own loaded pages. */}
        <Suspense key={listKey} fallback={<FeedLoading count={loadingRows} />}>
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
