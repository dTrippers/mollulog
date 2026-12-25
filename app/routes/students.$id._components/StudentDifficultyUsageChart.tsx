import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { formatUsagePercent } from "./formatUsagePercent";
import type { StudentDifficultyUsage } from "./StudentDifficultyUsageModel";
import { UsageBarList, UsageChartCard } from "./UsageBarChart";

const messages = defineMessages({
  ko: { title: "난이도별 출전 비율", empty: "출전 기록이 부족해요" },
  en: { title: "Usage by Difficulty", empty: "Not enough entries yet." },
});

export default function StudentDifficultyUsageChart({
  rows,
  loading,
  failed = false,
  onRetry,
}: {
  rows: StudentDifficultyUsage[];
  loading: boolean;
  failed?: boolean;
  onRetry?: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <UsageChartCard title={t.title} loading={loading} failed={failed} onRetry={onRetry} empty={rows.length === 0} emptyText={t.empty}>
      <UsageBarList
        variant="difficulty"
        rows={rows}
        getKey={(row) => row.difficulty}
        getRatio={(row) => row.usageRate}
        renderLabel={(row) => gameTerms[language].difficulty[row.difficulty] ?? row.difficulty}
        getBarStyle={() => ({ backgroundColor: "var(--v2-accent)" })}
        renderValue={(row) => {
          const share = <strong className="font-medium text-v2-fg">{formatUsagePercent(row.usageRate, language)}</strong>;
          return language === "en" ? <>{share} of {row.sampleSize.toLocaleString(NUMBER_LOCALES[language])}</> : <>{row.sampleSize.toLocaleString(NUMBER_LOCALES[language])}회 중 {share} 사용</>;
        }}
      />
    </UsageChartCard>
  );
}
