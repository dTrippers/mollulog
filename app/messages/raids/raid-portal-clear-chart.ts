// Written by scripts/build-messages.mjs from "raidPortalClearChart" in messages/*/raids.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    forecast: "일정 예상",
    recent: "최근 2년",
    upcoming: "예정",
    title: "플래티넘 클리어 난이도",
    seasonCount: ({ count }: { count: number }) => `총력전 ${count}개 시즌`,
  },
  en: {
    forecast: "estimated dates",
    recent: "Last 2 Years",
    upcoming: "Upcoming",
    title: "Platinum Clear Difficulty",
    seasonCount: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? `1 Total Assault season` : `${count} Total Assault seasons`}`,
  },
});
