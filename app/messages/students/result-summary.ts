// Written by scripts/build-messages.mjs from "resultSummary" in messages/*/students.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    countUnit: (_: { count: number }) => `명`,
    remove: ({ filter }: { filter: string | number }) => `${filter} 해제`,
    reset: "초기화",
  },
  en: {
    countUnit: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? ` student` : ` students`}`,
    remove: ({ filter }: { filter: string | number }) => `Remove ${filter}`,
    reset: "Reset",
  },
  ja: {
    countUnit: (_: { count: number }) => `人`,
    remove: ({ filter }: { filter: string | number }) => `${filter}を解除`,
    reset: "リセット",
  },
});
