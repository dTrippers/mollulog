import { formatRaidClearTime, type RaidRecordRaidType, type RaidRecordServer } from "~/domain/raid-record";
import { formatInstant, formatInstantPeriod } from "~/lib/date-time";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";

export const RAID_RECORD_SERVER_LABEL: Record<RaidRecordServer, string> = { kr: "한국 서버", jp: "일본 서버" };
export const RAID_RECORD_SERVER_SHORT_LABEL: Record<RaidRecordServer, string> = { kr: "한국", jp: "일본" };
export const RAID_RECORD_RAID_TYPE_LABEL: Record<RaidRecordRaidType, string> = {
  total_assault: "총력전",
  elimination: "대결전",
};

const RAID_RECORD_SERVER_LABELS: Record<SiteLanguage, Record<RaidRecordServer, string>> = {
  ko: RAID_RECORD_SERVER_LABEL,
  en: { kr: "Global server", jp: "Japanese server" },
  ja: { kr: "グローバル版", jp: "日本版" },
};
const RAID_RECORD_SERVER_SHORT_LABELS: Record<SiteLanguage, Record<RaidRecordServer, string>> = {
  ko: RAID_RECORD_SERVER_SHORT_LABEL,
  en: { kr: "Global", jp: "Japan" },
  ja: { kr: "グローバル", jp: "日本" },
};

export function raidRecordServerLabel(server: RaidRecordServer, language: SiteLanguage): string {
  return RAID_RECORD_SERVER_LABELS[language][server];
}

export function raidRecordServerShortLabel(server: RaidRecordServer, language: SiteLanguage): string {
  return RAID_RECORD_SERVER_SHORT_LABELS[language][server];
}

export function raidRecordTypeLabel(raidType: RaidRecordRaidType, language: SiteLanguage): string {
  return language === "ko" ? RAID_RECORD_RAID_TYPE_LABEL[raidType] : gameTerms[language].raidType[raidType];
}

export function formatRaidScore(score: number, language: SiteLanguage = "ko"): string {
  return score.toLocaleString(NUMBER_LOCALES[language]);
}

export function formatRaidRank(rank: number, language: SiteLanguage = "ko"): string {
  const number = rank.toLocaleString(NUMBER_LOCALES[language]);
  return { ko: `${number}위`, en: `#${number}`, ja: `${number}位` }[language];
}

export function formatRaidDifficulty(difficulty: string, language: SiteLanguage = "ko"): string {
  return gameTerms[language].difficulty[difficulty] ?? difficulty;
}

// "루나틱 · 5:50.125", the difficulty alone when the score does not tell the clear time, or null when the score has no
// computed result.
export function formatRaidClearResult(
  difficulty: string | null,
  clearTimeMs: number | null,
  language: SiteLanguage = "ko",
): string | null {
  if (difficulty === null) return null;
  const label = formatRaidDifficulty(difficulty, language);
  return clearTimeMs === null ? label : `${label} · ${formatRaidClearTime(clearTimeMs)}`;
}

// "2023/08/29 ~ 09/05": the end carries its year only when it differs, as in "2023/12/26 ~ 2024/01/02".
export function formatRaidSeasonPeriod(startAt: string, endAt: string | null, timeZone: string): string {
  return formatInstantPeriod(startAt, endAt, timeZone);
}

// "11/25 0시", or "11/25 00:00" in English.
export function formatRankConfirmAt(confirmAt: string, timeZone: string, language: SiteLanguage = "ko"): string {
  return formatInstant(confirmAt, { timeZone, format: language === "ko" ? "MM/DD H시" : "MM/DD HH:mm" });
}

const WEEKDAYS: Record<SiteLanguage, readonly string[]> = {
  ko: ["일", "월", "화", "수", "목", "금", "토"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  ja: ["日", "月", "火", "水", "木", "金", "土"],
};

// "11/25(수) 0시", or "11/25 (Wed) 00:00" in English.
export function formatRankConfirmAtWithWeekday(
  confirmAt: string,
  timeZone: string,
  language: SiteLanguage = "ko",
): string {
  const weekday = WEEKDAYS[language][Number(formatInstant(confirmAt, { timeZone, format: "d" }))];
  const date = formatInstant(confirmAt, { timeZone, format: "MM/DD" });
  if (language === "en") return `${date} (${weekday}) ${formatInstant(confirmAt, { timeZone, format: "HH:mm" })}`;
  if (language === "ja") return `${date}（${weekday}） ${formatInstant(confirmAt, { timeZone, format: "HH:mm" })}`;
  return `${date}(${weekday}) ${formatInstant(confirmAt, { timeZone, format: "H시" })}`;
}

// Digits only, for score and rank inputs that show thousands separators while typing.
export function parseDigits(value: string): number | null {
  const digits = value.replace(/\D/g, "");
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function formatDigits(value: number | null): string {
  return value === null ? "" : value.toLocaleString("ko-KR");
}
