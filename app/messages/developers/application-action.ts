// Written by scripts/build-messages.mjs from "applicationAction" in messages/*/developers.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    checkRequest: "요청 내용을 확인해주세요.",
    unknownRequest: "요청을 확인할 수 없어요.",
    createFailed: "애플리케이션을 만들지 못했어요. 잠시 후 다시 시도해주세요.",
    saveFailed: "변경사항을 저장하지 못했어요. 잠시 후 다시 시도해주세요.",
    regenerateFailed: "Client Secret을 재발급하지 못했어요. 잠시 후 다시 시도해주세요.",
    deleteFailed: "애플리케이션을 삭제하지 못했어요. 잠시 후 다시 시도해주세요.",
  },
  en: {
    checkRequest: "Check the request.",
    unknownRequest: "We couldn't verify the request.",
    createFailed: "Couldn't create the application. Please try again in a moment.",
    saveFailed: "Couldn't save your changes. Please try again in a moment.",
    regenerateFailed: "Couldn't regenerate the client secret. Please try again in a moment.",
    deleteFailed: "Couldn't delete the application. Please try again in a moment.",
  },
  ja: {
    checkRequest: "リクエスト内容を確認してください。",
    unknownRequest: "リクエストを確認できません。",
    createFailed: "アプリケーションを作成できませんでした。しばらくしてからもう一度お試しください。",
    saveFailed: "変更を保存できませんでした。しばらくしてからもう一度お試しください。",
    regenerateFailed: "Client Secretを再発行できませんでした。しばらくしてからもう一度お試しください。",
    deleteFailed: "アプリケーションを削除できませんでした。しばらくしてからもう一度お試しください。",
  },
});
