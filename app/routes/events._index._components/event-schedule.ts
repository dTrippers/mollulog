import { formatInstant } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import type { RunType } from "~/models/timeline-content";
import type { EventListSchedule } from "~/views/events";

const GL_TIME_ZONE = "Asia/Seoul";

export const runTypeLabels = defineMessages({
  ko: { first: "개최", rerun: "복각", permanent: "상설" },
  en: { first: "First", rerun: "Rerun", permanent: "Recap" },
}) satisfies Record<string, Record<RunType, string>>;

// The rows of a card always follow this order, so the same run lines up across cards.
export const scheduleOrder: RunType[] = ["first", "rerun", "permanent"];

function formatDate(value: string, format: string): string {
  return formatInstant(value, { timeZone: GL_TIME_ZONE, format });
}

// A schedule row shows a past record: `YYYY/MM/DD ~ MM/DD`, with the end year only when it differs. A permanent run, and a
// run with no end, show the start date alone.
export function formatSchedulePeriod(schedule: Pick<EventListSchedule, "runType" | "since" | "until">): string {
  const start = formatDate(schedule.since, "YYYY/MM/DD");
  if (schedule.runType === "permanent" || schedule.until === null) {
    return start;
  }

  const sameYear = formatDate(schedule.since, "YYYY") === formatDate(schedule.until, "YYYY");
  return `${start} ~ ${formatDate(schedule.until, sameYear ? "MM/DD" : "YYYY/MM/DD")}`;
}

// 진행 중 and 예정 mark a run that is not over. A past run, and a permanent run that is already open, carry no mark.
export function getScheduleBadge(schedule: EventListSchedule): "current" | "upcoming" | null {
  if (schedule.status === "past") {
    return null;
  }
  if (schedule.status === "current" && (schedule.runType === "permanent" || schedule.until === null)) {
    return null;
  }
  return schedule.status;
}
