import type { StoredAccountLabel } from "~/domain/account-label";
import { CHAT_WEEKLY_QUESTION_LIMIT } from "~/domain/chat-quota";

/** An account that may use the AI chatbot. A null limit means no weekly limit. */
export type ChatAccess = { weeklyQuestionLimit: number | null };

// The chatbot opens to selected accounts first. This is the only place that decides who may use it.
export function getChatAccess(account: {
  active: boolean;
  role: string;
  labels: readonly StoredAccountLabel[];
}): ChatAccess | null {
  if (!account.active) return null;
  if (account.role === "admin") return { weeklyQuestionLimit: null };
  if (account.labels.includes("chat_early_access")) return { weeklyQuestionLimit: CHAT_WEEKLY_QUESTION_LIMIT };
  return null;
}
