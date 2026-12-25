import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";

export type DiscordSignInFeedback = {
  tone: "error";
  text: string;
};

const messages = defineMessages({
  ko: {
    identityInUse: "이미 연결된 Discord 계정이에요. 다른 계정으로 다시 시도해주세요.",
    cancelled: "Discord 로그인을 취소했어요. 다시 시도해주세요.",
    failed: "Discord 로그인에 실패했어요. 다시 시도해주세요.",
  },
  en: {
    identityInUse: "This Discord account is already connected. Please try again with another account.",
    cancelled: "Discord sign-in was cancelled. Please try again.",
    failed: "Discord sign-in failed. Please try again.",
  },
});

/** Maps only known, safe callback codes to user-facing sign-in feedback. */
export function getDiscordSignInFeedback(
  params: URLSearchParams,
  language: SiteLanguage = "ko",
): DiscordSignInFeedback | null {
  const t = messages[language];
  switch (params.get("auth_error")) {
    case "identity_in_use":
      return { tone: "error", text: t.identityInUse };
    case "cancelled":
      return { tone: "error", text: t.cancelled };
    case "failed":
      return { tone: "error", text: t.failed };
    default:
      return null;
  }
}
