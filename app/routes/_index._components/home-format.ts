import type { HomeTimeChip } from "~/domain/home-portal";

// The text and screen-reader prefix of a time chip. A running item reads "진행 중, N일 남음" to screen readers, so the state
// is never carried by the red dot alone.
export function formatHomeTimeChip(chip: HomeTimeChip): {
  text: string;
  srPrefix: string | null;
  live: boolean;
  // Less than a day left. The chip then shows a clock in the warning color instead of the live dot.
  urgent: boolean;
} {
  switch (chip.kind) {
    case "ongoing-days":
      return { text: `${chip.days}일 남음`, srPrefix: "진행 중, ", live: true, urgent: false };
    case "ongoing-hours":
      return { text: `${chip.hours}시간 남음`, srPrefix: "진행 중, ", live: true, urgent: true };
    case "upcoming-days":
      return { text: `${chip.days}일 후 시작`, srPrefix: "예정, ", live: false, urgent: false };
    case "upcoming-today":
      return { text: "오늘 시작", srPrefix: "예정, ", live: false, urgent: false };
    case "publish":
      return { text: `${chip.monthDay} 공개`, srPrefix: null, live: false, urgent: false };
  }
}

const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"] as const;

// The header's reference date, such as "10/16 (금)", for a day key in the display timezone.
export function formatHomeReferenceDate(dateKey: string): string {
  const weekday = WEEKDAY_LABELS[new Date(`${dateKey}T00:00:00Z`).getUTCDay()];
  return `${dateKey.slice(5).replace("-", "/")} (${weekday})`;
}
