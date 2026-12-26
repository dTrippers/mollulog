import { LockClosedIcon } from "@heroicons/react/24/outline";
import { useMemo } from "react";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { RangeSlider } from "~/components/v2/primitives/RangeSlider";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  type DeepCounselCostEntry,
  type DeepCounselEffect,
  type DeepCounselStatRow,
  deepCounselDisplayValue,
  deepCounselMaxStep,
  deepCounselStatKey,
  deepCounselStatRows,
  deepCounselStepEffects,
  deepCounselTotals,
  type StudentDeepCounsel,
  type StudentDeepCounselRead,
} from "~/domain/student-deep-counsel";
import { EX_SKILL_MAX_LEVEL } from "~/domain/student-skill-configuration";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { messages } from "~/messages/student-detail/student-deep-counsel";

// The section's own width decides the layout, not the screen's (the page puts it in a column of 48rem at most), so the
// phone layout is the `@max-[559px]/deep-counsel` variant. Tailwind reads whole class names, so each is written out.

/**
 * The body of the 심층상담 section: the slider of steps, what the chosen step adds and costs, the totals up to it, and
 * the EX skill unlock. The chosen step is the page's view state, never part of what is saved. Nothing is drawn for a
 * student without a tree; a failed read is a notice in the section's place.
 */
export function StudentDeepCounselSection({
  read,
  step,
  onStepChange,
}: {
  read: StudentDeepCounselRead;
  step: number;
  onStepChange: (step: number) => void;
}) {
  const t = messages[useSiteLanguage()];
  if (read.status === "none") return null;
  if (read.status === "failed") {
    return (
      <StatusNotice className="[&>div:first-of-type]:leading-[1.43]" tone="danger">
        {t.failed}
      </StatusNotice>
    );
  }
  return <DeepCounselCard deepCounsel={read.deepCounsel} step={step} onStepChange={onStepChange} />;
}

function DeepCounselCard({
  deepCounsel,
  step,
  onStepChange,
}: {
  deepCounsel: StudentDeepCounsel;
  step: number;
  onStepChange: (step: number) => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const maxStep = deepCounselMaxStep(deepCounsel);
  const rows = useMemo(() => deepCounselStatRows(deepCounsel), [deepCounsel]);
  const totals = useMemo(() => deepCounselTotals(deepCounsel, step), [deepCounsel, step]);
  // At step 0 the line shows the next step, step 1, as one not yet taken.
  const shownStep = deepCounsel.steps[Math.max(step, 1) - 1];
  const shownEffects = useMemo(() => deepCounselStepEffects(deepCounsel, shownStep), [deepCounsel, shownStep]);
  const totalCaptionId = "student-deep-counsel-total";
  const unlock = deepCounsel.exSkillUnlock;
  const unlockOpen = step >= maxStep;

  return (
    <div className="@container/deep-counsel">
      <div className="rounded-lg bg-v2-surface p-v2-block-p">
        <RangeSlider
          layout="stacked"
          label={t.step}
          accessibleLabel={t.sliderName}
          value={step}
          min={0}
          max={maxStep}
          onChange={onStepChange}
          aria-valuetext={t.stepValue({ step })}
        />

        {/* On a phone the cost cards always take their own line, so what is below does not jump during a drag. */}
        <div className="mt-[10px] flex min-h-8 items-center gap-3 @max-[559px]/deep-counsel:flex-col @max-[559px]/deep-counsel:items-start @max-[559px]/deep-counsel:gap-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-[10px] text-sm leading-[1.43] tabular-nums @max-[559px]/deep-counsel:w-full @max-[559px]/deep-counsel:flex-none @max-[559px]/deep-counsel:flex-nowrap">
            <span className="whitespace-nowrap font-semibold text-v2-fg">
              {step === 0 ? t.nextStep({ step: shownStep.step }) : t.stepValue({ step })}
            </span>
            <ul className="flex min-w-0 flex-wrap items-baseline text-v2-fg-secondary @max-[559px]/deep-counsel:flex-col">
              {shownEffects.map((effect, index) => (
                <li key={`${effect.stat}:${effect.unit}`} className="whitespace-nowrap @max-[559px]/deep-counsel:whitespace-normal">
                  {t.stats[deepCounselStatKey(effect.stat)]} {formatEffect(effect, language)}
                  {index < shownEffects.length - 1 ? (
                    <span aria-hidden="true" className="whitespace-pre @max-[559px]/deep-counsel:hidden">{" · "}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
          <CostCards
            label={step === 0 ? t.nextStepCost({ step: shownStep.step }) : t.stepCost({ step })}
            entries={shownStep.cost}
          />
        </div>

        <div className="mt-3 border-t border-v2-divider pt-3">
          {/* The cards stay together: where the longer English heading leaves no room for five, they go below it. */}
          <div
            className={`mb-2 flex items-center justify-between gap-x-3 gap-y-2 ${language === "en" ? "@max-[559px]/deep-counsel:flex-col @max-[559px]/deep-counsel:items-start" : "@max-[319px]/deep-counsel:flex-col @max-[319px]/deep-counsel:items-start"}`}
          >
            <p id={totalCaptionId} className="text-xs leading-[1.43] whitespace-nowrap text-v2-fg-tertiary tabular-nums">
              {step === 0 ? t.startStep : t.totalThrough({ step })}
            </p>
            {step > 0 ? <CostCards label={t.totalCost({ step })} entries={totals.cost} /> : null}
          </div>
          <dl
            aria-labelledby={totalCaptionId}
            className="m-0 grid grid-cols-4 gap-3 @max-[559px]/deep-counsel:grid-cols-2 @max-[559px]/deep-counsel:gap-y-[10px]"
          >
            {rows.map((row) => (
              <StatCell key={row.stat} row={row} effects={totals.effects} language={language} />
            ))}
          </dl>
        </div>

        {unlock ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-v2-divider pt-3">
            <span
              className={`flex items-center gap-1 text-sm leading-[1.43] @max-[559px]/deep-counsel:text-[13px] ${unlockOpen ? "text-v2-fg-secondary" : "text-v2-fg-tertiary"}`}
            >
              {unlockOpen ? null : (
                <>
                  <LockClosedIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="sr-only">{t.exLocked}</span>
                </>
              )}
              <span>{t.exUnlock({ step: maxStep, level: EX_SKILL_MAX_LEVEL })}</span>
            </span>
            <CostCards label={t.exCost({ level: EX_SKILL_MAX_LEVEL })} entries={unlock.cost} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** One stat of the totals, in each unit it has started in, or the step it starts at. */
function StatCell({
  row,
  effects,
  language,
}: {
  row: DeepCounselStatRow;
  effects: readonly DeepCounselEffect[];
  language: SiteLanguage;
}) {
  const t = messages[language];
  const started = row.units.flatMap(({ unit }) => {
    const effect = effects.find((candidate) => candidate.stat === row.stat && candidate.unit === unit);
    return effect ? [effect] : [];
  });
  // A percentage beside a plain amount is secondary text; one that stands alone is the value.
  const both = started.length === 2;
  return (
    <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-y-0">
      <dt className="text-xs leading-[1.43] [overflow-wrap:anywhere] text-v2-fg-tertiary">{t.stats[row.key]}</dt>
      <dd
        className="m-0 flex min-h-[25.2px] min-w-0 items-baseline gap-x-1.5 text-lg leading-[1.4] font-semibold whitespace-nowrap text-v2-fg tabular-nums @max-[559px]/deep-counsel:min-h-[22.4px] @max-[559px]/deep-counsel:text-base"
      >
        {started.length > 0 ? (
          started.map((effect) => (
            <span
              key={effect.unit}
              className={both && effect.unit === "percent" ? "text-xs font-normal text-v2-fg-tertiary" : undefined}
            >
              {formatEffect(effect, language)}
            </span>
          ))
        ) : (
          <span className="text-xs font-normal text-v2-fg-tertiary">
            {t.startsFrom({ step: Math.min(...row.units.map(({ firstStep }) => firstStep)) })}
          </span>
        )}
      </dd>
    </div>
  );
}

function formatEffect({ unit, raw }: Pick<DeepCounselEffect, "unit" | "raw">, language: SiteLanguage): string {
  const value = deepCounselDisplayValue(unit, raw).toLocaleString(NUMBER_LOCALES[language], {
    maximumFractionDigits: 2,
  });
  return `+${value}${unit === "percent" ? "%" : ""}`;
}

/** What a step costs, as the cards of the skill materials: the name and the exact count open from each card. */
function CostCards({ label, entries }: { label: string; entries: readonly DeepCounselCostEntry[] }) {
  return (
    <ul aria-label={label} className="m-0 flex min-w-0 flex-wrap gap-2 p-0">
      {entries.map((entry) => (
        <li key={`${entry.resourceType}:${entry.uid}`} className="flex">
          <ResourceThumb
            itemUid={entry.uid}
            resourceType={entry.resourceType}
            name={entry.name}
            nameLanguage={entry.nameLanguage}
            rarity={entry.rarity}
            quantity={entry.amount}
            size="drop"
            labelPlacement="inset"
            nameTooltip
          />
        </li>
      ))}
    </ul>
  );
}
