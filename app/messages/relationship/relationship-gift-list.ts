// Written by scripts/build-messages.mjs from "relationshipGiftList" in messages/*/relationship.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    label: ({ name, rarity }: { name: string | number; rarity: string | number }) => `${name}, 희귀도 ${rarity}`,
    quantities: ({ owned, required }: { owned: string | number; required: string | number }) => `, 필요 ${required}, 보유 ${owned}`,
    shortSuffix: ", 부족",
    required: "필요",
    owned: "보유",
    short: "부족",
  },
  en: {
    label: ({ name, rarity }: { name: string | number; rarity: string | number }) => `${name}, rarity ${rarity}`,
    quantities: ({ owned, required }: { owned: string | number; required: string | number }) => `, need ${required}, own ${owned}`,
    shortSuffix: ", short",
    required: "Need",
    owned: "Own",
    short: "Short",
  },
});
