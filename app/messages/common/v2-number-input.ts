// Written by scripts/build-messages.mjs from "v2NumberInput" in messages/*/common.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    quantity: "수량",
    minimum: "최소",
    maximum: "최대",
    minimumLabel: ({ label }: { label: string | number }) => `${label} 최소`,
    decreaseLabel: ({ label }: { label: string | number }) => `${label} 감소`,
    increaseLabel: ({ label }: { label: string | number }) => `${label} 증가`,
    maximumLabel: ({ label }: { label: string | number }) => `${label} 최대`,
  },
  en: {
    quantity: "Quantity",
    minimum: "Min",
    maximum: "Max",
    minimumLabel: ({ label }: { label: string | number }) => `${label}: minimum`,
    decreaseLabel: ({ label }: { label: string | number }) => `${label}: decrease`,
    increaseLabel: ({ label }: { label: string | number }) => `${label}: increase`,
    maximumLabel: ({ label }: { label: string | number }) => `${label}: maximum`,
  },
  ja: {
    quantity: "数量",
    minimum: "最小",
    maximum: "最大",
    minimumLabel: ({ label }: { label: string | number }) => `${label}：最小`,
    decreaseLabel: ({ label }: { label: string | number }) => `${label}：減らす`,
    increaseLabel: ({ label }: { label: string | number }) => `${label}：増やす`,
    maximumLabel: ({ label }: { label: string | number }) => `${label}：最大`,
  },
});
