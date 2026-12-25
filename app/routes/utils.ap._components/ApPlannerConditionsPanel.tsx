import type { ApPlannerState } from "~/domain/ap-planner";
import { cafeProduction, comfortMaximum, formatCafeApPerHour, maxApForAccountLevel } from "~/domain/ap-planner";
import { PanelActionRow, PanelBody } from "~/components/primitives";
import { calculateDailyApChargePyroxene } from "~/domain/pyroxene-sources";
import type { PyroxenePlannerOptions } from "~/domain/pyroxene-planner";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES } from "~/lib/site-language";

const messages = defineMessages({
  ko: {
    missing: "입력해주세요",
    cafeSummary: (rank: number, storage: string) => `랭크 ${rank} · 보관 최대 ${storage}`,
    cafeRankNeeded: "카페 랭크를 입력해주세요",
    comfortSummary: (comfort: string, max: string, perHour: string) => `${comfort} / ${max} · 시간당 약 ${perHour} AP`,
    accountLevel: "계정 레벨",
    accountSummary: (level: number, maxAp: number) => `${level} · 최대 AP ${maxAp}`,
    cafeRank: "카페 랭크",
    comfort: "카페 쾌적도",
    tactical: "전술 대회 AP 구매",
    noPurchase: "구매 안 함",
    tacticalSummary: (count: number, ap: number) => `하루 ${count}회 · ${ap} AP`,
    apPackage: "2주 AP 패키지",
    pyroxenePlanner: "청휘석 플래너",
    dailyRefill: "매일 AP 충전",
    refillSummary: (count: number, pyroxene: string, exceptions: number) =>
      `${count}회 · 청휘석 하루 ${pyroxene}개${exceptions > 0 ? ` · 예외 ${exceptions}건` : ""}`,
    loading: "플레이 조건을 불러오고 있어요",
    loadFailed: "플레이 조건을 불러오지 못했어요.",
  },
  en: {
    missing: "Not entered",
    cafeSummary: (rank: number, storage: string) => `Rank ${rank} · stores up to ${storage}`,
    cafeRankNeeded: "Enter your Cafe Rank",
    comfortSummary: (comfort: string, max: string, perHour: string) =>
      `${comfort} / ${max} · about ${perHour} AP per hour`,
    accountLevel: "Account Level",
    accountSummary: (level: number, maxAp: number) => `${level} · max AP ${maxAp}`,
    cafeRank: "Cafe Rank",
    comfort: "Cafe Comfort",
    tactical: "Tactical Challenge AP",
    noPurchase: "Not buying",
    tacticalSummary: (count: number, ap: number) => `${count} a day · ${ap} AP`,
    apPackage: "2-Week AP Pack",
    pyroxenePlanner: "Pyroxene Planner",
    dailyRefill: "Daily AP Refills",
    refillSummary: (count: number, pyroxene: string, exceptions: number) =>
      `${count} a day · ${pyroxene} Pyroxenes a day${exceptions > 0 ? ` · ${exceptions} ${exceptions === 1 ? "exception" : "exceptions"}` : ""}`,
    loading: "Loading your play settings",
    loadFailed: "Couldn't load your play settings.",
  },
});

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
      : t.cafeSummary(state.cafeRank, String(cafeProduction(state.cafeRank, state.comfort).storageMax));
  const effectiveComfort = state.cafeRank === null ? null : (state.comfort ?? comfortMaximum(state.cafeRank));
  const comfortSummary =
    state.cafeRank === null || effectiveComfort === null
      ? t.cafeRankNeeded
      : t.comfortSummary(
          formatNumber(effectiveComfort),
          formatNumber(comfortMaximum(state.cafeRank)),
          String(formatCafeApPerHour(state.cafeRank, effectiveComfort)),
        );

  return (
    <PanelBody>
      <div className="space-y-0.5">
        <PanelActionRow
          title={t.accountLevel}
          description={
            state.accountLevel === null
              ? t.missing
              : t.accountSummary(state.accountLevel, maxApForAccountLevel(state.accountLevel))
          }
          actions={null}
          className="rounded-md px-1.5"
        />
        <PanelActionRow title={t.cafeRank} description={cafeSummary} actions={null} className="rounded-md px-1.5" />
        <PanelActionRow title={t.comfort} description={comfortSummary} actions={null} className="rounded-md px-1.5" />
        <PanelActionRow
          title={t.tactical}
          description={
            tacticalApShopCount === 0 ? t.noPurchase : t.tacticalSummary(tacticalApShopCount, tacticalApShopCount * 90)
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
          description={t.refillSummary(
            options.consumption.apChargeCount,
            formatNumber(calculateDailyApChargePyroxene(options.consumption.apChargeCount)),
            options.consumption.apChargeExceptions.length,
          )}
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
