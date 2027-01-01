// Written by scripts/build-messages.mjs from "detail" in messages/*/contact.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    contact: "제안/문의",
    detail: "문의 상세",
    description: ({ title }: { title: string | number }) => `${title} 문의의 상태와 대화 내역을 확인해보세요.`,
    genericDescription: "문의 상태와 대화 내역을 확인해보세요.",
    contentRequired: "내용을 입력해주세요.",
  },
  en: {
    contact: "Feedback & Contact",
    detail: "Inquiry",
    description: ({ title }: { title: string | number }) => `Check the status and replies of your inquiry "${title}".`,
    genericDescription: "Check the status and replies of your inquiry.",
    contentRequired: "Enter a message.",
  },
  ja: {
    contact: "ご意見・お問い合わせ",
    detail: "お問い合わせ詳細",
    description: ({ title }: { title: string | number }) => `お問い合わせ「${title}」の対応状況とやり取りを確認できます。`,
    genericDescription: "お問い合わせの対応状況とやり取りを確認できます。",
    contentRequired: "内容を入力してください。",
  },
});
