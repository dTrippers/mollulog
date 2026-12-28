// Written by scripts/build-messages.mjs from "page" in messages/*/event-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    pageTitle: "이벤트 정보",
    events: "이벤트",
    futures: "미래시",
    loadFailed: "이벤트 정보를 불러오지 못했어요",
    retry: "다시 시도",
    minigameFailed: "미니게임 정보를 불러오지 못해서 미니게임 탭을 보여주지 못했어요",
    partialFailed: "정보를 불러오지 못했어요.",
  },
  en: {
    pageTitle: "Event Info",
    events: "Events",
    futures: "Content Forecast",
    loadFailed: "Couldn't load the event.",
    retry: "Try again",
    minigameFailed: "Couldn't load the minigame details, so the minigame tab isn't shown.",
    partialFailed: "Couldn't load some information.",
  },
  ja: {
    pageTitle: "イベント情報",
    events: "イベント",
    futures: "開催予定",
    loadFailed: "イベント情報を読み込めませんでした",
    retry: "もう一度試す",
    minigameFailed: "ミニゲーム情報を読み込めなかったため、ミニゲームタブを表示できませんでした",
    partialFailed: "情報を読み込めませんでした。",
  },
});
