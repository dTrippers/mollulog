import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { ArrowTopRightOnSquareIcon, UserGroupIcon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { SenseiAvatar } from "~/components/v2/features/comments/SenseiAvatar";
import { ContentName } from "~/components/v2/features/futures/ContentName";
import { GradingTagIcon } from "~/components/v2/features/students/GradingTagIcon";
import StudentPortrait from "~/components/v2/features/students/StudentPortrait";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { formatInstant, type UtcIsoString } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { type StudentGradingTagValue, sortStudentGradingTags } from "~/models/student-grading-tag";
import type { HomeYoutubeChannelSection, YoutubeChannelKey } from "~/models/youtube";
import type { EnglishHomeFeedPost } from "~/views/home-english";
import { HomeEmpty, HomeFailureBlock, HomeSection } from "./HomePrimitives";

export type HomeFeedState = { status: "success"; posts: EnglishHomeFeedPost[] } | { status: "error" };

export type HomeYoutubeState = { status: "success"; sections: HomeYoutubeChannelSection[] } | { status: "error" };

export type HomeYoutubeChannelLink = { key: YoutubeChannelKey; url: string };

const messages = defineMessages({
  ko: {
    channels: { kr: "한국 공식 채널", jp: "일본 공식 채널" } satisfies Record<YoutubeChannelKey, string>,
    postTypes: { student_review: "학생 평가", event_opinion: "이벤트 의견", walkthrough_timeline: "공략/타임라인" },
    otherPostType: "공략",
    tags: {
      performance: "성능이 강해요",
      universal: "범용적으로 활약해요",
      growth: "저성급으로 충분해요",
      love: "애정해요",
    },
    studentInfo: (name: string) => `${name} 정보`,
    pickupTargets: "픽업 대상",
    others: (count: number) => `외 ${count}명`,
    usedStudents: (count: number) => `학생 ${count}명`,
    profile: (username: string) => `@${username} 프로필`,
    unknownAuthor: "알 수 없음",
    feed: "최근 피드",
    feedFailed: "최근 피드를 불러오지 못했어요",
    noFeed: "최근 피드가 없어요",
    more: "더 보기",
    videos: "공식 유튜브 최근 영상",
    videosFailed: "최근 영상을 불러오지 못했어요",
    noVideos: "최근 영상이 없어요",
    jpServer: "일본 서버",
    krServer: "한국 서버",
    newWindow: "새 창",
  },
  en: {
    channels: { kr: "Official Korean Channel", jp: "Official Japanese Channel" },
    postTypes: {
      student_review: "Student Review",
      event_opinion: "Event Opinion",
      walkthrough_timeline: "Strategy / Timeline",
    },
    otherPostType: "Strategy",
    tags: { performance: "Strong performer", universal: "Versatile", growth: "Good at low stars", love: "Love them" },
    studentInfo: (name: string) => `About ${name}`,
    pickupTargets: "Pick-Up",
    others: (count: number) => `+${count} more`,
    usedStudents: (count: number) => (count === 1 ? "1 student" : `${count} students`),
    profile: (username: string) => `@${username}'s profile`,
    unknownAuthor: "Unknown",
    feed: "Recent Feed",
    feedFailed: "Couldn't load the recent feed",
    noFeed: "There are no recent posts",
    more: "See more",
    videos: "Latest Official YouTube Videos",
    videosFailed: "Couldn't load the latest videos",
    noVideos: "There are no recent videos",
    jpServer: "Japanese server",
    krServer: "Korean server",
    newWindow: " (opens in a new window)",
  },
});

// The item's target follows the existing community feed: an event opinion opens its event, a student review opens its
// student, and a walkthrough opens its timeline. The item has no link when the post has no such target.
function feedItemHref(post: EnglishHomeFeedPost): string | null {
  if (post.postType === "event_opinion" && post.subjectContentUid) {
    return post.subjectContentType === "live"
      ? `/lives/${post.subjectContentUid}`
      : `/events/${post.subjectContentUid}`;
  }
  if (post.postType === "student_review" && post.subjectStudentUid) {
    return `/students/${post.subjectStudentUid}`;
  }
  if (post.postType === "walkthrough_timeline") {
    const timeline = post.blocks.find((block) => block.type === "walkthrough_timeline");
    return timeline && "timelineUid" in timeline ? `/timelines/${timeline.timelineUid}` : null;
  }
  return null;
}

function FeedStudentImage({
  uid,
  name,
  nameLanguage,
  showName = false,
}: {
  uid: string;
  name: string;
  nameLanguage?: string;
  showName?: boolean;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <Link
      to={`/students/${uid}`}
      aria-label={t.studentInfo(name)}
      lang={nameLanguage}
      title={name}
      className="inline-flex min-w-0 items-center gap-1.5 rounded-sm hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
    >
      <StudentPortrait uid={uid} className="size-6 rounded-full object-cover" />
      {showName ? <span className="truncate">{name}</span> : null}
    </Link>
  );
}

// The subject follows the existing feed: a student portrait and name, or an event line followed by pickup portraits.
function feedContext(post: EnglishHomeFeedPost, language: SiteLanguage): ReactNode {
  const t = messages[language];
  if (post.postType === "student_review") {
    return post.subjectStudentUid && post.subjectStudentName ? (
      <FeedStudentImage
        uid={post.subjectStudentUid}
        name={post.subjectStudentName}
        nameLanguage={post.subjectStudentNameLanguage}
        showName
      />
    ) : null;
  }
  if (post.postType === "event_opinion" || post.postType === "recruitment_result") {
    const students = post.pickupStudents ?? [];
    const visibleStudents = students.slice(0, students.length > 7 ? 5 : students.length);
    const remainingCount = students.length - visibleStudents.length;
    return post.subjectContentName || visibleStudents.length > 0 ? (
      <div className="flex min-w-0 flex-col gap-1">
        {post.subjectContentName ? (
          post.subjectContentUid ? (
            <Link
              to={
                post.subjectContentType === "live"
                  ? `/lives/${post.subjectContentUid}`
                  : `/events/${post.subjectContentUid}`
              }
              className="inline-flex min-w-0 items-center gap-1.5 hover:text-v2-fg v2-interaction-transition"
            >
              <UserGroupIcon aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">
                <ContentName name={post.subjectContentName} segments={post.subjectContentNameSegments} />
              </span>
            </Link>
          ) : (
            <span className="truncate">
              <ContentName name={post.subjectContentName} segments={post.subjectContentNameSegments} />
            </span>
          )
        ) : null}
        {visibleStudents.length > 0 ? (
          <span className="flex flex-wrap items-center gap-1">
            <span>{t.pickupTargets}</span>
            {visibleStudents.map((student) => (
              <FeedStudentImage
                key={student.uid}
                uid={student.uid}
                name={student.name}
                nameLanguage={student.nameLanguage}
              />
            ))}
            {remainingCount > 0 ? <span>{t.others(remainingCount)}</span> : null}
          </span>
        ) : null}
      </div>
    ) : null;
  }
  if (post.postType === "walkthrough_timeline") {
    const timeline = post.blocks.find((block) => block.type === "walkthrough_timeline");
    if (timeline?.type !== "walkthrough_timeline") {
      return null;
    }
    const terms = gameTerms[language];
    return [
      terms.terrain[timeline.terrain],
      `${terms.defenseType[timeline.defenseType]} ${terms.difficulty[timeline.maxDifficulty]}`,
      t.usedStudents(timeline.usedStudentUids.length),
    ].join(" · ");
  }
  return null;
}

// Markdown syntax removed for the two-line preview: links keep their text, and heading, quote, list, and emphasis marks go.
export function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[`*~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// The body is the first text block: plaintext as written, markdown as plain text. Other blocks are not previewed.
function feedBody(post: EnglishHomeFeedPost): string | null {
  for (const block of post.blocks) {
    if (block.type === "plaintext" && block.text.trim().length > 0) {
      return block.text.trim();
    }
    if (block.type === "markdown" && block.text.trim().length > 0) {
      const text = markdownToPlainText(block.text);
      return text.length > 0 ? text : null;
    }
  }
  return null;
}

// A student review's grading tags, each with its icon, as on the feed page. They follow the body, or stand alone when the
// review has no text.
function FeedGradingTags({ tags }: { tags: StudentGradingTagValue[] }) {
  const t = messages[useSiteLanguage()];
  return (
    <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
      {sortStudentGradingTags(tags).map((tag) => (
        <li key={tag} className="inline-flex items-center gap-1 text-xs leading-4 text-v2-fg-tertiary">
          <GradingTagIcon tag={tag} size="xs" />
          {t.tags[tag]}
        </li>
      ))}
    </ul>
  );
}

// As in the existing feed preview, the author avatar stays beside the author, subject, and body column.
function FeedItem({ post, timeZone }: { post: EnglishHomeFeedPost; timeZone: string }) {
  const language = useSiteLanguage();
  const t = messages[language];
  // What users write stays as written, which on this site is Korean.
  const writtenLang = language === "en" ? "ko" : undefined;
  const href = feedItemHref(post);
  const context = feedContext(post, language);
  const body = feedBody(post);
  return (
    <li className="flex min-w-0 items-start gap-2.5 rounded-md px-2 py-2.5 hover:bg-v2-hover v2-interaction-transition">
      {post.author ? (
        <Link
          to={`/@${post.author.username}`}
          aria-label={t.profile(post.author.username)}
          className="shrink-0 hover:opacity-80 v2-interaction-transition"
        >
          <SenseiAvatar profileStudentId={post.author.profileStudentId} labels={post.author.labels} />
        </Link>
      ) : (
        <span className="size-8 shrink-0" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 text-xs leading-4">
          {post.author ? (
            <Link
              to={`/@${post.author.username}`}
              className="min-w-0 truncate text-xs font-semibold text-v2-fg underline decoration-transparent hover:decoration-current v2-interaction-transition"
            >
              @{post.author.username}
            </Link>
          ) : (
            <span className="min-w-0 truncate text-xs font-semibold text-v2-fg">{t.unknownAuthor}</span>
          )}
          <span className="text-v2-fg-tertiary">
            {(t.postTypes as Record<string, string>)[post.postType] ?? t.otherPostType}
          </span>
          <span aria-hidden="true" className="text-v2-fg-tertiary">
            ·
          </span>
          <time dateTime={post.displayAt} className="text-v2-fg-tertiary tabular-nums">
            {formatInstant(post.displayAt as UtcIsoString, { timeZone, format: "MM/DD" })}
          </time>
        </div>
        {context ? <div className="mt-1 text-xs leading-4 text-v2-fg-tertiary">{context}</div> : null}
        {post.title || body ? (
          <div lang={writtenLang} className="mt-2 flex min-w-0 flex-col gap-0.5">
            {post.title ? (
              href ? (
                <Link
                  to={href}
                  className="text-sm leading-5 font-semibold text-v2-fg underline decoration-transparent line-clamp-2 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
                >
                  {post.title}
                </Link>
              ) : (
                <p className="text-sm leading-5 font-semibold text-v2-fg line-clamp-2">{post.title}</p>
              )
            ) : null}
            {body ? (
              href ? (
                <Link
                  to={href}
                  className="text-sm leading-5 text-v2-fg-secondary line-clamp-2 hover:text-v2-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
                >
                  {body}
                </Link>
              ) : (
                <p className="text-sm leading-5 text-v2-fg-secondary line-clamp-2">{body}</p>
              )
            ) : null}
          </div>
        ) : null}
        {post.postType === "student_review" && post.tags && post.tags.length > 0 ? (
          <FeedGradingTags tags={post.tags} />
        ) : null}
      </div>
    </li>
  );
}

export function HomeFeedBlock({
  feed,
  timeZone,
  onRetry,
}: {
  feed: HomeFeedState;
  timeZone: string;
  onRetry: () => void;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <HomeSection id="home-feed" title={t.feed}>
      {feed.status === "error" ? (
        <HomeFailureBlock message={t.feedFailed} onRetry={onRetry} />
      ) : feed.posts.length === 0 ? (
        <HomeEmpty>{t.noFeed}</HomeEmpty>
      ) : (
        <div className="rounded-lg bg-v2-surface p-2">
          <ul className="flex flex-col gap-0.5">
            {feed.posts.map((post) => (
              <FeedItem key={post.uid} post={post} timeZone={timeZone} />
            ))}
          </ul>
          <Link
            to="/community"
            className="mt-1 flex min-h-v2-row-min items-center justify-center gap-0.5 rounded-md text-sm text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
          >
            {t.more}
            <ChevronRightIcon aria-hidden="true" className="size-4" />
          </Link>
        </div>
      )}
    </HomeSection>
  );
}

export function HomeYoutubeBlock({
  youtube,
  timeZone,
  onRetry,
}: {
  youtube: HomeYoutubeState;
  timeZone: string;
  onRetry: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const videos =
    youtube.status === "success"
      ? youtube.sections
          .flatMap((section) => section.videos.map((video) => ({ ...video, channelKey: section.channelKey })))
          .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
          .slice(0, 3)
      : [];
  return (
    <HomeSection id="home-youtube" title={t.videos}>
      {youtube.status === "error" ? (
        <HomeFailureBlock message={t.videosFailed} onRetry={onRetry} />
      ) : videos.length === 0 ? (
        <HomeEmpty>{t.noVideos}</HomeEmpty>
      ) : (
        <ul className="flex flex-col rounded-lg bg-v2-surface p-1.5">
          {videos.map((video) => (
            <li key={`${video.channelKey}-${video.id}`}>
              <a
                href={video.url}
                target="_blank"
                rel="noreferrer"
                className="flex min-w-0 gap-3 rounded-md p-2 hover:bg-v2-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
              >
                <img
                  src={video.thumbnailUrl}
                  alt=""
                  loading="lazy"
                  className="aspect-video w-24 shrink-0 self-start rounded-md bg-v2-inset object-cover"
                />
                <div className="flex min-w-0 flex-col gap-1">
                  <p
                    lang={language === "en" ? (video.channelKey === "jp" ? "ja" : "ko") : undefined}
                    className="text-sm leading-5 font-semibold text-v2-fg line-clamp-2"
                  >
                    {video.title}
                  </p>
                  <p className="text-xs leading-4 text-v2-fg-tertiary tabular-nums">
                    {formatInstant(video.publishedAt as UtcIsoString, { timeZone, format: "YYYY/MM/DD" })}
                    {" · "}
                    {video.channelKey === "jp" ? t.jpServer : t.krServer}
                    {video.isShorts ? " · Shorts" : null}
                  </p>
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}

// The official channel links are always shown: they come from the static channel configuration, not from the videos. Each
// opens in a new window, which the hidden 새 창 text tells screen reader users.
export function HomeChannelLinks({ channels }: { channels: HomeYoutubeChannelLink[] }) {
  const t = messages[useSiteLanguage()];
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-2 px-1 text-xs text-v2-fg-tertiary">
      {channels.map((channel) => (
        <li key={channel.key}>
          <a
            href={channel.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 rounded-sm hover:text-v2-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
          >
            <ArrowTopRightOnSquareIcon aria-hidden="true" className="size-3" />
            {t.channels[channel.key]}
            <span className="sr-only">{t.newWindow}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
