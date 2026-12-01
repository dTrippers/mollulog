import { getPostgresWalkthroughTimelineLikeSummaries } from "~/db/postgres/walkthrough-timeline-likes";
import type { CommunityFeedPost } from "~/models/community";
import {
  type CommunityFeedStatsRecruitmentGroup,
  type CommunityFeedStatsTimelineContent,
  getRecruitmentFeedStatsByPostUid,
} from "~/models/community-feed.server";
import { renderMarkdownToSafeHtml } from "~/lib/markdown.server";
import { showRecruitmentGroups } from "~/models/non-pickup-students.server";
import { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } from "~/models/recruitment";
import {
  type PageRecruitment,
  pageRecruitmentGroupUids,
  pageRecruitmentList,
  readPageRecruitments,
  readRecruitmentGroupPageIndex,
} from "~/models/recruitment-pages.server";
import { getAllStudentsMap } from "~/models/student";
import { getGradingTagsByGradingUids } from "~/models/student-grading-tag.server";
import { getTimelineContentsByUids } from "~/models/timeline-content.server";
import type { EnrichedCommunityFeedPost } from "~/views/community";

export { COMMUNITY_FEED_PAGE_SIZE, COMMUNITY_VISIBLE_POST_TYPES } from "~/views/community";

export async function enrichCommunityFeedPosts(
  env: Env,
  posts: CommunityFeedPost[],
  options: {
    ctx?: ExecutionContext;
    currentUserId?: number | null;
    includeEngagement?: boolean;
  } = {},
): Promise<{
  posts: EnrichedCommunityFeedPost[];
  studentsByUid: Record<string, { name: string }>;
}> {
  const { ctx, currentUserId, includeEngagement = true } = options;
  const allStudentsMap = await getAllStudentsMap(env, true);
  const contentUids = posts.map((post) => post.subjectContentUid).filter((uid): uid is string => uid !== null);

  const walkthroughUids = posts.flatMap((post) =>
    post.blocks.flatMap((block) => (block.type === "walkthrough_timeline" ? [block.timelineUid] : [])),
  );
  const [timelineContents, gradingTags, walkthroughEngagementByUid] = await Promise.all([
    contentUids.length > 0 ? getTimelineContentsByUids(env, contentUids, { ctx }) : [],
    getGradingTagsByGradingUids(
      env,
      posts.filter((post) => post.postType === "student_review").map((post) => post.uid),
    ),
    includeEngagement
      ? getPostgresWalkthroughTimelineLikeSummaries(env, walkthroughUids, currentUserId, { ctx })
      : Promise.resolve({} as Awaited<ReturnType<typeof getPostgresWalkthroughTimelineLikeSummaries>>),
  ]);

  const timelineContentMap = new Map<string, CommunityFeedStatsTimelineContent>(
    timelineContents.map((content) => [content.uid, content]),
  );
  // The BAQL groups the subject pages show: their confirmed link rows and the forecast periods GL banners confirm.
  const index = timelineContents.length > 0 ? await readRecruitmentGroupPageIndex(env, { ctx }) : null;
  const recruitmentGroupUids = index
    ? [...new Set(timelineContents.flatMap((content) => pageRecruitmentGroupUids(index, content)))]
    : [];
  // A record's pickup count reads the group's "픽업 외 모집 가능" students from MolluLog's lists, not BAQL's.
  const baqlRecruitmentGroups =
    recruitmentGroupUids.length > 0 ? await getRecruitmentGroupsByUids(env, recruitmentGroupUids) : [];
  const recruitmentGroups = await showRecruitmentGroups(env, baqlRecruitmentGroups);
  const recruitmentGroupMap = new Map<string, CommunityFeedStatsRecruitmentGroup>(
    recruitmentGroups.map((group) => [group.uid, group]),
  );
  // A subject's pickups: its BAQL group's, and those of the forecast periods of its page.
  const [recruitmentStatsByPostUid, pages] = await Promise.all([
    getRecruitmentFeedStatsByPostUid(env, posts, {
      allStudentsMap,
      poolStudentsMap: new Map(
        (posts.some((post) => post.postType === "recruitment_result") ? await getRecruitmentPoolStudents(env) : []).map(
          (student) => [student.uid, student],
        ),
      ),
      recruitmentGroupMap,
      timelineContentMap,
    }),
    timelineContents.length > 0
      ? readPageRecruitments(env, timelineContents, new Map(baqlRecruitmentGroups.map((group) => [group.uid, group])), {
          ctx,
        })
      : new Map<string, PageRecruitment>(),
  ]);

  return {
    studentsByUid: Object.fromEntries(
      Object.entries(allStudentsMap).map(([uid, student]) => [
        uid,
        {
          name: student.name,
        },
      ]),
    ),
    posts: posts.map((post) => {
      const walkthroughBlock = post.blocks.find((block) => block.type === "walkthrough_timeline");
      const walkthroughEngagement = walkthroughBlock ? walkthroughEngagementByUid[walkthroughBlock.timelineUid] : null;
      const likeTarget = walkthroughBlock
        ? { uid: walkthroughBlock.timelineUid, action: `/api/timelines/${walkthroughBlock.timelineUid}/likes` }
        : post.postType === "guide" || post.postType === "youtube_video"
          ? { uid: post.uid, action: `/api/community/posts/${post.uid}/likes` }
          : null;

      return {
        ...post,
        blocks: post.blocks.map((block) =>
          block.type === "markdown" ? { ...block, html: renderMarkdownToSafeHtml(block.text) } : block,
        ),
        liked: walkthroughEngagement?.liked ?? post.liked,
        likeCount: walkthroughEngagement?.likeCount ?? post.likeCount,
        likeTarget,
        tags: gradingTags[post.uid]?.map((tag) => tag.tagValue) ?? [],
        subjectStudentName: post.subjectStudentUid ? (allStudentsMap[post.subjectStudentUid]?.name ?? null) : null,
        subjectContentName: post.subjectContentUid
          ? (timelineContentMap.get(post.subjectContentUid)?.name ?? null)
          : null,
        subjectContentType: post.subjectContentUid
          ? (timelineContentMap.get(post.subjectContentUid)?.contentType ?? null)
          : null,
        recruitmentStats: recruitmentStatsByPostUid.get(post.uid) ?? null,
        pickupStudents: post.subjectContentUid
          ? (() => {
              const subjectContent = timelineContentMap.get(post.subjectContentUid);
              return pageRecruitmentList(
                pages.get(post.subjectContentUid),
                subjectContent?.recruitmentGroupStudentUids ?? null,
              )
                .filter(
                  (recruitment) => recruitment.pickup && recruitment.recruitmentType !== "given" && recruitment.student,
                )
                .map((recruitment) => ({
                  uid: recruitment.student?.uid ?? "",
                  name: recruitment.student?.name ?? recruitment.studentName,
                }));
            })()
          : [],
      };
    }),
  };
}
