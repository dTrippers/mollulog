// Written by scripts/build-messages.mjs from "studentRaidSummaryCard" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "모집 vs 조력",
    ratio: ({ assist, own }: { assist: string | number; own: string | number }) => `모집 ${own}, 조력 ${assist}`,
    own: "모집 학생",
    assist: "조력 학생",
    times: ({ count }: { count: string | number }) => `${count}회`,
  },
  en: {
    title: "Own vs Assist",
    ratio: ({ assist, own }: { assist: string | number; own: string | number }) => `Own ${own}, Assist ${assist}`,
    own: "Own",
    assist: "Assist",
    times: ({ count }: { count: string | number }) => `${count}`,
  },
  ja: {
    title: "自前vs助っ人",
    ratio: ({ assist, own }: { assist: string | number; own: string | number }) => `自前${own}、助っ人${assist}`,
    own: "自前",
    assist: "助っ人",
    times: ({ count }: { count: string | number }) => `${count}回`,
  },
});
