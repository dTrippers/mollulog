import type { SiteLanguage } from "~/lib/site-language";
import { messages as expiryMessages } from "~/messages/developers/expiry";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function formatKeyExpiryRemaining(expiresAt: string, now: number, language: SiteLanguage = "ko"): string {
  const t = expiryMessages[language];
  const remainingMs = new Date(expiresAt).getTime() - now;
  if (remainingMs <= 0) return t.expired;
  if (remainingMs < HOUR_MS) return t.underHour;
  if (remainingMs <= DAY_MS) return t.hours({ hours: Math.ceil(remainingMs / HOUR_MS) });
  return t.days({ days: Math.ceil(remainingMs / DAY_MS) });
}
