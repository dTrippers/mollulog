// Written by scripts/build-messages.mjs from "page" in messages/*/events.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    metaTitle: "블루 아카이브 이벤트",
    title: "이벤트",
    description: "블루 아카이브의 이벤트 개최 일정을 확인해보세요",
    filterTitle: "이벤트 필터",
    total: ({ total }: { total: string }) => `총 ${total}개`,
    filtered: ({ shown, total }: { shown: string | number; total: string | number }) => `총 ${total}개 중 ${shown}개 표시`,
    noMatch: "필터 조건에 맞는 이벤트가 없어요.",
    empty: "표시할 이벤트가 없어요.",
  },
  en: {
    metaTitle: "Blue Archive Events",
    title: "Events",
    description: "Browse the schedule of Blue Archive events",
    filterTitle: "Event Filters",
    total: ({ total }: { total: string }) => `${total === "1" ? `1 event` : `${total} events`}`,
    filtered: ({ shown, total }: { shown: string | number; total: string | number }) => `Showing ${shown} of ${total}`,
    noMatch: "No events match these filters.",
    empty: "There are no events to show.",
  },
  ja: {
    metaTitle: "ブルーアーカイブのイベント",
    title: "イベント",
    description: "ブルーアーカイブのイベント開催日程を確認しましょう",
    filterTitle: "イベントの絞り込み",
    total: ({ total }: { total: string }) => `全${total}件`,
    filtered: ({ shown, total }: { shown: string | number; total: string | number }) => `全${total}件中${shown}件を表示`,
    noMatch: "絞り込み条件に合うイベントはありません。",
    empty: "表示できるイベントがありません。",
  },
});
