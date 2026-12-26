// Written by scripts/build-messages.mjs from "opinionInlineList" in messages/*/comments.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    loadFailed: "의견을 불러오지 못했어요",
    noOpinions: "아직 의견이 없어요. 첫 의견을 남겨 보세요.",
    earlier: ({ count }: { count: string | number; total: number }) => `이전 의견 ${count}개 더 보기`,
    moreReplies: ({ count }: { count: string | number; total: number }) => `답글 ${count}개 더 보기`,
    showMore: "더 보기",
  },
  en: {
    loadFailed: "Couldn't load opinions.",
    noOpinions: "No opinions yet. Be the first to share one.",
    earlier: ({ count, total }: { count: string | number; total: number }) => `Show ${count} earlier ${pluralForm("en", total) === "one" ? `opinion` : `opinions`}`,
    moreReplies: ({ count, total }: { count: string | number; total: number }) => `Show ${count} more ${pluralForm("en", total) === "one" ? `reply` : `replies`}`,
    showMore: "Show more",
  },
});
