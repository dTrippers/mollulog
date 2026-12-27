// Written by scripts/build-messages.mjs from "raidSelector" in messages/*/raids.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    changeSeason: ({ season }: { season: string | number }) => `${season}, 시즌 바꾸기`,
    choose: "시즌 선택",
    contentType: "콘텐츠 종류",
  },
  en: {
    changeSeason: ({ season }: { season: string | number }) => `${season}, change season`,
    choose: "Choose a season",
    contentType: "Content type",
  },
  ja: {
    changeSeason: ({ season }: { season: string | number }) => `${season}、シーズンを変更`,
    choose: "シーズンを選択",
    contentType: "コンテンツの種類",
  },
});
