import { useId } from "react";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { type CardGameFloor, cardGameTotalProgress } from "~/domain/event-shop/card-game";
import { cn } from "~/lib/utils";
import { cardGameMessages } from "~/locales/event-shop-messages";

export type CardGameProgressBarProps = {
  floors: readonly CardGameFloor[];
  progress: number;
  // Names the bar: "게임 1 진행도". The readable progress follows as the value text.
  label: string;
  valueText: string;
  // "done" greys the fill of a settled game; "after" dims it for a game settled after the first full clear.
  tone?: "default" | "done" | "after";
  // Present for the editable bar: a slider that arrows, Page keys, Home and End move, and whose cells can be pressed.
  onProgressChange?: (progress: number) => void;
  onCellPress?: (cell: number) => void;
};

const fillClassName = {
  default: "bg-v2-accent",
  done: "bg-v2-fg-disabled",
  after: "bg-v2-accent/40",
} as const;

// One cell per stage, split into one group per floor. The read-only bar is an image with the progress text; the
// editable one is a slider, so the keyboard reaches every progress without the pointer.
export function CardGameProgressBar({
  floors,
  progress,
  label,
  valueText,
  tone = "default",
  onProgressChange,
  onCellPress,
}: CardGameProgressBarProps) {
  const t = cardGameMessages[useSiteLanguage()].plan.progress;
  const total = cardGameTotalProgress(floors);
  const editable = onProgressChange != null;
  const labelId = useId();
  let before = 0;
  const groups = floors.map(({ floor, nodesPerPath }) => {
    const start = before;
    before += nodesPerPath;
    return (
      <div key={floor} className="flex min-w-0 flex-1 gap-0.5">
        {Array.from({ length: nodesPerPath }, (_, index) => {
          const n = start + index + 1;
          const filled = n <= progress;
          return (
            <span
              key={n}
              aria-hidden="true"
              title={editable ? t.stage(floor, index + 1) : undefined}
              onClick={onCellPress ? () => onCellPress(n) : undefined}
              className={cn(
                "min-w-0 flex-1 rounded-[2px]",
                editable ? "h-[18px] cursor-pointer" : "h-2.5",
                filled ? fillClassName[tone] : editable ? "bg-v2-surface" : "bg-v2-inset",
                editable &&
                  "hover:outline hover:outline-1 hover:-outline-offset-1 hover:outline-v2-control-border-strong",
              )}
            />
          );
        })}
      </div>
    );
  });

  if (!editable) {
    return (
      <div role="img" aria-label={`${label} ${valueText}`} className="flex min-w-0 gap-[5px]">
        {groups}
      </div>
    );
  }

  const perFloor = floors[0]?.nodesPerPath ?? 1;
  const move = (next: number) => onProgressChange(Math.max(0, Math.min(total, next)));
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-labelledby={labelId}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={progress}
      aria-valuetext={valueText}
      onKeyDown={(event) => {
        const next = {
          ArrowRight: progress + 1,
          ArrowUp: progress + 1,
          ArrowLeft: progress - 1,
          ArrowDown: progress - 1,
          PageUp: progress + perFloor,
          PageDown: progress - perFloor,
          Home: 0,
          End: total,
        }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        move(next);
      }}
      className={cn("flex min-w-0 gap-[5px] rounded-[3px]", v2FocusRing)}
    >
      <span id={labelId} className="sr-only">
        {label}
      </span>
      {groups}
    </div>
  );
}
