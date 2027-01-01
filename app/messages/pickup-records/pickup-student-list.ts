// Written by scripts/build-messages.mjs from "pickupStudentList" in messages/*/pickup-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    showMore: ({ count }: { count: string | number }) => `외 ${count}명 보기`,
  },
  en: {
    showMore: ({ count }: { count: string | number }) => `Show ${count} more`,
  },
  ja: {
    showMore: ({ count }: { count: string | number }) => `ほか${count}人を表示`,
  },
});
