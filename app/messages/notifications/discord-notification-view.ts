// Written by scripts/build-messages.mjs from "discordNotificationView" in messages/*/notifications.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    status: {
      none: "연결되지 않음",
      pending: "연결 확인 중",
      active: "연결됨",
      failed: "연결 실패",
    },
    notice: {
      unlinked: "Discord 알림 연결을 해제했어요.",
      identity_in_use: "이미 다른 선생님 계정에 연결된 Discord 계정이에요.",
      signin_required: "로그인 후 다시 시도해주세요.",
      cancelled: "Discord 알림 연결을 취소했어요. 다시 시도해주세요.",
      failed: "Discord 알림 연결에 실패했어요. 다시 시도해주세요.",
    },
  },
  en: {
    status: {
      none: "Not connected",
      pending: "Checking connection",
      active: "Connected",
      failed: "Connection failed",
    },
    notice: {
      unlinked: "Discord notifications disconnected.",
      identity_in_use: "This Discord account is already connected to another Sensei's account.",
      signin_required: "Please sign in and try again.",
      cancelled: "Discord notification setup was canceled. Please try again.",
      failed: "Couldn't connect Discord notifications. Please try again.",
    },
  },
  ja: {
    status: {
      none: "未連携",
      pending: "連携を確認中",
      active: "連携済み",
      failed: "連携失敗",
    },
    notice: {
      unlinked: "Discord通知の連携を解除しました。",
      identity_in_use: "このDiscordアカウントは、すでに別の先生のアカウントに連携されています。",
      signin_required: "ログインしてからもう一度お試しください。",
      cancelled: "Discord通知の連携をキャンセルしました。もう一度お試しください。",
      failed: "Discord通知の連携に失敗しました。もう一度お試しください。",
    },
  },
});
