import { ArrowRightIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import type { MouseEvent } from "react";
import { Fragment } from "react";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { cn } from "~/lib/utils";
import { type GuideStage, type GuideStageId, guideStageAnchorId } from "./guide-content";

// Moves to a stage with a smooth scroll (an instant jump under reduced motion), keeps the hash in the address, and
// moves focus to the stage heading so keyboard and screen reader users continue from there.
export function jumpToGuideStage(event: MouseEvent<HTMLAnchorElement>, stageId: GuideStageId) {
  const anchorId = guideStageAnchorId(stageId);
  const target = document.getElementById(anchorId);
  if (!target) return;
  event.preventDefault();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  window.history.replaceState(window.history.state, "", `#${anchorId}`);
  target.querySelector<HTMLElement>("[data-guide-stage-heading]")?.focus({ preventScroll: true });
}

// Below 40rem a compact chip with the number and the name; from 40rem a card with the number on top and the summary
// under the name.
function FlowNode({ stage }: { stage: GuideStage }) {
  return (
    <a
      href={`#${guideStageAnchorId(stage.id)}`}
      onClick={(event) => jumpToGuideStage(event, stage.id)}
      className={cn(
        "flex min-w-0 items-baseline gap-2 rounded-lg bg-v2-surface px-3 py-2.5 hover:bg-v2-filled-hover v2-interaction-transition @min-[40rem]/page-available:flex-1 @min-[40rem]/page-available:flex-col @min-[40rem]/page-available:items-stretch @min-[40rem]/page-available:gap-1 @min-[40rem]/page-available:p-4",
        v2FocusRing,
      )}
    >
      <span className="flex items-center justify-between text-[0.8125rem] font-semibold text-v2-accent tabular-nums @min-[40rem]/page-available:mb-2 @min-[40rem]/page-available:text-lg @min-[40rem]/page-available:leading-6">
        {stage.number}
        <ChevronRightIcon
          aria-hidden="true"
          className="hidden size-4 shrink-0 text-v2-fg-tertiary @min-[40rem]/page-available:block"
        />
      </span>
      <span className="min-w-0 text-sm font-semibold whitespace-nowrap text-v2-fg @min-[40rem]/page-available:text-[0.9375rem]">
        {stage.name}
      </span>
      <span className="hidden text-[0.8125rem] leading-normal break-keep text-v2-fg-secondary @min-[40rem]/page-available:block">
        {stage.summary}
      </span>
    </a>
  );
}

// The stages in reading order, joined by arrows. Below 40rem they wrap as compact chips; from 40rem they share one row.
export function GuideFlowMap({ stages }: { stages: GuideStage[] }) {
  return (
    <nav aria-label="블루 아카이브 진행 흐름" className="mt-6">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2 @min-[40rem]/page-available:flex-nowrap @min-[40rem]/page-available:items-stretch @min-[40rem]/page-available:gap-x-2">
        {stages.map((stage, index) => (
          <Fragment key={stage.id}>
            {index > 0 ? (
              <ArrowRightIcon
                aria-hidden="true"
                strokeWidth={1.75}
                className="size-4 shrink-0 self-center text-v2-accent"
              />
            ) : null}
            <FlowNode stage={stage} />
          </Fragment>
        ))}
      </div>
    </nav>
  );
}
