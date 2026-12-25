import { ExclamationCircleIcon } from "@heroicons/react/16/solid";
import { useEffect, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { parseUtcTimestamp, type UtcIsoString } from "~/lib/date-time";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";
import { messages as commentMessages } from "~/messages/comments/comment";
import type { NestedComment } from "~/models/content";
import { CommentComposer, type CommentVisibility } from "./CommentComposer";
import { CommentItem, type CommentNoun } from "./CommentItem";

export type CommentThreadActions = {
  canReply: boolean;
  onReply: (parentCommentUid: string, body: string, visibility: CommentVisibility) => void;
  onUpdate: (commentUid: string, body: string, visibility: CommentVisibility) => void;
  onDelete: (commentUid: string) => void;
  // Omit both for a thread that cannot pin.
  onPin?: (commentUid: string) => void;
  onUnpin?: () => void;
};

// A reply or an edit that could not be saved. The thread opens that composer again with the text that was typed and says
// so under it. A new `token` is a new failure.
export type CommentSaveFailure = {
  token: number;
  mode: "reply" | "update";
  commentUid: string;
  body: string;
  // What the failed save asked for, so the editor opens again with the same choice and a retry cannot publish a comment
  // that was being kept private.
  visibility: CommentVisibility;
  message: string;
};

function SaveFailureMessage({ message }: { message: string }) {
  return (
    <p role="alert" className="mt-2 flex items-center gap-1 text-[0.78125rem] text-v2-danger">
      <ExclamationCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}

// Opinions and replies read oldest first, in posting order.
export function sortByCreatedAt<T extends { createdAt: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function formatRelativePast(
  createdAt: UtcIsoString,
  now: UtcIsoString,
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): string {
  const t = commentMessages[language];
  const diffMinutes = Math.max(
    0,
    Math.floor((parseUtcTimestamp(now).valueOf() - parseUtcTimestamp(createdAt).valueOf()) / 60000),
  );
  if (diffMinutes < 1) {
    return t.justNow;
  }
  if (diffMinutes < 60) {
    return t.minutesAgo({ minutes: diffMinutes });
  }
  const hours = Math.floor(diffMinutes / 60);
  if (hours < 24) {
    return t.hoursAgo({ hours });
  }
  return t.daysAgo({ days: Math.floor(hours / 24) });
}

// Opinions in posting order. Replies sit under their parent, in the parent's content column. One inline editor or reply
// composer is open at a time per opinion. onInlineComposerChange tells the sheet whether one is open, so the bottom
// composer can hide while it is.
export function CommentThread({
  comments,
  now,
  submitting,
  actions,
  onInlineComposerChange,
  saveFailure = null,
  noun = "opinion",
  showEditVisibility = true,
}: {
  comments: NestedComment[];
  now: UtcIsoString;
  submitting: boolean;
  actions: CommentThreadActions;
  onInlineComposerChange?: (open: boolean) => void;
  saveFailure?: CommentSaveFailure | null;
  // What the thread calls its entries in its own labels. A feed post's entries are comments (댓글); events and students
  // keep opinions (의견).
  noun?: CommentNoun;
  // Whether the editor of a top-level entry offers the visibility choice. Without it an edit keeps the entry's own.
  showEditVisibility?: boolean;
}) {
  const language = useSiteLanguage();
  const t = commentMessages[language];
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [restored, setRestored] = useState<CommentSaveFailure | null>(null);
  const sorted = sortByCreatedAt(comments);

  // A failed save opens its composer again with the typed text.
  useEffect(() => {
    if (!saveFailure) {
      return;
    }
    setRestored(saveFailure);
    if (saveFailure.mode === "reply") {
      setReplyingTo(saveFailure.commentUid);
      setEditingUid(null);
    } else {
      setEditingUid(saveFailure.commentUid);
      setReplyingTo(null);
    }
  }, [saveFailure]);

  useEffect(() => {
    onInlineComposerChange?.(replyingTo !== null || editingUid !== null);
  }, [replyingTo, editingUid, onInlineComposerChange]);

  // Unmounting while a composer is open must not leave the sheet's footer hidden.
  useEffect(() => () => onInlineComposerChange?.(false), [onInlineComposerChange]);

  const confirmDelete = (commentUid: string) => {
    if (window.confirm(t.entries[noun].confirmDelete)) {
      actions.onDelete(commentUid);
    }
  };

  return (
    <ol className="flex flex-col gap-v2-group-gap">
      {sorted.map((comment) => {
        const editing = editingUid === comment.uid;
        const replying = replyingTo === comment.uid;
        const replies = sortByCreatedAt(comment.subcomments ?? []);
        return (
          <CommentItem
            key={comment.uid}
            comment={comment}
            timeLabel={formatRelativePast(comment.createdAt, now, language)}
            level="top"
            noun={noun}
            canReply={actions.canReply && comment.visibility === "public"}
            replying={replying}
            editing={editing}
            submitting={submitting}
            onReply={() => {
              setRestored(null);
              setReplyingTo(replying ? null : comment.uid);
            }}
            onEdit={() => {
              setRestored(null);
              setEditingUid(editing ? null : comment.uid);
            }}
            onDelete={() => confirmDelete(comment.uid)}
            onPin={actions.onPin && actions.onUnpin ? () => actions.onPin?.(comment.uid) : undefined}
            onUnpin={actions.onPin && actions.onUnpin ? actions.onUnpin : undefined}
            editor={
              editing ? (
                <>
                  <CommentComposer
                    label={t.entries[noun].edit}
                    placeholder={t.entries[noun].editPlaceholder}
                    initialBody={
                      restored?.mode === "update" && restored.commentUid === comment.uid ? restored.body : comment.body
                    }
                    initialVisibility={
                      restored?.mode === "update" && restored.commentUid === comment.uid
                        ? restored.visibility
                        : comment.visibility
                    }
                    showVisibility={showEditVisibility}
                    submitLabel={t.save}
                    submitKind="save"
                    disabled={submitting}
                    autoFocus
                    onSubmit={(body, visibility) => {
                      setRestored(null);
                      actions.onUpdate(comment.uid, body, visibility);
                      setEditingUid(null);
                    }}
                  />
                  {restored?.mode === "update" && restored.commentUid === comment.uid ? (
                    <SaveFailureMessage message={restored.message} />
                  ) : null}
                </>
              ) : undefined
            }
          >
            {replies.length > 0 ? (
              <ol className="mt-3 flex flex-col gap-v2-block-gap">
                {replies.map((reply) => {
                  const replyEditing = editingUid === reply.uid;
                  return (
                    <CommentItem
                      key={reply.uid}
                      comment={reply}
                      timeLabel={formatRelativePast(reply.createdAt, now, language)}
                      level="reply"
                      noun={noun}
                      canReply={false}
                      replying={false}
                      editing={replyEditing}
                      submitting={submitting}
                      onReply={() => undefined}
                      onEdit={() => {
                        setRestored(null);
                        setEditingUid(replyEditing ? null : reply.uid);
                      }}
                      onDelete={() => confirmDelete(reply.uid)}
                      editor={
                        replyEditing ? (
                          <>
                            <CommentComposer
                              label={t.editReply}
                              placeholder={t.editReplyPlaceholder}
                              initialBody={
                                restored?.mode === "update" && restored.commentUid === reply.uid
                                  ? restored.body
                                  : reply.body
                              }
                              initialVisibility={reply.visibility}
                              showVisibility={false}
                              submitLabel={t.save}
                              submitKind="save"
                              disabled={submitting}
                              autoFocus
                              onSubmit={(body) => {
                                setRestored(null);
                                actions.onUpdate(reply.uid, body, reply.visibility);
                                setEditingUid(null);
                              }}
                            />
                            {restored?.mode === "update" && restored.commentUid === reply.uid ? (
                              <SaveFailureMessage message={restored.message} />
                            ) : null}
                          </>
                        ) : undefined
                      }
                    />
                  );
                })}
              </ol>
            ) : null}
            {replying ? (
              <div className="mt-3">
                <CommentComposer
                  label={t.writeReply}
                  placeholder={t.replyPlaceholder}
                  initialBody={restored?.mode === "reply" && restored.commentUid === comment.uid ? restored.body : ""}
                  showVisibility={false}
                  submitLabel={t.postReply}
                  disabled={submitting}
                  autoFocus
                  onSubmit={(body) => {
                    setRestored(null);
                    actions.onReply(comment.uid, body, "public");
                    setReplyingTo(null);
                  }}
                />
                {restored?.mode === "reply" && restored.commentUid === comment.uid ? (
                  <SaveFailureMessage message={restored.message} />
                ) : null}
              </div>
            ) : null}
          </CommentItem>
        );
      })}
    </ol>
  );
}
