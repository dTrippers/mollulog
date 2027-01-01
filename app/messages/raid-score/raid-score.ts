// Written by scripts/build-messages.mjs from "raidScore" in messages/*/raid-score.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    clearTimeOutOfRange: "소요 시간은 0 ~ 60분 사이여야 해요",
    difficultyNotHeld: "선택한 보스는 아직 해당 난이도가 개최되지 않았어요",
    invalidScore: "유효하지 않은 점수에요",
  },
  en: {
    clearTimeOutOfRange: "The clear time must be between 0 and 60 minutes.",
    difficultyNotHeld: "This difficulty hasn't been released for this boss yet.",
    invalidScore: "That isn't a valid score.",
  },
  ja: {
    clearTimeOutOfRange: "クリアタイムは0〜60分の範囲で入力してください",
    difficultyNotHeld: "選択したボスは、この難易度がまだ開催されていません",
    invalidScore: "無効なスコアです",
  },
});
