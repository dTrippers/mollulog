// Written by scripts/build-messages.mjs from "directoryGroupHeader" in messages/*/students.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    countUnit: (_: { count: number }) => `명`,
  },
  en: {
    countUnit: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? ` student` : ` students`}`,
  },
  ja: {
    countUnit: (_: { count: number }) => `人`,
  },
});
