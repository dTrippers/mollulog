import { ExclamationTriangleIcon } from "@heroicons/react/16/solid";
import type { ReactNode } from "react";
import {
  extractionStageRatios,
  extractionStatusHeading,
  formatVideoTime,
  isFetchingVideo,
  TIMELINE_EXTRACTION_READ_STAGES,
  type TimelineExtraction,
  type TimelineExtractionWarnings,
} from "~/domain/timeline-extraction";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../../layout/styles";

function Bar({ ratio }: { ratio: number }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-v2-inset">
      <span
        className="block size-full origin-left bg-v2-ai-bar motion-safe:transition-transform duration-v2-slow ease-v2-standard"
        style={{ transform: `scaleX(${ratio})` }}
      />
    </span>
  );
}

// Where the extraction stands: what is being done, how many casts have been found, and how far each reading stage is.
// `children` follows, for what the screen offers once the video is read.
export function TimelineExtractionStatus({
  extraction,
  castCount,
  partyCount,
  children,
}: {
  extraction: TimelineExtraction;
  castCount: number;
  partyCount: number;
  children?: ReactNode;
}) {
  const { status, progress, aheadCount } = extraction;
  const fetching = isFetchingVideo(extraction);
  const reading = status === "running" && !fetching;
  const ratios = extractionStageRatios(progress);
  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2
          role="status"
          className={cn(
            "text-xl font-bold tracking-[-0.02em] break-keep",
            status === "done" ? "text-v2-fg" : "bg-v2-ai-text bg-clip-text text-transparent",
          )}
        >
          {extractionStatusHeading(extraction)}
        </h2>
        {reading || status === "done" ? (
          <span className="shrink-0 text-sm text-v2-fg-secondary tabular-nums">
            EX <span className="font-semibold text-v2-fg">{castCount.toLocaleString("ko-KR")}</span>회
            {partyCount > 0
              ? ` · ${partyCount}파티`
              : progress?.scannedSec != null && progress.durationSec != null
                ? ` · ${formatVideoTime(progress.scannedSec)} / ${formatVideoTime(progress.durationSec)}`
                : null}
          </span>
        ) : null}
      </div>
      {status === "queued" && aheadCount > 0 ? (
        <p className="mt-1 text-sm text-v2-fg-secondary">
          앞에 영상 <span className="font-semibold text-v2-fg tabular-nums">{aheadCount}</span>개가 있어요
        </p>
      ) : null}
      {fetching ? (
        <div className="mt-3">
          <Bar ratio={progress?.ratio ?? 0} />
        </div>
      ) : null}
      {reading ? (
        <ul className="mt-3 grid grid-cols-[4fr_4fr_1.6fr_2fr] gap-1.5">
          {TIMELINE_EXTRACTION_READ_STAGES.map(({ stage, label }, index) => (
            <li key={stage} className="min-w-0">
              <Bar ratio={ratios[index] ?? 0} />
              <span
                className={cn(
                  "mt-1 block text-xs whitespace-nowrap",
                  (ratios[index] ?? 0) > 0 ? "text-v2-fg-secondary" : "text-v2-fg-tertiary",
                )}
              >
                {label}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {children}
    </div>
  );
}

const warningClassName = "inline-flex items-center gap-1 text-sm font-medium text-v2-warning";

function WarningIcon() {
  return <ExclamationTriangleIcon className="size-4 shrink-0" aria-hidden="true" />;
}

// What could not be read. The targets to check are a button that goes to the first of them.
export function TimelineExtractionWarningList({
  warnings,
  onCheckTarget,
}: {
  warnings: TimelineExtractionWarnings;
  onCheckTarget: (index: number) => void;
}) {
  const [firstTarget] = warnings.targetCheckCastIndexes;
  return (
    <>
      {firstTarget !== undefined ? (
        <button
          type="button"
          onClick={() => onCheckTarget(firstTarget)}
          className={cn(warningClassName, "cursor-pointer rounded-md", v2FocusRing)}
        >
          <WarningIcon />
          대상 확인 필요 {warnings.targetCheckCastIndexes.length}곳
        </button>
      ) : null}
      {warnings.tierUnread ? (
        <span className={warningClassName}>
          <WarningIcon />
          성급을 읽지 못했어요
        </span>
      ) : null}
      {warnings.partiesWithoutCast.map((party) => (
        <span key={party} className={warningClassName}>
          <WarningIcon />
          파티 {party}에서 EX 사용을 찾지 못했어요
        </span>
      ))}
    </>
  );
}
