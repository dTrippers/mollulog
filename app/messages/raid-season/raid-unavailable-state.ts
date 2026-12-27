// Written by scripts/build-messages.mjs from "raidUnavailableState" in messages/*/raid-season.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    preparing: "정보를 준비 중이에요",
    preparingType: ({ type }: { type: string | number }) => `${type} 정보를 준비 중이에요`,
    chooseReady: "정보가 준비된 콘텐츠를 선택해 확인해 보세요",
  },
  en: {
    preparing: "This data isn't ready yet.",
    preparingType: ({ type }: { type: string | number }) => `${type} data isn't ready yet.`,
    chooseReady: "Choose a season that has data.",
  },
  ja: {
    preparing: "情報は準備中です",
    preparingType: ({ type }: { type: string | number }) => `${type}の情報は準備中です`,
    chooseReady: "情報のあるコンテンツを選んで確認してください",
  },
});
