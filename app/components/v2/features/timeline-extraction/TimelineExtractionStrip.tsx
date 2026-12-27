import type { KeyboardEvent, MouseEvent } from "react";
import {
  nearestCastIndex,
  type TimelineExtractionCast,
  type TimelineExtractionParty,
} from "~/domain/timeline-extraction";
import { cn } from "~/lib/utils";

const percent = (part: number, whole: number) => `${Math.min(100, Math.max(0, (part / whole) * 100))}%`;

// The whole video as one bar with a tick for every cast: what has been scanned while the casts are looked for, and each
// party's stretch once the parties are known. With `onSelect` it is one control that picks the nearest cast, by
// pressing a place or with the arrow keys; Enter plays the picked one.
export function TimelineExtractionStrip({
  durationSec,
  scannedSec,
  casts,
  parties,
  selectedIndex,
  checkIndexes,
  onSelect,
  onPlay,
}: {
  durationSec: number;
  scannedSec: number | null;
  casts: readonly TimelineExtractionCast[];
  parties: readonly TimelineExtractionParty[];
  selectedIndex: number | null;
  // Casts whose target needs a look.
  checkIndexes: ReadonlySet<number>;
  onSelect?: (index: number) => void;
  onPlay?: (index: number) => void;
}) {
  const scanning = parties.length === 0 && scannedSec !== null;
  const pick = (event: MouseEvent<HTMLButtonElement>) => {
    // A key press on the button has no place on the bar.
    if (event.detail === 0) {
      onPlay?.(selectedIndex ?? 0);
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    const index = nearestCastIndex(casts, ((event.clientX - box.left) / box.width) * durationSec);
    if (index >= 0) onSelect?.(index);
  };
  const step = (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = {
      ArrowLeft: (selectedIndex ?? 1) - 1,
      ArrowRight: (selectedIndex ?? -1) + 1,
      Home: 0,
      End: casts.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onSelect?.(Math.min(casts.length - 1, Math.max(0, next)));
  };
  return (
    <div className="relative h-8 shrink-0 overflow-hidden rounded-md bg-v2-inset">
      {scanning ? (
        <span
          aria-hidden="true"
          className="v2-scan-fill absolute inset-0 motion-safe:transition-transform duration-v2-slow ease-v2-standard"
          style={{ transform: `scaleX(${Math.min(1, scannedSec / durationSec)})` }}
        />
      ) : null}
      {parties.map((party, index) => {
        const end = party.endSec ?? parties[index + 1]?.startSec ?? durationSec;
        return (
          <span
            key={party.startSec}
            aria-hidden="true"
            className="absolute inset-y-0 bg-v2-hover"
            style={{ left: percent(party.startSec, durationSec), width: percent(end - party.startSec, durationSec) }}
          />
        );
      })}
      {casts.map((cast, index) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: casts are an ordered list without their own ids
          key={index}
          aria-hidden="true"
          className={cn(
            "absolute -ml-px w-[3px] rounded-full",
            selectedIndex === index
              ? "inset-y-0.5 bg-v2-fg"
              : cn("inset-y-2", checkIndexes.has(index) ? "bg-v2-warning" : "bg-v2-ai-hue-sky"),
          )}
          style={{ left: percent(cast.videoSec, durationSec) }}
        />
      ))}
      {scanning ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 w-0.5 bg-v2-fg"
          style={{ left: percent(scannedSec, durationSec) }}
        />
      ) : null}
      {onSelect && casts.length > 0 ? (
        <button
          type="button"
          onClick={pick}
          onKeyDown={step}
          aria-label="영상 시점 고르기"
          className="absolute inset-0 z-10 cursor-pointer rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-v2-focus"
        />
      ) : null}
    </div>
  );
}
