// Written by scripts/build-messages.mjs from "apPlannerConditionsPanel" in messages/*/ap-planner.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    missing: "입력해주세요",
    cafeSummary: ({ rank, storage }: { rank: string | number; storage: string | number }) => `랭크 ${rank} · 보관 최대 ${storage}`,
    cafeRankNeeded: "카페 랭크를 입력해주세요",
    comfortSummary: ({ comfort, max, perHour }: { comfort: string | number; max: string | number; perHour: string | number }) => `${comfort} / ${max} · 시간당 약 ${perHour} AP`,
    accountLevel: "계정 레벨",
    accountSummary: ({ level, maxAp }: { level: string | number; maxAp: string | number }) => `${level} · 최대 AP ${maxAp}`,
    cafeRank: "카페 랭크",
    comfort: "카페 쾌적도",
    tactical: "전술 대회 AP 구매",
    noPurchase: "구매 안 함",
    tacticalSummary: ({ ap, count }: { ap: string | number; count: string | number }) => `하루 ${count}회 · ${ap} AP`,
    apPackage: "2주 AP 패키지",
    pyroxenePlanner: "청휘석 플래너",
    dailyRefill: "매일 AP 충전",
    refillSummary: ({ count, exceptions, pyroxene }: { count: string | number; exceptions: number; pyroxene: string | number }) => `${count}회 · 청휘석 하루 ${pyroxene}개${exceptions === 0 ? `` : ` · 예외 ${exceptions}건`}`,
    loading: "플레이 조건을 불러오고 있어요",
    loadFailed: "플레이 조건을 불러오지 못했어요.",
  },
  en: {
    missing: "Not entered",
    cafeSummary: ({ rank, storage }: { rank: string | number; storage: string | number }) => `Rank ${rank} · stores up to ${storage}`,
    cafeRankNeeded: "Enter your Cafe Rank",
    comfortSummary: ({ comfort, max, perHour }: { comfort: string | number; max: string | number; perHour: string | number }) => `${comfort} / ${max} · about ${perHour} AP per hour`,
    accountLevel: "Account Level",
    accountSummary: ({ level, maxAp }: { level: string | number; maxAp: string | number }) => `${level} · max AP ${maxAp}`,
    cafeRank: "Cafe Rank",
    comfort: "Cafe Comfort",
    tactical: "Tactical Challenge AP",
    noPurchase: "Not buying",
    tacticalSummary: ({ ap, count }: { ap: string | number; count: string | number }) => `${count} a day · ${ap} AP`,
    apPackage: "2-Week AP Pack",
    pyroxenePlanner: "Pyroxene Planner",
    dailyRefill: "Daily AP Refills",
    refillSummary: ({ count, exceptions, pyroxene }: { count: string | number; exceptions: number; pyroxene: string | number }) => `${count} a day · ${pyroxene} Pyroxenes a day${exceptions === 0 ? `` : ` · ${exceptions} ${pluralForm("en", exceptions) === "one" ? `exception` : `exceptions`}`}`,
    loading: "Loading your play settings",
    loadFailed: "Couldn't load your play settings.",
  },
});
