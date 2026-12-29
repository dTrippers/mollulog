// Written by scripts/build-messages.mjs from "raidRecordTrendChart" in messages/*/raid-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "순위 추이",
    caption: "시즌별 순위",
    season: "시즌",
    rank: "순위",
    score: "점수",
    tierBounds: "트로피 기준 순위",
    tierBound: ({ rank, tier }: { rank: string | number; tier: string | number }) => `${tier} ${rank}까지`,
  },
  en: {
    title: "Rank Trend",
    caption: "Ranks by season",
    season: "Season",
    rank: "Rank",
    score: "Score",
    tierBounds: "Trophy Cutoffs",
    tierBound: ({ rank, tier }: { rank: string | number; tier: string | number }) => `${tier} down to ${rank}`,
  },
  ja: {
    title: "順位の推移",
    caption: "シーズン別の順位",
    season: "シーズン",
    rank: "順位",
    score: "スコア",
    tierBounds: "トロフィー基準順位",
    tierBound: ({ rank, tier }: { rank: string | number; tier: string | number }) => `${tier}は${rank}まで`,
  },
});
