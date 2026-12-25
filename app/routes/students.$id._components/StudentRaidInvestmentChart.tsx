import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { formatTierKey, formatTierLabel, TIER_COLORS } from "./raidTierVisual";
import type { StudentRaidInvestment } from "./StudentRaidSummaryModel";
import { UsageBarLegendHighlight, UsageBarList, UsageChartCard } from "./UsageBarChart";

type InvestmentChartRow = { id: string; tier: number; includedTiers: number[]; count: number; ratio: number };

const messages = defineMessages({
  ko: {
    title: "성장도별 출전 비율",
    empty: "모집 편성 기록이 없어요.",
    includesFive: "5성 포함",
    orLower: "이하",
    myStudent: "내 학생",
    myGrowth: "내 학생 성장도",
    times: (count: string) => `${count}회`,
    weapon: "고유무기",
    mostCommon: (label: string) => `${label}로 가장 많이 출전`,
    fiveOrWeapon: "고유 ★1",
    threeOrLower: "★3 이하",
    needsHigh: "높은 성장이 필요해요",
    needsSome: "적당한 성장이 필요해요",
    needsLittle: "성장도가 낮아도 충분해요",
  },
  en: {
    title: "Usage by Growth",
    empty: "No entries with an owned copy.",
    includesFive: "incl. 5★",
    orLower: "or lower",
    myStudent: "My student",
    myGrowth: "My student's growth",
    times: (count: string) => count,
    weapon: "Exclusive Weapon",
    mostCommon: (label: string) => `Most used at ${label}`,
    fiveOrWeapon: "Exclusive Weapon 1",
    threeOrLower: "★3 or lower",
    needsHigh: "Needs high growth",
    needsSome: "Needs moderate growth",
    needsLittle: "Low growth is enough",
  },
});

export default function StudentRaidInvestmentChart({ investment, signedIn }: { investment: StudentRaidInvestment; signedIn: boolean }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const rows = buildInvestmentRows(investment);
  const insight = getInvestmentInsight(rows, language);
  const myTier = signedIn ? investment.myTier : null;
  const isMyTierRow = (row: InvestmentChartRow) => myTier !== null && row.includedTiers.includes(myTier);
  return (
    <UsageChartCard title={t.title} empty={investment.ownCount === 0} emptyText={t.empty}>
      <UsageBarList
        variant="investment"
        rows={rows}
        getKey={(row) => row.id}
        getRatio={(row) => row.ratio}
        renderLabel={(row) => <TierBadge tier={row.tier} />}
        renderDescription={(row) => row.id === "tier-5-and-unique-1" ? t.includesFive : row.id === "tier-3-or-lower" ? t.orLower : null}
        isHighlighted={isMyTierRow}
        highlightLabel={t.myStudent}
        renderValue={(row) => <><strong className="font-medium text-v2-fg">{formatPercent(row.ratio)}</strong> · {t.times(row.count.toLocaleString(NUMBER_LOCALES[language]))}</>}
        getBarStyle={(row) => ({ backgroundColor: TIER_COLORS[formatTierKey(row.tier)] })}
      />
      {rows.some(isMyTierRow) ? <UsageBarLegendHighlight>{t.myGrowth}</UsageBarLegendHighlight> : null}
      {insight ? <p className="mt-3 border-t border-v2-divider pt-[10px] text-[13px] leading-[1.43] text-v2-fg-secondary"><span className="font-semibold text-v2-fg">{insight.label}</span> · {insight.description}</p> : null}
    </UsageChartCard>
  );
}

function buildInvestmentRows(investment: StudentRaidInvestment): InvestmentChartRow[] {
  const tier5AndUnique1 = investment.distribution.filter(({ tier }) => tier === 5 || tier === 6);
  const tier3OrLower = investment.distribution.filter(({ tier }) => tier <= 3);
  return [
    ...investment.distribution.filter(({ tier }) => tier > 6).sort((a, b) => b.tier - a.tier).map(({ tier, count, ratio }) => ({ id: `tier-${tier}`, tier, includedTiers: [tier], count, ratio })),
    { id: "tier-5-and-unique-1", tier: 6, includedTiers: [5, 6], count: tier5AndUnique1.reduce((sum, row) => sum + row.count, 0), ratio: tier5AndUnique1.reduce((sum, row) => sum + row.ratio, 0) },
    ...investment.distribution.filter(({ tier }) => tier === 4).map(({ tier, count, ratio }) => ({ id: `tier-${tier}`, tier, includedTiers: [tier], count, ratio })),
    { id: "tier-3-or-lower", tier: 3, includedTiers: [1, 2, 3], count: tier3OrLower.reduce((sum, row) => sum + row.count, 0), ratio: tier3OrLower.reduce((sum, row) => sum + row.ratio, 0) },
  ];
}

function TierBadge({ tier }: { tier: number }) {
  const t = messages[useSiteLanguage()];
  return tier > 5
    ? <span className="inline-flex items-center gap-1"><img className="size-3.5 shrink-0" src="/icons/exclusive_weapon.png" alt={t.weapon} /><span className="tabular-nums">{tier - 5}</span></span>
    : <span className="inline-flex items-center gap-0"><span aria-hidden="true">★</span><span className="tabular-nums">{tier}</span></span>;
}

function formatPercent(value: number) { return `${Math.round(value * 100)}%`; }

function getInvestmentInsight(rows: InvestmentChartRow[], language: SiteLanguage) {
  const topRow = rows.filter((row) => row.count > 0).sort((a, b) => b.count - a.count || b.tier - a.tier)[0];
  if (!topRow) return null;
  return { label: messages[language].mostCommon(formatInvestmentRowLabel(topRow, language)), description: getInvestmentDescription(topRow.tier, language) };
}

function formatInvestmentRowLabel(row: InvestmentChartRow, language: SiteLanguage) {
  if (row.id === "tier-5-and-unique-1") return messages[language].fiveOrWeapon;
  if (row.id === "tier-3-or-lower") return messages[language].threeOrLower;
  return formatTierLabel(row.tier, language);
}

function getInvestmentDescription(tier: number, language: SiteLanguage) {
  const t = messages[language];
  if (tier >= 7) return t.needsHigh;
  if (tier >= 5) return t.needsSome;
  return t.needsLittle;
}
