// Written by scripts/build-messages.mjs from "raidSeasonSelect" in messages/*/raid-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    change: ({ boss, season }: { boss: string | number; season: string | number }) => `시즌 #${season} ${boss}, 바꾸기`,
    changeWithoutBoss: ({ season }: { season: string | number }) => `시즌 #${season}, 바꾸기`,
    choose: "시즌 선택",
    find: "시즌 찾기",
    findPlaceholder: "시즌 번호·보스 이름으로 찾기",
    recorded: "기록 있음",
    noResults: "검색 결과가 없어요",
  },
  en: {
    change: ({ boss, season }: { boss: string | number; season: string | number }) => `Season #${season} ${boss}, change`,
    changeWithoutBoss: ({ season }: { season: string | number }) => `Season #${season}, change`,
    choose: "Choose a season",
    find: "Find a season",
    findPlaceholder: "Season number or boss name",
    recorded: "Recorded",
    noResults: "No results.",
  },
  ja: {
    change: ({ boss, season }: { boss: string | number; season: string | number }) => `シーズン#${season} ${boss}を変更`,
    changeWithoutBoss: ({ season }: { season: string | number }) => `シーズン#${season}を変更`,
    choose: "シーズンを選択",
    find: "シーズンを探す",
    findPlaceholder: "シーズン番号・ボス名で検索",
    recorded: "記録あり",
    noResults: "検索結果がありません",
  },
});
