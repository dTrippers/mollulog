import { useCallback, useMemo, useState } from "react";
import {
  Link,
  type LoaderFunctionArgs,
  type ShouldRevalidateFunctionArgs,
  useLoaderData,
  useOutletContext,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { DifficultyName, difficultyColor } from "~/components/v2/features/raids/DifficultyDot";
import { RaidPartySlots } from "~/components/v2/features/raids/RaidPartyCard";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { raidTypeFromParam } from "~/domain/raid";
import { getSameOccurrenceRaids } from "~/domain/raid-group";
import { buildRaidPartyStudentMap, partySlotsFromServer, type RaidPartyStudentMap } from "~/domain/raid-party";
import {
  buildDisplayCutlines,
  findPreviousComparableRaid,
  formatClearTimeMillisec,
  formatPercentPointDelta,
  formatShare,
  groupPartyCountTail,
  scoreToClearTime,
  seasonDifficulties,
  seasonScreenPath,
  studentUsageRatio,
} from "~/domain/raid-season-detail";
import type { ClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";
import { fetchRaidOverview } from "~/lib/ranks/overview";
import { fetchRangeStats, type RangeStats } from "~/lib/ranks/range-stats";
import { cn } from "~/lib/utils";
import { raidTypeLocale } from "~/locales/ko";
import type { RaidType } from "~/models/content.d";
import { getRecruitedStudentTiers } from "~/models/recruited-student";
import { getAllStudentsMap, getStudentForms } from "~/models/student";
import { loadRaidChartRecordContext } from "~/views/raid-records";
import type { RaidPageContext } from "./raids.$raidType.$seasonIndex";
import RaidScoreHistogram from "./raids.$raidType.$seasonIndex._components/RaidScoreHistogram";
import { RaidSeasonFrame } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";
import { StudentValueRows } from "./raids.$raidType.$seasonIndex._components/StudentValueRows";
import {
  MY_SCORE_STORAGE_PREFIX,
  useRaidChartMyScore,
} from "./raids.$raidType.$seasonIndex._components/use-raid-chart-my-score";
import { useRanksData } from "./raids.$raidType.$seasonIndex._components/use-ranks-data";

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const { env, ctx } = context.cloudflare;
  const [rawAllStudents, studentForms, sensei] = await Promise.all([
    getAllStudentsMap(env, true),
    getStudentForms(env),
    getActiveSensei(env, request),
  ]);
  const allStudents = buildRaidPartyStudentMap(rawAllStudents, studentForms);
  const seasonIndex = Number.parseInt(params.seasonIndex ?? "", 10);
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

const moreLinkClassName = cn(
  "rounded text-sm font-medium text-v2-accent hover:underline underline-offset-2 v2-interaction-transition",
  v2FocusRing,
);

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
  const { currentRaid, allRaids, defenseType, raidPath, defenseQuery } = page;
  const { allStudents, recruitedStudentTiers, hasRecruitedStudentData, myRecordContext } =
    useLoaderData<typeof loader>();
  const raidType = currentRaid.raidType as RaidType;
  const recruitedTiers = hasRecruitedStudentData ? recruitedStudentTiers : null;

  const myScore = useRaidChartMyScore({
    storageKey: `${MY_SCORE_STORAGE_PREFIX}:${currentRaid.raidType}:${season}:${defenseType}`,
    context: myRecordContext,
    defenseType,
  });

  const [distribution, setDistribution] = useState<ClearTimeDistribution | null>(null);
  const handleDistributionChange = useCallback((value: ClearTimeDistribution | null) => setDistribution(value), []);

  const overview = useRanksData(`${raidType}:${season}:${defenseType}`, () =>
    fetchRaidOverview({ raidType, season, defenseType }),
  );
  const seasonStats = useRanksData(`${raidType}:${season}:${defenseType}`, () =>
    fetchRangeStats({ raidType, season, defenseType, topParties: 1 }),
  );

  const previousRaid = useMemo(
    () =>
      findPreviousComparableRaid(
        getSameOccurrenceRaids(allRaids, currentRaid),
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
    ({ scoreGte, scoreLt }: { scoreGte: number; scoreLt?: number }) => ({
      students: seasonScreenPath(`${raidPath}/students`, defenseQuery, { scoreGte, scoreLt }),
      ranks: seasonScreenPath(`${raidPath}/ranks`, defenseQuery, { scoreGte, scoreLt }),
    }),
    [raidPath, defenseQuery],
  );

  let body: React.ReactNode;
  if (overview.status === "error") {
    body = <StatusNotice tone="danger">{`통계를 불러오지 못했어요: ${overview.message}`}</StatusNotice>;
  } else if (!overview.data) {
    body = <OverviewSkeleton />;
  } else if (totalClearCount === 0) {
    body = <StatusNotice tone="neutral">통계 정보를 준비 중이에요</StatusNotice>;
  } else {
    const bands = distribution?.bands ?? [];
    const difficulties = seasonDifficulties({ bands, clearLevels });
    body = (
      <>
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
        />

        <div className="grid gap-v2-section-gap lg:grid-cols-2">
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

        <div className="grid grid-cols-1 gap-v2-section-gap md:grid-cols-2 min-[1360px]:grid-cols-3">
          <MetaChangeCard
            to={seasonScreenPath(`${raidPath}/compare`, defenseQuery)}
            previousLabel={
              previousRaid
                ? `${raidTypeLocale[previousRaid.raidType as keyof typeof raidTypeLocale] ?? previousRaid.raidType} 시즌 #${previousRaid.seasonIndex}`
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
          <TopComboCard
            to={seasonScreenPath(`${raidPath}/ranks`, defenseQuery)}
            stats={seasonStats.data}
            loading={seasonStats.status === "loading"}
            allStudents={allStudents}
            recruitedStudentTiers={recruitedTiers}
          />
        </div>
      </>
    );
  }

  return <RaidSeasonFrame>{body}</RaidSeasonFrame>;
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-v2-section-gap" aria-busy="true">
      <Skeleton className="h-80 w-full rounded-lg" />
      <div className="grid gap-v2-section-gap lg:grid-cols-2">
        <Skeleton className="h-56 w-full rounded-lg" />
        <Skeleton className="h-56 w-full rounded-lg" />
      </div>
    </div>
  );
}

function SectionCard({
  id,
  title,
  action,
  children,
  className,
}: {
  id: string;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn("flex min-w-0 flex-col gap-v2-block-gap rounded-lg bg-v2-surface p-v2-block-p", className)}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-base font-semibold text-v2-fg">
          {title}
        </h2>
        {action}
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
    <SectionCard id="raid-difficulty-party-counts" title="난이도 · 파티 수">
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
        <p className="text-sm text-v2-fg-secondary">파티 수 통계를 불러오지 못했어요</p>
      ) : !byDifficulty.data ? (
        <Skeleton className="h-32 w-full rounded-md" />
      ) : (
        <div className="flex flex-col gap-v2-block-gap">
          {difficulties.map((difficulty) => {
            const stats = byDifficulty.data?.[difficulty];
            const buckets = groupPartyCountTail(stats?.partyCounts ?? []);
            const total = buckets.reduce((sum, bucket) => sum + bucket.entryCount, 0);
            return (
              <div key={difficulty} className="flex flex-col gap-1.5">
                <h3 className="text-sm font-semibold text-v2-fg">
                  <DifficultyName difficulty={difficulty} />
                </h3>
                {total === 0 ? (
                  <p className="text-sm text-v2-fg-secondary">기록이 없어요</p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {buckets.map((bucket) => {
                      const ratio = bucket.entryCount / total;
                      return (
                        <li
                          key={bucket.key}
                          className="grid grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] items-center gap-2"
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
  const bands = distribution?.bands ?? [];
  const rows = buildDisplayCutlines({ cutlines, bands, includePlatinumCut });

  return (
    <SectionCard id="raid-cutlines" title="순위 컷라인">
      {!distribution && cutlines.length === 0 ? (
        <Skeleton className="h-40 w-full rounded-md" />
      ) : rows.length === 0 ? (
        <p className="text-sm text-v2-fg-secondary">컷라인 정보가 없어요</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-v2-fg-tertiary">
              <th scope="col" className="py-1.5 pr-3 font-medium">
                순위
              </th>
              <th scope="col" className="py-1.5 pr-3 font-medium">
                난이도
              </th>
              <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                점수
              </th>
              <th scope="col" className="py-1.5 text-right font-medium">
                클리어 시간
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
              return (
                <tr key={row.key} className="border-t border-v2-divider">
                  <th scope="row" className="py-2 pr-3 text-left font-medium text-v2-fg">
                    {row.label}
                  </th>
                  <td className="py-2 pr-3 text-v2-fg-secondary">
                    {row.kind === "difficulty_boundary" ? null : (
                      <DifficultyName difficulty={time?.difficulty ?? row.difficulty} />
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right text-v2-fg tabular-nums">{row.score.toLocaleString()}</td>
                  <td className="py-2 text-right text-v2-fg tabular-nums">
                    {time ? formatClearTimeMillisec(time.clearTimeMillisec) : "—"}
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

function PreviewLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className={moreLinkClassName}>
      {children}
    </Link>
  );
}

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
  const changes = useMemo(() => {
    if (!current || !previous) return [];
    const previousRatios = new Map(
      previous.studentUsage.map((usage) => [usage.studentUid, studentUsageRatio(usage, previous.sampleSize)]),
    );
    const currentRatios = new Map(
      current.studentUsage.map((usage) => [usage.studentUid, studentUsageRatio(usage, current.sampleSize)]),
    );
    const uids = new Set([...previousRatios.keys(), ...currentRatios.keys()]);
    return [...uids]
      .map((uid) => ({ uid, delta: (currentRatios.get(uid) ?? 0) - (previousRatios.get(uid) ?? 0) }))
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, META_CHANGE_COUNT);
  }, [current, previous]);

  return (
    <SectionCard
      id="raid-meta-change"
      title="메타 변화"
      action={previousLabel ? <PreviewLink to={to}>비교 보기 →</PreviewLink> : null}
    >
      {previousLabel === null ? (
        <p className="text-sm text-v2-fg-secondary">비교할 이전 시즌이 없어요</p>
      ) : loading && changes.length === 0 ? (
        <Skeleton className="h-28 w-full rounded-md" />
      ) : changes.length === 0 ? (
        <p className="text-sm text-v2-fg-secondary">비교할 통계가 없어요</p>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-v2-fg-secondary">{`${previousLabel} 대비`}</p>
          <StudentValueRows
            rows={changes.map((change) => ({
              studentUid: change.uid,
              value: formatPercentPointDelta(change.delta),
            }))}
            allStudents={allStudents}
          />
        </div>
      )}
    </SectionCard>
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
  const top = stats
    ? [...stats.studentUsage]
        .sort((a, b) => b.ownCount + b.assistCount - (a.ownCount + a.assistCount))
        .slice(0, CORE_STUDENT_COUNT)
    : [];
  return (
    <SectionCard id="raid-core-students" title="핵심 학생" action={<PreviewLink to={to}>학생 메타 →</PreviewLink>}>
      {loading && !stats ? (
        <Skeleton className="h-28 w-full rounded-md" />
      ) : top.length === 0 || !stats ? (
        <p className="text-sm text-v2-fg-secondary">학생 통계가 없어요</p>
      ) : (
        <StudentValueRows
          rows={top.map((usage) => ({
            studentUid: usage.studentUid,
            value: formatShare(studentUsageRatio(usage, stats.sampleSize)),
          }))}
          allStudents={allStudents}
        />
      )}
    </SectionCard>
  );
}

function TopComboCard({
  to,
  stats,
  loading,
  allStudents,
  recruitedStudentTiers,
}: {
  to: string;
  stats: RangeStats | null;
  loading: boolean;
  allStudents: RaidPartyStudentMap;
  recruitedStudentTiers: Record<string, number> | null;
}) {
  const combo = stats?.oftenUsedParties[0] ?? null;
  return (
    <SectionCard
      id="raid-top-combo"
      title="가장 많이 쓴 편성"
      action={<PreviewLink to={to}>상위권 편성 →</PreviewLink>}
    >
      {loading && !stats ? (
        <Skeleton className="h-28 w-full rounded-md" />
      ) : !combo || !stats ? (
        <p className="text-sm text-v2-fg-secondary">편성 통계가 없어요</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {combo.parties.map((party, index) => (
            <RaidPartySlots
              // biome-ignore lint/suspicious/noArrayIndexKey: Parties keep their recorded order.
              key={index}
              label={`${index + 1}파티`}
              slots={partySlotsFromServer(party, allStudents, recruitedStudentTiers)}
            />
          ))}
          <p className="text-sm text-v2-fg-secondary tabular-nums">
            {`전체 기록의 ${formatShare(stats.sampleSize > 0 ? combo.count / stats.sampleSize : 0)}`}
          </p>
        </div>
      )}
    </SectionCard>
  );
}
