// Written by scripts/build-messages.mjs from "balanceChart" in messages/*/pyroxene-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    pyroxene: ({ amount }: { amount: string | number }) => `청휘석 ${amount}`,
    range: ({ high, low }: { high: string | number; low: string | number }) => `예상 범위 (80%) ${low} ~ ${high}`,
    empty: "그래프로 볼 일정이 아직 없어요",
    label: "날짜별 예상 청휘석 그래프. 자세한 값은 아래 일정에 있어요.",
  },
  en: {
    pyroxene: ({ amount }: { amount: string | number }) => `Pyroxenes: ${amount}`,
    range: ({ high, low }: { high: string | number; low: string | number }) => `Likely range (80%) ${low} ~ ${high}`,
    empty: "There is no schedule to chart yet",
    label: "Chart of expected Pyroxenes by date. The exact values are in the schedule below.",
  },
  ja: {
    pyroxene: ({ amount }: { amount: string | number }) => `青輝石${amount}`,
    range: ({ high, low }: { high: string | number; low: string | number }) => `予想範囲（80%）${low}〜${high}`,
    empty: "グラフに表示する予定がまだありません",
    label: "日付ごとの青輝石の予想グラフ。詳しい値は下の予定にあります。",
  },
});
