import { InformationCircleIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useId } from "react";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  getOfferedPickupChanceOptions,
  getPyroxeneRuleLabel,
  type PyroxeneCalculationAssumptions,
  RECRUITMENT_PERK_TEN_PULL_THRESHOLDS,
} from "~/domain/pyroxene-assumptions";
import type { PyroxenePickupChance } from "~/domain/pyroxene-planner";
import { cn } from "~/lib/utils";
import { messages as basisLabels } from "~/messages/pyroxene-planner/basis-labels";
import { messages } from "~/messages/pyroxene-planner/pickup-basis";
import { Button } from "../../primitives/Button";
import { PlannerDialog } from "./pyroxene-ui";

export function usePickupBasisShortLabels(): Record<PyroxenePickupChance, string> {
  return basisLabels[useSiteLanguage()];
}

/** Single choice built on native radios, so arrow keys and form semantics come from the browser. */
export function SegmentedChoice<T extends string>({
  label,
  options,
  value,
  onChange,
  variant = "segmented",
}: {
  label: string;
  options: { value: T; label: ReactNode; className?: string }[];
  value: T | null;
  onChange: (value: T) => void;
  variant?: "segmented" | "tiles";
}) {
  const name = useId();
  return (
    <fieldset
      className={cn(variant === "segmented" ? "flex gap-0.5 rounded-md bg-v2-inset p-0.5" : "grid grid-cols-4 gap-1.5")}
    >
      <legend className="sr-only">{label}</legend>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              "relative flex flex-1 cursor-pointer items-center justify-center gap-0.5 rounded font-medium whitespace-nowrap has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-v2-focus",
              variant === "segmented" ? "min-h-7 px-2 text-xs" : "min-h-9 rounded-md text-sm font-semibold",
              variant === "segmented"
                ? selected
                  ? "bg-v2-surface text-v2-fg shadow-sm"
                  : "text-v2-fg-secondary hover:text-v2-fg v2-interaction-transition"
                : selected
                  ? "bg-v2-selected text-v2-on-selected"
                  : "bg-v2-inset text-v2-fg hover:bg-v2-filled-hover v2-interaction-transition",
              option.className,
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={selected}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        );
      })}
    </fieldset>
  );
}

export function PickupBasisPanel({
  value,
  initialValue,
  onChange,
}: {
  value: PyroxenePickupChance;
  // The basis the page loaded with. A deprecated basis in use then stays offered for the visit,
  // so switching away by mistake can be undone.
  initialValue: PyroxenePickupChance;
  onChange: (value: PyroxenePickupChance) => void;
}) {
  const t = messages[useSiteLanguage()];
  const shortLabels = usePickupBasisShortLabels();
  const basisOptions = getOfferedPickupChanceOptions([value, initialValue]).map((option) => ({
    value: option.value,
    label: shortLabels[option.value],
  }));
  // Each basis is explained in the calculation method dialog, opened from the panel header.
  return <SegmentedChoice label={t.basis} options={basisOptions} value={value} onChange={onChange} />;
}

/** Opens the calculation method dialog from the basis panel header. */
export function CalculationMethodButton({ onClick }: { onClick: () => void }) {
  const t = messages[useSiteLanguage()];
  return (
    <Button size="sm" onClick={onClick}>
      <InformationCircleIcon className="size-3.5" aria-hidden="true" />
      {t.method}
    </Button>
  );
}

export function CalculationMethodDialog({
  open,
  onClose,
  assumptions,
}: {
  open: boolean;
  onClose: () => void;
  assumptions: PyroxeneCalculationAssumptions;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const rule = assumptions.recruitmentRule;
  const ruleLabel = getPyroxeneRuleLabel(rule, language);
  return (
    <PlannerDialog open={open} title={t.methodDialogTitle} onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm break-keep">
        <section className="flex flex-col gap-1">
          <h3 className="font-semibold text-v2-fg">
            {t.ruleTitle}
            {ruleLabel ? <span className="ml-1.5 text-xs font-medium text-v2-accent">{ruleLabel}</span> : null}
          </h3>
          <div className="flex flex-col gap-1 text-v2-fg-secondary">
            {rule.kind === "none" ? <p>{t.noPickup}</p> : null}
            {rule.kind === "mixed" ? (
              <p>
                <ForeignText>{t.mixedFrom({ eventName: rule.firstReworkEventName })}</ForeignText>
              </p>
            ) : null}
            {rule.kind === "legacy" || rule.kind === "mixed" ? <p>{t.legacyRule}</p> : null}
            {rule.kind === "rework" || rule.kind === "mixed" ? <p>{t.reworkRule}</p> : null}
          </div>
        </section>
        <section className="flex flex-col gap-1">
          <h3 className="font-semibold text-v2-fg">{t.basis}</h3>
          <ul className="flex flex-col gap-1.5 text-v2-fg-secondary">
            {getOfferedPickupChanceOptions([assumptions.pickupChance], language).map(
              ({ value, label, description }) => (
                <li key={value}>
                  <span className="font-medium text-v2-fg">{label}</span>
                  {value === assumptions.pickupChance ? (
                    <span className="ml-1.5 text-xs text-v2-accent">{t.inUse}</span>
                  ) : null}
                  <span className="block text-xs">{description}</span>
                </li>
              ),
            )}
          </ul>
          <p className="text-v2-fg-secondary">{t.targets}</p>
        </section>
        <section className="flex flex-col gap-1">
          <h3 className="font-semibold text-v2-fg">{t.rangeTitle}</h3>
          <p className="text-v2-fg-secondary">{assumptions.showsRange ? t.range : t.noRange}</p>
        </section>
        <section className="flex flex-col gap-1">
          <h3 className="font-semibold text-v2-fg">{t.perksTitle}</h3>
          <div className="flex flex-col gap-1 text-v2-fg-secondary">
            {assumptions.recruitmentPerks ? (
              <p>{t.perks({ thresholds: RECRUITMENT_PERK_TEN_PULL_THRESHOLDS.join(", ") })}</p>
            ) : null}
            {assumptions.freeRecruitment ? <p>{t.freeRecruitment}</p> : null}
            {!assumptions.recruitmentPerks && !assumptions.freeRecruitment ? <p>{t.noPerks}</p> : null}
          </div>
        </section>
      </div>
    </PlannerDialog>
  );
}
