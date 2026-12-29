// Written by scripts/build-messages.mjs from "pagination" in messages/*/common.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    nav: "페이지",
    previous: "이전 페이지",
    next: "다음 페이지",
    page: ({ page }: { page: string | number }) => `${page}페이지`,
    jumpLabel: ({ total }: { total: string | number }) => `이동할 페이지 (1–${total})`,
    jump: "이동",
  },
  en: {
    nav: "Pages",
    previous: "Previous page",
    next: "Next page",
    page: ({ page }: { page: string | number }) => `Page ${page}`,
    jumpLabel: ({ total }: { total: string | number }) => `Page to go to (1–${total})`,
    jump: "Go",
  },
  ja: {
    nav: "ページ",
    previous: "前のページ",
    next: "次のページ",
    page: ({ page }: { page: string | number }) => `${page}ページ`,
    jumpLabel: ({ total }: { total: string | number }) => `移動先のページ（1〜${total}）`,
    jump: "移動",
  },
});
