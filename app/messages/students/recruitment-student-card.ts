// Written by scripts/build-messages.mjs from "recruitmentStudentCard" in messages/*/students.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    profile: "평가/통계",
    favorite: "관심",
    favoriteCount: ({ count }: { count: number }) => `관심 ${count}명`,
  },
  en: {
    profile: "Profile",
    favorite: "Favorite",
    favoriteCount: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? `Favorited by 1 Sensei` : `Favorited by ${count} Senseis`}`,
  },
  ja: {
    profile: "評価・統計",
    favorite: "お気に入り",
    favoriteCount: ({ count }: { count: number }) => `お気に入り${count}人`,
  },
});
