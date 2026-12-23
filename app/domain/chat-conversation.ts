import type { ChatAnswerFeedback } from "~/domain/chat-feedback";
import { formatShare } from "~/domain/format-share";
import {
  type Answer,
  type AnswerBlock,
  type AnswerSource,
  type AnswerStatus,
  type FailureCode,
  type HistoryMessage,
  parseAnswerBlocks,
  parseAnswerLinks,
  parseSourceSubject,
  REQUEST_LIMITS,
  type SourceKind,
} from "~/models/al1s-question-contract";

// The conversation list shows conversations with a message in this many days. Older conversations stay stored.
export const CHAT_CONVERSATION_LIST_DAYS = 30;
export const CHAT_TITLE_CODE_POINTS = 100;
// AL-1S stops a run after 120 seconds (the claude-haiku-5-5 run budget). A message still pending after this window
// lost its request and is interrupted.
export const CHAT_PENDING_STALE_MS = 3 * 60 * 1000;

// Error codes the chat action can return. `ChatMessageFailureCode` lists the ones that can also be
// stored on a message; `network` exists only on the client.
export type ChatErrorCode =
  | "rate_limited"
  | "weekly_quota_exceeded"
  | "service_unavailable"
  | FailureCode
  | "member_data_unavailable"
  | "snapshot_too_large"
  | "session_expired"
  | "consent_required"
  | "conversation_not_found"
  | "conversation_busy"
  | "network";

export type ChatMessageFailureCode = Exclude<
  ChatErrorCode,
  "rate_limited" | "weekly_quota_exceeded" | "session_expired" | "conversation_not_found" | "conversation_busy" | "network"
>;

export type ChatMessageStatus = "pending" | AnswerStatus | "failed";

export type ChatMessage = {
  uid: string;
  seq: number;
  question: string;
  personalMode: boolean;
  status: ChatMessageStatus;
  answer: Answer | null;
  progress: ChatProgressStep[] | null;
  failureCode: ChatMessageFailureCode | null;
  // What the account said about the answer. An answer nobody rated has none.
  feedback?: ChatAnswerFeedback;
  createdAt: Date;
  updatedAt: Date;
};

export type ChatProgressStep = {
  callId: string;
  round: number;
  toolName: string;
  target: string | null;
  subject?: NonNullable<AnswerSource["subject"]>;
  ok: boolean;
  sourceCount: number;
};

export type ChatConversationSummary = {
  uid: string;
  title: string;
  lastMessageAt: Date;
  questionCount: number;
  latestMessage: Pick<ChatMessage, "status" | "updatedAt">;
};

export type ChatConversation = Omit<ChatConversationSummary, "questionCount" | "latestMessage"> & {
  messages: ChatMessage[];
};

export type ChatConversationListStatus = "in_progress" | "failed" | null;

export function getChatConversationListStatus(
  latestMessage: Pick<ChatMessage, "status" | "updatedAt">,
  now: Date,
): ChatConversationListStatus {
  if (latestMessage.status === "pending") {
    return isChatMessageInterrupted(latestMessage, now) ? "failed" : "in_progress";
  }
  return latestMessage.status === "failed" ? "failed" : null;
}

export type ChatMessageOutcome =
  | { status: AnswerStatus; answer: Answer; runId: string; progress?: ChatProgressStep[] }
  | { status: "failed"; failureCode: ChatMessageFailureCode; runId: string | null; progress?: ChatProgressStep[] };

// A finished message as the page needs it, live from the stream or read from the store.
export type StoredChatOutcome =
  | { ok: true; result: { status: AnswerStatus; answer: Answer } }
  | { ok: false; code: ChatErrorCode };

const answerStatuses = new Set<string>(["answered", "needs_clarification", "insufficient_evidence"]);
const messageStatuses = new Set<string>(["pending", "failed", ...answerStatuses]);
const sourceKinds = new Set<string>(["knowledge", "student", "schedule", "raid_stats", "member", "content"]);
const messageFailureCodes = new Set<string>([
  "service_unavailable",
  "invalid_request",
  "provider_failure",
  "budget_exhausted",
  "timeout",
  "validation_failed",
  "internal_error",
  "member_data_unavailable",
  "snapshot_too_large",
  "consent_required",
]);

export function chatConversationTitle(question: string): string {
  return [...question.trim().replace(/\s+/g, " ")].slice(0, CHAT_TITLE_CODE_POINTS).join("");
}

// The words the party cards show for a student without a name.
const UNKNOWN_STUDENT_NAME = "알 수 없는 학생";

// Kept here, not beside the card's other functions: `api/` bundles this file, and those import the ranks client, which only `web/` can load.
/** The formation of a raid party card in words, for the copy of an answer. */
export function raidPartyCopyText(block: Extract<AnswerBlock, { type: "raid_party" }>): string {
  const lines = block.parties.map((party, index) => {
    const students = party.flatMap((student) =>
      student === null
        ? []
        : [
            `${student.name ?? UNKNOWN_STUDENT_NAME} ${student.studentTier}성${student.weaponTier > 0 ? `·전용무기 ${student.weaponTier}성` : ""}${student.isAssist ? "(조력)" : ""}`,
          ],
    );
    return `- ${index + 1}파티: ${students.join(", ")}`;
  });
  return [`${block.rank.toLocaleString("ko-KR")}위 기록 (점수 ${block.score.toLocaleString("ko-KR")}점)`, ...lines].join("\n");
}

/** A popular formation in words, for the copy of an answer. */
export function raidComboCopyText(block: Extract<AnswerBlock, { type: "raid_combo" }>): string {
  const lines = block.parties.map((party, index) => {
    const names = party.flatMap((student) => (student === null ? [] : [student.name ?? UNKNOWN_STUDENT_NAME]));
    return `- ${index + 1}파티: ${names.join(", ")}`;
  });
  return [`인기 조합 #${block.place} (사용 비율 ${formatShare(block.count / block.sampleSize)})`, ...lines].join("\n");
}

export function chatAnswerCopyText(answer: Answer): string {
  if (answer.blocks.length === 1 && answer.blocks[0]?.type === "plaintext") return answer.text;
  return answer.blocks.map((block) => {
    if (block.type === "plaintext") return block.text;
    if (block.type === "markdown") return block.text.replace(/\*\*(\S(?:[^\n]*?\S)?)\*\*/g, "$1").replace(/__(.*?)__/gs, "$1");
    if (block.type === "raid_party") return raidPartyCopyText(block);
    if (block.type === "raid_combo") return raidComboCopyText(block);
    const all = block.series.flatMap((series) => series.values).filter((value): value is number => value !== null);
    const pcts = all.map((value) => block.unit === "fraction" ? value * 100 : value);
    const decimal = pcts.some((value) => Math.round(value * 10) % 10 !== 0);
    const format = (value: number | null) => {
      if (value === null) return "–";
      if (block.unit === "percent" || block.unit === "fraction") {
        const percentage = block.unit === "fraction" ? value * 100 : value;
        return `${percentage > 0 && percentage < 0.1 ? "<0.1" : decimal ? percentage.toFixed(1) : Math.round(percentage)}%`;
      }
      return block.unit === "count" ? value.toLocaleString("ko-KR") : String(value);
    };
    return `${block.title}\n${block.categories.map((category, index) => `- ${category}: ${block.series.map((series) => series.name === null ? format(series.values[index] ?? null) : `${series.name} ${format(series.values[index] ?? null)}`).join(", ")}`).join("\n")}`;
  }).join("\n\n");
}

export function isChatMessageInterrupted(message: Pick<ChatMessage, "status" | "updatedAt">, now: Date): boolean {
  return message.status === "pending" && now.getTime() - message.updatedAt.getTime() > CHAT_PENDING_STALE_MS;
}

export function isChatMessageInProgress(message: Pick<ChatMessage, "status" | "updatedAt">, now: Date): boolean {
  return message.status === "pending" && !isChatMessageInterrupted(message, now);
}

// A failed or interrupted message can be asked again. An answered message cannot.
export function isChatMessageRetryable(message: Pick<ChatMessage, "status" | "updatedAt">, now: Date): boolean {
  return message.status === "failed" || isChatMessageInterrupted(message, now);
}

function clampHistoryText(value: string): string {
  return [...value].slice(-REQUEST_LIMITS.historyMessageCodePoints).join("");
}

// Earlier answered turns become context for the next question. A turn that sent member data is context only for
// another member-data question, so a public question never carries a personal answer.
export function buildChatHistory(
  messages: ReadonlyArray<Pick<ChatMessage, "question" | "personalMode" | "status" | "answer">>,
  personalMode: boolean,
): HistoryMessage[] {
  return messages
    .flatMap((message): HistoryMessage[] =>
      answerStatuses.has(message.status) && message.answer && (personalMode || !message.personalMode)
        ? [
            { role: "user", text: clampHistoryText(message.question) },
            { role: "assistant", text: clampHistoryText(message.answer.text) },
          ]
        : [],
    )
    .slice(-REQUEST_LIMITS.historyMessages);
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function parseChatMessageStatus(value: string): ChatMessageStatus {
  if (!messageStatuses.has(value)) throw new Error("Stored chat message status is invalid.");
  return value as ChatMessageStatus;
}

export function parseChatMessageFailureCode(value: string | null): ChatMessageFailureCode | null {
  if (value === null) return null;
  if (!messageFailureCodes.has(value)) throw new Error("Stored chat message failure code is invalid.");
  return value as ChatMessageFailureCode;
}

export function parseChatAnswer(value: unknown): Answer | null {
  if (value === null) return null;
  const answer = record(value);
  if (
    !answer ||
    typeof answer.text !== "string" ||
    !Array.isArray(answer.sources) ||
    !Array.isArray(answer.limitations) ||
    !answer.limitations.every((limitation) => typeof limitation === "string")
  ) {
    throw new Error("Stored chat answer is invalid.");
  }
  const sources = answer.sources.map((value): AnswerSource => {
    const source = record(value);
    if (
      !source ||
      typeof source.sourceId !== "string" ||
      typeof source.kind !== "string" ||
      !sourceKinds.has(source.kind) ||
      typeof source.label !== "string"
    ) {
      throw new Error("Stored chat answer source is invalid.");
    }
    const subject = source.subject === undefined ? undefined : parseSourceSubject(source.subject);
    return {
      sourceId: source.sourceId,
      kind: source.kind as SourceKind,
      label: source.label,
      ...(subject === undefined ? {} : { subject }),
    };
  });
  return { text: answer.text, blocks: parseAnswerBlocks(answer.blocks, answer.text), sources, limitations: answer.limitations as string[], ...parseAnswerLinks(answer.links) };
}

export function parseChatProgress(value: unknown): ChatProgressStep[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) return null;
  return value.flatMap((value): ChatProgressStep[] => {
    const step = record(value);
    if (
      !step ||
      typeof step.callId !== "string" ||
      !step.callId ||
      !Number.isInteger(step.round) ||
      (step.round as number) < 0 ||
      typeof step.toolName !== "string" ||
      !step.toolName ||
      (step.target !== null && typeof step.target !== "string") ||
      typeof step.ok !== "boolean" ||
      !Number.isInteger(step.sourceCount) ||
      (step.sourceCount as number) < 0
    ) return [];
    const subject = step.subject === undefined ? undefined : parseSourceSubject(step.subject);
    if (step.subject !== undefined && subject === undefined) return [];
    return [{
      callId: step.callId,
      round: step.round as number,
      toolName: step.toolName,
      target: step.target as string | null,
      ...(subject ? { subject } : {}),
      ok: step.ok,
      sourceCount: step.sourceCount as number,
    }];
  });
}
