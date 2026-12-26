// Written by scripts/build-messages.mjs from "page" in messages/*/students.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "학생부",
    documentTitle: "학생부 | 몰루로그",
    description: "블루 아카이브 학생들의 프로필, 스킬, 스탯, 성장도별 능력치와 총력전·대결전 통계를 확인해보세요.",
    recruitedStudents: "모집한 학생",
    filter: "필터",
    resultCount: ({ count }: { count: number }) => `${count}명`,
    display: "표시 설정",
    displayShort: "표시",
    displayField: "표시할 정보",
    displayFieldLabel: "학생 카드에 표시할 정보",
    group: "묶어보기",
    groupLabel: "학생 묶어보기",
    reviews: "학생 평가 목록",
    reviewsShort: "평가",
  },
  en: {
    title: "Students",
    documentTitle: "Students | MolluLog",
    description: "Browse Blue Archive students: profiles, skills, stats at every growth stage, and Total Assault and Grand Assault statistics.",
    recruitedStudents: "Recruited Students",
    filter: "Filter",
    resultCount: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? `1 student` : `${count} students`}`,
    display: "Display Settings",
    displayShort: "Display",
    displayField: "Show on Cards",
    displayFieldLabel: "What to show on student cards",
    group: "Group By",
    groupLabel: "Group students by",
    reviews: "Student Reviews",
    reviewsShort: "Reviews",
  },
});
