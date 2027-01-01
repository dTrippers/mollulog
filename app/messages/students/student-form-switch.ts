// Written by scripts/build-messages.mjs from "studentFormSwitch" in messages/*/students.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    switcher: "폼 체인지",
    form: ({ name, number }: { name: string | number; number: string | number }) => `${name} 폼 ${number}`,
  },
  en: {
    switcher: "Forms",
    form: ({ name, number }: { name: string | number; number: string | number }) => `${name}, form ${number}`,
  },
  ja: {
    switcher: "フォームチェンジ",
    form: ({ name, number }: { name: string | number; number: string | number }) => `${name}のフォーム${number}`,
  },
});
