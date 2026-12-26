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
import { cn } from "~/lib/utils";
import { messages } from "~/messages/guide/cost-question";
import { GuideQuestion, guidePanelClassName, guideProseClassName } from "./GuideQuestion";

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
  const outcome = need.certain ? t.outcomeCertain : t.outcomeChance({ probability: probabilityText });
  return (
    <GuideQuestion id={id} title={title}>
      <p className={guideProseClassName}>{t.intro}</p>
      <div className={cn(guidePanelClassName, "mt-4 p-4 @min-[34rem]/guide:p-5")}>
        <div className="flex items-baseline justify-between gap-4 tabular-nums">
          <p className="text-2xl leading-tight font-bold text-v2-fg @min-[34rem]/guide:text-3xl">
            {t.recruits({ pulls: need.pulls })}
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
          ariaLabel={t.chart({ pulls: need.pulls, outcome })}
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
            aria-valuetext={t.valueText({ recruits: t.recruits({ pulls: need.pulls }), outcome })}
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
              <span className="text-xl font-semibold text-v2-fg">{t.ticketCount({ count: need.tickets })}</span>
            </li>
          ) : null}
        </ul>
        <p className="mt-2 text-[0.8125rem] leading-normal break-keep text-v2-fg-tertiary">{t.assumption}</p>
      </div>
      {footer}
    </GuideQuestion>
  );
}
