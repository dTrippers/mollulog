import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Select } from "~/components/v2/primitives/Select";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { Defense } from "~/graphql/graphql";
import type { UtcIsoString } from "~/lib/date-time";
import type { RaidStatistics } from "~/lib/ranks/stats";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import type { RaidScheduleListItem } from "~/models/raid";
import { formatTierLabel, TIER_COLORS } from "./raidTierVisual";
import { buildStudentRaidUsageChartData, getRaidDetailPath, type StudentRaidUsageDefenseFilter } from "./StudentRaidUsageChartModel";

const StudentRaidUsageBarChart = lazy(() => import("./StudentRaidUsageBarChart"));

type StudentRaidUsageChartProps = {
  releaseAt: UtcIsoString | null;
  raids: RaidScheduleListItem[];
  statistics: RaidStatistics[];
  title?: string | null;
};

const messages = defineMessages({
  ko: {
    all: "전체",
    title: "역대 편성 횟수",
    empty: "표시할 총력전/대결전 통계가 없어요",
    label: "역대 편성 통계",
    defenseType: "방어 타입",
    chartLabel: "총력전·대결전 시즌별 편성 횟수 차트",
    legend: "성급 범례",
    caption: "총력전·대결전 시즌별 편성 횟수",
    season: "시즌",
    own: "모집",
    assist: "조력",
  },
  en: {
    all: "All",
    title: "Entries by Season",
    empty: "No Total Assault or Grand Assault stats to show.",
    label: "Usage History",
    defenseType: "Defense Type",
    chartLabel: "Chart of entries in each Total Assault and Grand Assault season",
    legend: "Star level legend",
    caption: "Entries in each Total Assault and Grand Assault season",
    season: "Season",
    own: "Own",
    assist: "Assist",
  },
});

const DEFENSE_FILTER_TYPES = [Defense.Light, Defense.Heavy, Defense.Special, Defense.Elastic] as const;

export default function StudentRaidUsageChart({ releaseAt, raids, statistics, title }: StudentRaidUsageChartProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const terms = gameTerms[language];
  const heading = title === undefined ? t.title : title;
  const defenseFilters: Array<{ value: StudentRaidUsageDefenseFilter; label: string }> = [
    { value: "all", label: t.all },
    ...DEFENSE_FILTER_TYPES.map((value) => ({ value, label: terms.defenseType[value] })),
  ];
  const [selectedDefenseType, setSelectedDefenseType] = useState<StudentRaidUsageDefenseFilter>("all");
  const chartRootRef = useRef<HTMLDivElement>(null);
  const chartData = useMemo(
    () => buildStudentRaidUsageChartData({ releaseAt, raids, statistics, selectedDefenseType }),
    [releaseAt, raids, statistics, selectedDefenseType],
  );
  const yAxisMax = Math.max(24000, Math.ceil(chartData.yAxisMax / 8000) * 8000);
  const yAxisTicks = Array.from({ length: yAxisMax / 8000 + 1 }, (_, index) => index * 8000);
  const barTierKeys = chartData.tierKeys.filter((key) => chartData.rows.some((row) => row[key as `tier${number}`] > 0));
  const emptyCopy = t.empty;
  // With a defense type chosen, an empty result keeps the select, so the Sensei can go back to another type or 전체.
  const filteredOut = chartData.rows.length === 0 && selectedDefenseType !== "all";
  if (chartData.rows.length === 0 && !filteredOut) {
    return <p className="rounded-lg bg-v2-surface p-v2-block-p text-sm leading-[1.43] text-v2-fg-secondary">{emptyCopy}</p>;
  }

  return (
    <section aria-label={heading ?? t.label}>
      {heading ? <div className="mb-2 flex min-h-7 items-center"><h3 className="text-base leading-[1.4] font-semibold text-v2-fg" style={{ fontFamily: 'Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Roboto, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' }}>{heading}</h3></div> : null}
      <div className="rounded-lg bg-v2-surface p-v2-block-p">
        <div ref={chartRootRef} className="relative">
        <div className="mb-[10px] flex items-center justify-end gap-2">
          <span className="text-xs leading-[1.43] text-v2-fg-tertiary" aria-hidden="true">{t.defenseType}</span>
          <Select label={t.defenseType} value={selectedDefenseType} options={defenseFilters} onChange={setSelectedDefenseType} className="[&>select]:!h-8 [&>select]:!min-h-8 [&>select]:!py-0" />
        </div>
        {filteredOut ? (
          <div className="flex h-30 items-center justify-center rounded-md bg-v2-canvas">
            <p className="text-sm leading-[1.43] text-v2-fg-secondary">{emptyCopy}</p>
          </div>
        ) : (
        <>
        <section className="relative w-full overflow-visible" aria-label={t.chartLabel}>
          <Suspense fallback={<div className="h-[226px] w-full" />}>
            <StudentRaidUsageBarChart chartData={chartData} tierKeys={barTierKeys} yAxisMax={yAxisMax} yAxisTicks={yAxisTicks} chartRootRef={chartRootRef} />
          </Suspense>
        </section>
        <ul aria-label={t.legend} className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs leading-[1.43] text-v2-fg-secondary">
          {chartData.tierKeys.map((key) => <li key={key} className="inline-flex items-center gap-[5px]"><span className="size-2 rounded-[2px]" style={{ backgroundColor: TIER_COLORS[key] }} />{formatTierLabel(key, language)}</li>)}
        </ul>
        <div className="relative max-w-full overflow-hidden focus-within:overflow-x-auto">
          <table className="sr-only focus-within:not-sr-only focus-within:mt-2 focus-within:w-full focus-within:min-w-max border-separate border-spacing-0 bg-v2-surface text-sm leading-[1.43] text-v2-fg">
            <caption className="px-3 py-2 text-left font-semibold">{t.caption}</caption>
            <thead>
              <tr>
                <th scope="col" className="min-w-64 border-b border-v2-divider px-3 py-2 text-left font-semibold whitespace-nowrap">{t.season}</th>
                <th scope="col" className="border-b border-v2-divider px-3 py-2 text-right font-semibold whitespace-nowrap">{t.all}</th>
                <th scope="col" className="border-b border-v2-divider px-3 py-2 text-right font-semibold whitespace-nowrap">{t.own}</th>
                <th scope="col" className="border-b border-v2-divider px-3 py-2 text-right font-semibold whitespace-nowrap">{t.assist}</th>
                {chartData.tierKeys.map((key) => <th key={key} scope="col" className="border-b border-v2-divider px-3 py-2 text-right font-semibold whitespace-nowrap">{formatTierLabel(key, language)}</th>)}
              </tr>
            </thead>
            <tbody>{chartData.rows.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="min-w-64 border-b border-v2-divider px-3 py-2 text-left font-medium whitespace-nowrap">
                  <Link to={getRaidDetailPath(row)}>{terms.raidType[row.raidType]} #{row.seasonIndex} · {row.bossName === null ? null : <>{row.bossNameLang ? <span lang={row.bossNameLang}>{row.bossName}</span> : row.bossName} · </>}{terms.defenseType[row.defenseType]}</Link>
                </th>
                <td className="border-b border-v2-divider px-3 py-2 text-right tabular-nums whitespace-nowrap">{row.totalCount.toLocaleString(NUMBER_LOCALES[language])}</td>
                <td className="border-b border-v2-divider px-3 py-2 text-right tabular-nums whitespace-nowrap">{row.slotCount.toLocaleString(NUMBER_LOCALES[language])}</td>
                <td className="border-b border-v2-divider px-3 py-2 text-right tabular-nums whitespace-nowrap">{row.assistCount.toLocaleString(NUMBER_LOCALES[language])}</td>
                {chartData.tierKeys.map((key) => <td key={key} className="border-b border-v2-divider px-3 py-2 text-right tabular-nums whitespace-nowrap">{(row[key as `tier${number}`] ?? 0).toLocaleString(NUMBER_LOCALES[language])}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
        </>
        )}
        </div>
      </div>
    </section>
  );
}
