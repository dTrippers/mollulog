import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";

export type DiscordProfileFeedback = {
  tone: "success" | "error";
  text: string;
};

const messages = defineMessages({
  ko: {
    linked: "Discord 로그인 계정이 연결됐어요.",
    identityInUse: "이미 다른 선생님 계정에 연결된 Discord 계정이에요.",
    signinRequired: "로그인 후 다시 시도해주세요.",
    cancelled: "Discord 로그인을 취소했어요. 다시 시도해주세요.",
    failed: "Discord 계정 연결에 실패했어요. 다시 시도해주세요.",
  },
  en: {
    linked: "Discord sign-in account connected.",
    identityInUse: "This Discord account is already connected to another Sensei's account.",
    signinRequired: "Please sign in and try again.",
    cancelled: "Discord sign-in was canceled. Please try again.",
    failed: "Couldn't connect your Discord account. Please try again.",
  },
});

/** Maps profile-only Discord login-link action codes to safe user-facing feedback. */
export function getDiscordProfileFeedback(
  params: URLSearchParams,
  language: SiteLanguage = "ko",
): DiscordProfileFeedback | null {
  const text = messages[language];
  if (params.get("discord_auth") === "linked") {
    return { tone: "success", text: text.linked };
  }
  if (params.get("discord_error") === "identity_in_use") {
    return { tone: "error", text: text.identityInUse };
  }
  if (params.get("discord_error") === "signin_required") {
    return { tone: "error", text: text.signinRequired };
  }
  if (params.get("discord_error") === "cancelled") {
    return { tone: "error", text: text.cancelled };
  }
  if (params.get("discord_error") === "failed") {
    return { tone: "error", text: text.failed };
  }
  return null;
}
