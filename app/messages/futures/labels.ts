// Written by scripts/build-messages.mjs from "labels" in messages/*/futures.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    permanentEvent: "이벤트 상설화",
    rerun: ({ type }: { type: string | number }) => `복각 ${type}`,
  },
  en: {
    permanentEvent: "Event Recap",
    rerun: ({ type }: { type: string | number }) => `${type} Rerun`,
  },
  ja: {
    permanentEvent: "イベント常設化",
    rerun: ({ type }: { type: string | number }) => `復刻${type}`,
  },
});
