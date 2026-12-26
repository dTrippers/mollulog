// Written by scripts/build-messages.mjs from "apPlannerConditionsSheet" in messages/*/ap-planner.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    maxAp: ({ ap }: { ap: string | number }) => `최대 AP ${ap}`,
    storageMax: ({ storage }: { storage: string | number }) => `보관 최대 ${storage}`,
    perHour: ({ ap }: { ap: string | number }) => `시간당 약 ${ap} AP`,
    tacticalHelp: "상점 1회에 30 AP + 60 AP · 하루 최대 4회",
    refillHelp: ({ exceptions, pyroxene }: { exceptions: number; pyroxene: string | number }) => `청휘석 하루 ${pyroxene}개${exceptions === 0 ? `` : ` · 기간별 예외 ${exceptions}건은 청휘석 플래너에서 관리해요`}`,
    saveFailed: "플레이 조건을 저장하지 못했어요. 입력값은 유지돼요. 다시 시도해주세요.",
    title: "플레이 조건",
    save: "저장",
    accountLevel: "계정 레벨",
    cafeRank: "카페 랭크",
    comfort: "카페 쾌적도",
    tactical: "전술 대회 AP 구매",
    dailyRefill: "매일 AP 충전",
  },
  en: {
    maxAp: ({ ap }: { ap: string | number }) => `Max AP ${ap}`,
    storageMax: ({ storage }: { storage: string | number }) => `Stores up to ${storage}`,
    perHour: ({ ap }: { ap: string | number }) => `About ${ap} AP per hour`,
    tacticalHelp: "30 AP + 60 AP per shop refresh · up to 4 times a day",
    refillHelp: ({ exceptions, pyroxene }: { exceptions: number; pyroxene: string | number }) => `${pyroxene} Pyroxenes a day${exceptions === 0 ? `` : ` · ${exceptions} period ${pluralForm("en", exceptions) === "one" ? `exception is` : `exceptions are`} managed in the Pyroxene Planner`}`,
    saveFailed: "Couldn't save your play settings. What you entered is kept, so try again.",
    title: "Play Settings",
    save: "Save",
    accountLevel: "Account Level",
    cafeRank: "Cafe Rank",
    comfort: "Cafe Comfort",
    tactical: "Tactical Challenge AP",
    dailyRefill: "Daily AP Refills",
  },
});
