// Written by scripts/build-messages.mjs from "homeRecruitmentSection" in messages/*/home.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    recruitment: "학생 모집",
    failed: "일정을 불러오지 못했어요",
    viewerFailed: "관심 학생과 모집 기록을 불러오지 못했어요",
    none: "모집 중인 학생이 없어요",
    next: ({ date }: { date: string | number }) => `다음 모집 · ${date} 시작`,
  },
  en: {
    recruitment: "Student Recruitment",
    failed: "Couldn't load the schedule",
    viewerFailed: "Couldn't load your favorite students and recruitment records",
    none: "No students are being recruited right now",
    next: ({ date }: { date: string | number }) => `Next recruitment · Starts ${date}`,
  },
});
