// Written by scripts/build-messages.mjs from "studentRaidUsageBarChart" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    all: "전체",
    own: "모집",
    assist: "조력",
    times: ({ count }: { count: string | number }) => `${count}회`,
  },
  en: {
    all: "All",
    own: "Own",
    assist: "Assist",
    times: ({ count }: { count: string | number }) => `${count}`,
  },
  ja: {
    all: "すべて",
    own: "自前",
    assist: "助っ人",
    times: ({ count }: { count: string | number }) => `${count}回`,
  },
});
