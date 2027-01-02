// Written by scripts/build-messages.mjs from "page" in messages/*/futures.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    metaTitle: "블루 아카이브 이벤트, 픽업 미래시",
    metaDescription: "블루 아카이브 한국 서버의 이벤트 및 총력전, 픽업 미래시 정보 모음",
    title: "미래시",
    headerDescription: "일본 서버를 기준으로 추정한 일정이라 추후 변경될 수 있어요",
    filterTitle: "컨텐츠 필터",
    filter: "필터",
    reset: "초기화",
    timeline: "타임라인",
    list: "목록",
    schedule: "일정표",
    totalCount: ({ total }: { total: string | number; value: number }) => `전체 ${total}건`,
    shownCount: ({ shown, total }: { shown: string | number; total: string | number }) => `${total}건 중 ${shown}건 표시`,
  },
  en: {
    metaTitle: "Content Forecast",
    metaDescription: "Forecast of Blue Archive events, Total Assaults and Pick-Ups on the Global server.",
    title: "Content Forecast",
    headerDescription: "Global server dates estimated from the Japanese server, so they may change",
    filterTitle: "Content Filters",
    filter: "Filters",
    reset: "Reset",
    timeline: "Timeline",
    list: "List",
    schedule: "Schedule",
    totalCount: ({ total, value }: { total: string | number; value: number }) => `${total} ${pluralForm("en", value) === "one" ? `item` : `items`}`,
    shownCount: ({ shown, total }: { shown: string | number; total: string | number }) => `Showing ${shown} of ${total}`,
  },
  ja: {
    metaTitle: "ブルーアーカイブのイベント・ピックアップ開催予定",
    metaDescription: "ブルーアーカイブ（グローバル版）のイベント、総力戦、ピックアップの開催予定まとめ",
    title: "開催予定",
    headerDescription: "グローバル版の日程は日本版をもとにした予想のため、変更される場合があります",
    filterTitle: "コンテンツの絞り込み",
    filter: "絞り込み",
    reset: "リセット",
    timeline: "タイムライン",
    list: "リスト",
    schedule: "日程表",
    totalCount: ({ total }: { total: string | number; value: number }) => `全${total}件`,
    shownCount: ({ shown, total }: { shown: string | number; total: string | number }) => `${total}件中${shown}件を表示`,
  },
});
