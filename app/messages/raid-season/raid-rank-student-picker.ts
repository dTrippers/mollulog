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
  ja: {
    placeholder: "生徒名",
    add: ({ name }: { name: string | number }) => `${name}を追加`,
    remove: ({ name }: { name: string | number }) => `${name}を削除`,
    unknownStudent: "不明な生徒",
    all: "すべて",
  },
});
