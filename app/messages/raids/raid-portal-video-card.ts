// Written by scripts/build-messages.mjs from "raidPortalVideoCard" in messages/*/raids.json. Do not edit.
import { formatNumber, pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    finalRank: ({ rank }: { rank: number }) => `최종 ${formatNumber(rank)}위`,
    bestRank: ({ rank }: { rank: number }) => `최고 ${formatNumber(rank)}위`,
    watch: ({ title }: { title: string | number }) => `${title} 영상 보기`,
    parties: ({ count }: { count: number }) => `${count}파티`,
    fullName: ({ name, variant }: { name: string | number; variant: string | number }) => `${name}(${variant})`,
  },
  en: {
    finalRank: ({ rank }: { rank: number }) => `Final #${formatNumber(rank)}`,
    bestRank: ({ rank }: { rank: number }) => `Best #${formatNumber(rank)}`,
    watch: ({ title }: { title: string | number }) => `Watch video: ${title}`,
    parties: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? `1 team` : `${count} teams`}`,
    fullName: ({ name, variant }: { name: string | number; variant: string | number }) => `${name} (${variant})`,
  },
  ja: {
    finalRank: ({ rank }: { rank: number }) => `最終${formatNumber(rank)}位`,
    bestRank: ({ rank }: { rank: number }) => `最高${formatNumber(rank)}位`,
    watch: ({ title }: { title: string | number }) => `${title}の動画を見る`,
    parties: ({ count }: { count: number }) => `${count}凸`,
    fullName: ({ name, variant }: { name: string | number; variant: string | number }) => `${name}（${variant}）`,
  },
});
