// What an account said about an AI chat answer. Browser code reads this module, so it holds no server dependency.

export const CHAT_FEEDBACK_REASONS = ["incorrect", "off_topic", "incomplete", "unclear"] as const;
export type ChatFeedbackReason = (typeof CHAT_FEEDBACK_REASONS)[number];

export type ChatAnswerFeedback =
  | { rating: "good" }
  // The rating is stored before its reasons, so a bad rating can have neither.
  | { rating: "bad"; reasons: ChatFeedbackReason[]; comment: string | null };

export type ChatFeedbackRating = ChatAnswerFeedback["rating"];

export const CHAT_FEEDBACK_REASON_LABELS: Record<ChatFeedbackReason, string> = {
  incorrect: "사실과 달라요",
  off_topic: "질문과 다른 답이에요",
  incomplete: "내용이 부족해요",
  unclear: "이해하기 어려워요",
};

const reasonCodes = new Set<string>(CHAT_FEEDBACK_REASONS);

/** The reasons once each, in the order of `CHAT_FEEDBACK_REASONS`, so equal choices are equal lists. */
export function normalizeChatFeedbackReasons(reasons: readonly ChatFeedbackReason[]): ChatFeedbackReason[] {
  return CHAT_FEEDBACK_REASONS.filter((reason) => reasons.includes(reason));
}

/** A comment without surrounding whitespace; one with nothing else is null. */
export function normalizeChatFeedbackComment(comment: string | null): string | null {
  const trimmed = comment?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/** Reads a submitted rating. Anything that is not a rating with known reasons and a text or empty comment is undefined. */
export function parseChatAnswerFeedback(value: unknown): ChatAnswerFeedback | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const { rating, reasons, comment } = value as Record<string, unknown>;
  if (rating === "good") return { rating: "good" };
  if (rating !== "bad") return undefined;
  if (reasons !== undefined && !Array.isArray(reasons)) return undefined;
  if (comment !== undefined && comment !== null && typeof comment !== "string") return undefined;
  const submittedReasons: unknown[] = reasons ?? [];
  if (!submittedReasons.every((reason): reason is ChatFeedbackReason => typeof reason === "string" && reasonCodes.has(reason))) {
    return undefined;
  }
  return {
    rating: "bad",
    reasons: normalizeChatFeedbackReasons(submittedReasons),
    comment: normalizeChatFeedbackComment(comment ?? null),
  };
}

export function chatAnswerFeedbackEquals(a: ChatAnswerFeedback | null, b: ChatAnswerFeedback | null): boolean {
  if (a === null || b === null) return a === b;
  if (a.rating === "good" || b.rating === "good") return a.rating === b.rating;
  return a.comment === b.comment && a.reasons.length === b.reasons.length && a.reasons.every((reason, index) => reason === b.reasons[index]);
}

/** Whether the person has said anything about a bad answer beyond the rating. */
export function chatAnswerFeedbackHasDetail(feedback: ChatAnswerFeedback | null): boolean {
  return feedback?.rating === "bad" && (feedback.reasons.length > 0 || feedback.comment !== null);
}

/** The messages with the feedback of their answers. A message nobody rated stays as it is. */
export function withChatFeedback<T extends { uid: string }>(
  messages: readonly T[],
  feedback: ReadonlyMap<string, ChatAnswerFeedback>,
): Array<T & { feedback?: ChatAnswerFeedback }> {
  return messages.map((message) => {
    const rated = feedback.get(message.uid);
    return rated ? { ...message, feedback: rated } : message;
  });
}
