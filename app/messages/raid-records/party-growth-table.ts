// Written by scripts/build-messages.mjs from "partyGrowthTable" in messages/*/raid-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    caption: ({ title }: { title: string | number }) => `${title} 성장 정보`,
    student: "학생",
    assist: "조력자",
    required: "필수",
    changed: "모집한 학생 정보에서 수정한 값",
    unknownStudent: "알 수 없는 학생",
    none: "없음",
    tierLabel: ({ name }: { name: string | number }) => `${name} 성급`,
    requiredTierLabel: ({ name }: { name: string | number }) => `${name} 성급 (필수)`,
  },
  en: {
    caption: ({ title }: { title: string | number }) => `${title} growth values`,
    student: "Student",
    assist: "Assist",
    required: "Required",
    changed: "Changed from your Recruited Students values",
    unknownStudent: "Unknown student",
    none: "None",
    tierLabel: ({ name }: { name: string | number }) => `${name} Star Level`,
    requiredTierLabel: ({ name }: { name: string | number }) => `${name} Star Level (required)`,
  },
});
