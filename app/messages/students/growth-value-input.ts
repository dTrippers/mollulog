// Written by scripts/build-messages.mjs from "growthValueInput" in messages/*/students.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    decrease: ({ label }: { label: string | number }) => `${label} 감소`,
    increase: ({ label }: { label: string | number }) => `${label} 증가`,
    maximize: ({ label }: { label: string | number }) => `${label} 최대`,
    max: "최대",
  },
  en: {
    decrease: ({ label }: { label: string | number }) => `Decrease ${label}`,
    increase: ({ label }: { label: string | number }) => `Increase ${label}`,
    maximize: ({ label }: { label: string | number }) => `Set ${label} to max`,
    max: "Max",
  },
  ja: {
    decrease: ({ label }: { label: string | number }) => `${label}を減らす`,
    increase: ({ label }: { label: string | number }) => `${label}を増やす`,
    maximize: ({ label }: { label: string | number }) => `${label}を最大にする`,
    max: "最大",
  },
});
