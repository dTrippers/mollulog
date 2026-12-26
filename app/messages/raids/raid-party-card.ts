// Written by scripts/build-messages.mjs from "raidPartyCard" in messages/*/raids.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    unknownStudent: "알 수 없는 학생",
    startingSkill: ({ order }: { order: string | number }) => `시작 스킬 ${order}번`,
    assist: "조력자",
    unrecruited: "미모집",
    party: ({ number }: { number: string | number }) => `${number}파티`,
  },
  en: {
    unknownStudent: "Unknown student",
    startingSkill: ({ order }: { order: string | number }) => `Starting skill ${order}`,
    assist: "Assist",
    unrecruited: "Not recruited",
    party: ({ number }: { number: string | number }) => `Team ${number}`,
  },
});
