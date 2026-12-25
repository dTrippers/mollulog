import type { DiscordConnectionStatus } from "~/db/postgres/schema";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";

export type DiscordConnectionState = DiscordConnectionStatus | "none";

// The status words are shared by the notification settings screen and the link on the profile screen.
const messages = defineMessages({
  ko: {
    status: { none: "연결되지 않음", pending: "연결 확인 중", active: "연결됨", failed: "연결 실패" },
    notice: {
      unlinked: "Discord 알림 연결을 해제했어요.",
      identity_in_use: "이미 다른 선생님 계정에 연결된 Discord 계정이에요.",
      signin_required: "로그인 후 다시 시도해주세요.",
      cancelled: "Discord 알림 연결을 취소했어요. 다시 시도해주세요.",
      failed: "Discord 알림 연결에 실패했어요. 다시 시도해주세요.",
    },
  },
  en: {
    status: { none: "Not connected", pending: "Checking connection", active: "Connected", failed: "Connection failed" },
    notice: {
      unlinked: "Discord notifications disconnected.",
      identity_in_use: "This Discord account is already connected to another Sensei's account.",
      signin_required: "Please sign in and try again.",
      cancelled: "Discord notification setup was canceled. Please try again.",
      failed: "Couldn't connect Discord notifications. Please try again.",
    },
  },
});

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
