// Written by scripts/build-messages.mjs from "raidVideosScreen" in messages/*/raids.json. Do not edit.
import { formatNumber } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    preparing: "공략 영상을 준비 중이에요",
    finalRank: ({ rank }: { rank: number }) => `종합 ${formatNumber(rank)}위`,
    noRank: "순위 정보 없음",
    bestRank: ({ rank }: { rank: number }) => `편성 최고 ${formatNumber(rank)}위`,
    watch: ({ title }: { title: string | number }) => `${title} 영상 보기`,
    party: ({ number }: { number: string | number }) => `${number}파티`,
    viewRanks: "이 편성 순위 보기 →",
    noTeams: "편성 정보가 없어요",
  },
  en: {
    preparing: "Raid videos aren't ready yet.",
    finalRank: ({ rank }: { rank: number }) => `Final #${formatNumber(rank)}`,
    noRank: "No rank data",
    bestRank: ({ rank }: { rank: number }) => `Best #${formatNumber(rank)}`,
    watch: ({ title }: { title: string | number }) => `Watch video: ${title}`,
    party: ({ number }: { number: string | number }) => `Team ${number}`,
    viewRanks: "See ranks →",
    noTeams: "No team details.",
  },
  ja: {
    preparing: "攻略動画は準備中です",
    finalRank: ({ rank }: { rank: number }) => `総合${formatNumber(rank)}位`,
    noRank: "順位情報なし",
    bestRank: ({ rank }: { rank: number }) => `編成最高${formatNumber(rank)}位`,
    watch: ({ title }: { title: string | number }) => `${title}の動画を見る`,
    party: ({ number }: { number: string | number }) => `部隊${number}`,
    viewRanks: "この編成の順位を見る →",
    noTeams: "編成情報がありません",
  },
});
