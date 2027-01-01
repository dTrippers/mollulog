// Written by scripts/build-messages.mjs from "plannerCalendarParts" in messages/*/planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    favoriteStudents: ({ names }: { names: string | number }) => `관심 학생 ${names}`,
    noFavorite: "관심 학생을 선택하지 않았어요.",
    eventDetails: "이벤트 상세",
    apPlanner: "AP 플래너",
    shopCalculator: "상점 계산기",
  },
  en: {
    favoriteStudents: ({ names }: { names: string | number }) => `Favorite students: ${names}`,
    noFavorite: "No favorite students selected.",
    eventDetails: "Event details",
    apPlanner: "AP Planner",
    shopCalculator: "Shop Calculator",
  },
  ja: {
    favoriteStudents: ({ names }: { names: string | number }) => `お気に入り生徒：${names}`,
    noFavorite: "お気に入り生徒を選択していません。",
    eventDetails: "イベント詳細",
    apPlanner: "APプランナー",
    shopCalculator: "ショップ計算機",
  },
});
