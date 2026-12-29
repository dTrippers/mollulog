import { useCallback } from "react";
import type { LoaderFunctionArgs, MetaFunction, ShouldRevalidateFunction } from "react-router";
import { useLoaderData, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { type FeedPageData, InfiniteFeed } from "~/components/v2/features/feed/InfiniteFeed";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { hasAccountLabel } from "~/domain/account-label";
import { getLogger } from "~/lib/observability.server";
import { metaSiteLanguage, socialMeta } from "~/lib/seo";
import { isTranslatedLanguage, parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { messages as profileMessages } from "~/messages/profile/profile";
import { getCommunityFeedPage } from "~/models/community.server";
import { isCommunityEngagementActionResult } from "~/models/community-engagement";
import { createNameReader } from "~/models/content-namer";
import { getRecruitedStudents } from "~/models/recruited-student";
import { getAllStudents } from "~/models/student";
import { COMMUNITY_FEED_PAGE_SIZE, COMMUNITY_VISIBLE_POST_TYPES } from "~/views/community";
import { enrichCommunityFeedPosts } from "~/views/community.server";
import { toTranslatedHomeFeedPosts } from "~/views/home-translation";
import { getRecruitmentRecordSummary } from "~/views/recruitment-record-summary.server";
import { getRouteSensei } from "./$username._components/route-sensei.server";
import { useUserLayout } from "./$username._components/user-layout";
import { OfficialAccountNotice } from "./$username._index._components/OfficialAccountNotice";
import {
  ProfileRecordSummary,
  type ProfileRecordSummaryData,
} from "./$username._index._components/ProfileRecordSummary";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

function parsePage(request: Request) {
  const url = new URL(request.url);
  const pageParam = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
  return Number.isNaN(pageParam) || pageParam < 1 ? 1 : pageParam;
}

// The feed and the record summary are shown with their own failure state, so their failures are answered as data:
// `fetcher.load` for the next page could not show a thrown error inline.
async function loadFeed(
  env: Env,
  ctx: ExecutionContext,
  logger: ReturnType<typeof getLogger>,
  options: { currentUserId: number | undefined; authorUserId: number; page: number; language: SiteLanguage },
): Promise<FeedPageData> {
  const signedIn = options.currentUserId !== undefined;
  try {
    const feedPage = await getCommunityFeedPage(env, {
      currentUserId: options.currentUserId,
      authorUserId: options.authorUserId,
      postTypes: [...COMMUNITY_VISIBLE_POST_TYPES],
      page: options.page,
      pageSize: COMMUNITY_FEED_PAGE_SIZE,
      ctx,
    });
    const enriched = await enrichCommunityFeedPosts(env, feedPage.items, { ctx, currentUserId: options.currentUserId });
    // A translated page shows the names of the game in its language. The posts themselves stay as written.
    let namesUnavailable = false;
    const { language } = options;
    const translation =
      isTranslatedLanguage(language)
        ? await toTranslatedHomeFeedPosts(env, language, enriched.posts, createNameReader(env, language), ctx, (error) => {
            namesUnavailable = true;
            logger.error("Profile feed names failed to load", error);
          })
        : null;
    return {
      page: feedPage.page,
      totalPages: feedPage.totalPages,
      signedIn,
      studentsByUid: translation ? {} : enriched.studentsByUid,
      posts: translation ?? enriched.posts,
      failed: false,
      ...(namesUnavailable ? { namesUnavailable } : {}),
    };
  } catch (error) {
    logger.error("Profile feed failed to load", error);
    return { page: options.page, totalPages: options.page, signedIn, studentsByUid: {}, posts: [], failed: true };
  }
}

async function loadRecordSummary(
  env: Env,
  logger: ReturnType<typeof getLogger>,
  userId: number,
): Promise<ProfileRecordSummaryData> {
  try {
    return { status: "ready", summary: await getRecruitmentRecordSummary(env, userId) };
  } catch (error) {
    logger.error("Profile recruitment record summary failed to load", error);
    return { status: "failed" };
  }
}

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request, ctx);
  const sensei = await getRouteSensei(env, params, currentUser?.id, { ctx });
  const page = parsePage(request);
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const logger = getLogger(env, ctx, { route: "$username._index" });

  const [recruitedStudents, allReleasedStudents, feed, records] = await Promise.all([
    getRecruitedStudents(env, sensei.id),
    getAllStudents(env),
    loadFeed(env, ctx, logger, { currentUserId: currentUser?.id, authorUserId: sensei.id, page, language }),
    loadRecordSummary(env, logger, sensei.id),
  ]);

  const tierCounts: Record<number, number> = {};
  for (const { tier } of recruitedStudents) {
    tierCounts[tier] = (tierCounts[tier] ?? 0) + 1;
  }

  return {
    sensei: {
      labels: sensei.labels ?? [],
    },
    tierCounts,
    recruitedStudentCount: recruitedStudents.length,
    totalStudentCount: allReleasedStudents.length,
    records,
    feed,
  };
};

export const shouldRevalidate: ShouldRevalidateFunction = ({ actionResult, defaultShouldRevalidate }) => {
  if (isCommunityEngagementActionResult(actionResult)) {
    return false;
  }

  return defaultShouldRevalidate;
};

export const meta: MetaFunction = ({ params, location, matches }) => {
  const language = metaSiteLanguage(matches);
  const t = profileMessages[language];
  const title = t.metaTitle({ username: params.username || "" });
  const description = t.metaDescription({ username: params.username ?? "" });
  return [
    { title },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
  ];
};

export default function UserIndex() {
  const { sensei, tierCounts, recruitedStudentCount, totalStudentCount, records, feed } =
    useLoaderData<typeof loader>();
  const { username } = useUserLayout();
  const [searchParams] = useSearchParams();
  const t = profileMessages[useSiteLanguage()];
  const getPageUrl = useCallback(
    (nextPage: number) => {
      const nextSearchParams = new URLSearchParams(searchParams);
      nextSearchParams.set("page", String(nextPage));
      // `index` targets this screen's loader instead of the user layout's, which has no feed.
      nextSearchParams.set("index", "");
      return `/@${username}?${nextSearchParams.toString()}`;
    },
    [searchParams, username],
  );

  return (
    <div className="flex flex-col gap-v2-section-gap">
      {hasAccountLabel(sensei.labels, "official") ? <OfficialAccountNotice /> : null}
      <ProfileRecordSummary
        username={username}
        tierCounts={tierCounts}
        recruitedCount={recruitedStudentCount}
        totalCount={totalStudentCount}
        records={records}
      />
      <section aria-labelledby="profile-feed" className="flex flex-col gap-v2-block-gap">
        <h2 id="profile-feed" className="text-base font-bold text-v2-fg">
          {t.posts}
        </h2>
        <InfiniteFeed
          {...feed}
          emptyText={t.noPosts}
          resetKey={username}
          getPageUrl={getPageUrl}
          namesNotice={<NamesUnavailableNotice />}
        />
      </section>
    </div>
  );
}
