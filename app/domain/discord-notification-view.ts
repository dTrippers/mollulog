import type { DiscordConnectionStatus } from "~/db/postgres/schema";
import type { SiteLanguage } from "~/lib/site-language";
import { messages } from "~/messages/notifications/discord-notification-view";

export type DiscordConnectionState = DiscordConnectionStatus | "none";

export function discordConnectionStatusLabel(
  status: DiscordConnectionStatus | null | undefined,
  language: SiteLanguage = "ko",
): string {
  return messages[language].status[status ?? "none"];
}

export type DiscordNotificationNotice = { tone: "success" | "error"; text: string };

type NoticeCode = "unlinked" | "identity_in_use" | "signin_required" | "cancelled" | "failed";

const NOTICE_TONES: Record<NoticeCode, DiscordNotificationNotice["tone"]> = {
  unlinked: "success",
  identity_in_use: "error",
  signin_required: "error",
  cancelled: "error",
  failed: "error",
};

/**
 * Maps the `discord_notice` result of the connect flow to a notice for the notification settings screen. The
 * parameter stays in the address, so a result is shown only while the connection still fits it: an unlink result
 * only without a connection, and a failure or cancel only while the connection is neither pending nor active. The
 * `pending` result is not a notice, because the pending status already says it.
 */
export function getDiscordNotificationNotice(
  params: URLSearchParams,
  status: DiscordConnectionStatus | null,
  language: SiteLanguage = "ko",
): DiscordNotificationNotice | null {
  const code = params.get("discord_notice");
  if (!code || !Object.hasOwn(NOTICE_TONES, code)) return null;
  const notice = { tone: NOTICE_TONES[code as NoticeCode], text: messages[language].notice[code as NoticeCode] };
  if (code === "unlinked") return status === null ? notice : null;
  return status === "pending" || status === "active" ? null : notice;
}
