// Written by scripts/build-messages.mjs from "passkeyList" in messages/*/account.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    addFailed: "Passkey를 추가하는 중 오류가 발생했어요.",
    today: "오늘",
    daysAgo: ({ days }: { days: number }) => `${days}일 전`,
    add: "Passkey 추가",
  },
  en: {
    addFailed: "Something went wrong while adding the passkey.",
    today: "Today",
    daysAgo: ({ days }: { days: number }) => `${days} ${pluralForm("en", days) === "one" ? `day` : `days`} ago`,
    add: "Add passkey",
  },
  ja: {
    addFailed: "パスキーの追加中にエラーが発生しました。",
    today: "今日",
    daysAgo: ({ days }: { days: number }) => `${days}日前`,
    add: "パスキーを追加",
  },
});
