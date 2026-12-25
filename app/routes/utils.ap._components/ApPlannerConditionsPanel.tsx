import type { ApPlannerState } from "~/domain/ap-planner";
import { cafeProduction, comfortMaximum, formatCafeApPerHour, maxApForAccountLevel } from "~/domain/ap-planner";
import { PanelActionRow, PanelBody } from "~/components/primitives";
import { calculateDailyApChargePyroxene } from "~/domain/pyroxene-sources";
import type { PyroxenePlannerOptions } from "~/domain/pyroxene-planner";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { messages } from "~/messages/ap-planner/ap-planner-conditions-panel";

type Props = {
  state: ApPlannerState;
  options: PyroxenePlannerOptions;
  apPackageSummary: string;
};

export default function ApPlannerConditionsPanel({ state, options, apPackageSummary }: Props) {
  const language = useSiteLanguage();
  const t = messages[language];
  const formatNumber = (value: number) => value.toLocaleString(NUMBER_LOCALES[language]);
  const tacticalApShopCount = state.tacticalApShopCount ?? 0;
  const cafeSummary =
    state.cafeRank === null
      ? t.missing
      : t.cafeSummary({
          rank: state.cafeRank,
          storage: String(cafeProduction(state.cafeRank, state.comfort).storageMax),
        });
  const effectiveComfort = state.cafeRank === null ? null : (state.comfort ?? comfortMaximum(state.cafeRank));
  const comfortSummary =
    state.cafeRank === null || effectiveComfort === null
      ? t.cafeRankNeeded
      : t.comfortSummary({
          comfort: formatNumber(effectiveComfort),
          max: formatNumber(comfortMaximum(state.cafeRank)),
          perHour: String(formatCafeApPerHour(state.cafeRank, effectiveComfort)),
        });

  return (
    <PanelBody>
      <div className="space-y-0.5">
        <PanelActionRow
          title={t.accountLevel}
          description={
            state.accountLevel === null
              ? t.missing
              : t.accountSummary({ level: state.accountLevel, maxAp: maxApForAccountLevel(state.accountLevel) })
          }
          actions={null}
          className="rounded-md px-1.5"
        />
        <PanelActionRow title={t.cafeRank} description={cafeSummary} actions={null} className="rounded-md px-1.5" />
        <PanelActionRow title={t.comfort} description={comfortSummary} actions={null} className="rounded-md px-1.5" />
        <PanelActionRow
          title={t.tactical}
          description={
            tacticalApShopCount === 0
              ? t.noPurchase
              : t.tacticalSummary({ count: tacticalApShopCount, ap: tacticalApShopCount * 90 })
          }
          actions={null}
          className="rounded-md px-1.5"
        />
        <PanelActionRow
          title={t.apPackage}
          description={apPackageSummary}
          actions={
            <Link
              className="shrink-0 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
              to="/utils/pyroxene"
            >
              {t.pyroxenePlanner}
            </Link>
          }
          className="rounded-md px-1.5"
        />
        <PanelActionRow
          title={t.dailyRefill}
          description={t.refillSummary({
            count: options.consumption.apChargeCount,
            pyroxene: formatNumber(calculateDailyApChargePyroxene(options.consumption.apChargeCount)),
            exceptions: options.consumption.apChargeExceptions.length,
          })}
          actions={null}
          className="rounded-md px-1.5"
        />
      </div>
    </PanelBody>
  );
}

export function ApPlannerConditionsPanelContent({
  ready,
  loading,
  ...panelProps
}: Props & { ready: boolean; loading: boolean }) {
  const t = messages[useSiteLanguage()];
  if (ready) return <ApPlannerConditionsPanel {...panelProps} />;
  if (loading) {
    return (
      <div role="status" aria-label={t.loading}>
        <span className="sr-only">{t.loading}</span>
        <PanelBody>
          <div className="space-y-0.5">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div
                key={row}
                aria-hidden="true"
                className="flex min-h-8 items-center gap-2 rounded-md px-1.5 py-1.5 lg:min-h-7 lg:gap-1.5"
              >
                <div className="min-w-0 grow space-y-0.5">
                  <div className="h-5 w-24 rounded bg-muted" />
                  <div className="h-4 w-40 max-w-full rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        </PanelBody>
      </div>
    );
  }
  return (
    <p role="status" className="text-sm text-destructive">
      {t.loadFailed}
    </p>
  );
}
