import { ResourceIcon } from "~/components/v2/features/pyroxene/pyroxene-ui";
import { RangeSlider } from "~/components/v2/primitives/RangeSlider";
import {
  calculateRecruitmentSpending,
  getOddsAxisMax,
  probabilityWithin,
  type RecruitmentOdds,
  type RecruitmentRuleSet,
} from "~/domain/recruitment-simulation";
import { cn } from "~/lib/utils";
import { OddsCurve, PositionHistogram } from "./OddsCharts";
import { formatCount, formatProbability } from "./simulator-format";

const PULLS_PER_BIN = 10;
// The slider starts at the average, a neutral point that is never the trivial 100% at the ceiling; without an average
// (a non-pickup target's tail runs for thousands of pulls) it starts at 200.
const DEFAULT_CURSOR_PULLS = 200;

const sectionClassName = "rounded-lg bg-v2-surface p-v2-block-p";
const headingClassName = "text-base font-semibold text-v2-fg";

function EmptyTargets() {
  return (
    <p className="rounded-md bg-v2-inset px-3 py-4 text-center text-sm text-v2-fg-secondary">
      목표 학생을 선택해주세요
    </p>
  );
}

export function getDefaultCursor(odds: RecruitmentOdds): number {
  return odds.mean === null ? DEFAULT_CURSOR_PULLS : Math.ceil(odds.mean / PULLS_PER_BIN) * PULLS_PER_BIN;
}

/** The chance of obtaining every target within a pull count the user chooses, with what that many pulls cost. */
export function OddsSection({
  odds,
  stale,
  ruleSet,
  freePulls,
  cursor,
  pullsMade,
  onCursorChange,
}: {
  odds: RecruitmentOdds | null;
  /** The odds are of an earlier choice of targets or stacks, and the calculation of the new one is not done. */
  stale: boolean;
  ruleSet: RecruitmentRuleSet;
  freePulls: number;
  cursor: number | null;
  pullsMade: number;
  onCursorChange: (pulls: number) => void;
}) {
  if (!odds) {
    return (
      <section className={cn(sectionClassName, "space-y-v2-block-gap")}>
        <h2 className={headingClassName}>목표 학생을 모두 얻을 확률</h2>
        <EmptyTargets />
      </section>
    );
  }
  const axisMax = getOddsAxisMax(odds, pullsMade);
  const selected = Math.min(Math.max(cursor ?? getDefaultCursor(odds), PULLS_PER_BIN), axisMax);
  const spending = calculateRecruitmentSpending({ ruleSet, pulls: selected, freePulls });
  const percent = formatProbability(probabilityWithin(odds, selected));
  return (
    <section className={sectionClassName} aria-busy={stale}>
      <h2 className={cn(headingClassName, "mb-3")}>목표 학생을 모두 얻을 확률</h2>
      <div className={cn("v2-interaction-transition", stale && "opacity-60")}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-4xl leading-none font-extrabold text-v2-fg tabular-nums">
            {percent.endsWith("%") ? (
              <>
                {percent.slice(0, -1)}
                <span className="text-xl font-bold">%</span>
              </>
            ) : (
              percent
            )}
          </span>
          <span className="text-[0.9375rem] font-bold text-v2-fg-secondary tabular-nums">
            {formatCount(selected)}회까지
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm font-semibold text-v2-fg-secondary tabular-nums">
          {spending.freePulls > 0 ? <span>무료 {formatCount(spending.freePulls)}회</span> : null}
          <span className="inline-flex items-center gap-1">
            <ResourceIcon resource="pyroxene" className="my-0 size-5" />
            {formatCount(spending.pyroxene)}
          </span>
          {spending.tickets > 0 ? (
            <span className="inline-flex items-center gap-1">
              <ResourceIcon resource="tenTimeTicket" className="my-0 size-5" />
              {formatCount(spending.tickets)}
            </span>
          ) : null}
        </div>
        <OddsCurve
          odds={odds}
          axisMax={axisMax}
          cursor={selected}
          pullsMade={pullsMade}
          onCursorChange={onCursorChange}
        />
        <div className="mt-1.5">
          <RangeSlider
            label="모집 횟수"
            hideLabel
            showValue={false}
            valueSuffix="회"
            min={PULLS_PER_BIN}
            max={axisMax}
            step={PULLS_PER_BIN}
            value={selected}
            onChange={onCursorChange}
          />
        </div>
      </div>
    </section>
  );
}

/** Where the run's pull count falls among the pulls it takes to obtain every target. */
export function PositionSection({
  odds,
  stale,
  pullsMade,
  completionPulls,
}: {
  odds: RecruitmentOdds | null;
  stale: boolean;
  pullsMade: number;
  /** The pull count at which the run obtained its last target; null while a target is missing. */
  completionPulls: number | null;
}) {
  if (!odds) {
    return (
      <section className={cn(sectionClassName, "space-y-v2-block-gap")}>
        <h2 className={headingClassName}>이번 결과의 위치</h2>
        <EmptyTargets />
      </section>
    );
  }
  const axisMax = getOddsAxisMax(odds, pullsMade);
  const completedAt = completionPulls === null ? null : Math.ceil(completionPulls / PULLS_PER_BIN) * PULLS_PER_BIN;
  let summary: string | null = null;
  if (completedAt !== null) {
    summary = `이보다 적은 횟수로 모두 얻는 경우 ${formatProbability(probabilityWithin(odds, completedAt - PULLS_PER_BIN))}`;
  } else if (pullsMade > 0) {
    summary = `${formatCount(pullsMade)}회까지 모두 얻지 못하는 경우 ${formatProbability(1 - probabilityWithin(odds, pullsMade))}`;
  }
  return (
    <section className={sectionClassName} aria-busy={stale}>
      <div className="mb-3 flex items-baseline justify-between gap-2.5">
        <h2 className={headingClassName}>이번 결과의 위치</h2>
        {odds.mean !== null ? (
          <span className="text-xs text-v2-fg-tertiary tabular-nums">평균 {formatCount(Math.round(odds.mean))}회</span>
        ) : null}
      </div>
      <div className={cn("v2-interaction-transition", stale && "opacity-60")}>
        <PositionHistogram odds={odds} axisMax={axisMax} pullsMade={pullsMade} completedAt={completedAt} />
        {summary ? <p className="mt-1.5 text-[0.9375rem] font-bold text-v2-fg tabular-nums">{summary}</p> : null}
      </div>
    </section>
  );
}
