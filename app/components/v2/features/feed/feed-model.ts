import { formatInstant, parseUtcTimestamp, type UtcIsoString } from "~/lib/date-time";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";
import { messages as feedMessages } from "~/messages/feed/feed";
import type { CommunityPostType, NestedCommunityComment } from "~/models/community";
import { formatRelativePast } from "../comments/CommentThread";

export function getFeedPostTypeLabel(
  postType: CommunityPostType,
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): string {
  const { postTypes } = feedMessages[language];
  return postType in postTypes ? postTypes[postType as keyof typeof postTypes] : postTypes.guide;
}

// The date of a post and whether it was edited after it was published. A post by a curated source is never "edited".
export function getFeedPostTimestamp(
  post: { origin: "user" | "curated"; displayAt: string; updatedAt: string },
  timeZone: string,
) {
  const displayAt = parseUtcTimestamp(post.displayAt);
  return {
    dateTime: displayAt.toISOString(),
    text: formatInstant(post.displayAt, { timeZone }),
    edited: post.origin === "user" && parseUtcTimestamp(post.updatedAt).isAfter(displayAt),
  };
}

// Pickup students show as avatars only. Up to three show in full; from four, two avatars and the rest as "외 N명".
export function getPickupAvatarSummary<T>(students: T[]): { visible: T[]; remainingCount: number } {
  if (students.length <= 3) {
    return { visible: students, remainingCount: 0 };
  }
  return { visible: students.slice(0, 2), remainingCount: students.length - 2 };
}

// The community feed shows a post's age as "9시간 전" for a week, then its date in the display time zone.
export const FEED_RELATIVE_TIME_DAYS = 7;

export function formatFeedPostTime(
  displayAt: string,
  now: UtcIsoString,
  timeZone: string,
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): string {
  const ageMinutes = (parseUtcTimestamp(now).valueOf() - parseUtcTimestamp(displayAt).valueOf()) / 60000;
  if (ageMinutes >= FEED_RELATIVE_TIME_DAYS * 24 * 60) {
    return formatInstant(displayAt, { timeZone });
  }
  return formatRelativePast(displayAt, now, language);
}

// Like `getFeedPostTimestamp`, with the age of the post as the text.
export function getFeedPostRelativeTimestamp(
  post: { origin: "user" | "curated"; displayAt: string; updatedAt: string },
  now: UtcIsoString,
  timeZone: string,
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
) {
  return { ...getFeedPostTimestamp(post, timeZone), text: formatFeedPostTime(post.displayAt, now, timeZone, language) };
}

// The community feed lists pickup students as linked avatars. Up to seven show in full; from eight, five and the rest as
// "외 N명".
export const FEED_PICKUP_FULL_LIMIT = 7;
export const FEED_PICKUP_SHORT_COUNT = 5;

export function getFeedPickupSummary<T>(students: T[]): { visible: T[]; remainingCount: number } {
  if (students.length <= FEED_PICKUP_FULL_LIMIT) {
    return { visible: students, remainingCount: 0 };
  }
  return {
    visible: students.slice(0, FEED_PICKUP_SHORT_COUNT),
    remainingCount: students.length - FEED_PICKUP_SHORT_COUNT,
  };
}

type GroupablePost = {
  origin: "user" | "curated";
  author: { username: string } | null;
  sourceName: string | null;
  postType: CommunityPostType;
};

// A post follows the previous one under one name line when the same person (or the same curated source) wrote both,
// and both have the same type.
export function shouldGroupFeedPosts(post: GroupablePost, previous: GroupablePost | undefined): boolean {
  if (!previous || post.postType !== previous.postType || post.origin !== previous.origin) {
    return false;
  }
  if (post.origin === "curated") {
    return post.sourceName === previous.sourceName;
  }
  return Boolean(post.author && previous.author && post.author.username === previous.author.username);
}

export function groupFeedPosts<T extends GroupablePost>(posts: readonly T[]): T[][] {
  const groups: T[][] = [];
  for (const post of posts) {
    const group = groups.at(-1);
    if (group && shouldGroupFeedPosts(post, group.at(-1))) {
      group.push(post);
    } else {
      groups.push([post]);
    }
  }
  return groups;
}

export function countFeedComments(comments: readonly NestedCommunityComment[]): number {
  return comments.reduce((count, comment) => count + 1 + (comment.subcomments?.length ?? 0), 0);
}

// The newest comments or replies of a post, oldest first, for the preview under it.
export function getLatestFeedComments(
  comments: readonly NestedCommunityComment[],
  count = 2,
): NestedCommunityComment[] {
  return comments
    .flatMap((comment) => [comment, ...(comment.subcomments ?? [])])
    .sort((a, b) => parseUtcTimestamp(a.createdAt).valueOf() - parseUtcTimestamp(b.createdAt).valueOf())
    .slice(-count);
}
