import { useCallback, useMemo, useState } from "react";
import {
  Link,
  type LoaderFunctionArgs,
  type ShouldRevalidateFunctionArgs,
  useLoaderData,
  useOutletContext,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { DifficultyDot, DifficultyName, difficultyColor } from "~/components/v2/features/raids/DifficultyDot";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { raidTypeFromParam } from "~/domain/raid";
import { buildRaidPartyStudentMap, type RaidPartyStudentMap } from "~/domain/raid-party";
import {
  buildDisplayCutlines,
  compareStudentUsage,
  difficultyLabel,
  findPreviousComparableRaid,
  formatClearTimeMillisec,
  formatPercentPointDelta,
  formatShare,
  getSameBossComparableRaids,
  groupPartyCountTail,
  scoreToClearTime,
  seasonDifficulties,
  seasonScreenPath,
  studentUsageRatio,
} from "~/domain/raid-season-detail";
import type { ClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";
import { fetchRaidOverview } from "~/lib/ranks/overview";
import { fetchRangeStats, type RangeStats } from "~/lib/ranks/range-stats";
import { defineMessages } from "~/lib/messages";
import { parseSiteAddress } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import type { RaidType } from "~/models/content.d";
import { getRecruitedStudentTiers } from "~/models/recruited-student";
import { getAllStudentsMap, getStudentForms } from "~/models/student";
import { loadCrawlerRaidStatistics } from "~/views/crawler-statistics";
import { loadRaidStudentNaming } from "~/views/raid-names";
import { loadRaidChartRecordContext } from "~/views/raid-records";
import type { RaidPageContext } from "./raids.$raidType.$seasonIndex";
import RaidScoreHistogram from "./raids.$raidType.$seasonIndex._components/RaidScoreHistogram";
import { RaidSeasonFrame } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";
import { type StudentValueRow, StudentValueRows } from "./raids.$raidType.$seasonIndex._components/StudentValueRows";
import {
  MY_SCORE_STORAGE_PREFIX,
  useRaidChartMyScore,
} from "./raids.$raidType.$seasonIndex._components/use-raid-chart-my-score";
import { useRanksData } from "./raids.$raidType.$seasonIndex._components/use-ranks-data";

const messages = defineMessages({
  ko: {
    statsFailed: (message: string) => `통계를 불러오지 못했어요: ${message}`,
    statsPreparing: "통계 정보를 준비 중이에요",
    difficultyParties: "난이도 · 파티 수",
    partyStatsFailed: "파티 수 통계를 불러오지 못했어요",
    noRecords: "기록이 없어요",
    cutlines: "순위 컷라인",
    noCutlines: "컷라인 정보가 없어요",
    rank: "순위",
    score: "점수",
    clearTime: "클리어 시간",
    difficulty: "난이도",
    rankValue: (rank: number) => `${rank.toLocaleString()}위`,
    metaChanges: "메타 변화",
    usageChangeFrom: (season: string) => `${season} 대비 출전율 변화`,
    noPreviousSeason: "비교할 이전 시즌이 없어요",
    noComparableStats: "비교할 통계가 없어요",
    rising: "상승",
    falling: "하락",
    added: "신규",
    dropped: "이탈",
    none: "없어요",
    compareSeasons: "시즌 비교 →",
    coreStudents: "핵심 학생",
    usageRate: "출전율",
    noStudentStats: "학생 통계가 없어요",
    studentMeta: "학생 메타 →",
  },
  en: {
    statsFailed: (message: string) => `Couldn't load the stats: ${message}`,
    statsPreparing: "Stats aren't ready yet.",
    difficultyParties: "Difficulty and Team Count",
    partyStatsFailed: "Couldn't load team count stats.",
    noRecords: "No records.",
    cutlines: "Rank Cutoffs",
    noCutlines: "No cutoff data.",
    rank: "Rank",
    score: "Score",
    clearTime: "Clear Time",
    difficulty: "Difficulty",
    rankValue: (rank: number) => `#${rank.toLocaleString("en-US")}`,
    metaChanges: "Meta Changes",
    usageChangeFrom: (season: string) => `Usage rate vs. ${season}`,
    noPreviousSeason: "There's no earlier season to compare.",
    noComparableStats: "There are no stats to compare.",
    rising: "Rising",
    falling: "Falling",
    added: "New",
    dropped: "Dropped",
    none: "None.",
    compareSeasons: "Compare seasons →",
    coreStudents: "Key Students",
    usageRate: "Usage Rate",
    noStudentStats: "No student stats.",
    studentMeta: "Student Meta →",
  },
});

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const { env, ctx } = context.cloudflare;
  const seasonIndex = Number.parseInt(params.seasonIndex ?? "", 10);
  const [rawAllStudents, studentForms, nameStudents, sensei, crawlerStatistics] = await Promise.all([
    getAllStudentsMap(env, true),
    getStudentForms(env),
    loadRaidStudentNaming(env, parseSiteAddress(new URL(request.url).pathname).language),
    getActiveSensei(env, request),
    params.raidType && Number.isInteger(seasonIndex)
      ? loadCrawlerRaidStatistics({ env, ctx, request }, params.raidType, seasonIndex)
      : null,
  ]);
  const allStudents = nameStudents(buildRaidPartyStudentMap(rawAllStudents, studentForms));
  const [recruitedStudentTiers, myRecordContext] = sensei
    ? await Promise.all([
        getRecruitedStudentTiers(env, sensei.id),
        params.raidType && Number.isInteger(seasonIndex)
          ? loadRaidChartRecordContext(env, sensei, raidTypeFromParam(params.raidType), seasonIndex, ctx)
          : null,
      ])
    : [{}, null];

  return {
    allStudents,
    recruitedStudentTiers,
    hasRecruitedStudentData: sensei !== null,
    myRecordContext,
    crawlerStatistics,
  };
};

// The loader reads nothing from the search params, so switching the defense type does not reload it. A reload then
// could also read the record before a "내 점수" save sent at the switch lands, and show the older score.
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (!formMethod && currentUrl.pathname === nextUrl.pathname) return false;
  return defaultShouldRevalidate;
}

const CORE_STUDENT_COUNT = 4;
const META_CHANGE_COUNT = 3;

const teaserLinkClassName = v2ButtonClassName({ variant: "secondary", size: "sm", className: "mt-auto self-start" });

export default function RaidSummary() {
  const page = useOutletContext<RaidPageContext>();
  const { currentRaid, defenseType } = page;
  const jpSeasonIndex = currentRaid.jpSchedule?.seasonIndex ?? null;

  if (jpSeasonIndex === null) {
    return (
      <RaidSeasonFrame>
        <RaidUnavailableState />
      </RaidSeasonFrame>
    );
  }
  return <RaidSummaryContent page={page} season={jpSeasonIndex} key={`${jpSeasonIndex}:${defenseType}`} />;
}

function RaidSummaryContent({ page, season }: { page: RaidPageContext; season: number }) {
  const { currentRaid, allRaids, defenseType, raidPath, defenseQuery, onChartAddressChange } = page;
  const { allStudents, recruitedStudentTiers, hasRecruitedStudentData, myRecordContext, crawlerStatistics } =
    useLoaderData<typeof loader>();
  // The loader does not rerun for another defense type, so the statistics it read apply to their own only.
  const initialStatistics =
    crawlerStatistics?.season === season && crawlerStatistics.defenseType === defenseType ? crawlerStatistics : null;
  const raidType = currentRaid.raidType as RaidType;
  const language = useSiteLanguage();
  const t = messages[language];
  const raidTypes = gameTerms[language].raidType;

  const myScore = useRaidChartMyScore({
    storageKey: `${MY_SCORE_STORAGE_PREFIX}:${currentRaid.raidType}:${season}:${defenseType}`,
    context: myRecordContext,
    defenseType,
  });

  const [distribution, setDistribution] = useState<ClearTimeDistribution | null>(
    initialStatistics?.distribution ?? null,
  );
  const handleDistributionChange = useCallback((value: ClearTimeDistribution | null) => setDistribution(value), []);

  const overview = useRanksData(
    `${raidType}:${season}:${defenseType}`,
    () => fetchRaidOverview({ raidType, season, defenseType }),
    initialStatistics?.overview,
  );
  const seasonStats = useRanksData(
    `${raidType}:${season}:${defenseType}`,
    () => fetchRangeStats({ raidType, season, defenseType, topParties: 1 }),
    initialStatistics?.seasonStats,
  );

  const previousRaid = useMemo(
    () =>
      findPreviousComparableRaid(
        getSameBossComparableRaids(allRaids, currentRaid, defenseType),
        currentRaid.startAt ?? null,
        defenseType,
      ),
    [allRaids, currentRaid, defenseType],
  );
  const previousSeason = previousRaid?.jpSchedule?.seasonIndex ?? null;
  const previousStats = useRanksData(
    previousRaid && previousSeason !== null ? `${previousRaid.raidType}:${previousSeason}:${defenseType}` : null,
    () =>
      fetchRangeStats({
        raidType: previousRaid?.raidType as RaidType,
        season: previousSeason ?? 0,
        defenseType,
        topParties: 1,
      }),
    initialStatistics?.previousStats,
  );

  const clearLevels = useMemo(() => {
    const levels: Record<string, number> = {};
    for (const [difficulty, count] of Object.entries(overview.data?.clearLevels ?? {})) {
      levels[difficulty] = Number(count);
    }
    return levels;
  }, [overview.data]);
  const totalClearCount = Object.values(clearLevels).reduce((sum, count) => sum + count, 0);

  const rangeLinks = useCallback(
    ({ scoreGte, scoreLt }: { scoreGte?: number; scoreLt?: number }) => ({
      students: seasonScreenPath(`${raidPath}/students`, defenseQuery, { scoreGte, scoreLt }),
      ranks: seasonScreenPath(`${raidPath}/ranks`, defenseQuery, { scoreGte, scoreLt }),
    }),
    [raidPath, defenseQuery],
  );

  let body: React.ReactNode;
  if (overview.status === "error") {
    body = <StatusNotice tone="danger">{t.statsFailed(overview.message)}</StatusNotice>;
  } else if (!overview.data) {
    body = <OverviewSkeleton />;
  } else if (totalClearCount === 0) {
    body = <StatusNotice tone="neutral">{t.statsPreparing}</StatusNotice>;
  } else {
    const bands = distribution?.bands ?? [];
    const difficulties = seasonDifficulties({ bands, clearLevels });
    body = (
      <div className="flex flex-col gap-v2-block-gap">
        <RaidScoreHistogram
          raidType={raidType}
          season={season}
          defenseType={defenseType}
          clearLevels={clearLevels}
          allStudents={allStudents}
          recruitedStudentTiers={recruitedStudentTiers}
          hasRecruitedStudentData={hasRecruitedStudentData}
          myRecordContext={myRecordContext}
          myScore={myScore}
          onOverviewDistributionChange={handleDistributionChange}
          rangeLinks={rangeLinks}
          onAddressChange={onChartAddressChange}
        />

        <div className="grid gap-v2-block-gap lg:grid-cols-2">
          <DifficultyPartyCounts
            raidType={raidType}
            season={season}
            defenseType={defenseType}
            difficulties={difficulties}
            clearLevels={clearLevels}
            totalClearCount={totalClearCount}
          />
          <CutlineTable
            bossUid={currentRaid.raidBoss.uid}
            cutlines={overview.data.cutlines}
            distribution={distribution}
            includePlatinumCut={raidType === "total_assault"}
          />
        </div>

        <div className="grid grid-cols-1 gap-v2-block-gap lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <MetaChangeCard
            to={seasonScreenPath(`${raidPath}/compare`, defenseQuery)}
            previousLabel={
              previousRaid
                ? `${raidTypes[previousRaid.raidType as keyof typeof raidTypes] ?? previousRaid.raidType} #${previousRaid.seasonIndex}`
                : null
            }
            current={seasonStats.data}
            previous={previousStats.data}
            loading={seasonStats.status === "loading" || (previousRaid !== null && previousStats.status === "loading")}
            allStudents={allStudents}
          />
          <CoreStudentsCard
            to={seasonScreenPath(`${raidPath}/students`, defenseQuery)}
            stats={seasonStats.data}
            loading={seasonStats.status === "loading"}
            allStudents={allStudents}
          />
        </div>
      </div>
    );
  }

  return <RaidSeasonFrame>{body}</RaidSeasonFrame>;
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-v2-block-gap" aria-busy="true">
      <Skeleton className="h-80 w-full rounded-lg" />
      <div className="grid gap-v2-block-gap lg:grid-cols-2">
        <Skeleton className="h-56 w-full rounded-lg" />
        <Skeleton className="h-56 w-full rounded-lg" />
      </div>
    </div>
  );
}

function SectionCard({
  id,
  title,
  subtitle,
  children,
  className,
}: {
  id: string;
  title: string;
  // Muted text at the header's right, such as what the values measure.
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const language = useSiteLanguage();
  return (
    <section
      aria-labelledby={id}
      className={cn("flex min-w-0 flex-col gap-2.5 rounded-lg bg-v2-surface p-v2-block-p", className)}
    >
      {/* The English headings and subtitles are longer, so they wrap on a narrow phone. */}
      <div className={cn("flex items-baseline justify-between gap-3", language === "en" && "flex-wrap gap-y-1")}>
        <h2 id={id} className="text-base font-semibold text-v2-fg">
          {title}
        </h2>
        {subtitle ? <span className="text-sm text-v2-fg-secondary tabular-nums">{subtitle}</span> : null}
      </div>
      {children}
    </section>
  );
}

// ── 난이도 · 파티 수 ───────────────────────────────────────────────────────────────────────────────────────────────────

function DifficultyPartyCounts({
  raidType,
  season,
  defenseType,
  difficulties,
  clearLevels,
  totalClearCount,
}: {
  raidType: RaidType;
  season: number;
  defenseType: RaidPageContext["defenseType"];
  difficulties: string[];
  clearLevels: Record<string, number>;
  totalClearCount: number;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const byDifficulty = useRanksData(
    difficulties.length > 0 ? `${raidType}:${season}:${defenseType}:${difficulties.join(",")}` : null,
    async () => {
      const entries = await Promise.all(
        difficulties.map(
          async (difficulty) =>
            [difficulty, await fetchRangeStats({ raidType, season, defenseType, difficulty, topParties: 1 })] as const,
        ),
      );
      return Object.fromEntries(entries) as Record<string, RangeStats>;
    },
  );

  return (
    <SectionCard id="raid-difficulty-party-counts" title={t.difficultyParties}>
      <div className="flex flex-col gap-2">
        <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
          {difficulties.map((difficulty) => {
            const ratio = totalClearCount > 0 ? (clearLevels[difficulty] ?? 0) / totalClearCount : 0;
            return (
              <span
                key={difficulty}
                style={{ width: `${ratio * 100}%`, backgroundColor: difficultyColor(difficulty) }}
              />
            );
          })}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {difficulties.map((difficulty) => (
            <li key={difficulty} className="flex items-center gap-1.5">
              <DifficultyName difficulty={difficulty} className="text-v2-fg-secondary" />
              <span className="text-v2-fg tabular-nums">
                {formatShare(totalClearCount > 0 ? (clearLevels[difficulty] ?? 0) / totalClearCount : 0)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {byDifficulty.status === "error" ? (
        <p className="text-sm text-v2-fg-secondary">{t.partyStatsFailed}</p>
      ) : !byDifficulty.data ? (
        <Skeleton className="h-32 w-full rounded-md" />
      ) : (
        <div className="flex flex-col gap-v2-block-gap">
          {difficulties.map((difficulty) => {
            const stats = byDifficulty.data?.[difficulty];
            const buckets = groupPartyCountTail(stats?.partyCounts ?? [], undefined, language);
            const total = buckets.reduce((sum, bucket) => sum + bucket.entryCount, 0);
            return (
              <div key={difficulty} className="flex flex-col gap-1.5">
                <h3 className="text-sm font-semibold text-v2-fg-secondary">
                  <DifficultyName difficulty={difficulty} />
                </h3>
                {total === 0 ? (
                  <p className="text-sm text-v2-fg-secondary">{t.noRecords}</p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {buckets.map((bucket) => {
                      const ratio = bucket.entryCount / total;
                      return (
                        <li
                          key={bucket.key}
                          // English team counts, such as "7+ teams", need a wider column.
                          className={cn(
                            "grid items-center gap-2",
                            language === "en"
                              ? "grid-cols-[4.25rem_minmax(0,1fr)_3.5rem]"
                              : "grid-cols-[3.5rem_minmax(0,1fr)_3.5rem]",
                          )}
                        >
                          <span className="text-sm text-v2-fg-secondary">{bucket.label}</span>
                          <span className="h-2 overflow-hidden rounded-full bg-v2-inset">
                            <span
                              className="block h-full rounded-full"
                              style={{ width: `${ratio * 100}%`, backgroundColor: difficultyColor(difficulty) }}
                            />
                          </span>
                          <span className="text-right text-sm text-v2-fg tabular-nums">{formatShare(ratio)}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}

// ── 순위 컷라인 ───────────────────────────────────────────────────────────────────────────────────────────────────────

function CutlineTable({
  bossUid,
  cutlines,
  distribution,
  includePlatinumCut,
}: {
  bossUid: string;
  cutlines: Parameters<typeof buildDisplayCutlines>[0]["cutlines"];
  distribution: ClearTimeDistribution | null;
  includePlatinumCut: boolean;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const bands = distribution?.bands ?? [];
  const rows = buildDisplayCutlines({ cutlines, bands, includePlatinumCut, language });

  return (
    <SectionCard id="raid-cutlines" title={t.cutlines}>
      {!distribution && cutlines.length === 0 ? (
        <Skeleton className="h-40 w-full rounded-md" />
      ) : rows.length === 0 ? (
        <p className="text-sm text-v2-fg-secondary">{t.noCutlines}</p>
      ) : (
        <table className="w-full text-[0.8125rem]">
          <thead>
            <tr className="text-left text-[0.6875rem] text-v2-fg-tertiary">
              <th scope="col" className="pb-1 pr-3 font-medium">
                {t.rank}
              </th>
              <th scope="col" className="pb-1 pr-3 text-right font-medium">
                {t.score}
              </th>
              <th scope="col" className="pb-1 pr-2 text-right font-medium">
                {t.clearTime}
              </th>
              <th scope="col" className="w-4 pb-1">
                <span className="sr-only">{t.difficulty}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const time = scoreToClearTime({
                bossUid,
                score: row.score,
                bands,
                timeBudgetSec: distribution?.timeBudgetSec ?? 0,
              });
              const difficulty = time?.difficulty ?? row.difficulty;
              const boundary = row.kind === "difficulty_boundary";
              return (
                <tr
                  key={row.key}
                  className={cn(
                    "border-t border-v2-divider",
                    boundary && "border-y border-dashed border-y-v2-control-border-strong",
                  )}
                >
                  <th scope="row" className="py-1.5 pr-3 text-left font-semibold text-v2-fg">
                    {/* The English cutoff names wrap, so the table stays inside its card on a narrow phone. */}
                    <span
                      className={cn(
                        "inline-flex items-center gap-x-1.5",
                        language === "ko" ? "whitespace-nowrap" : boundary && "flex-wrap",
                      )}
                    >
                      {row.kind === "platinum_cut" ? (
                        <img
                          src="/icons/raid-tier-platinum.png"
                          alt=""
                          className="h-3.5 w-4.5 shrink-0 object-contain"
                        />
                      ) : null}
                      {row.label}
                      {boundary ? (
                        <span className="text-[0.6875rem] font-normal text-v2-fg-tertiary tabular-nums">
                          {t.rankValue(row.rank)}
                        </span>
                      ) : null}
                    </span>
                  </th>
                  <td className="py-1.5 pr-3 text-right text-v2-fg tabular-nums">
                    {row.score.toLocaleString(language === "en" ? "en-US" : undefined)}
                  </td>
                  <td className="py-1.5 pr-2 text-right text-v2-fg-secondary tabular-nums">
                    {time ? formatClearTimeMillisec(time.clearTimeMillisec) : "—"}
                  </td>
                  <td className="py-1.5 text-right">
                    <DifficultyDot difficulty={difficulty} className="align-middle" />
                    <span className="sr-only">{difficultyLabel(difficulty, language)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </SectionCard>
  );
}

// ── Preview cards ─────────────────────────────────────────────────────────────────────────────────────────────────────

function TeaserLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className={teaserLinkClassName}>
      {children}
    </Link>
  );
}

const deltaBadgeClassName = "shrink-0 rounded-xs px-1 text-[0.625rem] font-bold";

function MetaChangeCard({
  to,
  previousLabel,
  current,
  previous,
  loading,
  allStudents,
}: {
  to: string;
  previousLabel: string | null;
  current: RangeStats | null;
  previous: RangeStats | null;
  loading: boolean;
  allStudents: RaidPartyStudentMap;
}) {
  // The students whose share rose and fell the most. A rise is marked 신규 when the earlier season did not list the
  // student, and a fall 이탈 when this season does not. An earlier season without records has nothing to compare,
  // rather than every student being new.
  const { risers, fallers } = useMemo(() => {
    if (!current || !previous || previous.sampleSize === 0) return { risers: [], fallers: [] };
    const changes = compareStudentUsage(current, previous);
    return {
      risers: changes
        .filter((change) => change.delta > 0)
        .sort((a, b) => b.delta - a.delta)
        .slice(0, META_CHANGE_COUNT),
      fallers: changes
        .filter((change) => change.delta < 0)
        .sort((a, b) => a.delta - b.delta)
        .slice(0, META_CHANGE_COUNT),
    };
  }, [current, previous]);
  const empty = risers.length === 0 && fallers.length === 0;
  const language = useSiteLanguage();
  const t = messages[language];

  return (
    <SectionCard
      id="raid-meta-change"
      title={t.metaChanges}
      subtitle={previousLabel ? t.usageChangeFrom(previousLabel) : null}
      className="h-full"
    >
      {previousLabel === null ? (
        <p className="text-sm text-v2-fg-secondary">{t.noPreviousSeason}</p>
      ) : loading && empty ? (
        <Skeleton className="h-28 w-full rounded-md" />
      ) : empty ? (
        <p className="text-sm text-v2-fg-secondary">{t.noComparableStats}</p>
      ) : (
        <div className="@container">
          {/* Rises and falls side by side with a divider once the card is wide, stacked below that. */}
          <div className="grid grid-cols-1 divide-y divide-v2-divider @min-[28rem]:grid-cols-2 @min-[28rem]:divide-x @min-[28rem]:divide-y-0">
            <MetaChangeList
              title={t.rising}
              rows={risers.map((change) => ({
                studentUid: change.studentUid,
                value: formatPercentPointDelta(change.delta, language),
                valueClassName: "text-v2-success",
                badge:
                  change.previous === 0 ? (
                    <span className={cn(deltaBadgeClassName, "bg-v2-success-subtle text-v2-success")}>{t.added}</span>
                  ) : null,
              }))}
              allStudents={allStudents}
            />
            <MetaChangeList
              title={t.falling}
              rows={fallers.map((change) => ({
                studentUid: change.studentUid,
                value: formatPercentPointDelta(change.delta, language),
                valueClassName: "text-v2-danger",
                badge:
                  change.current === 0 ? (
                    <span className={cn(deltaBadgeClassName, "bg-v2-danger-subtle text-v2-danger")}>{t.dropped}</span>
                  ) : null,
              }))}
              allStudents={allStudents}
            />
          </div>
        </div>
      )}
      {previousLabel ? <TeaserLink to={to}>{t.compareSeasons}</TeaserLink> : null}
    </SectionCard>
  );
}

function MetaChangeList({
  title,
  rows,
  allStudents,
}: {
  title: string;
  rows: StudentValueRow[];
  allStudents: RaidPartyStudentMap;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <div className="flex min-w-0 flex-col gap-1 py-3 first:pt-0 last:pb-0 @min-[28rem]:px-4 @min-[28rem]:py-0 @min-[28rem]:first:pl-0 @min-[28rem]:last:pr-0">
      <h3 className="text-sm font-semibold text-v2-fg-secondary">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-v2-fg-secondary">{t.none}</p>
      ) : (
        <StudentValueRows rows={rows} allStudents={allStudents} />
      )}
    </div>
  );
}

function CoreStudentsCard({
  to,
  stats,
  loading,
  allStudents,
}: {
  to: string;
  stats: RangeStats | null;
  loading: boolean;
  allStudents: RaidPartyStudentMap;
}) {
  const t = messages[useSiteLanguage()];
  const top = stats
    ? [...stats.studentUsage]
        .sort((a, b) => b.ownCount + b.assistCount - (a.ownCount + a.assistCount))
        .slice(0, CORE_STUDENT_COUNT)
    : [];
  return (
    <SectionCard id="raid-core-students" title={t.coreStudents} subtitle={t.usageRate} className="h-full">
      {loading && !stats ? (
        <Skeleton className="h-28 w-full rounded-md" />
      ) : top.length === 0 || !stats ? (
        <p className="text-sm text-v2-fg-secondary">{t.noStudentStats}</p>
      ) : (
        <StudentValueRows
          rows={top.map((usage) => ({
            studentUid: usage.studentUid,
            value: formatShare(studentUsageRatio(usage, stats.sampleSize)),
          }))}
          allStudents={allStudents}
        />
      )}
      <TeaserLink to={to}>{t.studentMeta}</TeaserLink>
    </SectionCard>
  );
}
