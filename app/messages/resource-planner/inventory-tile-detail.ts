// Written by scripts/build-messages.mjs from "inventoryTileDetail" in messages/*/resource-planner.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    requiredOf: ({ count }: { count: string | number }) => `필요 ${count}개 중`,
    owned: "보유",
    count: ({ count }: { count: string | number }) => `${count}개`,
    universalRate: ({ cost, tier }: { cost: string | number; tier: string | number; total: number }) => `T${tier} 설계도 1개를 대체하려면 만능 설계도 ${cost}개가 필요해요.`,
    universalUsed: ({ count }: { count: string | number; total: number }) => `만능 설계도 ${count}개 사용`,
  },
  en: {
    requiredOf: ({ count }: { count: string | number }) => `${count} needed`,
    owned: "Owned",
    count: ({ count }: { count: string | number }) => `${count}`,
    universalRate: ({ cost, tier, total }: { cost: string | number; tier: string | number; total: number }) => `Replacing 1 T${tier} blueprint takes ${cost} General ${pluralForm("en", total) === "one" ? `Blueprint` : `Blueprints`}.`,
    universalUsed: ({ count, total }: { count: string | number; total: number }) => `${count} General ${pluralForm("en", total) === "one" ? `Blueprint` : `Blueprints`} used`,
  },
});
