import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";

const expiryMessages = defineMessages({
  ko: {
    expired: "만료됨",
    underHour: "1시간 미만 남음",
    hours: (hours: number) => `${hours}시간 남음`,
    days: (days: number) => `${days}일 남음`,
  },
  en: {
    expired: "Expired",
    underHour: "Less than 1 hour left",
    hours: (hours: number) => `${hours} ${hours === 1 ? "hour" : "hours"} left`,
    days: (days: number) => `${days} ${days === 1 ? "day" : "days"} left`,
  },
});

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function formatKeyExpiryRemaining(expiresAt: string, now: number, language: SiteLanguage = "ko"): string {
  const t = expiryMessages[language];
  const remainingMs = new Date(expiresAt).getTime() - now;
  if (remainingMs <= 0) return t.expired;
  if (remainingMs < HOUR_MS) return t.underHour;
  if (remainingMs <= DAY_MS) return t.hours(Math.ceil(remainingMs / HOUR_MS));
  return t.days(Math.ceil(remainingMs / DAY_MS));
}
