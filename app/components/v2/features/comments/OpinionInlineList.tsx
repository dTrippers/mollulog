import { BookmarkIcon, ChevronUpIcon, LockClosedIcon, PencilSquareIcon, TrashIcon } from "@heroicons/react/16/solid";
import {
  ArrowPathIcon,
  BookmarkIcon as BookmarkOutlineIcon,
  EllipsisHorizontalIcon,
} from "@heroicons/react/24/outline";
import { type ReactNode, type Ref, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { formatThousands } from "~/domain/futures/futures-view-model";
import type { UtcIsoString } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import type { NestedComment } from "~/models/content";
import { ActionMenu, type ActionMenuItem } from "../../primitives/ActionMenu";
import { Button } from "../../primitives/Button";
import { Skeleton } from "../../primitives/Skeleton";
import { StatusNotice } from "../../primitives/StatusNotice";
import { CommentComposer, type CommentVisibility } from "./CommentComposer";
import { formatRelativePast, sortByCreatedAt } from "./CommentThread";
import { commentMessages } from "./comments-messages";
import { SenseiAvatar } from "./SenseiAvatar";

// The texts only this list has; the others are the comment features' own.
const messages = defineMessages({
  ko: {
    loadFailed: "의견을 불러오지 못했어요",
    noOpinions: "아직 의견이 없어요. 첫 의견을 남겨 보세요.",
    earlier: (count: string, _total: number) => `이전 의견 ${count}개 더 보기`,
    moreReplies: (count: string, _total: number) => `답글 ${count}개 더 보기`,
    showMore: "더 보기",
  },
  en: {
    loadFailed: "Couldn't load opinions.",
    noOpinions: "No opinions yet. Be the first to share one.",
    earlier: (count: string, total: number) => `Show ${count} earlier ${total === 1 ? "opinion" : "opinions"}`,
    moreReplies: (count: string, total: number) => `Show ${count} more ${total === 1 ? "reply" : "replies"}`,
    showMore: "Show more",
  },
});

const INITIAL_VISIBLE = 3;
const VISIBLE_STEP = 10;

export type OpinionInlineListProps = {
  title: string;
  comments: NestedComment[];
  count: number | null;
  now: UtcIsoString;
  loading: boolean;
  unavailable: boolean;
  hidden: boolean;
  signedIn: boolean;
  submitting: boolean;
  // The recruitment opinion switch, shown next to the title.
  headerControl?: ReactNode;
  onCreate: (body: string, visibility: CommentVisibility) => void;
  onDelete: (commentUid: string) => void;
  onPin: (commentUid: string) => void;
  onUnpin: () => void;
  // Opens the full thread, where replies and edits happen.
  onOpenThread: () => void;
  onRetry: () => void;
  onRequestSignIn: () => void;
};

// Opinions read inline on the page, oldest first like the full thread, so the newest sit right above the composer. Only
// the newest few show at first, and older ones load above them. Each opinion shows its first reply, and the rest of the
// conversation unfolds in place. Writing and editing replies still happen in the full thread.
export function OpinionInlineList({
  title,
  comments,
  count,
  now,
  loading,
  unavailable,
  hidden,
  signedIn,
  submitting,
  headerControl,
  onCreate,
  onDelete,
  onPin,
  onUnpin,
  onOpenThread,
  onRetry,
  onRequestSignIn,
}: OpinionInlineListProps) {
  const language = useSiteLanguage();
  const t = commentMessages[language];
  const text = messages[language];
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const ordered = sortByCreatedAt(comments);
  const visible = ordered.slice(Math.max(0, ordered.length - visibleCount));
  const remaining = ordered.length - visible.length;

  return (
    <section data-region="opinions" aria-labelledby="opinions-title" className="flex flex-col gap-3">
      <header className="flex min-h-8 flex-col items-start gap-2 md:flex-row md:items-center md:justify-between">
        <h2 id="opinions-title" className="text-lg font-semibold text-v2-fg">
          {title}
          {count !== null ? (
            <span className="ml-1.5 text-[0.9375rem] font-medium tabular-nums text-v2-fg-tertiary">
              {formatThousands(count)}
            </span>
          ) : null}
        </h2>
        {headerControl}
      </header>

      {loading ? (
        <div role="status" aria-busy="true" className="flex flex-col gap-5">
          <span className="sr-only">{t.loading}</span>
          {[0, 1, 2].map((key) => (
            <div key={key} className="flex gap-2.5">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2 pt-1">
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-4 w-5/6" />
              </div>
            </div>
          ))}
        </div>
      ) : unavailable ? (
        <StatusNotice
          tone="danger"
          action={
            <Button size="sm" onClick={onRetry}>
              <ArrowPathIcon className="size-4" aria-hidden="true" />
              {t.retry}
            </Button>
          }
        >
          {text.loadFailed}
        </StatusNotice>
      ) : ordered.length === 0 ? (
        <p className="text-sm text-v2-fg-tertiary">{hidden ? t.nothingToShow : text.noOpinions}</p>
      ) : (
        <>
          {remaining > 0 ? (
            <Button
              variant="text"
              size="sm"
              className="self-start px-0"
              onClick={() => setVisibleCount((value) => value + VISIBLE_STEP)}
            >
              {text.earlier(formatThousands(remaining), remaining)}
              <ChevronUpIcon className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          <ol className="flex flex-col gap-5">
            {visible.map((comment) => (
              <InlineOpinion
                key={comment.uid}
                comment={comment}
                now={now}
                canReply={signedIn && comment.visibility === "public"}
                submitting={submitting}
                onDelete={onDelete}
                onPin={onPin}
                onUnpin={onUnpin}
                onOpenThread={onOpenThread}
              />
            ))}
          </ol>
        </>
      )}

      {unavailable || loading ? null : signedIn ? (
        <div data-region="opinion-composer">
          <CommentComposer
            label={t.writeOpinion}
            placeholder={t.opinionPlaceholder}
            shortcutHint={t.shortcutHint}
            submitLabel={t.post}
            disabled={submitting}
            onSubmit={onCreate}
          />
        </div>
      ) : (
        <div
          data-region="opinion-composer-signed-out"
          className="flex min-h-10 items-center gap-2 rounded-md bg-v2-inset py-1.5 pr-1.5 pl-3"
        >
          <p className="min-w-0 flex-1 text-sm text-v2-fg-secondary">{t.signInToWrite}</p>
          <Button variant="primary" size="sm" onClick={onRequestSignIn}>
            {t.signIn}
          </Button>
        </div>
      )}
    </section>
  );
}

function InlineOpinion({
  comment,
  now,
  canReply,
  submitting,
  onDelete,
  onPin,
  onUnpin,
  onOpenThread,
}: {
  comment: NestedComment;
  now: UtcIsoString;
  canReply: boolean;
  submitting: boolean;
  onDelete: (commentUid: string) => void;
  onPin: (commentUid: string) => void;
  onUnpin: () => void;
  onOpenThread: () => void;
}) {
  const language = useSiteLanguage();
  const t = commentMessages[language];
  const [firstReply, ...moreReplies] = sortByCreatedAt(comment.subcomments ?? []);
  const [repliesExpanded, setRepliesExpanded] = useState(false);
  // The unfold button leaves the page when pressed, so focus moves to the first reply it revealed.
  const firstRevealedReplyRef = useRef<HTMLLIElement>(null);
  const focusRevealedReply = useRef(false);
  useEffect(() => {
    if (!repliesExpanded || !focusRevealedReply.current) return;
    focusRevealedReply.current = false;
    firstRevealedReplyRef.current?.focus();
  }, [repliesExpanded]);
  const own = comment.sensei.me;
  const menuItems: ActionMenuItem[] = [
    {
      key: "pin",
      label: comment.pinned ? t.unpin : t.pin,
      icon: comment.pinned ? BookmarkIcon : BookmarkOutlineIcon,
      onSelect: comment.pinned ? onUnpin : () => onPin(comment.uid),
    },
    { key: "edit", label: t.edit, icon: PencilSquareIcon, onSelect: onOpenThread },
    {
      key: "delete",
      label: t.delete,
      icon: TrashIcon,
      danger: true,
      onSelect: () => {
        if (window.confirm(t.entries.opinion.confirmDelete)) onDelete(comment.uid);
      },
    },
  ];

  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2.5">
      <Link
        to={`/@${comment.sensei.username}`}
        aria-label={t.profile(comment.sensei.username)}
        className="self-start rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
      >
        <SenseiAvatar profileStudentId={comment.sensei.profileStudentId} labels={comment.sensei.labels} />
      </Link>
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <OpinionMeta comment={comment} now={now} size="top" />
          {own ? (
            <ActionMenu
              label={t.entries.opinion.menu}
              icon={EllipsisHorizontalIcon}
              items={menuItems}
              className="-my-2"
              disabled={submitting}
            />
          ) : null}
        </div>
        <p
          lang={language === "ko" ? undefined : "ko"}
          className="mt-1 text-sm leading-[1.55] wrap-break-word whitespace-pre-line text-v2-fg"
        >
          {comment.body}
        </p>
        {firstReply ? (
          <ol className="mt-2.5 flex flex-col gap-2.5">
            {(repliesExpanded ? [firstReply, ...moreReplies] : [firstReply]).map((reply, index) => (
              <InlineReply
                key={reply.uid}
                reply={reply}
                now={now}
                itemRef={index === 1 ? firstRevealedReplyRef : undefined}
              />
            ))}
          </ol>
        ) : null}
        {moreReplies.length > 0 && !repliesExpanded ? (
          <button
            type="button"
            onClick={() => {
              focusRevealedReply.current = true;
              setRepliesExpanded(true);
            }}
            className="mt-1 ml-8 rounded-sm text-xs font-semibold text-v2-accent underline decoration-transparent hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
          >
            {messages[language].moreReplies(formatThousands(moreReplies.length), moreReplies.length)}
          </button>
        ) : null}
        {canReply && (moreReplies.length === 0 || repliesExpanded) ? (
          <button
            type="button"
            onClick={onOpenThread}
            className="mt-1.5 rounded-sm text-xs text-v2-fg-tertiary hover:text-v2-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
          >
            {t.reply}
          </button>
        ) : null}
      </div>
    </li>
  );
}

function InlineReply({
  reply,
  now,
  itemRef,
}: {
  reply: NestedComment;
  now: UtcIsoString;
  itemRef?: Ref<HTMLLIElement>;
}) {
  const t = commentMessages[useSiteLanguage()];
  return (
    <li
      ref={itemRef}
      tabIndex={itemRef ? -1 : undefined}
      className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
    >
      <Link
        to={`/@${reply.sensei.username}`}
        aria-label={t.profile(reply.sensei.username)}
        className="self-start rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
      >
        <SenseiAvatar profileStudentId={reply.sensei.profileStudentId} labels={reply.sensei.labels} size="compact" />
      </Link>
      <div className="min-w-0">
        <OpinionMeta comment={reply} now={now} size="reply" />
        <ClampedReply key={`${reply.uid}:${reply.body}`} body={reply.body} />
      </div>
    </li>
  );
}

// The first reply is cut at three lines. A reader can always unfold it here, since the full thread may offer nothing
// else to a signed-out reader of a single reply.
function ClampedReply({ body }: { body: string }) {
  const language = useSiteLanguage();
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || expanded) return;
    const measure = () => setClamped(node.scrollHeight > node.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [expanded]);
  return (
    <>
      <p
        ref={ref}
        lang={language === "ko" ? undefined : "ko"}
        className={cn(
          "mt-0.5 text-sm leading-normal wrap-break-word whitespace-pre-line text-v2-fg",
          !expanded && "line-clamp-3",
        )}
      >
        {body}
      </p>
      {clamped && !expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="mt-0.5 rounded-sm text-xs font-semibold text-v2-fg-tertiary hover:text-v2-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
        >
          {messages[language].showMore}
        </button>
      ) : null}
    </>
  );
}

function OpinionMeta({ comment, now, size }: { comment: NestedComment; now: UtcIsoString; size: "top" | "reply" }) {
  const language = useSiteLanguage();
  const t = commentMessages[language];
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-4">
      <Link
        to={`/@${comment.sensei.username}`}
        className={
          size === "top"
            ? "text-[0.8125rem] font-semibold text-v2-fg underline decoration-transparent hover:decoration-current v2-interaction-transition"
            : "font-semibold text-v2-fg underline decoration-transparent hover:decoration-current v2-interaction-transition"
        }
      >
        {comment.sensei.username}
      </Link>
      <time dateTime={comment.createdAt} className="tabular-nums text-v2-fg-disabled">
        {formatRelativePast(comment.createdAt as UtcIsoString, now, language)}
      </time>
      {comment.visibility === "private" ? (
        <span title={t.onlyMe} className="inline-flex items-center gap-1 text-v2-fg-tertiary">
          <LockClosedIcon className="size-3" aria-hidden="true" />
          {t.onlyMe}
        </span>
      ) : null}
      {comment.pinned ? (
        <span className="inline-flex items-center gap-1 text-v2-accent">
          <BookmarkIcon className="size-3" aria-hidden="true" />
          {t.pinned}
        </span>
      ) : null}
    </div>
  );
}
