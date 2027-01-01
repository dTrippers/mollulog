// Written by scripts/build-messages.mjs from "studentStatisticsState" in messages/*/raids.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    loading: "불러오는 중",
    empty: "편성된 총력전/대결전 정보가 없어요",
    failed: "통계를 불러오지 못했어요",
    retry: "다시 시도",
  },
  en: {
    loading: "Loading",
    empty: "No Total Assault or Grand Assault entries yet.",
    failed: "Couldn't load the stats.",
    retry: "Try again",
  },
  ja: {
    loading: "読み込み中",
    empty: "総力戦・大決戦の編成情報がありません",
    failed: "統計を読み込めませんでした",
    retry: "もう一度試す",
  },
});
