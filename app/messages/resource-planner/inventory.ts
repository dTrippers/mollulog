// Written by scripts/build-messages.mjs from "inventory" in messages/*/resource-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "재화 플래너",
    description: "각 재화의 보유·필요 수량을 관리해요",
    filter: "검색 및 필터",
    filterApplied: "(적용 중)",
    signInRequired: "로그인이 필요해요",
    unsupportedMethod: "지원하지 않는 요청 방식이에요",
    invalidRequest: "요청 형식이 올바르지 않아요",
    itemsRequired: "저장할 재화가 필요해요",
    invalidItems: "저장할 재화를 확인해주세요",
    nothingChanged: "변경된 보유 재화가 없어요",
    saveFailed: "보유 재화를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
    catalogFailed: "만능 설계도 정보를 불러오지 못했어요.",
  },
  en: {
    title: "Resource Planner",
    description: "Manage how many of each item you own and need.",
    filter: "Search & Filters",
    filterApplied: "(applied)",
    signInRequired: "Sign in to save.",
    unsupportedMethod: "This request isn't supported.",
    invalidRequest: "This request isn't valid.",
    itemsRequired: "There's nothing to save.",
    invalidItems: "Check the quantities. Each must be a whole number, 0 or more.",
    nothingChanged: "No owned quantities changed.",
    saveFailed: "Couldn't save your items. Please try again in a moment.",
    catalogFailed: "Couldn't load the General Blueprint data.",
  },
});
