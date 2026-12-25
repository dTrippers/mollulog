import type { DiscordConnectionStatus } from "~/db/postgres/schema";

export type DiscordConnectionState = DiscordConnectionStatus | "none";

// The status words are shared by the notification settings screen and the link on the profile screen.
const STATUS_LABELS: Record<DiscordConnectionState, string> = {
  none: "연결되지 않음",
  pending: "연결 확인 중",
  active: "연결됨",
  failed: "연결 실패",
};

export function discordConnectionStatusLabel(status: DiscordConnectionStatus | null | undefined): string {
  return STATUS_LABELS[status ?? "none"];
}

export type DiscordNotificationNotice = { tone: "success" | "error"; text: string };

type NoticeCode = "unlinked" | "identity_in_use" | "signin_required" | "cancelled" | "failed";

const NOTICES: Record<NoticeCode, DiscordNotificationNotice> = {
  unlinked: { tone: "success", text: "Discord 알림 연결을 해제했어요." },
  identity_in_use: { tone: "error", text: "이미 다른 선생님 계정에 연결된 Discord 계정이에요." },
  signin_required: { tone: "error", text: "로그인 후 다시 시도해주세요." },
  cancelled: { tone: "error", text: "Discord 알림 연결을 취소했어요. 다시 시도해주세요." },
  failed: { tone: "error", text: "Discord 알림 연결에 실패했어요. 다시 시도해주세요." },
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
): DiscordNotificationNotice | null {
  const code = params.get("discord_notice");
  if (!code || !Object.hasOwn(NOTICES, code)) return null;
  const notice = NOTICES[code as NoticeCode];
  if (code === "unlinked") return status === null ? notice : null;
  return status === "pending" || status === "active" ? null : notice;
}
