// Written by scripts/build-messages.mjs from "carryOver" in messages/*/guide.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    regular: {
      label: "통상",
      stackLabel: "모집 스택",
      next: {
        standard: "다음 통상 모집",
      },
    },
    limited: {
      label: "한정",
      stackLabel: "특별 스택",
      next: {
        limited: "다음 한정 모집",
        fest: "다음 페스 모집",
        recollect: "다음 리콜렉트·앙코르 모집",
      },
    },
  },
  en: {
    regular: {
      label: "Standard",
      stackLabel: "Recruitment Charge",
      next: {
        standard: "Next Standard Recruitment",
      },
    },
    limited: {
      label: "Limited",
      stackLabel: "Unique Recruitment Charge",
      next: {
        limited: "Next Limited Recruitment",
        fest: "Next Fest Recruitment",
        recollect: "Next Recollection or Encore Recruitment",
      },
    },
  },
  ja: {
    regular: {
      label: "恒常",
      stackLabel: "呼び出しチャージ",
      next: {
        standard: "次の恒常PU募集",
      },
    },
    limited: {
      label: "限定",
      stackLabel: "限定・呼び出しチャージ",
      next: {
        limited: "次の限定PU募集",
        fest: "次のフェス募集",
        recollect: "次のリコレクト・アンコール募集",
      },
    },
  },
});
