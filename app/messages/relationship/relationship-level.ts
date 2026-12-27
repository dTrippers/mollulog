// Written by scripts/build-messages.mjs from "relationshipLevel" in messages/*/relationship.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    currentRange: "현재 인연 랭크는 1부터 100 사이만 입력할 수 있어요",
    targetRange: "목표 인연 랭크는 1부터 100 사이만 입력할 수 있어요",
    targetBelowCurrent: "목표 인연 랭크는 현재 인연 랭크보다 낮을 수 없어요",
    giftPlanFormat: "선물 계획 형식이 올바르지 않아요",
  },
  en: {
    currentRange: "The current Relationship Rank must be between 1 and 100.",
    targetRange: "The target Relationship Rank must be between 1 and 100.",
    targetBelowCurrent: "The target Relationship Rank can't be lower than the current one.",
    giftPlanFormat: "The gift plan isn't in a valid format.",
  },
  ja: {
    currentRange: "現在の絆ランクは1〜100の範囲で入力してください",
    targetRange: "目標の絆ランクは1〜100の範囲で入力してください",
    targetBelowCurrent: "目標の絆ランクは現在の絆ランクより低くできません",
    giftPlanFormat: "贈り物プランの形式が正しくありません",
  },
});
