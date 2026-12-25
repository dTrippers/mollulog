import { HeartIcon, ShoppingBagIcon } from "@heroicons/react/16/solid";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { PlannerPeriod } from "~/domain/integrated-planner";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { plannerCalendarMessages } from "./planner-calendar-messages";

const messages = defineMessages({ ko: { legend: "계획 표시 범례" }, en: { legend: "Plan mark legend" } });

export type PlannerPlanMarkState = { recruitment: boolean; shop: boolean };

const RECRUITMENT_ICON_CLASS = "text-rose-500 dark:text-rose-400";
const SHOP_ICON_CLASS = "text-sky-500 dark:text-sky-400";

/** Shop plans attach to the event itself (or its shop period), never to recruitment or raid rows. */
export function plannerPlanMarkState(
  period: PlannerPeriod,
  shopPlannedEventUids: ReadonlySet<string>,
): PlannerPlanMarkState {
  return {
    recruitment: period.hasRecruitmentPlan ?? period.isPlanned === true,
    shop:
      (period.kind === "event" || period.kind === "shop") &&
      Boolean(period.eventUid && shopPlannedEventUids.has(period.eventUid)),
  };
}

export function hasPlannerPlanMark({ recruitment, shop }: PlannerPlanMarkState): boolean {
  return recruitment || shop;
}

export function plannerPlanMarkLabels(
  { recruitment, shop }: PlannerPlanMarkState,
  language: SiteLanguage = "ko",
): string[] {
  const t = plannerCalendarMessages[language];
  return [...(recruitment ? [t.recruitmentPlan] : []), ...(shop ? [t.shopPlan] : [])];
}

export function PlannerPlanMarks({ state, className = "" }: { state: PlannerPlanMarkState; className?: string }) {
  if (!hasPlannerPlanMark(state)) return null;
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center gap-0.5 ${className}`}>
      {state.recruitment ? <HeartIcon className={`size-3.5 ${RECRUITMENT_ICON_CLASS}`} /> : null}
      {state.shop ? <ShoppingBagIcon className={`size-3.5 ${SHOP_ICON_CLASS}`} /> : null}
    </span>
  );
}

export function PlannerPlanLegend() {
  const language = useSiteLanguage();
  const t = plannerCalendarMessages[language];
  return (
    <ul aria-label={messages[language].legend} className="flex items-center gap-3 text-xs text-muted-foreground">
      <li className="inline-flex items-center gap-1">
        <HeartIcon aria-hidden="true" className={`size-3.5 ${RECRUITMENT_ICON_CLASS}`} />
        {t.recruitmentPlan}
      </li>
      <li className="inline-flex items-center gap-1">
        <ShoppingBagIcon aria-hidden="true" className={`size-3.5 ${SHOP_ICON_CLASS}`} />
        {t.shopPlan}
      </li>
    </ul>
  );
}
