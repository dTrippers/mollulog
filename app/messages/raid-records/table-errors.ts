// Written by scripts/build-messages.mjs from "tableErrors" in messages/*/raid-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    stale: "다른 곳에서 기록이 바뀌었어요. 새로고침한 뒤 다시 입력해 주세요.",
    invalidRequest: "요청을 확인하지 못했어요.",
    nothingToSave: "저장할 기록이 없어요.",
    tooMany: "한 번에 저장할 수 있는 기록 수를 넘었어요.",
    seasonClosed: ({ season }: { season: string | number }) => `#${season}은 기록할 수 있는 시즌이 아니에요.`,
    anyScoreRequired: "방어 타입 점수를 하나 이상 입력해 주세요.",
    scoreRequired: "점수를 입력해 주세요.",
    totalScoreRequired: "합산 점수를 입력해 주세요.",
    rankRequired: "순위를 입력해 주세요.",
    saveFailed: "저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
  },
  en: {
    stale: "These records were changed somewhere else. Reload the page and enter your changes again.",
    invalidRequest: "Couldn't read the request.",
    nothingToSave: "There are no records to save.",
    tooMany: "That is more records than can be saved at once.",
    seasonClosed: ({ season }: { season: string | number }) => `Season #${season} can't be recorded.`,
    anyScoreRequired: "Enter a score for at least one defense type.",
    scoreRequired: "Enter a score.",
    totalScoreRequired: "Enter the total score.",
    rankRequired: "Enter a rank.",
    saveFailed: "Couldn't save. Please try again in a moment.",
  },
  ja: {
    stale: "別の場所で記録が変更されました。ページを再読み込みしてから、もう一度入力してください。",
    invalidRequest: "リクエストを確認できませんでした。",
    nothingToSave: "保存する記録がありません。",
    tooMany: "一度に保存できる記録の数を超えています。",
    seasonClosed: ({ season }: { season: string | number }) => `#${season}は記録できないシーズンです。`,
    anyScoreRequired: "防御タイプのスコアを1つ以上入力してください。",
    scoreRequired: "スコアを入力してください。",
    totalScoreRequired: "合計スコアを入力してください。",
    rankRequired: "順位を入力してください。",
    saveFailed: "保存できませんでした。しばらくしてからもう一度お試しください。",
  },
});
