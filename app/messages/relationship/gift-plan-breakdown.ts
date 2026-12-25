// Written by scripts/build-messages.mjs from "giftPlanBreakdown" in messages/*/relationship.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    label: "필요한 학생별 선물 수량",
    heading: "필요한 학생",
    count: ({ count }: { count: string | number }) => `${count}개`,
  },
  en: {
    label: "Gifts needed by student",
    heading: "Needed By",
    count: ({ count }: { count: string | number }) => `×${count}`,
  },
});
