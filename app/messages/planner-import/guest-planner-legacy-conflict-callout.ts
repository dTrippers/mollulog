// Written by scripts/build-messages.mjs from "guestPlannerLegacyConflictCallout" in messages/*/planner-import.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "이전 버전 화면에서 저장한 계획이 있어요",
    description: "이전 화면과 이 화면에서 같은 항목을 다르게 바꿨어요. 덮어쓰지 않았으니 내용을 확인하고 사용할 값을 선택해주세요.",
    review: "내용 확인",
  },
  en: {
    title: "You have a plan saved on the old version",
    description: "Some items were changed differently on the old version and on this one. Nothing was overwritten, so review them and choose which values to use.",
    review: "Review",
  },
  ja: {
    title: "旧バージョンの画面で保存した計画があります",
    description: "旧画面とこの画面で、同じ項目を異なる内容に変更しています。上書きはしていないので、内容を確認して使う値を選択してください。",
    review: "内容確認",
  },
});
