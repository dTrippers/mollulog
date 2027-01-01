import type { UtcIsoString } from "~/lib/date-time";

/** One reviewed student summary: written with the `student-summaries` skill, or edited in Yuuka. */
export type StudentSummary = {
  summary: string;
  publishedAt: UtcIsoString;
};
