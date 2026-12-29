// Written by scripts/build-messages.mjs from "notificationConnectionPanel" in messages/*/notifications.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    unlinkConfirmation: "연결을 끊으면 모든 알림을 받을 수 없어요. 정말 연결을 끊을까요?",
    heading: "알림 수단",
    cancelConnection: "연결 취소",
    disconnect: "연결 해제",
    retry: "다시 시도",
    connect: "연결",
    messageLanguage: "",
  },
  en: {
    unlinkConfirmation: "If you disconnect, you won't receive any notifications. Do you want to disconnect?",
    heading: "Notification Method",
    cancelConnection: "Cancel connection",
    disconnect: "Disconnect",
    retry: "Try again",
    connect: "Connect",
    messageLanguage: "Discord messages are sent in Korean for now.",
  },
  ja: {
    unlinkConfirmation: "連携を解除すると、すべての通知を受け取れなくなります。本当に解除しますか？",
    heading: "通知方法",
    cancelConnection: "連携をキャンセル",
    disconnect: "連携解除",
    retry: "もう一度試す",
    connect: "連携",
    messageLanguage: "現在、Discordの通知メッセージは韓国語で送信されます。",
  },
});
