// Written by scripts/build-messages.mjs from "pickupRecordValidation" in messages/*/pickup-records.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    event: "모집 이벤트를 선택해주세요.",
    totalCount: "총 모집 횟수를 입력해주세요.",
    tier3Count: "모집한 ★3 횟수를 입력해주세요.",
    tier3OverTotal: "모집한 ★3 횟수는 총 모집 횟수보다 클 수 없어요.",
    tier3Students: ({ needed, selected }: { needed: number; selected: string | number }) => `모집한 ★3 학생을 ${needed}명 선택해주세요. 현재 ${selected}명이 선택됐어요.`,
    exchangedStudents: ({ limit }: { limit: number }) => `모집 포인트 교환 학생은 최대 ${limit}명까지 선택할 수 있어요.`,
  },
  en: {
    event: "Choose a recruitment event.",
    totalCount: "Enter the total number of pulls.",
    tier3Count: "Enter the number of ★3 pulls.",
    tier3OverTotal: "★3 pulls can't be more than the total pulls.",
    tier3Students: ({ needed, selected }: { needed: number; selected: string | number }) => `Choose ${needed} ★3 ${pluralForm("en", needed) === "one" ? `student` : `students`} (${selected} selected).`,
    exchangedStudents: ({ limit }: { limit: number }) => `You can choose up to ${limit} ${pluralForm("en", limit) === "one" ? `student` : `students`} for the Recruitment Point exchange.`,
  },
  ja: {
    event: "募集イベントを選択してください。",
    totalCount: "総募集回数を入力してください。",
    tier3Count: "★3の獲得数を入力してください。",
    tier3OverTotal: "★3の獲得数は総募集回数を超えられません。",
    tier3Students: ({ needed, selected }: { needed: number; selected: string | number }) => `募集した★3生徒を${needed}人選択してください。現在${selected}人を選択しています。`,
    exchangedStudents: ({ limit }: { limit: number }) => `呼び出しポイント交換の生徒は${limit}人まで選択できます。`,
  },
});
