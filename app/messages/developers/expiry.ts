// Written by scripts/build-messages.mjs from "expiry" in messages/*/developers.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    expired: "만료됨",
    underHour: "1시간 미만 남음",
    hours: ({ hours }: { hours: number }) => `${hours}시간 남음`,
    days: ({ days }: { days: number }) => `${days}일 남음`,
  },
  en: {
    expired: "Expired",
    underHour: "Less than 1 hour left",
    hours: ({ hours }: { hours: number }) => `${hours} ${pluralForm("en", hours) === "one" ? `hour` : `hours`} left`,
    days: ({ days }: { days: number }) => `${days} ${pluralForm("en", days) === "one" ? `day` : `days`} left`,
  },
  ja: {
    expired: "期限切れ",
    underHour: "残り1時間未満",
    hours: ({ hours }: { hours: number }) => `残り${hours}時間`,
    days: ({ days }: { days: number }) => `残り${days}日`,
  },
});
