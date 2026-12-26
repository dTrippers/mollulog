// Written by scripts/build-messages.mjs from "raidPortalSeasonDirectory" in messages/*/raids.json. Do not edit.
import { formatNumber, pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    all: "전체",
    type: "종류",
    boss: "보스",
    allBosses: "보스 전체",
    terrain: "지형",
    allTerrains: "지형 전체",
    defenseType: "방어 타입",
    allDefenses: "방어 전체",
    seasonCount: ({ count }: { count: number }) => `${formatNumber(count)}개 시즌`,
    reset: "필터 초기화",
    empty: "조건에 맞는 시즌이 없어요",
    current: "진행 중·예정",
    year: ({ year }: { year: string | number }) => `${year}년`,
    morePast: ({ rest }: { rest: number }) => `이전 시즌 더 보기 (${formatNumber(rest)})`,
    allSeasons: "전체 시즌",
  },
  en: {
    all: "All",
    type: "Type",
    boss: "Boss",
    allBosses: "All Bosses",
    terrain: "Terrain",
    allTerrains: "All Terrains",
    defenseType: "Defense Type",
    allDefenses: "All Defenses",
    seasonCount: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? `1 season` : `${formatNumber(count)} seasons`}`,
    reset: "Reset filters",
    empty: "No seasons match these filters.",
    current: "Ongoing and Upcoming",
    year: ({ year }: { year: string | number }) => `${year}`,
    morePast: ({ rest }: { rest: number }) => `Show more past seasons (${formatNumber(rest)})`,
    allSeasons: "All Seasons",
  },
});
