// Written by scripts/build-messages.mjs from "studentRelationshipStoryList" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    unlock: {
      neutral: ({ rank }: { rank: string | number }) => `인연 랭크 ${rank}`,
      met: ({ rank }: { rank: string | number }) => `인연 랭크 ${rank} 달성`,
      unmet: ({ rank }: { rank: string | number }) => `인연 랭크 ${rank} 필요`,
    },
    title: "인연 스토리",
    failed: "인연 스토리를 불러오지 못했어요.",
    episode: ({ episode }: { episode: string | number }) => `${episode}화`,
    memoryLobby: "메모리얼 로비",
    pyroxene: "청휘석",
  },
  en: {
    unlock: {
      neutral: ({ rank }: { rank: string | number }) => `Relationship Rank ${rank}`,
      met: ({ rank }: { rank: string | number }) => `Relationship Rank ${rank}, reached`,
      unmet: ({ rank }: { rank: string | number }) => `Relationship Rank ${rank}, required`,
    },
    title: "Relationship Stories",
    failed: "Couldn't load the relationship stories.",
    episode: ({ episode }: { episode: string | number }) => `Ep. ${episode}`,
    memoryLobby: "Recollection Lobby",
    pyroxene: "Pyroxene",
  },
  ja: {
    unlock: {
      neutral: ({ rank }: { rank: string | number }) => `絆ランク${rank}`,
      met: ({ rank }: { rank: string | number }) => `絆ランク${rank}達成`,
      unmet: ({ rank }: { rank: string | number }) => `絆ランク${rank}が必要`,
    },
    title: "絆ストーリー",
    failed: "絆ストーリーを読み込めませんでした。",
    episode: ({ episode }: { episode: string | number }) => `${episode}話`,
    memoryLobby: "メモリアルロビー",
    pyroxene: "青輝石",
  },
});
