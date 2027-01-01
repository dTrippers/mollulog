// Written by scripts/build-messages.mjs from "timeToScoreCalculator" in messages/*/raid-score.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    boss: "대상 보스",
    difficulty: "난이도",
    chooseDifficulty: "난이도를 선택하세요",
    clearTime: "소요 시간",
    clearTimePlaceholder: "예) 01:39.000",
    calculatedScore: "계산된 점수",
    unknownError: "알 수 없는 오류가 발생했어요",
  },
  en: {
    boss: "Boss",
    difficulty: "Difficulty",
    chooseDifficulty: "Select a difficulty",
    clearTime: "Clear Time",
    clearTimePlaceholder: "e.g. 01:39.000",
    calculatedScore: "Calculated Score",
    unknownError: "Something went wrong.",
  },
  ja: {
    boss: "対象ボス",
    difficulty: "難易度",
    chooseDifficulty: "難易度を選択してください",
    clearTime: "クリアタイム",
    clearTimePlaceholder: "例）01:39.000",
    calculatedScore: "計算されたスコア",
    unknownError: "不明なエラーが発生しました",
  },
});
