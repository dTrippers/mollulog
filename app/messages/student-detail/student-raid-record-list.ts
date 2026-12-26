// Written by scripts/build-messages.mjs from "studentRaidRecordList" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "총력전/대결전 상세 기록",
    empty: "100회를 초과해 편성된 총력전/대결전 정보가 없어요",
    collapse: "접기",
    showMore: "더 보기",
    form: "폼",
    formNumber: ({ number }: { number: string | number }) => `폼 ${number}`,
    currentForm: " 현재 폼",
    mode: "집계 대상",
    all: "전체",
    own: "모집",
    assist: "조력",
    weapon: ({ level }: { level: string | number }) => `고유 ${level}`,
    people: ({ count }: { count: string | number }) => `${count}명`,
  },
  en: {
    title: "Total Assault and Grand Assault Records",
    empty: "No Total Assault or Grand Assault seasons with more than 100 entries.",
    collapse: "Show less",
    showMore: "Show more",
    form: "Form",
    formNumber: ({ number }: { number: string | number }) => `Form ${number}`,
    currentForm: ", current form",
    mode: "Entries counted",
    all: "All",
    own: "Own",
    assist: "Assist",
    weapon: ({ level }: { level: string | number }) => `Exclusive Weapon ${level}`,
    people: ({ count }: { count: string | number }) => `${count}`,
  },
});
