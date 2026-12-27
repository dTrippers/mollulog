// Written by scripts/build-messages.mjs from "terrainRanks" in messages/*/students.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    adaptation: ({ rank }: { rank: string | number }) => `적성 ${rank}`,
  },
  en: {
    adaptation: ({ rank }: { rank: string | number }) => `Adaptation ${rank}`,
  },
  ja: {
    adaptation: ({ rank }: { rank: string | number }) => `適性${rank}`,
  },
});
