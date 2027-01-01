// Written by scripts/build-messages.mjs from "tierInput" in messages/*/students.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    unselected: "선택",
    picker: ({ label }: { label: string | number }) => `${label} 성급 선택`,
  },
  en: {
    unselected: "not selected",
    picker: ({ label }: { label: string | number }) => `Choose ${label}`,
  },
  ja: {
    unselected: "選択",
    picker: ({ label }: { label: string | number }) => `${label}の★を選択`,
  },
});
