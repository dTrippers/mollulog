import type { StoredChatOutcome } from "~/domain/chat-conversation";
import type { ChatStoredAnswerReply } from "~/routes/api.chat";

export type ChatActionClientErrorCode = "session_expired" | "network";

export class ChatActionHttpError extends Error {
  constructor(readonly code: ChatActionClientErrorCode) {
    super();
  }
}

export type ChatStreamHandlers = {
  onStarted?: (started: { conversationUid: string; messageUid: string }) => void;
  onEvent?: (event: import("~/models/al1s-question-contract").QuestionRunEvent) => void;
};

export async function postChatAction<T>(
  payload: unknown,
  fetcher: typeof fetch = fetch,
  handlers: ChatStreamHandlers = {},
): Promise<T> {
  const question = typeof payload === "object" && payload !== null && "intent" in payload && payload.intent === "question";
  const response = await fetcher("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: question ? "application/x-ndjson" : "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new ChatActionHttpError(response.status === 404 ? "session_expired" : "network");
  }
  if (!question) return response.json() as Promise<T>;
  if (!response.body) throw new ChatActionHttpError("network");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const parseLine = (line: string): T | null => {
    if (!line.trim()) return null;
    const message = JSON.parse(line) as Record<string, unknown>;
    if (message.type === "started") {
      if (typeof message.conversationUid !== "string" || typeof message.messageUid !== "string") {
        throw new ChatActionHttpError("network");
      }
      handlers.onStarted?.({ conversationUid: message.conversationUid, messageUid: message.messageUid });
      return null;
    }
    if (message.type === "event") {
      handlers.onEvent?.(message.event as import("~/models/al1s-question-contract").QuestionRunEvent);
      return null;
    }
    if (message.type === "result") return message as T;
    throw new ChatActionHttpError("network");
  };
  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const result = parseLine(line);
      if (result !== null) return result;
    }
    if (done) {
      const result = parseLine(buffer);
      if (result !== null) return result;
      throw new ChatActionHttpError("network");
    }
  }
}

export function mapChatActionErrorCode(error: unknown): ChatActionClientErrorCode {
  return error instanceof ChatActionHttpError ? error.code : "network";
}

const STORED_ANSWER_INTERVAL_MS = 2_000;
// Reads that fail in a row before the page gives up on the connection. A phone that wakes up fails the first few.
const STORED_ANSWER_MAX_FAILURES = 15;

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = window.setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

function untilVisible(signal: AbortSignal): Promise<void> {
  if (document.visibilityState !== "hidden") return Promise.resolve();
  return new Promise((resolve) => {
    const check = () => {
      if (document.visibilityState === "hidden" && !signal.aborted) return;
      document.removeEventListener("visibilitychange", check);
      signal.removeEventListener("abort", check);
      resolve();
    };
    document.addEventListener("visibilitychange", check);
    signal.addEventListener("abort", check, { once: true });
  });
}

/**
 * Waits for the answer of a question whose stream this page does not have: the server goes on with the question and
 * stores its answer after the connection is lost (a phone that switches to another app loses it). Null once `signal`
 * is aborted.
 */
export async function waitForStoredChatAnswer(
  ids: { conversationUid: string; messageUid: string },
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
  intervalMs = STORED_ANSWER_INTERVAL_MS,
): Promise<StoredChatOutcome | null> {
  let failures = 0;
  while (true) {
    await untilVisible(signal);
    if (signal.aborted) return null;
    try {
      const reply = await postChatAction<ChatStoredAnswerReply>({ intent: "answer", ...ids }, fetcher);
      if (reply.state === "settled") return reply.outcome;
      if (reply.state === "interrupted") return { ok: false, code: "network" };
      if (reply.state === "error" && reply.code !== "service_unavailable") return { ok: false, code: reply.code };
      failures = reply.state === "error" ? failures + 1 : 0;
    } catch (error) {
      if (mapChatActionErrorCode(error) === "session_expired") return { ok: false, code: "session_expired" };
      failures += 1;
    }
    if (signal.aborted) return null;
    if (failures >= STORED_ANSWER_MAX_FAILURES) return { ok: false, code: "network" };
    await wait(intervalMs, signal);
  }
}
