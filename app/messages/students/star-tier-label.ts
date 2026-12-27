// Written by scripts/build-messages.mjs from "starTierLabel" in messages/*/students.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    starUnit: (_: { tier: number }) => `성`,
  },
  en: {
    starUnit: ({ tier }: { tier: number }) => `${pluralForm("en", tier) === "one" ? ` star` : ` stars`}`,
  },
  ja: {
    starUnit: (_: { tier: number }) => `つ星`,
  },
});
