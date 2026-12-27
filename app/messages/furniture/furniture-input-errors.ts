// Written by scripts/build-messages.mjs from "furnitureInputErrors" in messages/*/furniture.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    emptyRecorded: "기록한 수량은 비워 둘 수 없어요.",
    notNonNegativeInteger: "0 이상의 정수만 입력할 수 있어요.",
    exceedsMax: "최대 수량(2,147,483,647)보다 많아요.",
    saveFailed: "저장하지 못했어요.",
  },
  en: {
    emptyRecorded: "A recorded quantity can't be left empty.",
    notNonNegativeInteger: "Enter a whole number of 0 or more.",
    exceedsMax: "The number is over the maximum of 2,147,483,647.",
    saveFailed: "Couldn't save.",
  },
  ja: {
    emptyRecorded: "記録した数は空欄にできません。",
    notNonNegativeInteger: "0以上の整数のみ入力できます。",
    exceedsMax: "最大数（2,147,483,647）を超えています。",
    saveFailed: "保存できませんでした。",
  },
});
