// Written by scripts/build-messages.mjs from "raidPortalVideoCard" in messages/*/raids.json. Do not edit.
import { number, pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    finalRank: ({ rank }: { rank: number }) => `최종 ${number(rank)}위`,
    bestRank: ({ rank }: { rank: number }) => `최고 ${number(rank)}위`,
    watch: ({ title }: { title: string | number }) => `${title} 영상 보기`,
    parties: ({ count }: { count: number }) => `${count}파티`,
    fullName: ({ name, variant }: { name: string | number; variant: string | number }) => `${name}(${variant})`,
  },
  en: {
    finalRank: ({ rank }: { rank: number }) => `Final #${number(rank)}`,
    bestRank: ({ rank }: { rank: number }) => `Best #${number(rank)}`,
    watch: ({ title }: { title: string | number }) => `Watch video: ${title}`,
    parties: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? `1 team` : `${count} teams`}`,
    fullName: ({ name, variant }: { name: string | number; variant: string | number }) => `${name} (${variant})`,
  },
});
