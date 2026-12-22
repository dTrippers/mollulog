import { useState } from "react";
import { OddsCurve } from "~/components/v2/features/recruitment-simulator/OddsCharts";
import { formatProbability } from "~/components/v2/features/recruitment-simulator/simulator-format";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { RangeSlider } from "~/components/v2/primitives/RangeSlider";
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
  const [pulls, setPulls] = useState(GUIDE_NEED_DEFAULT_PULLS);
  const need = getGuideRecruitmentNeed(pulls);
  const probabilityText = need.certain ? "확정" : formatProbability(need.probability);
  const outcome = need.certain ? "픽업 학생 확정" : `픽업 학생을 모집할 확률 ${probabilityText}`;
  return (
    <GuideQuestion id={id} title={title}>
      <p className={guideProseClassName}>
        스택 0에서 시작해 픽업 학생 한 명을 모집할 확률과, 그때까지 필요한 재화입니다.
      </p>
      <div className={cn(guidePanelClassName, "mt-4 p-4 @min-[34rem]/guide:p-5")}>
        <div className="flex items-baseline justify-between gap-4 tabular-nums">
          <p className="text-2xl leading-tight font-bold text-v2-fg @min-[34rem]/guide:text-3xl">{need.pulls}회 모집</p>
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
          ariaLabel={`모집 횟수별 픽업 학생을 모집할 확률. ${need.pulls}회 모집하면 ${outcome}`}
        />
        <div className={SLIDER_ALIGNMENT_CLASS_NAME}>
          <RangeSlider
            label="모집 횟수"
            hideLabel
            showValue={false}
            valueSuffix="회"
            min={0}
            max={getGuideNeedAxisMax()}
            step={GUIDE_NEED_PULL_STEP}
            value={need.pulls}
            aria-valuetext={`${need.pulls}회 모집, ${outcome}`}
            onChange={setPulls}
          />
        </div>
        <ul className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 tabular-nums">
          <li className="flex items-center gap-2">
            <ResourceThumb
              itemUid={PYROXENE_RESOURCE_UIDS.pyroxene}
              resourceType={ResourceTypeEnum.Currency}
              name="청휘석"
              size="drop"
              bare
            />
            <span className="text-xl font-semibold text-v2-fg">{need.pyroxene.toLocaleString("ko-KR")}</span>
          </li>
          {need.tickets > 0 ? (
            <li className="flex items-center gap-2">
              <ResourceThumb itemUid={PYROXENE_RESOURCE_UIDS.tenTimeTicket} name="10회 모집 티켓" size="drop" bare />
              <span className="text-xl font-semibold text-v2-fg">{need.tickets}장</span>
            </li>
          ) : null}
        </ul>
        <p className="mt-2 text-[0.8125rem] leading-normal break-keep text-v2-fg-tertiary">
          마일리지 보상으로 받은 10회 모집 티켓을 즉시 사용한 기준입니다.
        </p>
      </div>
      {footer}
    </GuideQuestion>
  );
}
