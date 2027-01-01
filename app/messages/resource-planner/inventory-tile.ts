// Written by scripts/build-messages.mjs from "inventoryTile" in messages/*/resource-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    shortageSuffix: "개 부족",
    surplusSuffix: "개 여유",
    required: "필요",
    owned: "보유",
    quantityLabel: ({ name }: { name: string | number }) => `${name} 보유 수량`,
  },
  en: {
    shortageSuffix: " short",
    surplusSuffix: " spare",
    required: "Need",
    owned: "Owned",
    quantityLabel: ({ name }: { name: string | number }) => `Owned quantity of ${name}`,
  },
  ja: {
    shortageSuffix: "個不足",
    surplusSuffix: "個余り",
    required: "必要",
    owned: "所持",
    quantityLabel: ({ name }: { name: string | number }) => `${name}の所持数`,
  },
});
