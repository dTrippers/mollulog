// Written by scripts/build-messages.mjs from "eventScreens" in messages/*/event-detail.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    overview: "개요",
    shopDescription: "아이템 구매에 필요한 AP 계산",
    simulatorDescription: "픽업 모집 결과 미리 확인",
    treasureHunt: "보물찾기 시뮬레이션",
    minigameDescription: "미니게임 정보 확인과 결과 시뮬레이션",
    unavailable: "정보를 불러오지 못했어요",
    noPickup: "모집 시뮬레이션은 픽업이 있는 이벤트에서만 쓸 수 있어요.",
    unresolvedStudents: "아직 정보가 없는 픽업 학생이 있어요. 정보가 들어오면 바로 열려요.",
    noShopData: "이 이벤트에는 상점 정보가 아직 없어요. 정보가 들어오면 바로 열려요.",
    rerun: "복각",
    permanent: "상설",
    since: ({ date }: { date: string | number }) => `${date}부터`,
    ended: "종료",
    startsIn: ({ days }: { days: number }) => `${days}일 후 시작`,
    daysLeft: ({ days }: { days: number }) => `${days}일 남음`,
    ongoing: "진행 중",
  },
  en: {
    overview: "Overview",
    shopDescription: "AP needed to buy event items",
    simulatorDescription: "Preview Pick-Up Recruitment results",
    treasureHunt: "Treasure Hunt",
    minigameDescription: "Minigame details and result simulation",
    unavailable: "Couldn't load the information.",
    noPickup: "The recruitment simulator is only available for events with a Pick-Up.",
    unresolvedStudents: "Some Pick-Up students have no details yet. The simulator opens as soon as they're in.",
    noShopData: "This event has no shop data yet. The calculator opens as soon as the data is in.",
    rerun: "Rerun",
    permanent: "Recap",
    since: ({ date }: { date: string | number }) => `From ${date}`,
    ended: "Ended",
    startsIn: ({ days }: { days: number }) => `Starts in ${days} ${pluralForm("en", days) === "one" ? `day` : `days`}`,
    daysLeft: ({ days }: { days: number }) => `${days} ${pluralForm("en", days) === "one" ? `day` : `days`} left`,
    ongoing: "Ongoing",
  },
});
