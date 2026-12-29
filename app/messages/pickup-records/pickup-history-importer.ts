// Written by scripts/build-messages.mjs from "pickupHistoryImporter" in messages/*/pickup-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    failed: "붙여넣은 데이터를 읽지 못했어요. 한 줄에 10회 모집 결과가 하나씩, 성급별 학생 수(예: 1/2/7)와 함께 들어 있는지 확인해주세요.",
    label: "외부 데이터",
    close: "닫기",
    placeholder: "1/2/7 드요코\n1 3 6 밴즈사\n...",
    apply: "입력값 채우기",
  },
  en: {
    failed: "Couldn't read the pasted data. Check that each line is one 10-pull result with the number of students of each star level (for example 1/2/7).",
    label: "External Data",
    close: "Close",
    placeholder: "1/2/7\n1 3 6\n...\nStudent names are read only in Korean.",
    apply: "Fill in values",
  },
  ja: {
    failed: "貼り付けたデータを読み取れませんでした。1行に10回募集の結果が1件ずつ、★ごとの生徒数（例：1/2/7）と一緒に入っているか確認してください。",
    label: "外部データ",
    close: "閉じる",
    placeholder: "1/2/7\n1 3 6\n...\n生徒名は韓国語のみ読み取れます",
    apply: "入力欄に反映",
  },
});
