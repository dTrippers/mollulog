// Written by scripts/build-messages.mjs from "shopMobileResultBar" in messages/*/event-shop.json. Do not edit.
import { formatNumber, pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    selectEvent: "이벤트 선택",
    event: "이벤트",
    openResult: "계산 결과 열기",
    short: ({ amount, name }: { amount: number; name: string | number }) => `${name} ${formatNumber(amount)} 부족`,
    shortCurrencies: ({ count }: { count: number }) => `재화 ${formatNumber(count)}종 부족`,
    allEnough: "재화 모두 충분",
    calculating: "계산 중...",
    requiredAp: ({ stages }: { stages: number }) => `필요 AP · 스테이지 ${formatNumber(stages)}곳`,
    chooseItems: "살 아이템을 고르면 계산해요",
  },
  en: {
    selectEvent: "Select Event",
    event: "Events",
    openResult: "Open the results",
    short: ({ amount, name }: { amount: number; name: string | number }) => `${name}: ${formatNumber(amount)} short`,
    shortCurrencies: ({ count }: { count: number }) => `${formatNumber(count)} currencies short`,
    allEnough: "All currencies covered",
    calculating: "Calculating...",
    requiredAp: ({ stages }: { stages: number }) => `Required AP · ${formatNumber(stages)} ${pluralForm("en", stages) === "one" ? `stage` : `stages`}`,
    chooseItems: "Choose items to buy to calculate.",
  },
});
