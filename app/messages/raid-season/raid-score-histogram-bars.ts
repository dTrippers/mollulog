// Written by scripts/build-messages.mjs from "raidScoreHistogramBars" in messages/*/raid-season.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    scoreRange: ({ from, to }: { from: string | number; to: string | number }) => `${from}~${to}점`,
    people: ({ value }: { count: number; value: string | number }) => `${value}명`,
    rank: ({ rank }: { rank: string | number }) => `${rank}위`,
    ranks: ({ from, to }: { from: string | number; to: string | number }) => `${from}~${to}위`,
    binStep: ({ step }: { step: string | number }) => `${step} 단위`,
    myScore: "내 점수",
    loadFailed: "분포를 불러오지 못했어요",
    retry: "다시 시도",
    empty: "이 구간에는 기록이 없어요",
  },
  en: {
    scoreRange: ({ from, to }: { from: string | number; to: string | number }) => `${from}–${to} pts`,
    people: ({ count, value }: { count: number; value: string | number }) => `${value} ${pluralForm("en", count) === "one" ? `player` : `players`}`,
    rank: ({ rank }: { rank: string | number }) => `#${rank}`,
    ranks: ({ from, to }: { from: string | number; to: string | number }) => `#${from}–${to}`,
    binStep: ({ step }: { step: string | number }) => `${step} bins`,
    myScore: "My Score",
    loadFailed: "Couldn't load the distribution.",
    retry: "Try again",
    empty: "No records in this range.",
  },
  ja: {
    scoreRange: ({ from, to }: { from: string | number; to: string | number }) => `${from}〜${to}点`,
    people: ({ value }: { count: number; value: string | number }) => `${value}人`,
    rank: ({ rank }: { rank: string | number }) => `${rank}位`,
    ranks: ({ from, to }: { from: string | number; to: string | number }) => `${from}〜${to}位`,
    binStep: ({ step }: { step: string | number }) => `${step}刻み`,
    myScore: "自分のスコア",
    loadFailed: "分布を読み込めませんでした",
    retry: "もう一度試す",
    empty: "この範囲の記録はありません",
  },
});
