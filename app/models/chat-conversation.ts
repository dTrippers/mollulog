import {
  completePostgresChatMessage,
  listPostgresChatConversations,
  type PostgresChatOptions,
  readPostgresChatConversation,
  readPostgresChatQuota,
  removePostgresChatAnswerFeedback,
  retryPostgresChatMessage,
  savePostgresChatAnswerFeedback,
  type StartChatMessageResult,
  startPostgresChatMessage,
} from "~/db/postgres/chat-conversations";
import type { ChatConversation, ChatConversationSummary, ChatMessageOutcome } from "~/domain/chat-conversation";
import type { ChatAnswerFeedback } from "~/domain/chat-feedback";
import type { ChatQuota } from "~/domain/chat-quota";

export type { StartChatMessageResult, StartedChatMessage } from "~/db/postgres/chat-conversations";

export function listChatConversations(
  env: Env,
  input: { senseiId: number; now: Date; listDays: number },
  options: PostgresChatOptions = {},
): Promise<ChatConversationSummary[]> {
  return listPostgresChatConversations(env, input, options);
}

export function readChatConversation(
  env: Env,
  input: { senseiId: number; conversationUid: string },
  options: PostgresChatOptions = {},
): Promise<ChatConversation | null> {
  return readPostgresChatConversation(env, input, options);
}

export function readChatQuota(
  env: Env,
  input: { senseiId: number; weeklyQuestionLimit: number | null; now: Date },
  options: PostgresChatOptions = {},
): Promise<ChatQuota> {
  return readPostgresChatQuota(env, input, options);
}

export function startChatMessage(
  env: Env,
  input: {
    senseiId: number;
    weeklyQuestionLimit: number | null;
    conversationUid: string | null;
    question: string;
    personalMode: boolean;
    now: Date;
  },
  options: PostgresChatOptions = {},
): Promise<StartChatMessageResult> {
  return startPostgresChatMessage(env, input, options);
}

export function retryChatMessage(
  env: Env,
  input: {
    senseiId: number;
    weeklyQuestionLimit: number | null;
    conversationUid: string;
    messageUid: string;
    personalMode: boolean;
    now: Date;
  },
  options: PostgresChatOptions = {},
): Promise<StartChatMessageResult> {
  return retryPostgresChatMessage(env, input, options);
}

export function completeChatMessage(
  env: Env,
  input: { messageUid: string; outcome: ChatMessageOutcome; now: Date },
  options: PostgresChatOptions = {},
): Promise<void> {
  return completePostgresChatMessage(env, input, options);
}

// False: the account has no such answer.
export function saveChatAnswerFeedback(
  env: Env,
  input: { senseiId: number; messageUid: string; feedback: ChatAnswerFeedback },
  options: PostgresChatOptions = {},
): Promise<boolean> {
  return savePostgresChatAnswerFeedback(env, input, options);
}

export function removeChatAnswerFeedback(
  env: Env,
  input: { senseiId: number; messageUid: string },
  options: PostgresChatOptions = {},
): Promise<void> {
  return removePostgresChatAnswerFeedback(env, input, options);
}
