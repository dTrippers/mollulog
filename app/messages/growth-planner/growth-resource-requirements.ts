// Written by scripts/build-messages.mjs from "growthResourceRequirements" in messages/*/growth-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    failed: "필요 재화를 계산하지 못했어요",
    none: "필요한 재화가 없어요",
    collapse: "필요 재화 접기",
    collapseName: ({ name }: { name: string | number }) => `${name} 필요 재화 접기`,
    expandName: ({ name }: { name: string | number }) => `${name} 필요 재화 펼치기`,
    expandVisible: "펼쳐서 필요 재화 확인",
    partial: "(필요량 일부 계산 못함)",
    activityReport: "활동 보고서",
    levelExp: "레벨 경험치",
    credit: "크레딧",
    calculating: "재화 계산 중...",
  },
  en: {
    failed: "Couldn't calculate the required items",
    none: "No items needed",
    collapse: "Hide required items",
    collapseName: ({ name }: { name: string | number }) => `Hide the required items for ${name}`,
    expandName: ({ name }: { name: string | number }) => `Show the required items for ${name}`,
    expandVisible: "Show required items",
    partial: "(some amounts couldn't be calculated)",
    activityReport: "Activity Report",
    levelExp: "Level EXP",
    credit: "Credits",
    calculating: "Calculating items...",
  },
  ja: {
    failed: "必要素材を計算できませんでした",
    none: "必要な素材はありません",
    collapse: "必要素材を閉じる",
    collapseName: ({ name }: { name: string | number }) => `${name}の必要素材を閉じる`,
    expandName: ({ name }: { name: string | number }) => `${name}の必要素材を開く`,
    expandVisible: "開いて必要素材を確認",
    partial: "（必要数の一部を計算できていません）",
    activityReport: "レポート",
    levelExp: "レベル経験値",
    credit: "クレジット",
    calculating: "素材を計算中...",
  },
});
