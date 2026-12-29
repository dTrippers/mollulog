// Written by scripts/build-messages.mjs from "studentStandingBackdrop" in messages/*/students.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    expand: "일러스트 크게 보기",
    dialogTitle: ({ name }: { name: string | number }) => `${name} 일러스트`,
    imageAlt: ({ name }: { name: string | number }) => `${name} 스탠딩 일러스트`,
  },
  en: {
    expand: "View full illustration",
    dialogTitle: ({ name }: { name: string | number }) => `${name} illustration`,
    imageAlt: ({ name }: { name: string | number }) => `${name} standing illustration`,
  },
  ja: {
    expand: "イラストを拡大",
    dialogTitle: ({ name }: { name: string | number }) => `${name}のイラスト`,
    imageAlt: ({ name }: { name: string | number }) => `${name}の立ち絵`,
  },
});
