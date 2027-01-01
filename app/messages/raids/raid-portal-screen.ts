// Written by scripts/build-messages.mjs from "raidPortalScreen" in messages/*/raids.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    clearFailed: "플래티넘 클리어 정보를 불러오지 못했어요",
    clearPartial: "일부 시즌의 플래티넘 클리어 정보를 불러오지 못했어요",
    noCurrentSeason: "현재 진행 중이거나 예정된 총력전·대결전이 없어요",
    clearTitle: "플래티넘 클리어 난이도",
    usageTitle: "학생 출전율",
  },
  en: {
    clearFailed: "Couldn't load Platinum clear data.",
    clearPartial: "Couldn't load Platinum clear data for some seasons.",
    noCurrentSeason: "No Total Assault or Grand Assault is running or coming up.",
    clearTitle: "Platinum Clear Difficulty",
    usageTitle: "Student Usage Rate",
  },
  ja: {
    clearFailed: "プラチナクリア情報を読み込めませんでした",
    clearPartial: "一部のシーズンのプラチナクリア情報を読み込めませんでした",
    noCurrentSeason: "開催中または開催予定の総力戦・大決戦はありません",
    clearTitle: "プラチナクリア難易度",
    usageTitle: "生徒の編成率",
  },
});
