import { CheckIcon, HandThumbDownIcon, HandThumbUpIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { HandThumbDownIcon as HandThumbDownSolidIcon, HandThumbUpIcon as HandThumbUpSolidIcon } from "@heroicons/react/24/solid";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Button } from "~/components/v2/primitives/Button";
import { IconButton } from "~/components/v2/primitives/IconButton";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import {
  CHAT_FEEDBACK_REASON_LABELS,
  CHAT_FEEDBACK_REASONS,
  type ChatAnswerFeedback,
  type ChatFeedbackRating,
  type ChatFeedbackReason,
  chatAnswerFeedbackEquals,
  chatAnswerFeedbackHasDetail,
  normalizeChatFeedbackComment,
  normalizeChatFeedbackReasons,
} from "~/domain/chat-feedback";
import { cn } from "~/lib/utils";

// What the server said to a rating. A rating that did not go through says whether the session is the reason.
export type ChatFeedbackOutcome = { ok: true } | { ok: false; sessionExpired: boolean };
export type ChatFeedbackSender = (
  messageUid: string,
  feedback: ChatAnswerFeedback | null,
) => Promise<ChatFeedbackOutcome>;

const FAILED_COPY = "반영하지 못했어요. 잠시 후 다시 시도해 주세요.";

type Draft = { reasons: ChatFeedbackReason[]; comment: string };

type Entry = {
  // What the server confirmed last. A failed request returns to it.
  stored: ChatAnswerFeedback | null;
  // What the person wants stored now. The buttons show it at once; requests catch up with it one at a time.
  wanted: ChatAnswerFeedback | null;
  panelOpen: boolean;
  draft: Draft;
  // The panel's 보내기 waits for the server. The panel folds when it confirms.
  sending: boolean;
  error: string | null;
};

const EMPTY_DRAFT: Draft = { reasons: [], comment: "" };

function draftOf(feedback: ChatAnswerFeedback | null): Draft {
  return feedback?.rating === "bad" ? { reasons: feedback.reasons, comment: feedback.comment ?? "" } : EMPTY_DRAFT;
}

function canSendDraft(draft: Draft): boolean {
  return draft.reasons.length > 0 || draft.comment.trim() !== "";
}

function initialEntry(stored: ChatAnswerFeedback | null): Entry {
  return { stored, wanted: stored, panelOpen: false, draft: EMPTY_DRAFT, sending: false, error: null };
}

export type AnswerFeedbackBinding = {
  // The pressed button: the one wanted, before the server has confirmed it.
  rating: ChatFeedbackRating | null;
  panel: (Draft & { canSend: boolean; sending: boolean }) | null;
  // The folded line that tells the sent reasons or comment were stored.
  sentLine: boolean;
  error: string | null;
  press: (rating: ChatFeedbackRating) => void;
  toggleReason: (reason: ChatFeedbackReason) => void;
  changeComment: (comment: string) => void;
  send: () => void;
  close: () => void;
  edit: () => void;
};

export type ChatAnswerFeedbackState = {
  bind: (messageUid: string, stored: ChatAnswerFeedback | null) => AnswerFeedbackBinding;
  // Called by a conversation screen when it opens. Returns the function to call when it closes.
  attach: (announce: (message: string) => void) => () => void;
};

/**
 * The ratings the person gives, by message uid. The page holds them, not the conversation screen, the turns or the
 * buttons: the replacement of a live turn by its stored message or a loader revalidation takes neither a rating nor
 * what is typed in the panel, and a request still on its way stays ahead of the next choice when the person leaves the
 * conversation and comes back. An answer the person has not touched since the conversation opened shows what the page
 * data says.
 */
export function useChatAnswerFeedback({
  send,
  sessionExpiredCopy,
}: {
  send: ChatFeedbackSender;
  sessionExpiredCopy: string;
}): ChatAnswerFeedbackState {
  const [entries, setEntries] = useState<ReadonlyMap<string, Entry>>(() => new Map());
  const entriesRef = useRef(entries);
  const running = useRef(new Set<string>());
  // Confirmed since the last conversation opened. The page data of the next one may have been read before that.
  const confirmed = useRef(new Set<string>());
  const announceRef = useRef<((message: string) => void) | null>(null);
  const latest = useRef({ send, sessionExpiredCopy });
  latest.current = { send, sessionExpiredCopy };

  const commit = useCallback((uid: string, entry: Entry) => {
    const next = new Map(entriesRef.current);
    next.set(uid, entry);
    entriesRef.current = next;
    setEntries(next);
  }, []);

  const attach = useCallback((announce: (message: string) => void) => {
    announceRef.current = announce;
    // For the other answers the page data of the conversation that opens is newer.
    const kept = [...entriesRef.current].filter(
      ([uid, entry]) => running.current.has(uid) || confirmed.current.has(uid) || entry.error !== null,
    );
    confirmed.current.clear();
    if (kept.length !== entriesRef.current.size) {
      entriesRef.current = new Map(kept);
      setEntries(entriesRef.current);
    }
    return () => {
      if (announceRef.current === announce) announceRef.current = null;
    };
  }, []);

  // The wanted state has been stored: the panel and the draft follow it.
  const settle = useCallback(
    (uid: string, announcement: string | null) => {
      const current = entriesRef.current.get(uid);
      if (!current) return;
      if (current.wanted?.rating !== "bad") {
        commit(uid, { ...current, panelOpen: false, draft: EMPTY_DRAFT, sending: false, error: null });
      } else if (current.sending) {
        commit(uid, { ...current, panelOpen: false, draft: draftOf(current.wanted), sending: false, error: null });
      }
      if (announcement) announceRef.current?.(announcement);
    },
    [commit],
  );

  // One request at a time per answer. When it is done, the latest wanted state goes out, so that quick presses end with
  // the last choice stored.
  const pump = useCallback(
    async (uid: string) => {
      if (running.current.has(uid)) return;
      running.current.add(uid);
      // A request that failed may still have been stored, so the choice after it goes out even if it equals `stored`.
      let uncertain = false;
      try {
        for (;;) {
          const entry = entriesRef.current.get(uid);
          if (!entry) return;
          if (!uncertain && chatAnswerFeedbackEquals(entry.wanted, entry.stored)) {
            settle(uid, null);
            return;
          }
          const target = entry.wanted;
          let outcome: ChatFeedbackOutcome;
          try {
            outcome = await latest.current.send(uid, target);
          } catch {
            outcome = { ok: false, sessionExpired: false };
          }
          const current = entriesRef.current.get(uid);
          if (!current) return;
          if (!outcome.ok) {
            // The person has chosen something else since: that choice goes out, whatever became of the earlier one.
            if (!chatAnswerFeedbackEquals(current.wanted, target)) {
              uncertain = true;
              continue;
            }
            const error = outcome.sessionExpired ? latest.current.sessionExpiredCopy : FAILED_COPY;
            commit(uid, { ...current, wanted: current.stored, sending: false, error });
            announceRef.current?.(error);
            return;
          }
          uncertain = false;
          confirmed.current.add(uid);
          commit(uid, { ...current, stored: target });
          if (chatAnswerFeedbackEquals(current.wanted, target)) {
            settle(
              uid,
              target === null ? "평가를 취소했어요" : current.sending ? "의견을 보냈어요" : "평가를 저장했어요",
            );
            return;
          }
        }
      } finally {
        running.current.delete(uid);
      }
    },
    [commit, settle],
  );

  const bind = (uid: string, seed: ChatAnswerFeedback | null): AnswerFeedbackBinding => {
    const entry = entries.get(uid) ?? initialEntry(seed);
    const change = (update: (current: Entry) => Entry) => {
      commit(uid, update(entriesRef.current.get(uid) ?? initialEntry(seed)));
      void pump(uid);
    };
    const rating = entry.wanted?.rating ?? null;
    return {
      rating,
      panel:
        rating === "bad" && entry.panelOpen
          ? { ...entry.draft, canSend: canSendDraft(entry.draft), sending: entry.sending }
          : null,
      sentLine: rating === "bad" && !entry.panelOpen && chatAnswerFeedbackHasDetail(entry.stored),
      error: entry.error,
      press: (pressed) =>
        change((current) => {
          if (current.wanted?.rating === pressed) return { ...current, wanted: null, sending: false, error: null };
          if (pressed === "good") return { ...current, wanted: { rating: "good" }, sending: false, error: null };
          return {
            ...current,
            wanted: { rating: "bad", reasons: [], comment: null },
            panelOpen: true,
            sending: false,
            error: null,
          };
        }),
      toggleReason: (reason) =>
        change((current) => ({
          ...current,
          draft: {
            ...current.draft,
            reasons: normalizeChatFeedbackReasons(
              current.draft.reasons.includes(reason)
                ? current.draft.reasons.filter((item) => item !== reason)
                : [...current.draft.reasons, reason],
            ),
          },
        })),
      changeComment: (comment) => change((current) => ({ ...current, draft: { ...current.draft, comment } })),
      send: () =>
        change((current) => {
          if (current.wanted?.rating !== "bad" || current.sending || !canSendDraft(current.draft)) return current;
          return {
            ...current,
            wanted: {
              rating: "bad",
              reasons: normalizeChatFeedbackReasons(current.draft.reasons),
              comment: normalizeChatFeedbackComment(current.draft.comment),
            },
            sending: true,
            error: null,
          };
        }),
      close: () =>
        change((current) =>
          current.sending ? current : { ...current, panelOpen: false, draft: draftOf(current.stored), error: null },
        ),
      edit: () => change((current) => ({ ...current, panelOpen: true, draft: draftOf(current.stored), error: null })),
    };
  };

  return { bind, attach };
}

// The size and colours of the answer's copy button.
export const answerActionClassName = "size-8 text-v2-fg-tertiary hover:bg-v2-hover hover:text-v2-fg";

// The two buttons that sit right after the copy button.
export function AnswerFeedbackButtons({ feedback }: { feedback: AnswerFeedbackBinding }) {
  const good = feedback.rating === "good";
  const bad = feedback.rating === "bad";
  return (
    <>
      <IconButton
        icon={good ? HandThumbUpSolidIcon : HandThumbUpIcon}
        label="좋아요"
        pressed={good}
        onClick={() => feedback.press("good")}
        className={good ? "size-8 hover:bg-v2-hover" : answerActionClassName}
      />
      <IconButton
        icon={bad ? HandThumbDownSolidIcon : HandThumbDownIcon}
        label="아쉬워요"
        pressed={bad}
        onClick={() => feedback.press("bad")}
        className={bad ? "size-8 hover:bg-v2-hover" : answerActionClassName}
      />
    </>
  );
}

// What sits under the buttons: the error of a rating that did not go through, the panel, or the folded line.
export function AnswerFeedbackDetail({
  feedback,
  onFocusChange,
  onOpen,
}: {
  feedback: AnswerFeedbackBinding;
  // Whether the focus is in the panel. On a phone the composer steps aside while it is.
  onFocusChange: (focused: boolean) => void;
  // The panel has opened, possibly under the composer.
  onOpen: (panel: HTMLElement) => void;
}) {
  return (
    <>
      {feedback.error ? <p className="mt-2 text-xs leading-4 text-v2-danger">{feedback.error}</p> : null}
      {feedback.panel ? (
        <FeedbackPanel feedback={feedback} panel={feedback.panel} onFocusChange={onFocusChange} onOpen={onOpen} />
      ) : null}
      {feedback.sentLine ? (
        <div className="mt-2 flex items-center gap-1 text-[0.8125rem] leading-5 text-v2-fg-secondary">
          <CheckIcon className="size-4 shrink-0 text-v2-success" aria-hidden="true" />
          <span>의견을 보냈어요</span>
          <Button variant="text" size="sm" onClick={feedback.edit} className="ml-1">
            수정
          </Button>
        </div>
      ) : null}
    </>
  );
}

function FeedbackPanel({
  feedback,
  panel,
  onFocusChange,
  onOpen,
}: {
  feedback: AnswerFeedbackBinding;
  panel: NonNullable<AnswerFeedbackBinding["panel"]>;
  onFocusChange: (focused: boolean) => void;
  onOpen: (panel: HTMLElement) => void;
}) {
  const titleId = useId();
  const onFocusChangeRef = useRef(onFocusChange);
  onFocusChangeRef.current = onFocusChange;
  const panelRef = useRef<HTMLElement>(null);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  useEffect(() => {
    if (panelRef.current) onOpenRef.current(panelRef.current);
  }, []);
  // A panel that folds takes its focus with it without a blur, so the composer comes back from here.
  useEffect(() => () => onFocusChangeRef.current(false), []);
  // A press on a button must not move the focus off the comment box: on a phone the composer would come back and push
  // the button away before the click lands.
  const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the handlers only watch where the focus is inside the group.
    <section
      ref={panelRef}
      aria-labelledby={titleId}
      className="v2-chat-feedback-panel mt-2 rounded-lg bg-v2-surface p-3.5"
      onFocus={() => onFocusChange(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onFocusChange(false);
      }}
    >
      <div className="-mt-1 -mr-1.5 mb-2 flex items-center justify-between gap-2">
        <p id={titleId} className="text-[0.9375rem] leading-6 font-semibold text-v2-fg">
          어떤 점이 아쉬웠나요?
        </p>
        <IconButton icon={XMarkIcon} label="닫기" disabled={panel.sending} onClick={feedback.close} onMouseDown={keepFocus} />
      </div>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the handler only keeps the focus; the chips inside take the clicks. */}
      <div className="flex flex-wrap gap-2" onMouseDown={keepFocus}>
        {CHAT_FEEDBACK_REASONS.map((reason) => (
          <ToggleChip
            key={reason}
            pressed={panel.reasons.includes(reason)}
            onPressedChange={() => feedback.toggleReason(reason)}
            disabled={panel.sending}
          >
            {CHAT_FEEDBACK_REASON_LABELS[reason]}
          </ToggleChip>
        ))}
      </div>
      <textarea
        aria-label="자세한 의견"
        value={panel.comment}
        onChange={(event) => feedback.changeComment(event.currentTarget.value)}
        readOnly={panel.sending}
        rows={2}
        placeholder="어떤 부분이 문제였나요? (선택)"
        className={cn(
          "mt-2.5 block min-h-16 w-full min-w-0 resize-none rounded-md border border-v2-control-border bg-v2-canvas px-3 py-2 text-base leading-6 text-v2-fg placeholder:text-v2-fg-tertiary focus:border-v2-control-border-strong lg:text-sm",
          v2FocusRing,
        )}
      />
      <div className="mt-2.5 flex justify-end">
        <Button
          variant="primary"
          disabled={!panel.canSend || panel.sending}
          onClick={feedback.send}
          onMouseDown={keepFocus}
        >
          보내기
        </Button>
      </div>
    </section>
  );
}
