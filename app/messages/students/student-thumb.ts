// Written by scripts/build-messages.mjs from "studentThumb" in messages/*/students.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    fullName: ({ name, variant }: { name: string | number; variant: string | number }) => `${name}(${variant})`,
    details: "상세",
    selected: "선택됨",
    notSelected: "선택 안 됨",
    aiRecommended: "AI 추천",
  },
  en: {
    fullName: ({ name, variant }: { name: string | number; variant: string | number }) => `${name} (${variant})`,
    details: "details",
    selected: "selected",
    notSelected: "not selected",
    aiRecommended: "AI recommended",
  },
  ja: {
    fullName: ({ name, variant }: { name: string | number; variant: string | number }) => `${name}（${variant}）`,
    details: "詳細",
    selected: "選択中",
    notSelected: "未選択",
    aiRecommended: "AIおすすめ",
  },
});
