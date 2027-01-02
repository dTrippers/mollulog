// Written by scripts/build-messages.mjs from "tierFace" in messages/*/data-connection.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    stars: ({ tier }: { tier: string | number }) => `${tier}성`,
    weapon: ({ level }: { level: string | number }) => `고유무기 ${level}`,
  },
  en: {
    stars: ({ tier }: { tier: string | number }) => `${tier}-star`,
    weapon: ({ level }: { level: string | number }) => `Exclusive Weapon ${level}`,
  },
  ja: {
    stars: ({ tier }: { tier: string | number }) => `★${tier}`,
    weapon: ({ level }: { level: string | number }) => `固有武器★${level}`,
  },
});
