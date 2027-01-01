import { InformationCircleIcon } from "@heroicons/react/24/outline";
import { ChatBubbleOvalLeftEllipsisIcon } from "@heroicons/react/24/solid";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { UtcIsoString } from "~/lib/date-time";
import { messages as commentMessages } from "~/messages/comments/comment";
import type { NestedComment } from "~/models/content";
import { Button } from "../../primitives/Button";
import { Sheet } from "../../primitives/Sheet";
import { Skeleton } from "../../primitives/Skeleton";
import { CommentComposer, type CommentDraft, type CommentVisibility } from "./CommentComposer";
import { CommentThread, type CommentThreadActions } from "./CommentThread";
import { OpinionTutorial } from "./OpinionTutorial";

export type OpinionSheetProps = {
  open: boolean;
  // The content the thread belongs to. A footer draft is kept for this content only.
  contentUid: string | null;
  isLive: boolean;
  contentName: string;
  // The title with its language marks, shown in place of `contentName` where a part of it is in another language.
  contentNameLabel?: ReactNode;
  commentCount: number | null;
  comments: NestedComment[] | undefined;
  loading: boolean;
  unavailable: boolean;
  now: UtcIsoString;
  signedIn: boolean;
  hideRecruitmentOpinions: boolean;
  submitting: boolean;
  tutorial: {
    onOpenSettings: () => void;
    onDismiss: () => void;
    dismissRef?: RefObject<HTMLButtonElement | null>;
  } | null;
  actions: CommentThreadActions & { onCreate: (body: string, visibility: CommentVisibility) => void };
  onRetry: () => void;
  onRequestSignIn: () => void;
  onClose: () => void;
  onExited?: () => void;
  headerAction?: ReactNode;
  // The editor's textarea, for focus handoff from the tutorial.
  composerRef?: RefObject<HTMLTextAreaElement | null>;
};

const EMPTY_DRAFT: CommentDraft = { body: "", visibility: "public" };

// Opinion thread for one content, in a bottom sheet on every width. The thread scrolls in the body. The new-opinion
// composer stays fixed in the footer, and it hides while an inline reply or edit composer is open in the thread.
export function OpinionSheet({
  open,
  contentUid,
  isLive,
  contentName,
  contentNameLabel,
  commentCount,
  comments,
  loading,
  unavailable,
  now,
  signedIn,
  hideRecruitmentOpinions,
  submitting,
  tutorial,
  actions,
  onRetry,
  onRequestSignIn,
  onClose,
  onExited,
  headerAction,
  composerRef,
}: OpinionSheetProps) {
  const t = commentMessages[useSiteLanguage()];
  const [inlineComposerOpen, setInlineComposerOpen] = useState(false);
  const [scrollBody, setScrollBody] = useState<HTMLDivElement | null>(null);
  const autoScrolledContentUid = useRef<string | null>(null);
  useEffect(() => {
    if (!open) {
      autoScrolledContentUid.current = null;
      return;
    }
    // Keep the one-time feature hint visible until the reader dismisses it.
    if (tutorial || !contentUid || loading || unavailable || comments === undefined || !scrollBody) return;
    if (autoScrolledContentUid.current === contentUid) return;
    // The thread is oldest first. Start at the newest opinion, once per opening, without snapping back
    // after the reader scrolls upward or opens an inline editor.
    scrollBody.scrollTop = scrollBody.scrollHeight;
    autoScrolledContentUid.current = contentUid;
  }, [open, contentUid, loading, unavailable, comments, scrollBody, tutorial]);
  // The footer composer unmounts while an inline reply or edit is open. Its draft lives here, so it comes back as typed.
  // The draft is tagged with its content, so another content's sheet starts empty.
  const [footerDraftState, setFooterDraftState] = useState<{ contentUid: string | null; draft: CommentDraft }>({
    contentUid,
    draft: EMPTY_DRAFT,
  });
  const footerDraft = footerDraftState.contentUid === contentUid ? footerDraftState.draft : EMPTY_DRAFT;
  const setFooterDraft = (draft: CommentDraft) => setFooterDraftState({ contentUid, draft });
  const title = isLive ? t.livestreamTitle : t.eventTitle;
  const description =
    contentNameLabel === undefined ? (
      commentCount === null ? (
        contentName
      ) : (
        `${contentName} · ${t.opinionSuffix({ total: commentCount })}`
      )
    ) : (
      <>
        {contentNameLabel}
        {commentCount === null ? null : ` · ${t.opinionSuffix({ total: commentCount })}`}
      </>
    );

  let footer: ReactNode;
  if (!signedIn) {
    footer = (
      <div className="flex min-h-v2-row-min items-center gap-2 rounded-md bg-v2-inset py-1.5 pr-1.5 pl-3">
        <InformationCircleIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm text-v2-fg-secondary">{t.signInToWrite}</p>
        <Button variant="primary" onClick={onRequestSignIn}>
          {t.signIn}
        </Button>
      </div>
    );
  } else if (!inlineComposerOpen) {
    footer = (
      <CommentComposer
        // A new content gets a new composer, so the text typed for the previous content is not shown.
        key={contentUid ?? ""}
        label={t.writeOpinion}
        textareaRef={composerRef}
        placeholder={t.opinionPlaceholder}
        shortcutHint={t.shortcutHint}
        submitLabel={t.post}
        disabled={submitting}
        onSubmit={actions.onCreate}
        initialBody={footerDraft.body}
        initialVisibility={footerDraft.visibility}
        onDraftChange={setFooterDraft}
      />
    );
  }

  return (
    <Sheet
      open={open}
      title={title}
      Icon={ChatBubbleOvalLeftEllipsisIcon}
      description={description}
      headerAction={headerAction}
      onClose={onClose}
      onExited={onExited}
      footer={footer}
      bodyRef={setScrollBody}
    >
      <div className="flex flex-col gap-v2-group-gap pb-2">
        {tutorial ? <OpinionTutorial {...tutorial} /> : null}

        {loading ? (
          <div role="status" aria-busy="true" className="flex flex-col gap-v2-group-gap">
            <span className="sr-only">{t.loading}</span>
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex gap-3">
                <Skeleton className="size-8 shrink-0 rounded-full" />
                <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
                  <Skeleton className="h-3 w-1/3" />
                  <Skeleton className="h-4 w-5/6" />
                </div>
              </div>
            ))}
          </div>
        ) : unavailable ? (
          <div className="rounded-md bg-v2-inset p-3">
            <p className="text-sm text-v2-fg">{t.loadFailed}</p>
            <Button className="mt-2" onClick={onRetry}>
              {t.retry}
            </Button>
          </div>
        ) : comments === undefined ? null : comments.length === 0 ? (
          <p className="py-6 text-sm text-v2-fg-tertiary">
            {hideRecruitmentOpinions ? t.nothingToShow : t.nothingWritten}
          </p>
        ) : (
          <CommentThread
            comments={comments}
            now={now}
            submitting={submitting}
            actions={actions}
            onInlineComposerChange={setInlineComposerOpen}
          />
        )}
      </div>
    </Sheet>
  );
}
