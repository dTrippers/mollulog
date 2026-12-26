// Written by scripts/build-messages.mjs from "studentDetailErrorBoundary" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    list: "학생 목록",
    heading: "학생부",
    notFound: "해당하는 학생 정보가 없어요",
    failed: "학생 정보를 불러오지 못했어요",
  },
  en: {
    list: "Students",
    heading: "Student",
    notFound: "This student doesn't exist.",
    failed: "Couldn't load the student info.",
  },
});
