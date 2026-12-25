// Written by scripts/build-messages.mjs from "raidRankStudentPicker" in messages/*/raid-season.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    placeholder: "학생 이름",
    add: ({ name }: { name: string | number }) => `${name} 추가`,
    remove: ({ name }: { name: string | number }) => `${name} 제거`,
    unknownStudent: "알 수 없는 학생",
    all: "전체",
  },
  en: {
    placeholder: "Student name",
    add: ({ name }: { name: string | number }) => `Add ${name}`,
    remove: ({ name }: { name: string | number }) => `Remove ${name}`,
    unknownStudent: "Unknown student",
    all: "All",
  },
});
