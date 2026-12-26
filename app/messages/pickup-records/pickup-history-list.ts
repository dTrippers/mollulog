// Written by scripts/build-messages.mjs from "pickupHistoryList" in messages/*/pickup-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "모집 기록",
    add: "모집 기록 추가",
    empty: "아직 모집 기록이 없어요",
    emptyDescription: "모집 결과를 남기면 모집 통계가 계산되고, 얻은 학생이 모집한 학생에 추가돼요.",
    more: "더 보기",
    unavailable: "이 모집 기록을 불러오지 못했어요",
    retry: "다시 시도",
  },
  en: {
    title: "Recruitment History",
    add: "Add record",
    empty: "No recruitment records yet.",
    emptyDescription: "Record a result to get your recruitment statistics. The students you got are added to Recruited Students.",
    more: "Show more",
    unavailable: "Couldn't load this recruitment record.",
    retry: "Try again",
  },
});
