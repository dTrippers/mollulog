// Written by scripts/build-messages.mjs from "studentRaidUsageChart" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    all: "전체",
    title: "역대 편성 횟수",
    empty: "표시할 총력전/대결전 통계가 없어요",
    label: "역대 편성 통계",
    defenseType: "방어 타입",
    chartLabel: "총력전·대결전 시즌별 편성 횟수 차트",
    legend: "성급 범례",
    caption: "총력전·대결전 시즌별 편성 횟수",
    season: "시즌",
    own: "모집",
    assist: "조력",
  },
  en: {
    all: "All",
    title: "Entries by Season",
    empty: "No Total Assault or Grand Assault stats to show.",
    label: "Usage History",
    defenseType: "Defense Type",
    chartLabel: "Chart of entries in each Total Assault and Grand Assault season",
    legend: "Star level legend",
    caption: "Entries in each Total Assault and Grand Assault season",
    season: "Season",
    own: "Own",
    assist: "Assist",
  },
  ja: {
    all: "すべて",
    title: "歴代の編成回数",
    empty: "表示できる総力戦・大決戦の統計がありません",
    label: "歴代の編成統計",
    defenseType: "防御タイプ",
    chartLabel: "総力戦・大決戦のシーズン別編成回数グラフ",
    legend: "★の凡例",
    caption: "総力戦・大決戦のシーズン別編成回数",
    season: "シーズン",
    own: "自前",
    assist: "助っ人",
  },
});
