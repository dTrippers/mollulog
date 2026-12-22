import { InformationCircleIcon } from "@heroicons/react/16/solid";
import { BoltIcon, PhotoIcon } from "@heroicons/react/20/solid";
import type { ReactNode } from "react";
import {
  type EventLocationColumn,
  type EventLocationEvaluation,
  type EventLocationModel,
  type EventLocationResource,
  type EventLocationRewardItem,
  eventLocationLastRankCells,
  eventLocationResourceKey,
} from "~/domain/event-shop/event-location";
import type { EventLocationApState } from "~/lib/event-shop/plan-context";
import { cn } from "~/lib/utils";
import { eventLocationLocale } from "~/locales/ko";
import { eventLocationQuantityLabel } from "./event-location-labels";
import { EventLocationResourceThumb } from "./EventLocationResource";
import { EventLocationSection } from "./EventLocationSection";

const formatCount = (value: number) => value.toLocaleString("ko-KR");

// One labeled line of the result. The label stands at the left when the card is wide enough, and above the value when not.
function ResultRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-2 @[28rem]/result:grid-cols-[4.5rem_minmax(0,1fr)] @[28rem]/result:gap-x-4">
      <span className="text-[0.8125rem] text-v2-fg-tertiary @[28rem]/result:flex @[28rem]/result:h-10 @[28rem]/result:items-center sm:@[28rem]/result:h-12">
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const tileClassName = "inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-v2-inset sm:size-12";

function ApValue({ ap }: { ap: EventLocationApState }) {
  const t = eventLocationLocale.result;
  const note = (text: string) => (
    <span className="min-w-0 text-[0.8125rem] leading-snug text-v2-fg-tertiary">{text}</span>
  );
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className={cn(tileClassName, "text-v2-ap")}>
        <BoltIcon aria-hidden="true" className="size-6" />
      </span>
      <span className="sr-only">{t.ap}</span>
      {ap.status === "ready" ? (
        <span className="text-xl font-bold tabular-nums">{formatCount(ap.ap)}</span>
      ) : ap.status === "pending" ? (
        note(t.apPending)
      ) : ap.status === "failed" ? (
        note(t.apFailed)
      ) : ap.status === "unobtainable" ? (
        note(t.apUnobtainable)
      ) : (
        note(t.apManual)
      )}
    </span>
  );
}

// The bars of the runs per rank: a cell per run, done in the success tone, planned in the accent tone, the rest empty.
function RankBars({ model, evaluation }: { model: EventLocationModel; evaluation: EventLocationEvaluation }) {
  const t = eventLocationLocale.result;
  const lastCells = eventLocationLastRankCells(model);
  const cellsOf = (column: EventLocationColumn) => {
    if (column.runs !== null) {
      return Array.from({ length: column.runs }, (_, index) =>
        index < column.done ? "done" : index < column.done + column.planned ? "planned" : "empty",
      );
    }
    // The last rank has no end: only the runs the plan puts on it are drawn, at most as many as the longest other bar.
    const count = Math.min(column.done + column.planned, lastCells);
    return Array.from({ length: count }, (_, index) => (index < column.done ? "done" : "planned"));
  };
  const count = evaluation.columns.length;
  // The chart is one image to a screen reader, so its name carries what the bars and the icons show.
  const description = [
    t.bars(evaluation.targetRuns, evaluation.rank),
    ...evaluation.columns.map(
      ({ rank, runs, done, planned, collection, reached }) =>
        `${t.barTitle(rank, runs, done, planned)}${collection && reached ? `, ${t.memoryMark}` : ""}`,
    ),
  ].join(". ");
  const cellClassName = { done: "bg-v2-success", planned: "bg-v2-accent", empty: "bg-v2-inset" } as const;
  return (
    <div
      role="img"
      aria-label={description}
      className="grid max-w-[27rem] gap-x-1.5"
      style={{ gridTemplateColumns: `auto repeat(${count}, minmax(0, 1fr))` }}
    >
      <span className="mr-2 flex h-[4.75rem] items-end pb-1 text-[0.8125rem] leading-5 text-v2-fg-tertiary">
        {t.runs}
      </span>
      {evaluation.columns.map((column) => {
        const cells = cellsOf(column);
        const extra = column.runs === null ? column.done + column.planned : 0;
        return (
          <div
            key={column.rank}
            title={t.barTitle(column.rank, column.runs, column.done, column.planned)}
            className="flex h-[4.75rem] flex-col justify-end gap-0.5 pb-1"
          >
            {extra > 0 ? (
              <em
                className={cn(
                  "text-xs leading-4 whitespace-nowrap text-v2-fg-secondary not-italic tabular-nums",
                  // A long count stays inside the page by running to the left of the last column.
                  formatCount(extra).length > 3 ? "self-end" : "self-center",
                )}
              >
                +{formatCount(extra)}
              </em>
            ) : null}
            <span className="flex flex-col-reverse gap-0.5">
              {cells.map((state, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the cells of a bar are positions that never reorder
                <i key={index} className={cn("block h-2 rounded-[2px]", cellClassName[state])} />
              ))}
            </span>
          </div>
        );
      })}
      <span className="mr-2 border-t border-v2-divider text-[0.8125rem] leading-[1.625rem] text-v2-fg-tertiary">
        {t.rank}
      </span>
      {evaluation.columns.map((column) => (
        <span
          key={column.rank}
          className={cn(
            "border-t border-v2-divider text-center text-[0.8125rem] leading-[1.625rem] tabular-nums",
            column.reached ? "font-semibold text-v2-fg" : "text-v2-fg-tertiary",
          )}
        >
          {column.rank}
        </span>
      ))}
      <span className="mr-2 flex h-[1.375rem] items-center text-[0.8125rem] text-v2-fg-tertiary">{t.memory}</span>
      {evaluation.columns.map((column) => (
        <span key={column.rank} className="flex h-[1.375rem] items-center justify-center">
          {column.collection ? (
            <PhotoIcon
              aria-hidden="true"
              className={cn("size-[1.125rem]", column.reached ? "text-v2-accent" : "text-v2-fg-disabled")}
            />
          ) : null}
        </span>
      ))}
    </div>
  );
}

// The rewards as tiles: five to a line, the oparts on a line of their own.
function RewardTiles({
  items,
  oparts,
}: {
  items: { resource: EventLocationResource; quantity: number }[];
  oparts: ReadonlySet<string>;
}) {
  const t = eventLocationLocale.result;
  if (items.length === 0)
    return <span className="text-[0.8125rem] leading-10 text-v2-fg-tertiary sm:leading-[3rem]">{t.none}</span>;
  const groups = [
    items.filter(({ resource }) => !oparts.has(eventLocationResourceKey(resource))),
    items.filter(({ resource }) => oparts.has(eventLocationResourceKey(resource))),
  ].filter((group) => group.length > 0);
  return (
    <div className="flex flex-col gap-1.5 sm:gap-2">
      {groups.map((group) => (
        <div
          key={eventLocationResourceKey(group[0].resource)}
          className="grid w-fit grid-cols-[repeat(5,2.5rem)] gap-1.5 sm:grid-cols-[repeat(5,3rem)] sm:gap-2"
        >
          {group.map(({ resource, quantity }) => (
            <EventLocationResourceThumb
              key={eventLocationResourceKey(resource)}
              resource={resource}
              quantity={quantity}
              label={eventLocationQuantityLabel(quantity)}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

const asTiles = (items: readonly EventLocationRewardItem[]) =>
  items.map(({ quantity, ...resource }) => ({ resource, quantity }));

// S3: what the plan costs and gives.
export function EventLocationResultPanel({
  model,
  evaluation,
  ap,
}: {
  model: EventLocationModel;
  evaluation: EventLocationEvaluation;
  ap: EventLocationApState | null;
}) {
  const t = eventLocationLocale.result;
  const opartsKeys = new Set(model.opartsChoices.flatMap(({ resourceKeys }) => resourceKeys));
  const { runCost } = evaluation;
  return (
    <EventLocationSection
      title={t.title}
      className="@container/result"
      trailing={
        evaluation.missions ? null : (
          <span className="inline-flex items-center gap-1 text-[0.8125rem] text-v2-fg-tertiary">
            <InformationCircleIcon className="size-3.5" aria-hidden="true" />
            {t.noMission}
          </span>
        )
      }
    >
      <div className="flex flex-col gap-[1.375rem]">
        <ResultRow label={t.need}>
          <div className="flex flex-wrap gap-x-8 gap-y-2">
            <span className="flex min-w-0 items-center gap-2.5">
              <EventLocationResourceThumb resource={runCost} name={runCost.resourceName} tooltip={false} />
              <span className="text-xl font-bold tabular-nums">{formatCount(evaluation.pointsRemaining)}</span>
            </span>
            {ap ? <ApValue ap={ap} /> : null}
          </div>
        </ResultRow>
        <RankBars model={model} evaluation={evaluation} />
        {evaluation.missions ? (
          <ResultRow label={t.missions}>
            <RewardTiles items={asTiles(evaluation.missions.totals)} oparts={new Set()} />
          </ResultRow>
        ) : null}
        <ResultRow label={t.average}>
          <RewardTiles items={evaluation.rewards} oparts={opartsKeys} />
        </ResultRow>
      </div>
    </EventLocationSection>
  );
}
