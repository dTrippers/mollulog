// Written by scripts/build-messages.mjs from "detail" in messages/*/raid-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "총력전·대결전 기록",
    seasonTitle: ({ season }: { season: string | number }) => `${season} 기록`,
    back: ({ username }: { username: string | number }) => `@${username}의 총력전·대결전 기록`,
    result: "결과",
    score: "점수",
    notEntered: "입력 안 함",
    total: "합산",
    rank: "순위",
    noRank: "순위 없음",
    memo: "메모",
    teams: "편성",
    teamTitle: ({ number }: { number: string | number }) => `${number}파티`,
  },
  en: {
    title: "Total / Grand Assault Records",
    seasonTitle: ({ season }: { season: string | number }) => `${season} Record`,
    back: ({ username }: { username: string | number }) => `@${username}'s Total / Grand Assault Records`,
    result: "Result",
    score: "Score",
    notEntered: "Not entered",
    total: "Total",
    rank: "Rank",
    noRank: "No rank",
    memo: "Memo",
    teams: "Teams",
    teamTitle: ({ number }: { number: string | number }) => `Team ${number}`,
  },
});
