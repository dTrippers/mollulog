import { useState } from "react";
import { OddsCurve } from "~/components/v2/features/recruitment-simulator/OddsCharts";
import { formatProbability } from "~/components/v2/features/recruitment-simulator/simulator-format";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { RangeSlider } from "~/components/v2/primitives/RangeSlider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { PYROXENE_RESOURCE_UIDS } from "~/domain/pyroxene-sources";
import {
  GUIDE_NEED_DEFAULT_PULLS,
  GUIDE_NEED_PULL_STEP,
  getGuideNeedAxisMax,
  getGuideNeedOdds,
  getGuideRecruitmentNeed,
} from "~/domain/recruitment-guide";
import { ResourceTypeEnum } from "~/graphql/graphql";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { GuideQuestion, guidePanelClassName, guideProseClassName } from "./GuideQuestion";

const messages = defineMessages({
  ko: {
    intro: "스택 0에서 시작해 픽업 학생 한 명을 모집할 확률과, 그때까지 필요한 재화입니다.",
    certain: "확정",
    outcomeCertain: "픽업 학생 확정",
    outcomeChance: (probability: string) => `픽업 학생을 모집할 확률 ${probability}`,
    recruits: (pulls: number) => `${pulls}회 모집`,
    chart: (pulls: number, outcome: string) => `모집 횟수별 픽업 학생을 모집할 확률. ${pulls}회 모집하면 ${outcome}`,
    slider: "모집 횟수",
    sliderSuffix: "회",
    valueText: (recruits: string, outcome: string) => `${recruits}, ${outcome}`,
    pyroxene: "청휘석",
    ticket: "10회 모집 티켓",
    ticketCount: (count: number) => `${count}장`,
    assumption: "마일리지 보상으로 받은 10회 모집 티켓을 즉시 사용한 기준입니다.",
  },
  en: {
    intro:
      "The chance of getting one Pick-Up student, starting from a stack of 0, and the resources you need by that point.",
    certain: "Guaranteed",
    outcomeCertain: "Pick-Up student guaranteed",
    outcomeChance: (probability: string) => `${probability} chance of getting the Pick-Up student`,
    recruits: (pulls: number) => (pulls === 1 ? "1 recruit" : `${pulls} recruits`),
    chart: (pulls: number, outcome: string) =>
      `Chance of getting the Pick-Up student by number of recruits. ${pulls} ${pulls === 1 ? "recruit" : "recruits"}: ${outcome}`,
    slider: "Number of recruits",
    sliderSuffix: " recruits",
    valueText: (recruits: string, outcome: string) => `${recruits}: ${outcome}`,
    pyroxene: "Pyroxenes",
    ticket: "10-recruit ticket",
    ticketCount: (count: number) => (count === 1 ? "1 ticket" : `${count} tickets`),
    assumption: "Assumes you use the 10-recruit tickets from mileage rewards right away.",
  },
});

// ChartMargin.left (34) and .right (10) of OddsCurve, less the slider thumb's half width (7), so the thumb sits under the
// chart's cursor.
const SLIDER_ALIGNMENT_CLASS_NAME = "pl-[27px] pr-[3px]";

// Interactive: one slider, the number of recruits. The probability and the resources are those of that many recruits
// from stack 0. It reads no other question's state.
export function CostQuestion({
  id,
  title,
  footer,
}: {
  id: string;
  title: string;
  /** The question's link to the feature that calculates it. */
  footer: React.ReactNode;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const [pulls, setPulls] = useState(GUIDE_NEED_DEFAULT_PULLS);
  const need = getGuideRecruitmentNeed(pulls);
  // formatProbability writes its smallest values in Korean, below any probability this slider's steps can reach.
  const probabilityText = need.certain ? t.certain : formatProbability(need.probability);
  const outcome = need.certain ? t.outcomeCertain : t.outcomeChance(probabilityText);
  return (
    <GuideQuestion id={id} title={title}>
      <p className={guideProseClassName}>{t.intro}</p>
      <div className={cn(guidePanelClassName, "mt-4 p-4 @min-[34rem]/guide:p-5")}>
        <div className="flex items-baseline justify-between gap-4 tabular-nums">
          <p className="text-2xl leading-tight font-bold text-v2-fg @min-[34rem]/guide:text-3xl">
            {t.recruits(need.pulls)}
          </p>
          <p className="text-2xl leading-tight font-bold text-v2-accent @min-[34rem]/guide:text-3xl">
            {probabilityText}
          </p>
        </div>
        <OddsCurve
          odds={getGuideNeedOdds()}
          axisMax={getGuideNeedAxisMax()}
          cursor={need.pulls}
          pullsMade={0}
          coloredToCursor
          height={190}
          ariaLabel={t.chart(need.pulls, outcome)}
        />
        <div className={SLIDER_ALIGNMENT_CLASS_NAME}>
          <RangeSlider
            label={t.slider}
            hideLabel
            showValue={false}
            valueSuffix={t.sliderSuffix}
            min={0}
            max={getGuideNeedAxisMax()}
            step={GUIDE_NEED_PULL_STEP}
            value={need.pulls}
            aria-valuetext={t.valueText(t.recruits(need.pulls), outcome)}
            onChange={setPulls}
          />
        </div>
        <ul className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 tabular-nums">
          <li className="flex items-center gap-2">
            <ResourceThumb
              itemUid={PYROXENE_RESOURCE_UIDS.pyroxene}
              resourceType={ResourceTypeEnum.Currency}
              name={t.pyroxene}
              size="drop"
              bare
            />
            <span className="text-xl font-semibold text-v2-fg">
              {need.pyroxene.toLocaleString(language === "en" ? "en-US" : "ko-KR")}
            </span>
          </li>
          {need.tickets > 0 ? (
            <li className="flex items-center gap-2">
              <ResourceThumb itemUid={PYROXENE_RESOURCE_UIDS.tenTimeTicket} name={t.ticket} size="drop" bare />
              <span className="text-xl font-semibold text-v2-fg">{t.ticketCount(need.tickets)}</span>
            </li>
          ) : null}
        </ul>
        <p className="mt-2 text-[0.8125rem] leading-normal break-keep text-v2-fg-tertiary">{t.assumption}</p>
      </div>
      {footer}
    </GuideQuestion>
  );
}
