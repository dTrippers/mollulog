import { formatInstant, parseUtcTimestamp, type TimeZoneId } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import type { SyncDraftStatus, SyncDraftType } from "~/models/sync-draft";

const messages = defineMessages({
  ko: {
    type: {
      student_state: "학생 현재 상태, 육성 목표",
      student_tier: "학생 보유 등급",
      item_inventory: "아이템 보유 수량",
    },
    itemCount: (count: number) => `아이템 ${count.toLocaleString(NUMBER_LOCALES.ko)}개`,
    studentCount: (count: number) => `학생 ${count.toLocaleString(NUMBER_LOCALES.ko)}명`,
    status: { applied: "반영됨", discarded: "삭제됨", expired: "만료됨", pending: "대기 중" },
  },
  en: {
    type: {
      student_state: "Student Current State and Growth Goals",
      student_tier: "Student Star Levels",
      item_inventory: "Item Quantities",
    },
    itemCount: (count: number) => `${count.toLocaleString(NUMBER_LOCALES.en)} ${count === 1 ? "item" : "items"}`,
    studentCount: (count: number) =>
      `${count.toLocaleString(NUMBER_LOCALES.en)} ${count === 1 ? "student" : "students"}`,
    status: { applied: "Applied", discarded: "Discarded", expired: "Expired", pending: "Pending" },
  },
});

// The names a draft is saved with, which stay as stored. The screens that make drafts write these.
const ENGLISH_TOOL_NAMES: Readonly<Record<string, string>> = {
  "SchaleDB 데이터 가져오기": "SchaleDB Import",
  "Justin163 데이터 가져오기": "Justin163 Import",
  "학생 성장도 영상 인식": "Student Growth Video Scan",
  "학생 성장도 이미지 인식": "Student Growth Image Scan",
  "화면 공유로 아이템 인식": "Item Scan by Screen Sharing",
  "아이템 스크린샷 인식": "Item Screenshot Scan",
};

/** The saved name of the tool that made a draft, in the language of the page when it is one of the site's own. */
export function syncDraftToolName(toolName: string, language: SiteLanguage = "ko"): string {
  return language === "ko" ? toolName : (ENGLISH_TOOL_NAMES[toolName] ?? toolName);
}

/** What a draft of this type contains, as the review list and the review header name it. */
export function syncDraftTypeLabel(type: SyncDraftType, language: SiteLanguage = "ko"): string {
  return messages[language].type[type];
}

export function syncDraftCountLabel(type: SyncDraftType, count: number, language: SiteLanguage = "ko"): string {
  const text = messages[language];
  return type === "item_inventory" ? text.itemCount(count) : text.studentCount(count);
}

export function draftStatusLabel(status: SyncDraftStatus, language: SiteLanguage = "ko"): string {
  return messages[language].status[status];
}

/** "2026/11/09 14:20", in Korean standard time unless the page shows times in the viewer's time zone. */
export function formatDraftTimestamp(value: string, timeZone: TimeZoneId = "Asia/Seoul"): string {
  const at = parseUtcTimestamp(value);
  return at.isValid() ? formatInstant(value, { timeZone, format: "YYYY/MM/DD HH:mm" }) : "";
}

/** The entry's recognition confidence from its meta JSON, or null when it has none. */
export function parseConfidence(meta: string | null): number | null {
  if (!meta) return null;
  try {
    const parsed = JSON.parse(meta) as { confidence?: unknown };
    return typeof parsed.confidence === "number" ? parsed.confidence : null;
  } catch {
    return null;
  }
}
