// Written by scripts/build-messages.mjs from "eventShopPicker" in messages/*/event-shop.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    status: {
      upcoming: "예정",
      ongoing: "진행 중",
      ended: "종료",
    },
    search: "이벤트 검색",
    searchPlaceholder: "이벤트 이름이나 학생 이름",
    undecided: "미정",
    confirmSpoiler: "스포일러가 포함된 이벤트에요. 이동할까요?",
    noResults: "검색 결과가 없어요",
    loadFailed: "이벤트 정보를 불러오지 못했어요.",
    selectEvent: "이벤트 선택",
    otherShops: "다른 이벤트 상점",
  },
  en: {
    status: {
      upcoming: "Upcoming",
      ongoing: "Ongoing",
      ended: "Ended",
    },
    search: "Search events",
    searchPlaceholder: "Event or student name",
    undecided: "TBD",
    confirmSpoiler: "This event contains spoilers. Open it?",
    noResults: "No results.",
    loadFailed: "Couldn't load the event.",
    selectEvent: "Select Event",
    otherShops: "Other event shops",
  },
});
