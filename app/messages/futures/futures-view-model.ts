// Written by scripts/build-messages.mjs from "futuresViewModel" in messages/*/futures.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    completedState: ", 모집 완료",
    favoritedState: ", 내 관심 등록",
    favorite: ({ state }: { state: string | number }) => `관심 학생${state}`,
    favoriteWithCount: ({ countText, state }: { count: number; countText: string | number; state: string | number }) => `관심 학생 ${countText}명${state}`,
    weekdays: {
      sun: "일",
      mon: "월",
      tue: "화",
      wed: "수",
      thu: "목",
      fri: "금",
      sat: "토",
    },
    today: "오늘",
    daysAfter: ({ days }: { days: number }) => `${days}일 후`,
    recruitmentEnded: "모집 종료",
    recruitmentRange: ({ range }: { range: string | number }) => `모집 기간 · ${range}`,
    undecided: "미정",
    addedFrom: ({ start }: { start: string | number }) => `${start} 추가`,
    releasedFrom: ({ start }: { start: string | number }) => `${start} 공개`,
    from: ({ start }: { start: string | number }) => `${start}부터`,
  },
  en: {
    completedState: ", recruited",
    favoritedState: ", in your favorites",
    favorite: ({ state }: { state: string | number }) => `Favorite student${state}`,
    favoriteWithCount: ({ count, countText, state }: { count: number; countText: string | number; state: string | number }) => `Favorited by ${countText} ${pluralForm("en", count) === "one" ? `Sensei` : `Senseis`}${state}`,
    weekdays: {
      sun: "Sun",
      mon: "Mon",
      tue: "Tue",
      wed: "Wed",
      thu: "Thu",
      fri: "Fri",
      sat: "Sat",
    },
    today: "Today",
    daysAfter: ({ days }: { days: number }) => `${pluralForm("en", days) === "one" ? `In 1 day` : `In ${days} days`}`,
    recruitmentEnded: "Recruitment ended",
    recruitmentRange: ({ range }: { range: string | number }) => `Recruitment · ${range}`,
    undecided: "TBD",
    addedFrom: ({ start }: { start: string | number }) => `${start} update`,
    releasedFrom: ({ start }: { start: string | number }) => `${start} release`,
    from: ({ start }: { start: string | number }) => `From ${start}`,
  },
});
