// Written by scripts/build-messages.mjs from "homeBottomSection" in messages/*/home.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    birthdaysFailed: "생일을 불러오지 못했어요",
    noBirthdays: "30일 안에 생일인 학생이 없어요",
    today: "오늘",
    inDays: ({ days }: { days: number }) => `${days}일 후`,
    newsFailed: "소식을 불러오지 못했어요",
    noNews: "등록된 소식이 없어요",
    birthdays: "다가오는 생일",
    news: "몰루로그 소식",
    seeAll: "모두 보기",
  },
  en: {
    birthdaysFailed: "Couldn't load birthdays",
    noBirthdays: "No birthdays in the next 30 days",
    today: "Today",
    inDays: ({ days }: { days: number }) => `${pluralForm("en", days) === "one" ? `In 1 day` : `In ${days} days`}`,
    newsFailed: "Couldn't load the news",
    noNews: "There's no news yet",
    birthdays: "Upcoming Birthdays",
    news: "MolluLog News",
    seeAll: "See all",
  },
  ja: {
    birthdaysFailed: "誕生日を読み込めませんでした",
    noBirthdays: "30日以内に誕生日を迎える生徒はいません",
    today: "今日",
    inDays: ({ days }: { days: number }) => `${days}日後`,
    newsFailed: "お知らせを読み込めませんでした",
    noNews: "お知らせはまだありません",
    birthdays: "もうすぐ誕生日",
    news: "MolluLogのお知らせ",
    seeAll: "すべて見る",
  },
});
