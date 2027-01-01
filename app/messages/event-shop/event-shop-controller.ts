// Written by scripts/build-messages.mjs from "eventShopController" in messages/*/event-shop.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    loading: "상점 계획을 불러오는 중",
    loadFailed: "상점 정보를 불러오지 못했어요",
    planKept: "계획은 그대로 저장돼 있어요",
    retry: "다시 시도",
    ended: "종료된 이벤트예요",
    noData: "상점 정보가 아직 없어요",
    viewOverview: "개요 보기",
    report: "오류 제보",
  },
  en: {
    loading: "Loading the shop plan",
    loadFailed: "Couldn't load the shop",
    planKept: "Your plan is still saved",
    retry: "Try again",
    ended: "This event has ended",
    noData: "No shop information yet",
    viewOverview: "View overview",
    report: "Report an error",
  },
  ja: {
    loading: "ショップ計画を読み込み中",
    loadFailed: "ショップ情報を読み込めませんでした",
    planKept: "計画は保存されたままです",
    retry: "もう一度試す",
    ended: "終了したイベントです",
    noData: "ショップ情報はまだありません",
    viewOverview: "概要を見る",
    report: "誤りを報告",
  },
});
