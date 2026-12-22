import { EnvelopeIcon } from "@heroicons/react/24/outline";
import { type ReactNode, type RefObject, useMemo } from "react";
import { Button } from "~/components/v2/primitives/Button";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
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
  showPosition,
}: {
  result: SimulatedResult;
  pickupUid: string;
  /** Still shown as a closed envelope. */
  hidden: boolean;
  /** The pull that gave the student, who is one of the targets. */
  isTarget: boolean;
  showPosition: boolean;
}) {
  const selectedPickup = result.pickup && result.student.uid === pickupUid;
  const label = [
    `★${result.rarity} ${result.student.name}`,
    selectedPickup ? "픽업" : null,
    result.adjustment ? `스택 ${result.adjustment} 보정` : null,
    result.resetCharge ? "스택 0으로 초기화" : null,
    isTarget ? "목표 학생" : null,
  ]
    .filter(Boolean)
    .join(", ");
  const stackBadge = result.adjustment
    ? result.resetCharge
      ? `${result.adjustment}→0`
      : `스택 ${result.adjustment}`
    : result.resetCharge
      ? "스택→0"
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
            <span className={cn(badgeClassName, "bg-v2-inset text-v2-fg-secondary")}>픽업</span>
          ) : null}
          {isTarget ? <span className={cn(badgeClassName, "bg-v2-accent text-v2-surface")}>목표</span> : null}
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
      {showPosition ? (
        <div className="text-center text-[0.6875rem] leading-3.5 text-v2-fg-tertiary tabular-nums">
          {formatCount(result.index)}회째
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
  const end = row.start + row.results.length - 1;
  const pickup = snapshot.pickupStudents.find((student) => student.uid === row.pickupUid);
  return (
    <div className={rowClassName}>
      <div className="mb-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h3 className="text-xs font-bold text-v2-fg-secondary tabular-nums">
          {formatCount(row.start)}~{formatCount(end)}회
        </h3>
        {pickup && snapshot.pickupStudents.length > 1 && row.pickupChanged ? (
          <span className={cn("text-xs", row.start > 1 ? "font-semibold text-v2-fg" : "text-v2-fg-tertiary")}>
            {pickup.name} 픽업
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
            showPosition={false}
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
  return (
    <div className="rounded-lg bg-v2-accent-subtle p-v2-block-p">
      <h3 className="mb-2.5 text-[0.8125rem] font-bold text-v2-fg tabular-nums">
        {formatCount(row.count)}회 모집 포인트 교환
      </h3>
      <div className="relative flex gap-2 overflow-x-auto pb-1">
        {pickups.map((student) => (
          <div key={student.uid} className="w-15 shrink-0">
            <SimulatorStudentThumb
              student={student}
              onSelect={() => onChoose(row.id, student.uid)}
              selected={row.selectedUid === student.uid}
              selectionActionLabel="선택"
              grayscaleWhenUnselected={row.selectedUid !== null}
              mutedWhenUnselected={row.selectedUid !== null}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The results of the run: the latest ten-pulls open, earlier ones behind a button, or only the ★3 students. */
export function ResultsSection({
  snapshot,
  run,
  targetHits,
  hiddenRowIds,
  star3Only,
  onStar3OnlyChange,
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
  star3Only: boolean;
  onStar3OnlyChange: (value: boolean) => void;
  skipEffects: boolean;
  onSkipEffectsChange: (value: boolean) => void;
  expanded: boolean;
  onExpand: () => void;
  onChooseExchange: (rowId: string, uid: string) => void;
  rowsRef: RefObject<HTMLDivElement | null>;
  /** The buttons that begin a run, shown in the empty card on a screen that keeps no floating bar before the first pull. */
  start: ReactNode;
}) {
  const phone = useMediaQuery("(max-width: 639px)", false);
  const openRows = phone ? OPEN_ROWS_ON_PHONE : OPEN_ROWS;
  const pullRows = useMemo(() => run.rows.filter((row): row is SimulatedPullRow => row.type === "pull"), [run.rows]);
  const star3Cards = useMemo(
    () =>
      star3Only
        ? pullRows.flatMap((row) =>
            row.results.filter((result) => result.rarity === 3).map((result) => ({ row, result })),
          )
        : [],
    [pullRows, star3Only],
  );

  let body: ReactNode;
  if (run.rows.length === 0) {
    body = (
      <div className="rounded-lg bg-v2-surface px-v2-block-p py-5 min-[1200px]:py-8">
        <p className="text-center text-sm text-v2-fg-secondary">아직 모집 결과가 없어요</p>
        {start}
      </div>
    );
  } else if (star3Only) {
    body = (
      <div className={rowClassName}>
        <h3 className="mb-2.5 text-xs font-bold text-v2-fg-secondary tabular-nums">
          ★3 {formatCount(star3Cards.length)}명
        </h3>
        {star3Cards.length > 0 ? (
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
            {star3Cards.map(({ row, result }) => (
              <ResultCard
                key={result.index}
                result={result}
                pickupUid={row.pickupUid}
                hidden={hiddenRowIds.has(row.id)}
                isTarget={targetHits.get(result.student.uid) === result.index}
                showPosition
              />
            ))}
          </div>
        ) : (
          <p className="text-xs text-v2-fg-tertiary">아직 ★3 학생이 없어요</p>
        )}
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
            <span>이전 결과 보기</span>
            <span className="font-normal text-v2-fg-tertiary tabular-nums">1~{formatCount(firstOpen.start - 1)}회</span>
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
        <h2 className="text-base font-semibold text-v2-fg">모집 결과</h2>
        <div className="flex gap-1.5">
          <ToggleChip pressed={skipEffects} onPressedChange={onSkipEffectsChange}>
            연출 건너뛰기
          </ToggleChip>
          <ToggleChip pressed={star3Only} onPressedChange={onStar3OnlyChange}>
            ★3만 보기
          </ToggleChip>
        </div>
      </div>
      <div ref={rowsRef} className="flex flex-col gap-3">
        {body}
      </div>
    </section>
  );
}
