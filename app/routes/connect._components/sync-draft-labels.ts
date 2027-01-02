import { formatInstant, parseUtcTimestamp, type TimeZoneId } from "~/lib/date-time";
import { isTranslatedLanguage, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";
import { messages } from "~/messages/data-connection/sync-draft-labels";
import type { SyncDraftStatus, SyncDraftType } from "~/models/sync-draft";

// The names a draft is saved with, which stay as stored. The screens that make drafts write these.
const TRANSLATED_TOOL_NAMES: Record<TranslatedLanguage, Readonly<Record<string, string>>> = {
  en: {
    "SchaleDB 데이터 가져오기": "SchaleDB Import",
    "Justin163 데이터 가져오기": "Justin163 Import",
    "학생 성장도 영상 인식": "Student Growth Video Scan",
    "학생 성장도 이미지 인식": "Student Growth Image Scan",
    "화면 공유로 아이템 인식": "Item Scan by Screen Sharing",
    "아이템 스크린샷 인식": "Item Screenshot Scan",
  },
  ja: {
    "SchaleDB 데이터 가져오기": "SchaleDBデータのインポート",
    "Justin163 데이터 가져오기": "Justin163データのインポート",
    "학생 성장도 영상 인식": "生徒の育成状況を動画で認識",
    "학생 성장도 이미지 인식": "生徒の育成状況を画像で認識",
    "화면 공유로 아이템 인식": "画面共有でアイテムを認識",
    "아이템 스크린샷 인식": "アイテムのスクリーンショットを認識",
  },
};

/** The saved name of the tool that made a draft, in the language of the page when it is one of the site's own. */
export function syncDraftToolName(toolName: string, language: SiteLanguage = "ko"): string {
  return isTranslatedLanguage(language) ? (TRANSLATED_TOOL_NAMES[language][toolName] ?? toolName) : toolName;
}

/** What a draft of this type contains, as the review list and the review header name it. */
export function syncDraftTypeLabel(type: SyncDraftType, language: SiteLanguage = "ko"): string {
  return messages[language].type[type];
}

export function syncDraftCountLabel(type: SyncDraftType, count: number, language: SiteLanguage = "ko"): string {
  const text = messages[language];
  return type === "item_inventory" ? text.itemCount({ count }) : text.studentCount({ count });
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
