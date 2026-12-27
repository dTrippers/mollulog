// Written by scripts/build-messages.mjs from "homeEventSection" in messages/*/home.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    events: "이벤트",
    failed: "일정을 불러오지 못했어요",
    none: "현재 진행 중인 이벤트가 없어요",
  },
  en: {
    events: "Events",
    failed: "Couldn't load the schedule",
    none: "No events are running right now",
  },
  ja: {
    events: "イベント",
    failed: "日程を読み込めませんでした",
    none: "開催中のイベントはありません",
  },
});
