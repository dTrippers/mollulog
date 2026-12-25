import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";

// The six validation messages of the record editor. The Korean ones are the product's existing copy, so keep the wording.
const messages = defineMessages({
  ko: {
    event: "모집 이벤트를 선택해주세요.",
    totalCount: "총 모집 횟수를 입력해주세요.",
    tier3Count: "모집한 ★3 횟수를 입력해주세요.",
    tier3OverTotal: "모집한 ★3 횟수는 총 모집 횟수보다 클 수 없어요.",
    tier3Students: (needed: number, selected: number) =>
      `모집한 ★3 학생을 ${needed}명 선택해주세요. 현재 ${selected}명이 선택됐어요.`,
    exchangedStudents: (limit: number) => `모집 포인트 교환 학생은 최대 ${limit}명까지 선택할 수 있어요.`,
  },
  en: {
    event: "Choose a recruitment event.",
    totalCount: "Enter the total number of pulls.",
    tier3Count: "Enter the number of ★3 pulls.",
    tier3OverTotal: "★3 pulls can't be more than the total pulls.",
    tier3Students: (needed: number, selected: number) =>
      `Choose ${needed} ★3 ${needed === 1 ? "student" : "students"} (${selected} selected).`,
    exchangedStudents: (limit: number) =>
      `You can choose up to ${limit} ${limit === 1 ? "student" : "students"} for the Recruitment Point exchange.`,
  },
});
export type PickupRecordField = "event" | "totalCount" | "tier3Count" | "tier3Students" | "exchangedStudents";

export type PickupRecordIssue = { field: PickupRecordField; message: string };

export function getPickupRecordIssues({
  eventUid,
  totalCount,
  tier3Count,
  tier3StudentCount,
  skipTier3StudentList,
  exchangedStudentCount,
  language = "ko",
}: {
  eventUid: string | null;
  totalCount?: number;
  tier3Count?: number;
  tier3StudentCount: number;
  skipTier3StudentList: boolean;
  exchangedStudentCount: number;
  language?: SiteLanguage;
}): PickupRecordIssue[] {
  const text = messages[language];
  const issues: PickupRecordIssue[] = [];
  if (!eventUid) {
    issues.push({ field: "event", message: text.event });
  }
  if (totalCount === undefined || totalCount <= 0) {
    issues.push({ field: "totalCount", message: text.totalCount });
  }
  if (tier3Count === undefined || tier3Count < 0) {
    issues.push({ field: "tier3Count", message: text.tier3Count });
  }
  if (totalCount !== undefined && totalCount > 0 && tier3Count !== undefined && tier3Count > totalCount) {
    issues.push({ field: "tier3Count", message: text.tier3OverTotal });
  }
  if (
    tier3Count !== undefined &&
    tier3Count >= 0 &&
    !skipTier3StudentList &&
    tier3StudentCount !== tier3Count &&
    !(totalCount !== undefined && totalCount > 0 && tier3Count > totalCount)
  ) {
    issues.push({
      field: "tier3Students",
      message: text.tier3Students(tier3Count, tier3StudentCount),
    });
  }
  if (totalCount !== undefined && totalCount > 0) {
    const maxExchangedStudentCount = Math.floor(totalCount / 200);
    if (exchangedStudentCount > maxExchangedStudentCount) {
      issues.push({
        field: "exchangedStudents",
        message: text.exchangedStudents(maxExchangedStudentCount),
      });
    }
  }
  return issues;
}
