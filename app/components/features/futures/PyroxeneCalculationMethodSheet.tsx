import { CheckIcon } from "@heroicons/react/24/solid";
import { Button } from "~/components/primitives";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  getOfferedPickupChanceOptions,
  getPyroxeneRuleLabel,
  type PyroxeneCalculationAssumptions,
  RECRUITMENT_PERK_TEN_PULL_THRESHOLDS,
} from "~/domain/pyroxene-assumptions";
import { messages } from "~/messages/planner-import/pyroxene-calculation-method-sheet";

type PyroxeneCalculationMethodContentProps = {
  assumptions: PyroxeneCalculationAssumptions;
  showRange: boolean;
  onChangePickupChance?: () => void;
  changePickupChanceTo?: string;
};

function RuleDescriptions({ rule }: { rule: PyroxeneCalculationAssumptions["recruitmentRule"] }) {
  const t = messages[useSiteLanguage()];
  if (rule.kind === "none") return <p>{t.noPickup}</p>;
  if (rule.kind === "legacy") return <p>{t.legacyRule}</p>;
  if (rule.kind === "rework") return <p>{t.reworkRule}</p>;
  return (
    <>
      <p>
        <ForeignText>{t.mixedFrom({ eventName: rule.firstReworkEventName })}</ForeignText>
      </p>
      <p>{t.legacyRule}</p>
      <p>{t.reworkRule}</p>
    </>
  );
}

export function PyroxeneCalculationMethodContent({
  assumptions,
  showRange,
  onChangePickupChance,
  changePickupChanceTo,
}: PyroxeneCalculationMethodContentProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const ruleLabel = getPyroxeneRuleLabel(assumptions.recruitmentRule, language);

  return (
    <div className="space-y-5 break-keep pb-4 text-sm">
      <section className="space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-1.5">
          <h3 className="font-semibold">{t.ruleTitle}</h3>
          {ruleLabel ? <span className="whitespace-nowrap text-xs font-medium text-primary">{ruleLabel}</span> : null}
        </div>
        <div className="space-y-1 text-muted-foreground">
          <RuleDescriptions rule={assumptions.recruitmentRule} />
        </div>
      </section>

      <section className="space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-semibold">{t.goalTitle}</h3>
          {changePickupChanceTo ? (
            <Button
              text={t.changeInPlanner}
              to={changePickupChanceTo}
              size="xs"
              variant="default"
              className="shrink-0"
            />
          ) : (
            <Button text={t.change} onClick={onChangePickupChance} size="xs" variant="default" className="shrink-0" />
          )}
        </div>
        <ul className="space-y-2 text-muted-foreground">
          {getOfferedPickupChanceOptions([assumptions.pickupChance], language).map(
            ({ label, value, description: optionDescription }) => {
              const selected = value === assumptions.pickupChance;
              return (
                <li key={value} aria-current={selected ? "true" : undefined} className="flex items-start gap-2">
                  <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
                    {selected ? <CheckIcon className="size-4 text-primary" aria-hidden="true" /> : null}
                  </span>
                  <span className="min-w-0 space-y-0.5">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-medium text-foreground">{label}</span>
                      {selected ? <span className="text-xs text-primary">{t.inUse}</span> : null}
                    </span>
                    <span className="block text-xs text-muted-foreground">{optionDescription}</span>
                  </span>
                </li>
              );
            },
          )}
        </ul>
        <p className="text-muted-foreground">{t.entered}</p>
      </section>

      {showRange ? (
        <section className="space-y-1">
          <h3 className="font-semibold">{t.rangeTitle}</h3>
          <p className="text-muted-foreground">{assumptions.showsRange ? t.range : t.noRange}</p>
        </section>
      ) : null}

      <section className="space-y-1">
        <h3 className="font-semibold">{t.perksTitle}</h3>
        <div className="space-y-1 text-muted-foreground">
          {assumptions.recruitmentPerks ? (
            <p>{t.perks({ thresholds: RECRUITMENT_PERK_TEN_PULL_THRESHOLDS.join(", ") })}</p>
          ) : null}
          {assumptions.freeRecruitment ? <p>{t.freeRecruitment}</p> : null}
          {!assumptions.recruitmentPerks && !assumptions.freeRecruitment ? <p>{t.noPerks}</p> : null}
        </div>
      </section>
    </div>
  );
}
