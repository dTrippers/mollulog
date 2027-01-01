// Written by scripts/build-messages.mjs from "pickupStats" in messages/*/pickup-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "모집 통계",
    noRecords: "기록 없음",
    unit: "회",
    totalPulls: "총 모집 횟수",
    tier3: "★3 획득 수",
    pickup: "★3 픽업 획득 수",
    pickupHelp: "★3 픽업 획득 수 설명",
    pickupHelpTitle: "★3 픽업 획득 수",
    pickupHelpBody: "픽업으로 얻은 학생만 세어요. ‘픽업 외’로 고른 학생은 픽업 획득 수와 확률에서는 빠지고, ★3 획득 수와 확률에는 그대로 들어가요.",
    fes: "페스 기간에 모집한 ★3 학생은 확률을 0.5배로 계산했어요.",
    unavailable: ({ count }: { count: string | number }) => `불러오지 못한 기록 ${count}건은 통계에 포함되지 않았어요.`,
  },
  en: {
    title: "Recruitment Statistics",
    noRecords: "No records",
    unit: "",
    totalPulls: "Total Pulls",
    tier3: "★3 Pulls",
    pickup: "★3 Pick-Up",
    pickupHelp: "About ★3 Pick-Up",
    pickupHelpTitle: "★3 Pick-Up Students",
    pickupHelpBody: "Only Pick-Up students are counted. A student you marked Off-banner is left out of this count and its rate, but stays in the ★3 count and rate.",
    fes: "The rates count ★3 students recruited during a Fest at 0.5×.",
    unavailable: ({ count }: { count: string | number }) => `Records that couldn't be loaded and are not in the statistics: ${count}`,
  },
  ja: {
    title: "募集統計",
    noRecords: "記録なし",
    unit: "回",
    totalPulls: "総募集回数",
    tier3: "★3獲得数",
    pickup: "★3PU獲得数",
    pickupHelp: "★3PU獲得数の説明",
    pickupHelpTitle: "★3PU獲得数",
    pickupHelpBody: "ピックアップで獲得した生徒のみを数えます。「PU外」にした生徒は、PU獲得数と確率には含まれませんが、★3獲得数と確率にはそのまま含まれます。",
    fes: "フェス期間中に募集した★3生徒は、確率を0.5倍にして計算しています。",
    unavailable: ({ count }: { count: string | number }) => `読み込めなかった${count}件の記録は、統計に含まれていません。`,
  },
});
