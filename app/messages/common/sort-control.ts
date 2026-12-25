// Written by scripts/build-messages.mjs from "sortControl" in messages/*/common.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    direction: ({ label }: { label: string | number }) => `정렬 방향: ${label}`,
    sort: ({ title }: { title: string | number }) => `정렬 기준: ${title}`,
    chooseSort: "정렬 기준 선택",
    myRecords: "내 기록",
    signIn: "로그인 후 사용 가능",
    signInDescription: "로그인 후 사용 가능: 로그인하고 내 기록으로 정렬·필터하기",
    myTier: {
      before: "내 ",
      after: "등급",
    },
  },
  en: {
    direction: ({ label }: { label: string | number }) => `Sort order: ${label}`,
    sort: ({ title }: { title: string | number }) => `Sort by: ${title}`,
    chooseSort: "Choose how to sort",
    myRecords: "My Records",
    signIn: "Sign in to use",
    signInDescription: "Sign in to use: sort and filter by your own records",
    myTier: {
      before: "My ",
      after: " Level",
    },
  },
});
