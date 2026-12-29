import { ChatBubbleLeftEllipsisIcon, ExclamationCircleIcon, LockClosedIcon, PlayIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useFetcher } from "react-router";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { nowUtcIso, type UtcIsoString } from "~/lib/date-time";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { messages as STUDENT_GRADING_TAG_LABELS } from "~/messages/student-detail/student-grading-tag-labels";
import { messages as feedMessages } from "~/messages/feed/feed";
import { messages as likeFailureMessages } from "~/messages/common/like-failure";
import type { NestedCommunityComment } from "~/models/community";
import type { CommunityEngagementActionResult } from "~/models/community-engagement";
import type { NestedComment } from "~/models/content";
import { sortStudentGradingTags } from "~/models/student-grading-tag";
import type { EnrichedCommunityFeedPost, EnrichedCommunityPostBlock } from "~/views/community";
import type { TranslatedHomeFeedPost } from "~/views/home-translation";
import { v2FocusRing } from "../../layout/styles";
import { Button } from "../../primitives/Button";
import { ForeignText } from "../../primitives/ForeignText";
import { MarkdownContent } from "../../primitives/MarkdownContent";
import { CommentComposer, type CommentVisibility } from "../comments/CommentComposer";
import { type CommentSaveFailure, CommentThread } from "../comments/CommentThread";
import { SenseiAvatar } from "../comments/SenseiAvatar";
import { GradingTagIcon } from "../students/GradingTagIcon";
import {
  EventAttachment,
  type FeedPostVariant,
  StudentAttachment,
  VideoAttachment,
  WalkthroughAttachment,
} from "./FeedAttachments";
import { FeedLikeButton } from "./FeedLikeButton";
import {
  countFeedComments,
  getFeedPostRelativeTimestamp,
  getFeedPostTimestamp,
  getFeedPostTypeLabel,
  getLatestFeedComments,
} from "./feed-model";

// A post of an English page carries the language of each name that has no English one.
export type FeedPostItem = EnrichedCommunityFeedPost &
  Partial<Pick<TranslatedHomeFeedPost, "subjectContentNameSegments" | "subjectStudentNameLanguage">> & {
    pickupStudents: TranslatedHomeFeedPost["pickupStudents"];
  };
export type FeedStudentsByUid = Record<string, { name: string }>;
export type { FeedPostVariant } from "./FeedAttachments";

function toThreadComments(comments: NestedCommunityComment[]): NestedComment[] {
  return comments.map((comment) => ({
    ...comment,
    pinned: false,
    subcomments: comment.subcomments ? toThreadComments(comment.subcomments) : undefined,
  }));
}

function displayYoutubeTitle(title: string): string {
  return title.replace(/^\s*\[블루 아카이브\]\s*/, "").trim();
}

function youtubeWatchUrl(block: Extract<EnrichedCommunityPostBlock, { type: "youtube" }>, sourceUrl: string | null) {
  const url = sourceUrl ?? `https://www.youtube.com/watch?v=${block.youtubeId}`;
  if (!block.startAt) return url;
  return `${url}${url.includes("?") ? "&" : "?"}${new URLSearchParams({ t: `${block.startAt}s` }).toString()}`;
}

function youtubeThumbnailUrl(post: FeedPostItem): string | null {
  const thumbnailUrl = post.sourceMetadata.thumbnailUrl;
  return typeof thumbnailUrl === "string" && thumbnailUrl.length > 0 ? thumbnailUrl : null;
}

// Who the feed names for a post: a person, or the curated source ("공식 유튜브" for the official videos).
function feedAuthorName(post: FeedPostItem, language: SiteLanguage): string {
  const t = feedMessages[language];
  if (post.author) return `@${post.author.username}`;
  if (post.postType === "youtube_video") return t.officialYoutube;
  if (post.origin === "curated") return post.sourceName ?? t.curation;
  return t.unknownAuthor;
}

function FailureLine({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p role="alert" className={cn("mt-2 flex items-center gap-1 text-[0.78125rem] text-v2-danger", className)}>
      <ExclamationCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

// 수정됨 and 비공개 of one post. In a run of posts by the same person each post carries its own.
function FeedPostMarks({ edited, isPrivate, className }: { edited: boolean; isPrivate: boolean; className?: string }) {
  const t = feedMessages[useSiteLanguage()];
  if (!edited && !isPrivate) {
    return null;
  }
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      {edited ? <span>{t.edited}</span> : null}
      {edited && isPrivate ? <span aria-hidden="true">·</span> : null}
      {isPrivate ? (
        <span className="inline-flex items-center gap-0.5">
          <LockClosedIcon className="size-3.5" aria-hidden="true" />
          {t.private}
        </span>
      ) : null}
    </span>
  );
}

// One post's content: its subject, text, attachment, reactions, and comments. The profile and the feed share it; the
// feed's variant has the larger rhythm, the comment preview, and the pill buttons.
function FeedPostContent({
  post,
  signedIn,
  studentsByUid,
  variant,
  now,
  nameLineMarks,
  hiddenAuthorLine,
}: {
  post: FeedPostItem;
  signedIn: boolean;
  studentsByUid: FeedStudentsByUid;
  variant: FeedPostVariant;
  now: UtcIsoString | null;
  // Where this post's 수정됨 and 비공개 show: on the name line (the first post of a group, drawn by the group) or at the
  // end of the subject or title row.
  nameLineMarks: boolean;
  // Names the author for a screen reader on a post that has no name line of its own.
  hiddenAuthorLine?: string;
}) {
  const feed = variant === "feed";
  const timeZone = useDisplayTimeZone();
  const { showSignIn } = useSignIn();
  const language = useSiteLanguage();
  const t = feedMessages[language];
  const userTextLang = language === "ko" ? undefined : "ko";
  const commentFetcher = useFetcher<CommunityEngagementActionResult>();
  const [comments, setComments] = useState(post.comments);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [likeFailed, setLikeFailed] = useState(false);
  const [commentFailure, setCommentFailure] = useState<{
    token: number;
    mode: CommentSaveFailure["mode"] | "create" | "delete";
    commentUid: string;
    body: string;
    visibility: CommentVisibility;
  } | null>(null);
  const lastSubmitRef = useRef<{
    mode: "create" | "reply" | "update" | "delete";
    commentUid: string;
    body: string;
    visibility: CommentVisibility;
  } | null>(null);
  const failureCounterRef = useRef(0);
  const canComment =
    post.postType === "event_opinion" || post.postType === "youtube_video" || post.postType === "recruitment_result";
  const likeTarget = post.likeTarget;
  const commentCount = useMemo(() => countFeedComments(comments), [comments]);
  const threadComments = useMemo(() => toThreadComments(comments), [comments]);
  const latestComments = useMemo(() => getLatestFeedComments(comments), [comments]);
  const timestamp =
    feed && now ? getFeedPostRelativeTimestamp(post, now, timeZone, language) : getFeedPostTimestamp(post, timeZone);
  const isPrivate = post.visibility === "private";
  const onLikeFailedChange = useCallback((failed: boolean) => setLikeFailed(failed), []);

  useEffect(() => {
    setComments(post.comments);
  }, [post.comments]);

  useEffect(() => {
    const result = commentFetcher.data;
    if (!result) {
      return;
    }
    if (result.kind === "communityPostCommentsChanged") {
      setComments(result.comments);
      setCommentFailure(null);
    } else if (result.kind === "communityEngagementFailed" && lastSubmitRef.current) {
      failureCounterRef.current += 1;
      setCommentFailure({ token: failureCounterRef.current, ...lastSubmitRef.current });
    }
  }, [commentFetcher.data]);

  const submitComment = (data: {
    action: "create" | "createSubcomment" | "update" | "delete";
    body?: string;
    visibility?: CommentVisibility;
    parentCommentUid?: string;
    commentUid?: string;
  }) => {
    lastSubmitRef.current = {
      mode: data.action === "createSubcomment" ? "reply" : data.action,
      commentUid: data.parentCommentUid ?? data.commentUid ?? "",
      body: data.body ?? "",
      visibility: data.visibility ?? "public",
    };
    setCommentFailure(null);
    commentFetcher.submit(data, {
      action: `/api/community/posts/${post.uid}/comments`,
      method: "post",
      encType: "application/json",
    });
  };

  const submitting = commentFetcher.state !== "idle";
  const marks = feed ? <FeedPostMarks edited={timestamp.edited} isPrivate={isPrivate} /> : null;
  const rowMarks = feed && !nameLineMarks ? marks : null;
  const hasEventSubject =
    (post.postType === "event_opinion" || post.postType === "recruitment_result") && Boolean(post.subjectContentUid);
  const studentName = post.subjectStudentUid
    ? (post.subjectStudentName ?? studentsByUid[post.subjectStudentUid]?.name ?? null)
    : null;
  const hasStudentSubject = post.postType === "student_review" && Boolean(post.subjectStudentUid);
  const eventAttachment =
    hasEventSubject && post.subjectContentUid && (feed || post.subjectContentName) ? (
      <EventAttachment
        contentUid={post.subjectContentUid}
        contentType={post.subjectContentType}
        name={post.subjectContentName}
        nameSegments={post.subjectContentNameSegments}
        pickupStudents={post.pickupStudents}
        variant={variant}
        trailing={rowMarks}
      />
    ) : null;
  const studentAttachment =
    hasStudentSubject && post.subjectStudentUid && (studentName || feed) ? (
      <StudentAttachment
        uid={post.subjectStudentUid}
        name={studentName ?? t.studentInfo}
        nameLanguage={studentName ? post.subjectStudentNameLanguage : undefined}
        variant={variant}
        trailing={rowMarks}
      />
    ) : null;
  const isVideo = post.postType === "youtube_video";
  const walkthroughTitleRow = feed && post.postType === "walkthrough_timeline" && Boolean(post.title);
  // A post whose row for the marks does not exist (no subject, not a video, no title) shows them on a line of their own.
  const marksOnOwnLine = Boolean(rowMarks) && !eventAttachment && !studentAttachment && !walkthroughTitleRow;

  const commentFailureInThread =
    commentFailure && (commentFailure.mode === "reply" || commentFailure.mode === "update")
      ? ({
          token: commentFailure.token,
          mode: commentFailure.mode,
          commentUid: commentFailure.commentUid,
          body: commentFailure.body,
          visibility: commentFailure.visibility,
          message: t.commentFailed,
        } satisfies CommentSaveFailure)
      : null;
  const commentFailureAtComposer =
    commentFailure && (commentFailure.mode === "create" || commentFailure.mode === "delete") ? commentFailure : null;

  const actionButtonClassName = (open: boolean) =>
    feed
      ? cn(
          "inline-flex h-8 min-w-14 cursor-pointer items-center gap-1.5 rounded-full pr-3.5 pl-3 text-[0.8125rem] font-semibold tabular-nums hover:bg-v2-filled-hover hover:text-v2-fg v2-interaction-transition",
          open ? "bg-v2-filled-hover text-v2-fg" : "bg-v2-inset text-v2-fg-secondary",
          v2FocusRing,
        )
      : cn(
          "-ml-1.5 inline-flex min-h-7 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-[0.8125rem] tabular-nums hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
          open ? "text-v2-fg" : "text-v2-fg-tertiary",
          v2FocusRing,
        );

  return (
    <div className={cn("min-w-0", feed && "relative")}>
      {hiddenAuthorLine ? <p className="sr-only">{hiddenAuthorLine}</p> : null}
      {eventAttachment}
      {studentAttachment}
      {marksOnOwnLine ? <p className="mt-1 text-[0.78125rem] leading-6 text-v2-fg-tertiary">{rowMarks}</p> : null}

      {post.postType === "recruitment_result" && post.recruitmentStats ? (
        <p
          className={cn(
            "flex flex-wrap items-baseline gap-x-3 text-xs text-v2-fg-tertiary tabular-nums",
            feed ? "mt-1 gap-x-3.5" : "mt-1",
          )}
        >
          <span>
            {t.totalPulls}{" "}
            <b className="font-semibold text-v2-fg">
              {post.recruitmentStats.totalTrial === null
                ? t.notEntered
                : t.pulls({ count: post.recruitmentStats.totalTrial.toLocaleString(NUMBER_LOCALES[language]) })}
            </b>
          </span>
          <span>
            ★3{" "}
            <b className="font-semibold text-v2-fg">
              {t.obtained({ count: post.recruitmentStats.tier3Count.toLocaleString(NUMBER_LOCALES[language]) })}
            </b>
          </span>
          <span>
            {t.pickup}{" "}
            <b className="font-semibold text-v2-fg">
              {t.obtained({ count: post.recruitmentStats.pickupCount.toLocaleString(NUMBER_LOCALES[language]) })}
            </b>
          </span>
        </p>
      ) : null}

      {post.title ? (
        <div className={cn(walkthroughTitleRow && "flex items-baseline gap-2")}>
          <h3
            className={cn(
              "text-v2-fg font-bold",
              feed ? "mt-1.5 flex-1 text-[0.9375rem] leading-normal" : "mt-1 text-base leading-[1.4]",
            )}
          >
            <ForeignText>{isVideo ? displayYoutubeTitle(post.title) : post.title}</ForeignText>
          </h3>
          {walkthroughTitleRow ? (
            <span className="shrink-0 text-[0.78125rem] font-normal text-v2-fg-tertiary">{rowMarks}</span>
          ) : null}
        </div>
      ) : null}

      {post.blocks.map((block, index) => {
        if (block.type === "plaintext") {
          return block.text.trim().length === 0 ? null : (
            <p
              // biome-ignore lint/suspicious/noArrayIndexKey: blocks have no id and never reorder
              key={`${block.type}-${index}`}
              className={cn(
                "text-v2-fg break-keep whitespace-pre-wrap [overflow-wrap:anywhere]",
                feed ? "mt-1.5 text-[0.9375rem] leading-[1.6]" : "mt-1 text-[0.9375rem] leading-[1.6]",
                post.postType === "walkthrough_timeline" && "line-clamp-2",
              )}
            >
              <ForeignText>{block.text}</ForeignText>
            </p>
          );
        }
        if (block.type === "markdown") {
          return block.text.trim().length === 0 ? null : (
            // biome-ignore lint/suspicious/noArrayIndexKey: blocks have no id and never reorder
            <div key={`${block.type}-${index}`} className={feed ? "mt-1.5" : "mt-1"} lang={userTextLang}>
              <MarkdownContent html={block.html} headingLevel={3} />
            </div>
          );
        }
        if (block.type === "walkthrough_timeline") {
          // biome-ignore lint/suspicious/noArrayIndexKey: blocks have no id and never reorder
          return <WalkthroughAttachment key={`${block.type}-${index}`} block={block} variant={variant} />;
        }
        if (block.type === "youtube") {
          return (
            <VideoAttachment
              // biome-ignore lint/suspicious/noArrayIndexKey: blocks have no id and never reorder
              key={`${block.type}-${index}`}
              href={youtubeWatchUrl(block, post.sourceUrl)}
              title={post.title ? displayYoutubeTitle(post.title) : t.watchOnYoutube}
              thumbnailUrl={youtubeThumbnailUrl(post)}
              variant={variant}
            />
          );
        }
        return null;
      })}

      {post.postType === "student_review" && post.tags.length > 0 ? (
        <ul className={cn("flex flex-wrap gap-x-3.5 gap-y-1.5", feed ? "mt-2.5" : "mt-2 gap-x-3 gap-y-1")}>
          {sortStudentGradingTags(post.tags).map((tag) => (
            <li key={tag} className="inline-flex items-center gap-1 text-xs text-v2-fg-tertiary">
              <GradingTagIcon tag={tag} size="xs" />
              {STUDENT_GRADING_TAG_LABELS[language][tag]}
            </li>
          ))}
        </ul>
      ) : null}

      {canComment || likeTarget ? (
        <div className={cn("flex items-center", feed ? "mt-3 gap-2" : "mt-2 gap-4")}>
          {canComment ? (
            <button
              type="button"
              onClick={() => setCommentsOpen((open) => !open)}
              aria-expanded={commentsOpen}
              aria-label={t.commentCount({ count: commentCount })}
              className={actionButtonClassName(commentsOpen)}
            >
              <ChatBubbleLeftEllipsisIcon className={feed ? "size-[1.0625rem]" : "size-4"} aria-hidden="true" />
              {commentCount}
            </button>
          ) : null}
          {likeTarget ? (
            <FeedLikeButton
              targetUid={likeTarget.uid}
              action={likeTarget.action}
              liked={post.liked}
              likeCount={post.likeCount}
              signedIn={signedIn}
              variant={variant}
              onFailedChange={onLikeFailedChange}
            />
          ) : null}
        </div>
      ) : null}
      {likeFailed ? (
        <FailureLine className={feed ? "mt-2" : undefined}>{likeFailureMessages[language].likeFailed}</FailureLine>
      ) : null}

      {feed && canComment && !commentsOpen && latestComments.length > 0 ? (
        <div className="mt-3 grid gap-2">
          {commentCount > latestComments.length ? (
            <button
              type="button"
              onClick={() => setCommentsOpen(true)}
              className={cn(
                "w-fit cursor-pointer rounded-md text-left text-[0.8125rem] text-v2-fg-tertiary tabular-nums hover:text-v2-fg v2-interaction-transition",
                v2FocusRing,
              )}
            >
              {t.showAllComments({ count: commentCount })}
            </button>
          ) : null}
          {latestComments.map((comment) => (
            <button
              key={comment.uid}
              type="button"
              onClick={() => setCommentsOpen(true)}
              className={cn(
                "group flex min-w-0 cursor-pointer items-start gap-2 rounded-md text-left text-[0.84375rem] leading-[1.375rem]",
                v2FocusRing,
              )}
            >
              <SenseiAvatar
                profileStudentId={comment.sensei.profileStudentId}
                labels={comment.sensei.labels}
                size="compact"
              />
              {/* The name and the text run on as one paragraph, so the second line has the full width on a phone. */}
              <span className="mt-px line-clamp-2 min-w-0 text-v2-fg-secondary break-keep [overflow-wrap:anywhere] group-hover:text-v2-fg">
                <b className="mr-2 font-semibold text-v2-fg">{comment.sensei.username}</b>
                <ForeignText>{comment.body}</ForeignText>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {canComment && commentsOpen ? (
        <div
          className={cn(
            "flex flex-col rounded-lg bg-v2-inset",
            feed ? "mt-3 gap-[1.375rem] p-4" : "mt-2 gap-v2-group-gap p-v2-tile-p",
          )}
        >
          {threadComments.length > 0 ? (
            <CommentThread
              noun="comment"
              // The community feed's comment editor has no visibility control (it had none before); the profile's keeps it.
              showEditVisibility={!feed}
              comments={threadComments}
              now={nowUtcIso()}
              submitting={submitting}
              saveFailure={commentFailureInThread}
              actions={{
                canReply: signedIn,
                onReply: (parentCommentUid, body) =>
                  submitComment({ action: "createSubcomment", body, parentCommentUid }),
                onUpdate: (commentUid, body, visibility) =>
                  submitComment({ action: "update", commentUid, body, visibility }),
                onDelete: (commentUid) => submitComment({ action: "delete", commentUid }),
              }}
            />
          ) : (
            <p className="text-sm text-v2-fg-tertiary">{t.noComments}</p>
          )}
          {signedIn ? (
            <div>
              <CommentComposer
                // A failed save puts the typed text back: the composer starts again with it and takes focus.
                key={commentFailureAtComposer?.mode === "create" ? commentFailureAtComposer.token : "composer"}
                label={t.writeComment}
                placeholder={t.commentPlaceholder}
                initialBody={commentFailureAtComposer?.mode === "create" ? commentFailureAtComposer.body : ""}
                autoFocus={commentFailureAtComposer?.mode === "create"}
                showVisibility={false}
                submitLabel={t.postComment}
                disabled={submitting}
                onSubmit={(body) => submitComment({ action: "create", body, visibility: "public" })}
              />
              {commentFailureAtComposer ? <FailureLine>{t.commentFailed}</FailureLine> : null}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-sm text-v2-fg-secondary">
              {t.signInToComment}
              <Button size="sm" onClick={showSignIn}>
                {t.signIn}
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

// One post of a person's feed, in the 2.0 shape: avatar, one name line, the text, a compact attachment, then the
// reactions. Only a post that takes comments shows the comment toggle, and only a post with a like target shows a like.
export function FeedPost({
  post,
  signedIn,
  studentsByUid,
}: {
  post: FeedPostItem;
  signedIn: boolean;
  studentsByUid: FeedStudentsByUid;
}) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const t = feedMessages[language];
  const timestamp = getFeedPostTimestamp(post, timeZone);
  const authorName = post.author ? `@${post.author.username}` : (post.sourceName ?? "");

  return (
    <article className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 p-v2-block-p">
      {post.author ? (
        <Link
          to={`/@${post.author.username}`}
          className={cn("h-fit rounded-full", v2FocusRing)}
          aria-label={authorName}
        >
          <SenseiAvatar profileStudentId={post.author.profileStudentId} labels={post.author.labels} size="post" />
        </Link>
      ) : (
        <span aria-hidden="true" className="size-10" />
      )}
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[0.8125rem] leading-5 text-v2-fg-tertiary">
          {post.author ? (
            <Link
              to={`/@${post.author.username}`}
              className="min-w-0 truncate text-sm font-bold text-v2-fg underline decoration-transparent hover:decoration-current v2-interaction-transition"
            >
              {authorName}
            </Link>
          ) : (
            <span className="min-w-0 truncate text-sm font-bold text-v2-fg">
              <ForeignText>{authorName}</ForeignText>
            </span>
          )}
          <span aria-hidden="true">·</span>
          <span>{getFeedPostTypeLabel(post.postType, language)}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={timestamp.dateTime} className="tabular-nums">
            {timestamp.text}
          </time>
          {timestamp.edited ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{t.edited}</span>
            </>
          ) : null}
          {post.visibility === "private" ? (
            <span className="inline-flex items-center gap-0.5">
              <LockClosedIcon className="size-3.5" aria-hidden="true" />
              {t.private}
            </span>
          ) : null}
        </div>
        <FeedPostContent
          post={post}
          signedIn={signedIn}
          studentsByUid={studentsByUid}
          variant="profile"
          now={null}
          nameLineMarks
        />
      </div>
    </article>
  );
}

// The avatar of a feed group: the person's profile image (linked to the profile), or the official YouTube mark for a
// curated source (linked to the source).
function FeedGroupAvatar({ post }: { post: FeedPostItem }) {
  const name = feedAuthorName(post, useSiteLanguage());
  if (post.author) {
    return (
      <Link
        to={`/@${post.author.username}`}
        aria-label={name}
        className={cn("block size-10 rounded-full", v2FocusRing)}
      >
        <SenseiAvatar profileStudentId={post.author.profileStudentId} labels={post.author.labels} size="post" />
      </Link>
    );
  }
  if (post.origin === "curated") {
    const mark = (
      <span className="flex size-10 items-center justify-center rounded-full bg-v2-banner-red text-v2-banner-red-fg">
        <PlayIcon className="size-[1.125rem]" aria-hidden="true" />
      </span>
    );
    return post.sourceUrl ? (
      <a
        href={post.sourceUrl}
        target="_blank"
        rel="noreferrer"
        aria-label={name}
        className={cn("block size-10 rounded-full", v2FocusRing)}
      >
        {mark}
      </a>
    ) : (
      mark
    );
  }
  return <SenseiAvatar profileStudentId={null} size="post" />;
}

// A run of posts by the same person (or curated source) and type, as the community feed shows it: one avatar and one name
// line, then each post under it. A run of more than one is joined by a vertical line from the avatar, with a dot at each
// later post. The marks of a post (수정됨, 비공개) belong to that post, so each shows its own.
export function FeedPostGroup({
  posts,
  signedIn,
  studentsByUid,
  now,
}: {
  posts: FeedPostItem[];
  signedIn: boolean;
  studentsByUid: FeedStudentsByUid;
  now: UtcIsoString | null;
}) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const first = posts[0];
  if (!first) {
    return null;
  }
  const multi = posts.length > 1;
  const firstTimestamp = now
    ? getFeedPostRelativeTimestamp(first, now, timeZone, language)
    : getFeedPostTimestamp(first, timeZone);
  const name = feedAuthorName(first, language);
  const nameClassName = "max-w-full truncate text-[0.9375rem] font-bold text-v2-fg hover:underline";
  return (
    <article className="relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 px-4 pt-4 pb-[1.125rem] md:gap-3.5 md:px-6 md:pt-5 md:pb-[1.375rem]">
      <div>
        <FeedGroupAvatar post={first} />
      </div>
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-[0.3125rem] text-[0.8125rem] leading-5 whitespace-nowrap text-v2-fg-tertiary">
          {first.author ? (
            <Link to={`/@${first.author.username}`} className={nameClassName}>
              {name}
            </Link>
          ) : first.origin === "curated" && first.sourceUrl ? (
            <a href={first.sourceUrl} target="_blank" rel="noreferrer" className={nameClassName}>
              {name}
            </a>
          ) : (
            <span className={cn(nameClassName, "hover:no-underline")}>{name}</span>
          )}
          <span aria-hidden="true">·</span>
          <span>{getFeedPostTypeLabel(first.postType, language)}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={firstTimestamp.dateTime} className="tabular-nums">
            {firstTimestamp.text}
          </time>
          <FeedPostMarks
            edited={firstTimestamp.edited}
            isPrivate={first.visibility === "private"}
            className="gap-1.5"
          />
        </div>
        {posts.map((post, index) => {
          const timestamp = now
            ? getFeedPostRelativeTimestamp(post, now, timeZone, language)
            : getFeedPostTimestamp(post, timeZone);
          return (
            <div
              key={post.uid}
              className={cn(
                "relative",
                index > 0 &&
                  "mt-6 before:absolute before:top-2 before:-left-9 before:size-2 before:rounded-full before:bg-v2-divider md:before:-left-[2.375rem]",
                multi &&
                  index < posts.length - 1 &&
                  "after:absolute after:-left-[2.0625rem] after:w-0.5 after:rounded-[1px] after:bg-v2-divider after:-bottom-8 md:after:-left-[2.1875rem]",
                multi && index < posts.length - 1 && (index === 0 ? "after:top-[1.625rem]" : "after:top-[1.0625rem]"),
              )}
            >
              <FeedPostContent
                post={post}
                signedIn={signedIn}
                studentsByUid={studentsByUid}
                variant="feed"
                now={now}
                nameLineMarks={index === 0}
                hiddenAuthorLine={
                  index > 0
                    ? `${feedAuthorName(post, language)} · ${getFeedPostTypeLabel(post.postType, language)} · ${timestamp.text}`
                    : undefined
                }
              />
            </div>
          );
        })}
      </div>
    </article>
  );
}
