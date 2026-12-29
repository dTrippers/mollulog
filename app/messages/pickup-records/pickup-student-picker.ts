// Written by scripts/build-messages.mjs from "pickupStudentPicker" in messages/*/pickup-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    pickup: "픽업",
    offPickup: "픽업 외",
    remove: ({ name }: { name: string | number }) => `${name} 제거`,
    addTo: ({ label }: { label: string | number }) => `${label} 추가`,
    add: "추가",
    findIn: ({ label }: { label: string | number }) => `${label} 찾기`,
    placeholder: "학생 이름으로 찾기",
    pickupTarget: "픽업 대상",
    selected: "선택됨",
    noResults: "검색 결과가 없어요",
  },
  en: {
    pickup: "Pick-Up",
    offPickup: "Off-banner",
    remove: ({ name }: { name: string | number }) => `Remove ${name}`,
    addTo: ({ label }: { label: string | number }) => `Add to ${label}`,
    add: "Add",
    findIn: ({ label }: { label: string | number }) => `Find in ${label}`,
    placeholder: "Search by student name",
    pickupTarget: "Pick-Up",
    selected: "Selected",
    noResults: "No students found.",
  },
  ja: {
    pickup: "PU",
    offPickup: "PU外",
    remove: ({ name }: { name: string | number }) => `${name}を削除`,
    addTo: ({ label }: { label: string | number }) => `${label}に追加`,
    add: "追加",
    findIn: ({ label }: { label: string | number }) => `${label}を探す`,
    placeholder: "生徒名で検索",
    pickupTarget: "PU対象",
    selected: "選択中",
    noResults: "検索結果がありません",
  },
});
