// Written by scripts/build-messages.mjs from "screenNavigationItem" in messages/*/layout.json. Do not edit.
import { withObjectParticle } from "~/lib/korean";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    unavailable: ({ title }: { title: string | number }) => `${withObjectParticle(String(title))} 쓸 수 없어요`,
  },
  en: {
    unavailable: ({ title }: { title: string | number }) => `${title} is unavailable`,
  },
  ja: {
    unavailable: ({ title }: { title: string | number }) => `${title}は利用できません`,
  },
});
