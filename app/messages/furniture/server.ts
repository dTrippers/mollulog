// Written by scripts/build-messages.mjs from "server" in messages/*/furniture.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    loadError: "가구 도감을 불러오지 못했어요.",
    invalidRequest: "요청을 확인할 수 없어요.",
    signInToSave: "보유 수량을 저장하려면 로그인해 주세요.",
    invalidSaveRequest: "저장 요청을 확인할 수 없어요.",
    furnitureNotFound: "도감에서 가구를 찾을 수 없어요.",
    saveFailed: "가구 보유량을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
  },
  en: {
    loadError: "Couldn't load the furniture catalog.",
    invalidRequest: "Couldn't read the request.",
    signInToSave: "Sign in to save your quantities.",
    invalidSaveRequest: "Couldn't read the save request.",
    furnitureNotFound: "That furniture item isn't in the catalog.",
    saveFailed: "Couldn't save the quantity. Try again in a moment.",
  },
  ja: {
    loadError: "家具図鑑を読み込めませんでした。",
    invalidRequest: "リクエストを確認できません。",
    signInToSave: "所持数を保存するにはログインしてください。",
    invalidSaveRequest: "保存リクエストを確認できません。",
    furnitureNotFound: "図鑑に該当する家具がありません。",
    saveFailed: "家具の所持数を保存できませんでした。しばらくしてからもう一度お試しください。",
  },
});
