// Written by scripts/build-messages.mjs from "reviewShared" in messages/*/data-connection.json. Do not edit.
import { formatNumber, pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    needsReviewOf: ({ reasons }: { reasons: string | number }) => `확인 필요: ${reasons}`,
    currentHint: "입력칸 아래 숫자는 지금 값",
    changed: "바뀌는 값",
    toCheck: "확인할 값",
    needsReview: "확인 필요",
    invalidInputs: ({ count }: { count: number }) => `확인할 입력값이 ${formatNumber(count)}개 있어요.`,
    retry: "다시 시도",
    applyFailed: "프로필에 반영하지 못했어요.",
    discardFailed: "데이터를 삭제하지 못했어요. 잠시 후 다시 시도해주세요.",
    discarding: "삭제 중…",
    discard: "삭제",
    applying: "반영 중…",
    apply: "프로필에 반영",
  },
  en: {
    needsReviewOf: ({ reasons }: { reasons: string | number }) => `Needs review: ${reasons}`,
    currentHint: "Numbers under the fields are current values",
    changed: "Changed value",
    toCheck: "Value to check",
    needsReview: "Needs review",
    invalidInputs: ({ count }: { count: number }) => `Check ${formatNumber(count)} ${pluralForm("en", count) === "one" ? `value you entered` : `values you entered`}.`,
    retry: "Try again",
    applyFailed: "Couldn't apply the data to your profile.",
    discardFailed: "Couldn't discard the data. Please try again in a moment.",
    discarding: "Discarding…",
    discard: "Discard",
    applying: "Applying…",
    apply: "Apply to profile",
  },
});
