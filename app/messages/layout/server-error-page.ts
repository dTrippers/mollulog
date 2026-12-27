// Written by scripts/build-messages.mjs from "serverErrorPage" in messages/*/layout.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    home: "첫 화면으로",
    reload: "새로고침",
    contact: {
      before: "",
      link: "문의 메일",
      after: "을 통해 상황을 알려주시면 빠르게 해결할 수 있어요.",
    },
  },
  en: {
    home: "Go to home",
    reload: "Reload",
    contact: {
      before: "Tell us what happened through our ",
      link: "contact page",
      after: " and we'll look into it.",
    },
  },
  ja: {
    home: "トップページへ",
    reload: "再読み込み",
    contact: {
      before: "",
      link: "お問い合わせメール",
      after: "で状況をお知らせいただければ、早めに解決できます。",
    },
  },
});
