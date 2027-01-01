// Written by scripts/build-messages.mjs from "removableChip" in messages/*/common.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    filter: "조건",
    remove: ({ label }: { label: string | number }) => `${label} 해제`,
  },
  en: {
    filter: "filter",
    remove: ({ label }: { label: string | number }) => `Remove ${label}`,
  },
  ja: {
    filter: "条件",
    remove: ({ label }: { label: string | number }) => `${label}を解除`,
  },
});
