import type { SiteLanguage } from "~/lib/site-language";
import { messages } from "~/messages/account/discord-profile-feedback";

export type DiscordProfileFeedback = {
  tone: "success" | "error";
  text: string;
};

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
