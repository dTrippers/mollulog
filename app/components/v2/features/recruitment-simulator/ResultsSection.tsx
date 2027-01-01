import { EnvelopeIcon } from "@heroicons/react/24/outline";
import { type ReactNode, type RefObject, useMemo } from "react";
import { Button } from "~/components/v2/primitives/Button";
import { Switch } from "~/components/v2/primitives/Switch";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type {
  SimulatedExchangeRow,
  SimulatedPullRow,
  SimulatedResult,
  SimulationRun,
} from "~/domain/recruitment-simulation-session";
import type { RecruitmentPoolSnapshot, SimulationStudent } from "~/domain/recruitment-simulator";
import { cn } from "~/lib/utils";
import { SimulatorStudentThumb } from "./SimulatorStudentThumb";
import { formatCount } from "./simulator-format";
import { useMediaQuery } from "./simulator-hooks";
import { messages as recruitmentSimulatorMessages } from "~/messages/recruitment-simulator/simulator";

// How many pull rows stay open under "이전 결과 보기": the latest results, which are the ones being watched.
const OPEN_ROWS = 5;
const OPEN_ROWS_ON_PHONE = 2;

const tierBarClassName = {
  1: "bg-v2-recruitment-tier-1",
  2: "bg-v2-recruitment-tier-2",
  3: "bg-v2-recruitment-tier-3",
} as const;
const tierEnvelopeClassName = {
  1: "text-v2-recruitment-tier-1",
  2: "text-v2-recruitment-tier-2",
  3: "text-v2-recruitment-tier-3",
} as const;
const badgeClassName = "rounded-[3px] px-1 text-[0.625rem] leading-[0.9375rem] font-bold whitespace-nowrap";
const rowClassName = "rounded-lg bg-v2-surface px-v2-block-p pt-3.5 pb-v2-block-p";

function ResultCard({
  result,
  pickupUid,
  hidden,
  isTarget,
}: {
  result: SimulatedResult;
  pickupUid: string;
  /** Still shown as a closed envelope. */
  hidden: boolean;
  /** The pull that gave the student, who is one of the targets. */
  isTarget: boolean;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const selectedPickup = result.pickup && result.student.uid === pickupUid;
  const label = [
    `★${result.rarity} ${result.student.name}`,
    selectedPickup ? t.pickup : null,
    result.adjustment ? t.adjustedLabel({ charge: result.adjustment }) : null,
    result.resetCharge ? t.resetLabel : null,
    isTarget ? t.targetStudent : null,
  ]
    .filter(Boolean)
    .join(", ");
  const stackBadge = result.adjustment
    ? result.resetCharge
      ? `${result.adjustment}→0`
      : t.adjustedBadge({ charge: result.adjustment })
    : result.resetCharge
      ? t.resetBadge
      : null;
  return (
    <div role="img" aria-label={label} className="flex min-w-0 flex-col gap-1">
      <div
        className={cn(
          "relative rounded-md",
          isTarget && !hidden && "ring-2 ring-v2-accent ring-offset-1 ring-offset-v2-surface",
        )}
      >
        <div
          className={cn(
            "transition-opacity duration-v2-base ease-v2-standard motion-reduce:transition-none",
            hidden && "opacity-0",
          )}
        >
          <SimulatorStudentThumb student={result.student} />
        </div>
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-0 flex items-center justify-center rounded-md border border-v2-control-border bg-v2-inset transition-opacity duration-v2-base ease-v2-standard motion-reduce:transition-none",
            tierEnvelopeClassName[result.rarity],
            hidden ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        >
          <EnvelopeIcon className="size-7 stroke-[1.5]" />
        </div>
      </div>
      <div className={cn("h-1.5 rounded-full", tierBarClassName[result.rarity])} />
      {!hidden && (isTarget || selectedPickup || stackBadge) ? (
        <div aria-hidden="true" className="flex flex-wrap justify-center gap-0.5">
          {selectedPickup && !isTarget ? (
            <span className={cn(badgeClassName, "bg-v2-inset text-v2-fg-secondary")}>{t.pickup}</span>
          ) : null}
          {isTarget ? <span className={cn(badgeClassName, "bg-v2-accent text-v2-surface")}>{t.target}</span> : null}
          {stackBadge ? (
            <span
              className={cn(
                badgeClassName,
                "tabular-nums",
                result.adjustment ? "bg-v2-accent-subtle text-v2-accent" : "bg-v2-inset text-v2-fg-secondary",
              )}
            >
              {stackBadge}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function PullRowView({
  row,
  snapshot,
  hidden,
  targetHits,
}: {
  row: SimulatedPullRow;
  snapshot: RecruitmentPoolSnapshot;
  hidden: boolean;
  targetHits: ReadonlyMap<string, number>;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const end = row.start + row.results.length - 1;
  const pickup = snapshot.pickupStudents.find((student) => student.uid === row.pickupUid);
  return (
    <div className={rowClassName}>
      <div className="mb-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h3 className="text-xs font-bold text-v2-fg-secondary tabular-nums">
          {t.rangeBefore}
          {formatCount(row.start)}
          {t.rangeBetween}
          {formatCount(end)}
          {t.rangeAfter}
        </h3>
        {pickup && snapshot.pickupStudents.length > 1 && row.pickupChanged ? (
          <span className={cn("text-xs", row.start > 1 ? "font-semibold text-v2-fg" : "text-v2-fg-tertiary")}>
            {t.pickupOfBefore}
            <span lang={pickup.nameLanguage}>{pickup.name}</span>
            {t.pickupOfAfter}
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
        {row.results.map((result) => (
          <ResultCard
            key={result.index}
            result={result}
            pickupUid={row.pickupUid}
            hidden={hidden}
            isTarget={targetHits.get(result.student.uid) === result.index}
          />
        ))}
      </div>
    </div>
  );
}

function ExchangeRowView({
  row,
  pickups,
  onChoose,
}: {
  row: SimulatedExchangeRow;
  pickups: readonly SimulationStudent[];
  onChoose: (rowId: string, uid: string) => void;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  return (
    <div className="rounded-lg bg-v2-accent-subtle p-v2-block-p">
      <h3 className="mb-2.5 text-[0.8125rem] font-bold text-v2-fg tabular-nums">
        {t.exchangeBefore}
        {formatCount(row.count)}
        {t.exchangeAfter}
      </h3>
      <div className="relative flex gap-2 overflow-x-auto pb-1">
        {pickups.map((student) => (
          <div key={student.uid} className="w-15 shrink-0">
            <SimulatorStudentThumb
              student={student}
              onSelect={() => onChoose(row.id, student.uid)}
              selected={row.selectedUid === student.uid}
              selectionActionLabel={t.select}
              grayscaleWhenUnselected={row.selectedUid !== null}
              mutedWhenUnselected={row.selectedUid !== null}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The results of the run: the latest ten-pulls open, earlier ones behind a button. */
export function ResultsSection({
  snapshot,
  run,
  targetHits,
  hiddenRowIds,
  skipEffects,
  onSkipEffectsChange,
  expanded,
  onExpand,
  onChooseExchange,
  rowsRef,
  start,
}: {
  snapshot: RecruitmentPoolSnapshot;
  run: SimulationRun;
  /** For each target obtained in a pull, the pull count; the card of that pull is marked. */
  targetHits: ReadonlyMap<string, number>;
  hiddenRowIds: ReadonlySet<string>;
  skipEffects: boolean;
  onSkipEffectsChange: (value: boolean) => void;
  expanded: boolean;
  onExpand: () => void;
  onChooseExchange: (rowId: string, uid: string) => void;
  rowsRef: RefObject<HTMLDivElement | null>;
  /** The buttons that begin a run, shown in the empty card on a screen that keeps no floating bar before the first pull. */
  start: ReactNode;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const phone = useMediaQuery("(max-width: 639px)", false);
  const openRows = phone ? OPEN_ROWS_ON_PHONE : OPEN_ROWS;
  const pullRows = useMemo(() => run.rows.filter((row): row is SimulatedPullRow => row.type === "pull"), [run.rows]);

  let body: ReactNode;
  if (run.rows.length === 0) {
    body = (
      <div className="rounded-lg bg-v2-surface px-v2-block-p py-5 min-[1200px]:py-8">
        <p className="text-center text-sm text-v2-fg-secondary">{t.noRuns}</p>
        {start}
      </div>
    );
  } else {
    const collapsed = !expanded && pullRows.length > openRows;
    const firstOpen = collapsed ? (pullRows[pullRows.length - openRows] as SimulatedPullRow) : null;
    const visibleRows = firstOpen ? run.rows.slice(run.rows.indexOf(firstOpen)) : run.rows;
    const pickups = snapshot.pickupStudents;
    body = (
      <>
        {firstOpen ? (
          <Button
            className="min-h-10 w-full justify-between bg-v2-surface px-3.5 hover:bg-v2-filled-hover"
            onClick={onExpand}
          >
            <span>{t.showEarlier}</span>
            <span className="font-normal text-v2-fg-tertiary tabular-nums">
              {t.earlierBefore}
              {formatCount(firstOpen.start - 1)}
              {t.earlierAfter}
            </span>
          </Button>
        ) : null}
        {visibleRows.map((row) =>
          row.type === "pull" ? (
            <PullRowView
              key={row.id}
              row={row}
              snapshot={snapshot}
              hidden={hiddenRowIds.has(row.id)}
              targetHits={targetHits}
            />
          ) : (
            <ExchangeRowView key={row.id} row={row} pickups={pickups} onChoose={onChooseExchange} />
          ),
        )}
      </>
    );
  }

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-v2-fg">{t.results}</h2>
        <Switch
          id="recruitment-simulator-skip-effects"
          layout="inline"
          label={t.skipEffects}
          checked={skipEffects}
          onCheckedChange={onSkipEffectsChange}
        />
      </div>
      <div ref={rowsRef} className="flex flex-col gap-3">
        {body}
      </div>
    </section>
  );
}
