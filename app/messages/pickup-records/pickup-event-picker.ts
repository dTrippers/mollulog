// Written by scripts/build-messages.mjs from "pickupEventPicker" in messages/*/pickup-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    since: ({ date }: { date: string | number }) => `${date} 이후`,
    pickupStudents: "픽업 대상 학생 ",
    choose: "이벤트 선택",
    recruitment: "모집",
    find: "이벤트 찾기",
    placeholder: "이벤트 또는 모집 학생 이름으로 찾기",
    noResults: "검색 결과가 없어요",
  },
  en: {
    since: ({ date }: { date: string | number }) => `From ${date}`,
    pickupStudents: "Pick-Up students: ",
    choose: "Choose an event",
    recruitment: "Recruitment",
    find: "Find an event",
    placeholder: "Event or student name",
    noResults: "No results.",
  },
  ja: {
    since: ({ date }: { date: string | number }) => `${date}以降`,
    pickupStudents: "ピックアップ対象の生徒：",
    choose: "イベントを選択",
    recruitment: "募集",
    find: "イベントを探す",
    placeholder: "イベント名・募集生徒名で検索",
    noResults: "検索結果がありません",
  },
});
