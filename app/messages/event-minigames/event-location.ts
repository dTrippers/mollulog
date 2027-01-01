// Written by scripts/build-messages.mjs from "eventLocation" in messages/*/event-minigames.json. Do not edit.
import { formatNumber, pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    menuTitle: "아르바이트",
    detailLink: "세부 설정",
    noPlan: "계획을 세우지 않았어요",
    summary: ({ done, target }: { done: number; target: number }) => `${done === 0 ? `${formatNumber(target)}회` : `${formatNumber(target)}회 · 완료 ${formatNumber(done)}회`}`,
    pointsRequired: "필요 이벤트 포인트",
    unavailable: "아르바이트 정보를 아직 사용할 수 없어요.",
    invalid: "아르바이트 설정을 확인하지 못했어요.",
  },
  en: {
    menuTitle: "Part-Time Job",
    detailLink: "Details",
    noPlan: "No plan yet",
    summary: ({ done, target }: { done: number; target: number }) => `${done === 0 ? `${pluralForm("en", target) === "one" ? `${formatNumber(target)} run` : `${formatNumber(target)} runs`}` : `${pluralForm("en", target) === "one" ? `${formatNumber(target)} run` : `${formatNumber(target)} runs`} · ${formatNumber(done)} done`}`,
    pointsRequired: "Event Points Needed",
    unavailable: "Part-Time Job details aren't available yet.",
    invalid: "Couldn't check the Part-Time Job settings.",
  },
  ja: {
    menuTitle: "アルバイト",
    detailLink: "詳細設定",
    noPlan: "計画は未設定です",
    summary: ({ done, target }: { done: number; target: number }) => `${done === 0 ? `${formatNumber(target)}回` : `${formatNumber(target)}回・完了${formatNumber(done)}回`}`,
    pointsRequired: "必要なイベントポイント",
    unavailable: "アルバイトの情報はまだ利用できません。",
    invalid: "アルバイトの設定を確認できませんでした。",
  },
});
