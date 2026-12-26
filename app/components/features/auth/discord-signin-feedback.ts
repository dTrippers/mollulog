import type { SiteLanguage } from "~/lib/site-language";
import { messages } from "~/messages/account/discord-signin-feedback";

export type DiscordSignInFeedback = {
  tone: "error";
  text: string;
};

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
