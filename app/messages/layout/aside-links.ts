// Written by scripts/build-messages.mjs from "asideLinks" in messages/*/layout.json. Do not edit.
import { withObjectParticle } from "~/lib/korean";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    newWindow: "새 창에서 열림",
    unavailable: ({ title }: { title: string | number }) => `${withObjectParticle(String(title))} 쓸 수 없어요`,
  },
  en: {
    newWindow: " (opens in a new window)",
    unavailable: ({ title }: { title: string | number }) => `${title} is unavailable`,
  },
  ja: {
    newWindow: "新しいウィンドウで開く",
    unavailable: ({ title }: { title: string | number }) => `${title}は利用できません`,
  },
});
