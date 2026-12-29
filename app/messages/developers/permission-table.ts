// Written by scripts/build-messages.mjs from "permissionTable" in messages/*/developers.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    legend: "권한",
    data: "데이터",
    read: "읽기",
    write: "쓰기",
    readLabel: ({ resource }: { resource: string | number }) => `${resource} 읽기`,
    writeLabel: ({ resource }: { resource: string | number }) => `${resource} 쓰기`,
    noWrite: "쓰기 권한 없음",
  },
  en: {
    legend: "Permissions",
    data: "Data",
    read: "Read",
    write: "Write",
    readLabel: ({ resource }: { resource: string | number }) => `Read ${resource}`,
    writeLabel: ({ resource }: { resource: string | number }) => `Write ${resource}`,
    noWrite: "No write permission",
  },
  ja: {
    legend: "権限",
    data: "データ",
    read: "読取",
    write: "書込",
    readLabel: ({ resource }: { resource: string | number }) => `${resource}の読み取り`,
    writeLabel: ({ resource }: { resource: string | number }) => `${resource}の書き込み`,
    noWrite: "書き込み権限なし",
  },
});
