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
});
