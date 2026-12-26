// Written by scripts/build-messages.mjs from "page" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    list: "학생 목록",
    scanner: "영상 인식기",
    scannerShort: "인식기",
    info: "학생 정보",
    statistics: "편성/통계",
    gradings: "평가",
    fallbackTitle: "학생 정보",
    title: ({ fullName }: { fullName: string | number }) => `${fullName} - 블루 아카이브 학생 스킬·평가·통계`,
    description: ({ name }: { name: string | number }) => `블루 아카이브 ${name}의 프로필, 스킬, 성장도별 능력치와 총력전·대결전 통계 및 평가를 확인해보세요.`,
  },
  en: {
    list: "Students",
    scanner: "Game Screen Scanner",
    scannerShort: "Scanner",
    info: "Info",
    statistics: "Usage Stats",
    gradings: "Reviews",
    fallbackTitle: "Student Info",
    title: ({ fullName }: { fullName: string | number }) => `${fullName} - Blue Archive Student Skills, Reviews & Stats`,
    description: ({ name }: { name: string | number }) => `Check ${name}'s Blue Archive profile, skills, stats by growth level, reviews, and Total Assault and Grand Assault usage on the Japanese server.`,
  },
});
