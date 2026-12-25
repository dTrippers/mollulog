import { useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { Defense } from "~/graphql/graphql";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { formatUsagePercent } from "./formatUsagePercent";
import type { StudentBossUsageSummary } from "./StudentDifficultyUsageModel";
import { UsageBarList, UsageChartCard } from "./UsageBarChart";

const defenseTypeColor: Record<Defense, string> = {
  light: "red",
  heavy: "yellow",
  special: "blue",
  elastic: "purple",
  composite: "green",
  normal: "grey",
};

const messages = defineMessages({
  ko: {
    title: "보스별 출전 횟수",
    empty: "출전 기록이 부족해요",
    times: (count: string) => `${count}회`,
    collapse: "접기",
    showMore: (count: number) => `+${count}개 더 보기`,
  },
  en: {
    title: "Entries by Boss",
    empty: "Not enough entries yet.",
    times: (count: string) => count,
    collapse: "Show less",
    showMore: (count: number) => `Show ${count} more`,
  },
});

function formatDefenseTypeSetLabel(defenseTypes: Defense[], language: SiteLanguage) {
  const labels = gameTerms[language].defenseType;
  if (defenseTypes.length <= 1) return labels[defenseTypes[0]] ?? "";
  return defenseTypes.map((type, index) => {
    const label = labels[type];
    // The Korean labels share their last word, which only the last one keeps.
    return index === defenseTypes.length - 1 ? label : label.replace(/장갑$/, "");
  }).join("/");
}

export default function StudentBossUsageChart({
  summary,
  loading,
  failed = false,
  onRetry,
}: {
  summary: StudentBossUsageSummary | null;
  loading: boolean;
  failed?: boolean;
  onRetry?: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const [expanded, setExpanded] = useState(false);
  const rows = summary?.rows ?? [];
  const visibleRows = expanded ? rows : rows.slice(0, 6);
  const hiddenCount = rows.length - visibleRows.length;
  return (
    <UsageChartCard title={t.title} loading={loading} failed={failed} onRetry={onRetry} empty={!summary || summary.totalScopeCount === 0 || rows.length === 0} emptyText={t.empty}>
      <UsageBarList
        variant="boss"
        rows={visibleRows}
        getKey={(row) => row.key}
        getRatio={(row) => row.usageRate}
        renderLabel={(row) => <span lang={row.bossNameLang} className="truncate">{row.bossName}</span>}
        renderSubLabel={(row) => (
          <>
            {row.defenseTypes[0] ? <span aria-hidden="true" className={`h-3 w-0.5 rounded-full bg-v2-attr-${defenseTypeColor[row.defenseTypes[0]]}`} /> : null}
            {gameTerms[language].terrain[row.terrain]} · {formatDefenseTypeSetLabel(row.defenseTypes, language)}
          </>
        )}
        getBarStyle={(row) => (row.defenseTypes[0] ? { backgroundColor: `var(--v2-attr-${defenseTypeColor[row.defenseTypes[0]]})` } : {})}
        renderValue={(row) => `${formatUsagePercent(row.usageRate, language)} · ${t.times(row.usageCount.toLocaleString(NUMBER_LOCALES[language]))}`}
      />
      {hiddenCount > 0 || expanded ? (
        <button type="button" className="mt-1.5 inline-flex min-h-7 items-center rounded-md px-2 text-xs leading-[1.43] font-medium text-v2-fg-secondary hover:bg-v2-hover v2-interaction-transition" onClick={() => setExpanded((current) => !current)}>
          {expanded ? t.collapse : t.showMore(hiddenCount)}
        </button>
      ) : null}
    </UsageChartCard>
  );
}
