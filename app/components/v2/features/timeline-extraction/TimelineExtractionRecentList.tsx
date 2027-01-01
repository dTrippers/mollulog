import { useId } from "react";
import { Link } from "react-router";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import {
  extractionFailureText,
  extractionStatusHeading,
  extractionThumbnailUrl,
  recentRequestLabel,
  type TimelineExtractionBoss,
  type TimelineExtractionSummary,
} from "~/domain/timeline-extraction";
import type { UtcIsoString } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import { getV2LinkTransitionProps } from "../../layout/screen-transition";
import { v2FocusRing } from "../../layout/styles";
import { TimelineRaidFacts } from "./TimelineRaidFacts";

export type TimelineExtractionRecentListProps = {
  recent: readonly TimelineExtractionSummary[];
  bosses: readonly TimelineExtractionBoss[];
  // Where one of the recent extractions opens.
  extractionPath: (uid: string) => string;
  // The time the list was loaded, which "오늘" and "어제" count from.
  now: UtcIsoString;
};

function summaryState(summary: TimelineExtractionSummary): string {
  if (summary.status === "done") {
    const casts = `EX ${summary.castCount.toLocaleString("ko-KR")}회`;
    return summary.partyCount > 0 ? `${summary.partyCount}파티 · ${casts}` : casts;
  }
  if (summary.status === "failed") return extractionFailureText(summary.errorCode ?? "failed").title;
  // The list does not know the stage a running extraction is in.
  if (summary.status === "running") return "추출 중";
  return extractionStatusHeading({ status: summary.status, progress: null });
}

// The videos the account extracted before. Nothing is shown when there are none.
export function TimelineExtractionRecentList({
  recent,
  bosses,
  extractionPath,
  now,
}: TimelineExtractionRecentListProps) {
  const headingId = useId();
  const timeZone = useDisplayTimeZone();
  if (recent.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="mt-12">
      <h2 id={headingId} className="text-base font-semibold text-v2-fg">
        최근에 추출한 영상
      </h2>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3">
        {recent.map((summary) => (
          <li key={summary.uid} className="min-w-0">
            <Link
              to={extractionPath(summary.uid)}
              {...getV2LinkTransitionProps("forward")}
              className={cn(
                "flex h-full min-w-0 flex-col overflow-hidden rounded-lg bg-v2-surface hover:bg-v2-inset v2-interaction-transition",
                v2FocusRing,
              )}
            >
              <span className="relative block aspect-video bg-v2-inset">
                <img
                  src={extractionThumbnailUrl(summary.video.youtubeId)}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 size-full object-cover"
                />
              </span>
              <span className="flex min-w-0 flex-col gap-1 p-3">
                {summary.video.title ? (
                  <span className="line-clamp-1 text-sm font-semibold break-all text-v2-fg">{summary.video.title}</span>
                ) : null}
                <TimelineRaidFacts raid={summary.raid} bosses={bosses} />
                <span className="text-xs text-v2-fg-tertiary tabular-nums">
                  {summaryState(summary)} · {recentRequestLabel(summary.requestedAt, now, timeZone)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
