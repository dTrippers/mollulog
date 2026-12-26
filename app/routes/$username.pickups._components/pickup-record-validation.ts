import type { SiteLanguage } from "~/lib/site-language";
import { messages } from "~/messages/pickup-records/pickup-record-validation";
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
      message: text.tier3Students({ needed: tier3Count, selected: tier3StudentCount }),
    });
  }
  if (totalCount !== undefined && totalCount > 0) {
    const maxExchangedStudentCount = Math.floor(totalCount / 200);
    if (exchangedStudentCount > maxExchangedStudentCount) {
      issues.push({
        field: "exchangedStudents",
        message: text.exchangedStudents({ limit: maxExchangedStudentCount }),
      });
    }
  }
  return issues;
}
