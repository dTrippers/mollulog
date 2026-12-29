// Written by scripts/build-messages.mjs from "raidChartMyRecord" in messages/*/raid-season.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    recordServer: "기록 서버",
    serverShort: {
      kr: "한국",
      jp: "일본",
    },
    server: {
      kr: "한국 서버",
      jp: "일본 서버",
    },
    saveFailed: ({ message }: { message: string }) => `${message}`,
    scoreRejected: ({ message }: { message: string }) => `${message}`,
    retry: "다시 시도",
    myRecord: "내 기록",
    total: ({ score }: { score: string | number }) => `합산 ${score}`,
    viewRecord: "기록 보기",
    addRank: "순위·편성 입력하기",
    saved: "내 기록에 점수를 저장했어요",
  },
  en: {
    recordServer: "Record server",
    serverShort: {
      kr: "Global",
      jp: "Japan",
    },
    server: {
      kr: "Global server",
      jp: "Japanese server",
    },
    saveFailed: (_: { message: string }) => `Couldn't save.`,
    scoreRejected: (_: { message: string }) => `Couldn't save this score. Check the number.`,
    retry: "Try again",
    myRecord: "My record",
    total: ({ score }: { score: string | number }) => `Total ${score}`,
    viewRecord: "View record",
    addRank: "Add rank and teams",
    saved: "Score saved to your records.",
  },
  ja: {
    recordServer: "記録のサーバー",
    serverShort: {
      kr: "グローバル",
      jp: "日本",
    },
    server: {
      kr: "グローバル版",
      jp: "日本版",
    },
    saveFailed: (_: { message: string }) => `保存できませんでした`,
    scoreRejected: (_: { message: string }) => `このスコアは保存できませんでした。数値を確認してください`,
    retry: "もう一度試す",
    myRecord: "自分の記録",
    total: ({ score }: { score: string | number }) => `合計${score}`,
    viewRecord: "記録を見る",
    addRank: "順位・編成を入力",
    saved: "自分の記録にスコアを保存しました",
  },
});
