// Written by scripts/build-messages.mjs from "batchRow" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    notRecruited: "모집한 학생이 아니라서 저장하지 못했어요.",
    invalidValue: "저장할 값이 올바르지 않아요.",
    bondRequired: "인연 랭크는 비울 수 없어요.",
  },
  en: {
    notRecruited: "Couldn't save because this student isn't recruited.",
    invalidValue: "The value to save isn't valid.",
    bondRequired: "Relationship Rank can't be empty.",
  },
  ja: {
    notRecruited: "募集した生徒ではないため、保存できませんでした。",
    invalidValue: "保存する値が正しくありません。",
    bondRequired: "絆ランクは空欄にできません。",
  },
});
