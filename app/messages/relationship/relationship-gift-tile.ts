// Written by scripts/build-messages.mjs from "relationshipGiftTile" in messages/*/relationship.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    preferenceLevel: ({ level }: { level: string | number }) => `선호 ${level}단계`,
    target: "목표",
    quantityLabel: ({ name }: { name: string | number }) => `${name} 수량`,
    used: "사용",
    owned: "보유",
    otherStudents: "다른 학생",
    required: "필요",
    short: " 부족",
  },
  en: {
    preferenceLevel: ({ level }: { level: string | number }) => `Gift reaction level ${level}`,
    target: "Plan",
    quantityLabel: ({ name }: { name: string | number }) => `Quantity of ${name}`,
    used: "Used",
    owned: "Own",
    otherStudents: "Others",
    required: "Need",
    short: " (short)",
  },
  ja: {
    preferenceLevel: ({ level }: { level: string | number }) => `好み度${level}`,
    target: "目標",
    quantityLabel: ({ name }: { name: string | number }) => `${name}の数`,
    used: "使用",
    owned: "所持",
    otherStudents: "他の生徒",
    required: "必要",
    short: "不足",
  },
});
