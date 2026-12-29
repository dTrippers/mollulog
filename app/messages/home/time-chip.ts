// Written by scripts/build-messages.mjs from "timeChip" in messages/*/home.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    ongoing: "진행 중, ",
    upcoming: "예정, ",
    daysLeft: ({ days }: { days: number }) => `${days}일 남음`,
    hoursLeft: ({ hours }: { hours: number }) => `${hours}시간 남음`,
    startsInDays: ({ days }: { days: number }) => `${days}일 후 시작`,
    startsToday: "오늘 시작",
    published: ({ monthDay }: { monthDay: string | number }) => `${monthDay} 공개`,
  },
  en: {
    ongoing: "Ongoing, ",
    upcoming: "Upcoming, ",
    daysLeft: ({ days }: { days: number }) => `${pluralForm("en", days) === "one" ? `1 day left` : `${days} days left`}`,
    hoursLeft: ({ hours }: { hours: number }) => `${pluralForm("en", hours) === "one" ? `1 hour left` : `${hours} hours left`}`,
    startsInDays: ({ days }: { days: number }) => `${pluralForm("en", days) === "one" ? `Starts in 1 day` : `Starts in ${days} days`}`,
    startsToday: "Starts today",
    published: ({ monthDay }: { monthDay: string | number }) => `Out ${monthDay}`,
  },
  ja: {
    ongoing: "開催中、",
    upcoming: "予定、",
    daysLeft: ({ days }: { days: number }) => `残り${days}日`,
    hoursLeft: ({ hours }: { hours: number }) => `残り${hours}時間`,
    startsInDays: ({ days }: { days: number }) => `${days}日後に開始`,
    startsToday: "今日開始",
    published: ({ monthDay }: { monthDay: string | number }) => `${monthDay}公開`,
  },
});
