import {
  type ChatConversationSummary,
  type ChatErrorCode,
  type ChatMessage,
  type ChatProgressStep,
  isChatMessageInterrupted,
} from "~/domain/chat-conversation";
import { parseSiteAddress } from "~/lib/site-language";
import type { FailureCode, QuestionRunEvent, QuestionRunResult } from "~/models/al1s-question-contract";

// The part of a run's result that the screen shows. An answer read from the store has no more than this.
export type ChatRunResult =
  | QuestionRunResult
  | Pick<Exclude<QuestionRunResult, { status: "failed" }>, "status" | "answer">
  | { status: "failed"; error: { code: FailureCode } };

export type LiveChatProgress = { progress: ChatProgressStep[]; activeProgressIds: string[] };

export function shouldKeepInFlightChatSend(
  send: { awaitingRefresh: boolean; conversationUid: string | null; messageUid?: string },
  messages: Array<Pick<ChatMessage, "uid" | "status">>,
  latestStatus?: ChatMessage["status"],
): boolean {
  if (!send.awaitingRefresh || !send.conversationUid) return true;
  const message = send.messageUid ? messages.find(({ uid }) => uid === send.messageUid) : undefined;
  return (message?.status ?? latestStatus) === "pending";
}

export function findChatSendOutcome<T>(
  sends: Array<{ messageUid?: string; outcome?: T }>,
  messageUid: string | undefined,
): T | undefined {
  if (!messageUid) return undefined;
  return sends.find((send) => send.messageUid === messageUid)?.outcome;
}

export function settledChatTurnState(
  outcome: { ok: false; code: ChatErrorCode } | { ok: true; result: ChatRunResult },
): {
  pending: false;
  localInFlight: false;
  activeProgressIds: string[];
  failure?: ChatErrorCode;
  result?: Pick<
    Extract<QuestionRunResult, { status: "answered" | "needs_clarification" | "insufficient_evidence" }>,
    "status" | "answer"
  >;
} {
  const settled: { pending: false; localInFlight: false; activeProgressIds: string[] } = {
    pending: false,
    localInFlight: false,
    activeProgressIds: [],
  };
  if (!outcome.ok) return { ...settled, failure: outcome.code };
  if (outcome.result.status === "failed") return { ...settled, failure: outcome.result.error.code };
  return {
    ...settled,
    failure: undefined,
    result: { status: outcome.result.status, answer: outcome.result.answer },
  };
}

export function applyChatProgressEvent(current: LiveChatProgress, event: QuestionRunEvent): LiveChatProgress {
  const key = `${event.round}:${event.callId}`;
  if (event.type === "tool_started") {
    const step: ChatProgressStep = {
      callId: event.callId,
      round: event.round,
      toolName: event.toolName,
      target: event.target,
      ...(event.subject ? { subject: event.subject } : {}),
      ok: false,
      sourceCount: 0,
    };
    const index = current.progress.findIndex((item) => item.callId === event.callId && item.round === event.round);
    const progress = [...current.progress];
    if (index < 0) progress.push(step);
    else progress[index] = step;
    return { progress, activeProgressIds: [...new Set([...current.activeProgressIds, key])] };
  }
  const progress = current.progress.map((step) =>
    step.callId === event.callId && step.round === event.round
      ? { ...step, ok: event.ok, sourceCount: event.sources.length }
      : step,
  );
  return { progress, activeProgressIds: current.activeProgressIds.filter((active) => active !== key) };
}

export type InFlightChatSend = {
  requestId: string;
  conversationUid: string | null;
  title: string;
  startedAt: Date;
  questionCount: number;
};

// The chat on the screen: the conversation in the address, and an id that is the component's key. A new id is a new
// screen with nothing carried over. `startedUid` is the conversation that this screen, a new chat, started.
export type ChatScreen = { conversationUid: string | null; id: number; startedUid?: string };

// The screen after the address changes to `conversationUid`. It is a new one, except on the one move from a new chat to
// the conversation that this very screen started: then the screen carries on through the answer.
export function moveChatScreen(screen: ChatScreen, conversationUid: string | null): ChatScreen {
  if (screen.conversationUid === conversationUid) return screen;
  const carriesOn = screen.startedUid !== undefined && screen.startedUid === conversationUid;
  return { conversationUid, id: carriesOn ? screen.id : screen.id + 1 };
}

export function canApplyChatResponse(
  mounted: boolean,
  conversationUid: string | null,
  pendingLocation?: { pathname: string; search: string },
): boolean {
  if (!mounted) return false;
  if (!pendingLocation) return true;
  if (parseSiteAddress(pendingLocation.pathname).sitePath !== "/chat") return false;
  return new URLSearchParams(pendingLocation.search).get("c") === conversationUid;
}

// The state of the chat screen that the page light follows: nothing asked yet, an answer on its way, the last answer in,
// or the last answer failed (or was interrupted).
export type ChatScreenPhase = "start" | "answering" | "answered" | "failed";

export function getChatScreenPhase(
  turns: Array<{ pending?: boolean; failure?: unknown; interrupted?: boolean }>,
): ChatScreenPhase {
  const last = turns.at(-1);
  if (!last) return "start";
  if (last.pending) return "answering";
  if (last.failure || last.interrupted) return "failed";
  return "answered";
}

// The phase of a conversation as it is stored, for the screen's first render before the chat reports its own.
export function getStoredChatPhase(messages: ChatMessage[], loadedAt: Date): ChatScreenPhase {
  return getChatScreenPhase(
    messages.map((message) => {
      const interrupted = message.status === "pending" && isChatMessageInterrupted(message, loadedAt);
      return {
        pending: message.status === "pending" && !interrupted,
        interrupted,
        failure: message.status === "failed",
      };
    }),
  );
}

// `toTurn` also receives the turn this one replaces, so the screen can carry over state that the stored message does not
// hold, such as the turn's React key.
export function reconcileChatTurns<T extends { messageUid?: string; localInFlight?: boolean }>(
  current: T[],
  messages: ChatMessage[],
  toTurn: (message: ChatMessage, replaced?: T) => T,
): T[] {
  const currentByUid = new Map<string, T>();
  for (const turn of current) {
    if (turn.messageUid) currentByUid.set(turn.messageUid, turn);
  }
  const next = messages.map((message) => {
    const local = currentByUid.get(message.uid);
    return local?.localInFlight && message.status === "pending" ? local : toTurn(message, local);
  });
  next.push(...current.filter((turn) => !turn.messageUid));
  return next;
}

export function addInFlightChatSends(
  conversations: ChatConversationSummary[],
  sends: InFlightChatSend[],
): ChatConversationSummary[] {
  const summaries = new Map(conversations.map((conversation) => [conversation.uid, conversation]));
  const active = new Map<string, ChatConversationSummary>();
  for (const send of [...sends].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())) {
    if (!send.conversationUid || active.has(send.conversationUid)) continue;
    const saved = summaries.get(send.conversationUid);
    active.set(send.conversationUid, {
      uid: send.conversationUid,
      title: saved?.title ?? send.title,
      lastMessageAt: send.startedAt,
      questionCount: send.questionCount,
      latestMessage: { status: "pending", updatedAt: send.startedAt },
    });
  }
  const activeUids = new Set(active.keys());
  return [...active.values(), ...conversations.filter((conversation) => !activeUids.has(conversation.uid))];
}
