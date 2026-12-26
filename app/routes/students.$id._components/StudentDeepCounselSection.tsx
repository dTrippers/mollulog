import { LockClosedIcon } from "@heroicons/react/24/outline";
import { useId, useMemo, useState } from "react";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { RangeSlider } from "~/components/v2/primitives/RangeSlider";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { Switch } from "~/components/v2/primitives/Switch";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  type DeepCounselCostEntry,
  type DeepCounselEffect,
  type DeepCounselStatGain,
  deepCounselDisplayValue,
  deepCounselMaxStep,
  selectDeepCounselRange,
  type StudentDeepCounsel,
  type StudentDeepCounselRead,
} from "~/domain/student-deep-counsel";
import { EX_SKILL_MAX_LEVEL } from "~/domain/student-skill-configuration";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { messages as studentMessages } from "~/messages/student-detail/student-basic-info";
import { messages } from "~/messages/student-detail/student-deep-counsel";

// The section's own width decides the layout, not the screen's (the page puts it in a column of 48rem at most), so the
// phone layout is the `@max-[559px]/deep-counsel` variant. Tailwind reads whole class names, so each is written out.

/**
 * The body of the 심층상담 section: the slider of steps, what the step into the chosen one adds and costs or, with
 * 누적 as in the skill materials, all of them from the start, and the EX skill unlock. The chosen step is the page's view state, never part of what is saved. Nothing is drawn for a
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
  const [cumulative, setCumulative] = useState(false);
  const switchId = useId();
  const view = useMemo(() => selectDeepCounselRange(deepCounsel, step, cumulative), [deepCounsel, step, cumulative]);
  const range = t.range({ from: view.fromStep, to: view.toStep });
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

        {/* The line of the skill materials panel: the range, its cards (below it on a phone) and 누적. */}
        <div className="mt-3 flex items-start gap-x-3 gap-y-1.5 @max-[559px]/deep-counsel:flex-wrap @max-[559px]/deep-counsel:items-center">
          <span className="text-xs leading-8 whitespace-nowrap text-v2-fg-tertiary tabular-nums @max-[559px]/deep-counsel:leading-[1.43]">{range}</span>
          <div className="min-w-0 flex-1 @max-[559px]/deep-counsel:order-last @max-[559px]/deep-counsel:basis-full">
            <CostCards label={t.rangeCost({ range })} entries={view.cost} />
          </div>
          <div className="ml-auto flex shrink-0">
            <Switch
              id={switchId}
              label={studentMessages[language].cumulative}
              size="sm"
              layout="inline"
              checked={cumulative}
              onCheckedChange={setCumulative}
            />
          </div>
        </div>

        <dl
          aria-label={range}
          className="mt-3 mb-0 grid grid-cols-4 gap-3 @max-[559px]/deep-counsel:grid-cols-2 @max-[559px]/deep-counsel:gap-y-[10px]"
        >
          {view.gains.map((gain) => (
            <StatCell key={gain.stat} gain={gain} language={language} />
          ))}
        </dl>

        {unlock ? (
          <div className="mt-4 flex items-center gap-2">
            <span className="flex items-center gap-1 text-xs leading-[1.43] whitespace-nowrap text-v2-fg-tertiary">
              {unlockOpen ? null : (
                <>
                  <LockClosedIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="sr-only">{t.exLocked}</span>
                </>
              )}
              <span>{t.exUnlock({ level: EX_SKILL_MAX_LEVEL })}</span>
            </span>
            <CostCards label={t.exCost({ level: EX_SKILL_MAX_LEVEL })} entries={unlock.cost} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** One stat the range adds. A percentage beside a plain amount is secondary text; one that stands alone is the value. */
function StatCell({ gain, language }: { gain: DeepCounselStatGain; language: SiteLanguage }) {
  const both = gain.effects.length === 2;
  return (
    <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-y-0">
      <dt className="text-xs leading-[1.43] [overflow-wrap:anywhere] text-v2-fg-tertiary">{messages[language].stats[gain.key]}</dt>
      <dd className="m-0 flex min-w-0 items-baseline gap-x-1.5 text-lg leading-[1.4] font-semibold whitespace-nowrap text-v2-fg tabular-nums @max-[559px]/deep-counsel:text-base">
        {gain.effects.map((effect) => (
          <span
            key={effect.unit}
            className={both && effect.unit === "percent" ? "text-xs font-normal text-v2-fg-tertiary" : undefined}
          >
            {formatEffect(effect, language)}
          </span>
        ))}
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

/** A cost, as the cards of the skill materials: the name and the exact count open from each card. */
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
