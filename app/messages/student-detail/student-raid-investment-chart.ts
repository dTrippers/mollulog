// Written by scripts/build-messages.mjs from "studentRaidInvestmentChart" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "성장도별 출전 비율",
    empty: "모집 편성 기록이 없어요.",
    includesFive: "5성 포함",
    orLower: "이하",
    myStudent: "내 학생",
    myGrowth: "내 학생 성장도",
    times: ({ count }: { count: string | number }) => `${count}회`,
    weapon: "고유무기",
    mostCommon: ({ label }: { label: string | number }) => `${label}로 가장 많이 출전`,
    fiveOrWeapon: "고유 ★1",
    threeOrLower: "★3 이하",
    needsHigh: "높은 성장이 필요해요",
    needsSome: "적당한 성장이 필요해요",
    needsLittle: "성장도가 낮아도 충분해요",
  },
  en: {
    title: "Usage by Growth",
    empty: "No entries with an owned copy.",
    includesFive: "incl. 5★",
    orLower: "or lower",
    myStudent: "My student",
    myGrowth: "My student's growth",
    times: ({ count }: { count: string | number }) => `${count}`,
    weapon: "Exclusive Weapon",
    mostCommon: ({ label }: { label: string | number }) => `Most used at ${label}`,
    fiveOrWeapon: "Exclusive Weapon 1",
    threeOrLower: "★3 or lower",
    needsHigh: "Needs high growth",
    needsSome: "Needs moderate growth",
    needsLittle: "Low growth is enough",
  },
});
