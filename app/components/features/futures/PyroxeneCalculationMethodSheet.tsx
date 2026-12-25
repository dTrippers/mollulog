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
import { defineMessages } from "~/lib/messages";

const messages = defineMessages({
  ko: {
    noPickup: "계산할 픽업 모집이 아직 없어요.",
    mixedFrom: (eventName: string) => `${eventName}부터 개편 후 규칙으로 계산해요.`,
    legacyRule: "개편 전 규칙에서는 200회마다 픽업 학생과 교환할 수 있다고 보고 계산해요.",
    reworkRule:
      "개편 후 규칙에서는 픽업 학생이 나오기 전까지 100회째 모집에서 50% 확률로, 200회째 모집에서 반드시 픽업 학생을 얻어요.",
    ruleTitle: "모집 규칙",
    goalTitle: "★3 학생 모집 목표",
    changeInPlanner: "청휘석 플래너에서 변경",
    change: "변경",
    inUse: "사용 중",
    entered: "이벤트에 예상 모집 횟수를 직접 입력했다면 그 횟수로 계산해요.",
    rangeTitle: "예상 범위",
    range:
      "그래프의 음영은 모집 운이 좋은 경우(상위 10%)부터 나쁜 경우(하위 10%)까지예요. 실제 결과가 이 범위를 벗어날 확률은 약 20%예요.",
    noRange: "천장 모드는 천장까지 모집하는 경우만 계산하므로 범위를 표시하지 않아요.",
    perksTitle: "모집 특전과 무료 모집",
    perks: (thresholds: string) =>
      `개편 후 규칙 모집에서는 누적 ${thresholds}회째에 받는 10회 모집권을 바로 쓴다고 보고 계산해요.`,
    freeRecruitment: "무료 모집이 있는 이벤트는 무료 모집 횟수만큼 청휘석을 덜 쓰는 것으로 계산해요.",
    noPerks: "지금 일정에는 모집 특전이나 무료 모집이 없어요.",
  },
  en: {
    noPickup: "There is no Pick-Up Recruitment to calculate yet.",
    mixedFrom: (eventName: string) => `The reworked rules apply from ${eventName}.`,
    legacyRule: "Before the rework, the calculation assumes you can exchange for the Pick-Up student every 200 pulls.",
    reworkRule:
      "After the rework, until you get the Pick-Up student, the 100th pull has a 50% chance to give them and the 200th pull always does.",
    ruleTitle: "Recruitment Rules",
    goalTitle: "★3 Student Recruitment Goal",
    changeInPlanner: "Change in the Pyroxene Planner",
    change: "Change",
    inUse: "In use",
    entered: "If you entered an expected number of pulls for an event, that number is used.",
    rangeTitle: "Likely Range",
    range:
      "The shaded area of the chart runs from good luck (top 10%) to bad luck (bottom 10%). There is about a 20% chance that the actual result falls outside it.",
    noRange: "The pity basis only calculates pulling all the way to pity, so it shows no range.",
    perksTitle: "Recruitment Perks and Free Pulls",
    perks: (thresholds: string) =>
      `With the reworked rules, the calculation assumes you use the 10-Recruitment Tickets given at ${thresholds} total pulls right away.`,
    freeRecruitment: "For events with free pulls, the calculation subtracts that many pulls' worth of Pyroxenes.",
    noPerks: "The current schedule has no recruitment perks or free pulls.",
  },
});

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
        <ForeignText>{t.mixedFrom(rule.firstReworkEventName)}</ForeignText>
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
          {assumptions.recruitmentPerks ? <p>{t.perks(RECRUITMENT_PERK_TEN_PULL_THRESHOLDS.join(", "))}</p> : null}
          {assumptions.freeRecruitment ? <p>{t.freeRecruitment}</p> : null}
          {!assumptions.recruitmentPerks && !assumptions.freeRecruitment ? <p>{t.noPerks}</p> : null}
        </div>
      </section>
    </div>
  );
}
