// Written by scripts/build-messages.mjs from "plannerMonthHeader" in messages/*/planner.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    previousMonth: "이전 달",
    nextMonth: "다음 달",
    needsCheckCount: ({ total }: { total: number }) => `확인 필요 ${total}개`,
    needsCheck: "확인 필요",
    calculating: "예상 재화 계산 중",
    enterResources: "보유 재화 입력 필요 · 입력하기",
    unavailableDetail: "예상 재화 변동을 계산할 수 없어요. 입력을 확인하거나 다시 시도해주세요.",
    unavailable: "예상 재화 계산 실패",
  },
  en: {
    previousMonth: "Previous month",
    nextMonth: "Next month",
    needsCheckCount: ({ total }: { total: number }) => `${total} ${pluralForm("en", total) === "one" ? `notice` : `notices`} to check`,
    needsCheck: "Notices",
    calculating: "Calculating…",
    enterResources: "Enter resources",
    unavailableDetail: "Couldn't calculate the expected changes. Check what you entered or try again.",
    unavailable: "Calculation failed",
  },
});
