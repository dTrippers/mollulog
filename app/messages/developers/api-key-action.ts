// Written by scripts/build-messages.mjs from "apiKeyAction" in messages/*/developers.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    nameRequired: "키 이름을 입력해주세요.",
    nameLength: "키 이름은 1자부터 80자까지 입력해주세요",
    scopeRequired: "권한을 하나 이상 선택해주세요",
    issueFailed: "API 키를 발급하지 못했어요. 잠시 후 다시 시도해주세요.",
    updateTargetMissing: "수정할 API 키를 찾지 못했어요.",
    updateNotFound: "수정할 수 있는 API 키를 찾지 못했어요.",
    updateFailed: "잠시 후 다시 시도해주세요.",
    revokeTargetMissing: "삭제할 API 키를 찾지 못했어요.",
    revokeNotFound: "삭제할 수 있는 API 키를 찾지 못했어요.",
    revokeFailed: "API 키를 삭제하지 못했어요. 잠시 후 다시 시도해주세요.",
    unknownRequest: "요청을 확인할 수 없어요.",
    invalidInput: "입력한 내용을 확인해주세요.",
  },
  en: {
    nameRequired: "Enter a key name.",
    nameLength: "Enter a key name of 1 to 80 characters.",
    scopeRequired: "Select at least one permission.",
    issueFailed: "Couldn't issue the API key. Please try again in a moment.",
    updateTargetMissing: "Couldn't find the API key to edit.",
    updateNotFound: "Couldn't find an API key you can edit.",
    updateFailed: "Please try again in a moment.",
    revokeTargetMissing: "Couldn't find the API key to delete.",
    revokeNotFound: "Couldn't find an API key you can delete.",
    revokeFailed: "Couldn't delete the API key. Please try again in a moment.",
    unknownRequest: "We couldn't verify the request.",
    invalidInput: "Check what you entered.",
  },
});
