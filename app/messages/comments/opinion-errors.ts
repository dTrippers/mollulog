// Written by scripts/build-messages.mjs from "opinionErrors" in messages/*/comments.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    signinRequired: "로그인이 필요해요.",
    badRequest: "잘못된 요청이에요.",
    invalidValue: "설정 값이 올바르지 않아요.",
    saveFailed: "설정을 저장하지 못했어요.",
  },
  en: {
    signinRequired: "Please sign in.",
    badRequest: "That request wasn't valid.",
    invalidValue: "The setting value isn't valid.",
    saveFailed: "Couldn't save the setting.",
  },
  ja: {
    signinRequired: "ログインが必要です。",
    badRequest: "不正なリクエストです。",
    invalidValue: "設定値が正しくありません。",
    saveFailed: "設定を保存できませんでした。",
  },
});
