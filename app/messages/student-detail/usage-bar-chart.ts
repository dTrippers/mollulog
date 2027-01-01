// Written by scripts/build-messages.mjs from "usageBarChart" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    empty: "표시할 기록이 부족해요",
    failed: "분석 정보를 불러오지 못했어요",
    retry: "다시 시도",
  },
  en: {
    empty: "Not enough entries to show.",
    failed: "Couldn't load the analysis.",
    retry: "Try again",
  },
  ja: {
    empty: "表示できる記録が足りません",
    failed: "分析情報を読み込めませんでした",
    retry: "もう一度試す",
  },
});
