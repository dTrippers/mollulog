import { ResourceIcon } from "~/components/v2/features/pyroxene/pyroxene-ui";
import { RangeSlider } from "~/components/v2/primitives/RangeSlider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  calculateRecruitmentSpending,
  getOddsAxisMax,
  probabilityObtainedBy,
  probabilityWithin,
  type RecruitmentOdds,
  type RecruitmentRuleSet,
} from "~/domain/recruitment-simulation";
import { cn } from "~/lib/utils";
import { OddsCurve, PositionHistogram } from "./OddsCharts";
import { formatCount, formatProbability } from "./simulator-format";
import { messages as recruitmentSimulatorMessages } from "~/messages/recruitment-simulator/simulator";

const PULLS_PER_BIN = 10;
// The slider starts at the average, a neutral point that is never the trivial 100% at the ceiling; without an average
// (a non-pickup target's tail runs for thousands of pulls) it starts at 200.
const DEFAULT_CURSOR_PULLS = 200;

const sectionClassName = "rounded-lg bg-v2-surface p-v2-block-p";
const headingClassName = "text-base font-semibold text-v2-fg";

function EmptyTargets() {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  return (
    <p className="rounded-md bg-v2-inset px-3 py-4 text-center text-sm text-v2-fg-secondary">
      {t.selectTargetsSentence}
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
  const language = useSiteLanguage();
  const t = recruitmentSimulatorMessages[language];
  if (!odds) {
    return (
      <section className={cn(sectionClassName, "space-y-v2-block-gap")}>
        <h2 className={headingClassName}>{t.oddsTitle}</h2>
        <EmptyTargets />
      </section>
    );
  }
  const axisMax = getOddsAxisMax(odds, pullsMade);
  const selected = Math.min(Math.max(cursor ?? getDefaultCursor(odds), PULLS_PER_BIN), axisMax);
  const spending = calculateRecruitmentSpending({ ruleSet, pulls: selected, freePulls });
  const percent = formatProbability(probabilityWithin(odds, selected), language);
  return (
    <section className={sectionClassName} aria-busy={stale}>
      <h2 className={cn(headingClassName, "mb-3")}>{t.oddsTitle}</h2>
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
            {t.withinBefore}
            {formatCount(selected)}
            {t.withinAfter}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm font-semibold text-v2-fg-secondary tabular-nums">
          {spending.freePulls > 0 ? (
            <span>
              {t.freeBefore}
              {formatCount(spending.freePulls)}
              {t.freePullsAfter}
            </span>
          ) : null}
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
            label={t.pullCountLabel}
            hideLabel
            showValue={false}
            valueSuffix={t.pullsSuffix}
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
  const language = useSiteLanguage();
  const t = recruitmentSimulatorMessages[language];
  if (!odds) {
    return (
      <section className={cn(sectionClassName, "space-y-v2-block-gap")}>
        <h2 className={headingClassName}>{t.positionTitle}</h2>
        <EmptyTargets />
      </section>
    );
  }
  const axisMax = getOddsAxisMax(odds, pullsMade);
  // The share of runs whose last target comes at this pull or earlier. It goes by the pull itself, not by the ten-pull that is
  // paid for: a target at the 92nd pull came before the 100th pull of the stack, whose chance is a half. A run that is not
  // finished has no place yet.
  const rank =
    completionPulls === null ? null : formatProbability(probabilityObtainedBy(odds, completionPulls), language);
  return (
    <section className={sectionClassName} aria-busy={stale}>
      <div className="mb-3 flex items-baseline justify-between gap-2.5">
        <h2 className={headingClassName}>{t.positionTitle}</h2>
        {odds.mean !== null ? (
          <span className="text-xs text-v2-fg-tertiary tabular-nums">
            {t.averageBefore}
            {formatCount(Math.round(odds.mean))}
            {t.averageAfter}
          </span>
        ) : null}
      </div>
      <div className={cn("v2-interaction-transition", stale && "opacity-60")}>
        <PositionHistogram odds={odds} axisMax={axisMax} pullsMade={pullsMade} completedAt={completionPulls} />
        {rank ? (
          <p className="mt-2 text-xl leading-tight font-bold text-v2-fg tabular-nums">
            {t.top}
            {rank}
          </p>
        ) : null}
      </div>
    </section>
  );
}
