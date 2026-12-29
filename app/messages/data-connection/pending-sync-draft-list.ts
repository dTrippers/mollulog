// Written by scripts/build-messages.mjs from "pendingSyncDraftList" in messages/*/data-connection.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    empty: "대기 중인 데이터가 없어요",
    review: "검토하기",
    reviewItem: ({ title }: { title: string | number }) => `${title} 검토하기`,
  },
  en: {
    empty: "No data waiting for review",
    review: "Review",
    reviewItem: ({ title }: { title: string | number }) => `Review ${title}`,
  },
  ja: {
    empty: "確認待ちのデータはありません",
    review: "確認する",
    reviewItem: ({ title }: { title: string | number }) => `${title}を確認する`,
  },
});
