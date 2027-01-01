// Written by scripts/build-messages.mjs from "ownedResources" in messages/*/pyroxene-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    edit: "수정",
    enteredAt: ({ date }: { date: string | number }) => `${date} 입력`,
    notEntered: "아직 입력하지 않았어요",
    cancel: "취소",
    received: "이미 받은 보상",
    paid: ({ date }: { date: string | number }) => `${date} 지급`,
  },
  en: {
    edit: "Edit",
    enteredAt: ({ date }: { date: string | number }) => `Entered ${date}`,
    notEntered: "Not entered yet",
    cancel: "Cancel",
    received: "Rewards Already Received",
    paid: ({ date }: { date: string | number }) => `Paid ${date}`,
  },
  ja: {
    edit: "編集",
    enteredAt: ({ date }: { date: string | number }) => `${date}に入力`,
    notEntered: "まだ入力していません",
    cancel: "キャンセル",
    received: "受取済みの報酬",
    paid: ({ date }: { date: string | number }) => `${date}に支給`,
  },
});
