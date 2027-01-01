import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import type { UtcIsoString } from "~/lib/date-time";

dayjs.extend(utc);
dayjs.extend(timezone);

/** Questions one account can get answered in a week. */
export const CHAT_WEEKLY_QUESTION_LIMIT = 30;

/** An account's questions of the current week. A null limit means no weekly limit. */
export type ChatQuota = { limit: number | null; used: number; resetsAt: UtcIsoString };

const KST = "Asia/Seoul";
const GAME_RESET_HOUR = 4;

/** The quota week an instant falls in: from Monday 04:00 KST, when the game day starts, to the next one. */
export function getChatQuotaWeek(now: Date): { startsAt: UtcIsoString; resetsAt: UtcIsoString } {
  const gameDay = dayjs(now).tz(KST).subtract(GAME_RESET_HOUR, "hour").startOf("day");
  const monday = gameDay.subtract((gameDay.day() + 6) % 7, "day");
  const startsAt = monday.add(GAME_RESET_HOUR, "hour");
  return { startsAt: startsAt.toISOString(), resetsAt: startsAt.add(7, "day").toISOString() };
}

/** What is left of a weekly limit. Low is at most a sixth of the limit, as for the scanner's quotas. */
export function chatQuotaState(
  limit: number,
  used: number,
): { kind: "normal" | "low" | "exhausted"; remaining: number } {
  const remaining = Math.max(0, limit - used);
  if (remaining === 0) return { kind: "exhausted", remaining };
  return { kind: remaining <= Math.max(1, Math.floor(limit / 6)) ? "low" : "normal", remaining };
}
