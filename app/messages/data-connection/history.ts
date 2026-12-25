// Written by scripts/build-messages.mjs from "history" in messages/*/data-connection.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "데이터 변경 이력",
    description: "최근 1년간의 이력을 확인할 수 있어요.",
    filtersLabel: "변경 경로",
    filters: {
      all: "전체",
      direct: "웹에서 수정",
      data: "데이터 반영",
      recruitment: "모집 결과 기록",
      api: "API",
    },
    loadFailed: "데이터 변경 이력을 불러오지 못했어요",
    retry: "다시 시도",
    loading: "불러오는 중…",
    empty: "표시할 데이터 변경 이력이 없어요",
    emptyDescription: "최근 1년간 선택한 경로로 변경한 내역이 없어요.",
    olderFailed: "이전 이력을 불러오지 못했어요.",
    older: "이전 이력 보기",
    loadingHistory: "데이터 변경 이력을 불러오는 중",
  },
  en: {
    title: "Data Change History",
    description: "You can see changes from the past year.",
    filtersLabel: "Change source",
    filters: {
      all: "All",
      direct: "Edited on Web",
      data: "Applied Data",
      recruitment: "Recruitment Results",
      api: "API",
    },
    loadFailed: "Couldn't load your data change history",
    retry: "Try again",
    loading: "Loading…",
    empty: "No data changes to show",
    emptyDescription: "No changes were made from the selected source in the past year.",
    olderFailed: "Couldn't load older history.",
    older: "Show older history",
    loadingHistory: "Loading data change history",
  },
});
