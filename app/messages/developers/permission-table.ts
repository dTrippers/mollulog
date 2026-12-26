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
});
