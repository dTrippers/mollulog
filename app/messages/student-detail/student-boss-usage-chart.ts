// Written by scripts/build-messages.mjs from "studentBossUsageChart" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "보스별 출전 횟수",
    empty: "출전 기록이 부족해요",
    times: ({ count }: { count: string | number }) => `${count}회`,
    collapse: "접기",
    showMore: ({ count }: { count: string | number }) => `+${count}개 더 보기`,
  },
  en: {
    title: "Entries by Boss",
    empty: "Not enough entries yet.",
    times: ({ count }: { count: string | number }) => `${count}`,
    collapse: "Show less",
    showMore: ({ count }: { count: string | number }) => `Show ${count} more`,
  },
  ja: {
    title: "ボス別の編成回数",
    empty: "編成の記録が足りません",
    times: ({ count }: { count: string | number }) => `${count}回`,
    collapse: "閉じる",
    showMore: ({ count }: { count: string | number }) => `あと${count}件を表示`,
  },
});
