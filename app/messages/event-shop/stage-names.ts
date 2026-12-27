// Written by scripts/build-messages.mjs from "stageNames" in messages/*/event-shop.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    unreadable: "요청 내용을 읽지 못했어요",
    signInRequired: "로그인이 필요해요",
    checkRequest: "상점 계획 요청을 확인해주세요",
    story: "스토리",
    quest: "퀘스트",
    challenge: "챌린지",
    stage: ({ kind }: { kind: string | number }) => `${kind} 스테이지`,
    numberedStage: ({ index, kind }: { index: string | number; kind: string | number }) => `${kind} ${index}`,
  },
  en: {
    unreadable: "Couldn't read the request",
    signInRequired: "Please sign in",
    checkRequest: "Check the shop plan request",
    story: "Story",
    quest: "Quest",
    challenge: "Challenge",
    stage: ({ kind }: { kind: string | number }) => `${kind} stage`,
    numberedStage: ({ index, kind }: { index: string | number; kind: string | number }) => `${kind} ${index}`,
  },
  ja: {
    unreadable: "リクエストの内容を読み取れませんでした",
    signInRequired: "ログインが必要です",
    checkRequest: "ショップ計画のリクエストを確認してください",
    story: "ストーリー",
    quest: "クエスト",
    challenge: "チャレンジ",
    stage: ({ kind }: { kind: string | number }) => `${kind}ステージ`,
    numberedStage: ({ index, kind }: { index: string | number; kind: string | number }) => `${kind}${index}`,
  },
});
