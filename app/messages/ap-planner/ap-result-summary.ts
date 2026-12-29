// Written by scripts/build-messages.mjs from "apResultSummary" in messages/*/ap-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    cannotCalculate: "계산할 수 없어요.",
    loadFailed: "불러오지 못했어요",
    required: "필요",
    short: ({ ap }: { ap: string | number }) => `${ap} AP 부족`,
    spare: ({ ap }: { ap: string | number }) => `${ap} AP 여유`,
  },
  en: {
    cannotCalculate: "Can't calculate.",
    loadFailed: "Couldn't load",
    required: "needed",
    short: ({ ap }: { ap: string | number }) => `${ap} AP short`,
    spare: ({ ap }: { ap: string | number }) => `${ap} AP to spare`,
  },
  ja: {
    cannotCalculate: "計算できません。",
    loadFailed: "読み込めませんでした",
    required: "必要",
    short: ({ ap }: { ap: string | number }) => `AP${ap}不足`,
    spare: ({ ap }: { ap: string | number }) => `AP${ap}余り`,
  },
});
