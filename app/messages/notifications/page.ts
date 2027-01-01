// Written by scripts/build-messages.mjs from "page" in messages/*/notifications.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "알림 설정",
    description: "컨텐츠 일정을 잊지 않도록 알림으로 받아보세요",
    methodRequired: "알림 수단 등록 필요",
    nothingEnabled: "켜진 알림이 없어요",
    saveFailed: "알림 설정을 저장하지 못했어요.",
    unlinkFailed: "Discord 알림 연결을 해제하지 못했어요.",
    badRequest: "잘못된 요청이에요.",
  },
  en: {
    title: "Notification Settings",
    description: "Get notified so you don't miss anything on the content schedule.",
    methodRequired: "Set up a notification method",
    nothingEnabled: "No notifications are turned on",
    saveFailed: "Couldn't save your notification settings.",
    unlinkFailed: "Couldn't disconnect Discord notifications.",
    badRequest: "That request wasn't valid.",
  },
  ja: {
    title: "通知設定",
    description: "コンテンツの日程を忘れないように、通知を受け取りましょう",
    methodRequired: "通知方法の登録が必要です",
    nothingEnabled: "オンになっている通知はありません",
    saveFailed: "通知設定を保存できませんでした。",
    unlinkFailed: "Discord通知の連携を解除できませんでした。",
    badRequest: "不正なリクエストです。",
  },
});
