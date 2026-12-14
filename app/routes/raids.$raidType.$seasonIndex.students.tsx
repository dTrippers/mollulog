import { ChevronDownIcon } from "@heroicons/react/16/solid";
import { FunnelIcon } from "@heroicons/react/24/outline";
import { Fragment, useId, useMemo, useState } from "react";
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { DifficultyName, difficultyColor } from "~/components/v2/features/raids/DifficultyDot";
import { AttributeMark } from "~/components/v2/features/students/DirectoryFilterPanel";
import { RoundStudentImage } from "~/components/v2/features/students/RoundStudentImage";
import { TierFace } from "~/components/v2/features/students/TierFace";
import { PanelAction, PanelSheet } from "~/components/v2/layout";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { RemovableChip } from "~/components/v2/primitives/RemovableChip";
import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { Select } from "~/components/v2/primitives/Select";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { buildRaidPartyStudentMap, type RaidPartyStudentMap } from "~/domain/raid-party";
import {
  bucketTierCounts,
  difficultyLabel,
  formatPartyCountDelta,
  formatScoreRangeLabel,
  formatSecondsDelta,
  formatShare,
  type ImpactState,
  seasonDifficulties,
  seasonScreenPath,
  studentImpactState,
  TIER_BUCKETS,
  type TierBucketKey,
  tierBucketOf,
} from "~/domain/raid-season-detail";
import { Attack } from "~/graphql/graphql";
import { fetchRaidOverview } from "~/lib/ranks/overview";
import { fetchRangeStats, type RangeStats, type RangeStatsStudentUsage } from "~/lib/ranks/range-stats";
import { cn } from "~/lib/utils";
import { attackTypeColor, attackTypeLocale, roleColor, roleLocale } from "~/locales/ko";
import type { RaidType } from "~/models/content.d";
import { getRecruitedStudentTiers } from "~/models/recruited-student";
import { getAllStudentsMap, getStudentForms } from "~/models/student";
import type { RaidPageContext } from "./raids.$raidType.$seasonIndex";
import { type FilterChoice, FilterChoiceRow } from "./raids.$raidType.$seasonIndex._components/FilterChoiceRow";
import { RaidSeasonFrame } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";
import { useRanksData } from "./raids.$raidType.$seasonIndex._components/use-ranks-data";

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const { env } = context.cloudflare;
  const [rawAllStudents, studentForms, sensei] = await Promise.all([
    getAllStudentsMap(env, true),
    getStudentForms(env),
    getActiveSensei(env, request),
  ]);
  return {
    allStudents: buildRaidPartyStudentMap(rawAllStudents, studentForms),
    recruitedStudentTiers: sensei ? await getRecruitedStudentTiers(env, sensei.id) : {},
    hasRecruitedStudentData: sensei !== null,
  };
};

const FILTER_PANEL_ID = "raid-student-meta-filter";
const PAGE_SIZE = 20;

type ViewKey = "summary" | "growth" | "impact";
type SortKey = "usage" | "assist" | "impact";
type EntryKey = "all" | "own" | "assist";
type RoleKey = "all" | "striker" | "special";

const VIEW_OPTIONS: { value: ViewKey; label: string }[] = [
  { value: "summary", label: "요약" },
  { value: "growth", label: "성장도" },
  { value: "impact", label: "클리어 영향" },
];
const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "usage", label: "출전율순" },
  { value: "assist", label: "조력 의존도순" },
  { value: "impact", label: "클리어 시간 영향순" },
];
const ENTRY_CHOICES: FilterChoice<EntryKey>[] = [
  { value: "all", label: "전체" },
  { value: "own", label: "모집" },
  { value: "assist", label: "조력" },
];
const ROLE_CHOICES: FilterChoice<RoleKey>[] = [
  { value: "all", label: "전체" },
  { value: "striker", label: roleLocale.striker, mark: <AttributeMark color={roleColor.striker} /> },
  { value: "special", label: roleLocale.special, mark: <AttributeMark color={roleColor.special} /> },
];
const ATTACK_TYPES = [Attack.Explosive, Attack.Piercing, Attack.Mystic, Attack.Sonic, Attack.Chemical] as const;
const ATTACK_CHOICES: FilterChoice<string>[] = [
  { value: "all", label: "전체" },
  ...ATTACK_TYPES.map((attack) => ({
    value: attack,
    label: attackTypeLocale[attack],
    mark: <AttributeMark color={attackTypeColor[attack]} />,
  })),
];

function oneOf<T extends string>(value: string | null, values: readonly T[], fallback: T): T {
  return value !== null && (values as readonly string[]).includes(value) ? (value as T) : fallback;
}

function parseScore(value: string | null): number | undefined {
  if (value === null || value === "") return undefined;
  const score = Number(value);
  return Number.isFinite(score) && score >= 0 ? score : undefined;
}

export default function RaidStudentMeta() {
  const page = useOutletContext<RaidPageContext>();
  const season = page.currentRaid.jpSchedule?.seasonIndex ?? null;
  if (season === null) {
    return (
      <RaidSeasonFrame>
        <RaidUnavailableState />
      </RaidSeasonFrame>
    );
  }
  return <RaidStudentMetaContent page={page} season={season} />;
}

type StudentRow = {
  uid: string;
  usage: RangeStatsStudentUsage;
  count: number;
  ratio: number;
  assistShare: number;
  impact: ImpactState;
};

function RaidStudentMetaContent({ page, season }: { page: RaidPageContext; season: number }) {
  const { currentRaid, defenseType, raidPath, defenseQuery } = page;
  const { allStudents, recruitedStudentTiers, hasRecruitedStudentData } = useLoaderData<typeof loader>();
  const raidType = currentRaid.raidType as RaidType;
  const [searchParams, setSearchParams] = useSearchParams();

  const scoreGte = parseScore(searchParams.get("scoreGte"));
  const scoreLt = parseScore(searchParams.get("scoreLt"));
  const hasRange = scoreGte !== undefined || scoreLt !== undefined;
  const requestedDifficulty = hasRange ? null : searchParams.get("difficulty");
  const view = oneOf<ViewKey>(searchParams.get("view"), ["summary", "growth", "impact"], "summary");
  const sort = oneOf<SortKey>(searchParams.get("sort"), ["usage", "assist", "impact"], "usage");
  const entry = oneOf<EntryKey>(searchParams.get("entry"), ["all", "own", "assist"], "all");
  const role = oneOf<RoleKey>(searchParams.get("role"), ["all", "striker", "special"], "all");
  const attack = oneOf<string>(searchParams.get("attack"), ATTACK_TYPES, "all");
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [expandedUid, setExpandedUid] = useState<string | null>(null);

  const updateParams = (changes: Record<string, string | null>) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const [key, value] of Object.entries(changes)) {
          if (value === null) next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
    setVisibleCount(PAGE_SIZE);
  };

  const overview = useRanksData(`${raidType}:${season}:${defenseType}`, () =>
    fetchRaidOverview({ raidType, season, defenseType }),
  );
  const difficulties = useMemo(() => {
    const clearLevels: Record<string, number> = {};
    for (const [difficulty, count] of Object.entries(overview.data?.clearLevels ?? {})) {
      clearLevels[difficulty] = Number(count);
    }
    return seasonDifficulties({ bands: [], clearLevels });
  }, [overview.data]);
  const difficulty = requestedDifficulty && difficulties.includes(requestedDifficulty) ? requestedDifficulty : null;

  const scopeKey = hasRange ? `range:${scoreGte ?? ""}:${scoreLt ?? ""}` : `difficulty:${difficulty ?? "all"}`;
  const scopeStats = useRanksData(`${raidType}:${season}:${defenseType}:${scopeKey}`, () =>
    hasRange
      ? fetchRangeStats({ raidType, season, defenseType, scoreGte, scoreLt, topParties: 1 })
      : difficulty
        ? fetchRangeStats({ raidType, season, defenseType, difficulty, topParties: 1 })
        : fetchRangeStats({ raidType, season, defenseType, topParties: 1 }),
  );
  const byDifficulty = useRanksData(
    difficulties.length > 1 ? `${raidType}:${season}:${defenseType}:${difficulties.join(",")}` : null,
    async () => {
      const entries = await Promise.all(
        difficulties.map(
          async (item) =>
            [item, await fetchRangeStats({ raidType, season, defenseType, difficulty: item, topParties: 1 })] as const,
        ),
      );
      return Object.fromEntries(entries) as Record<string, RangeStats>;
    },
  );

  const rows = useMemo<StudentRow[]>(() => {
    const stats = scopeStats.data;
    if (!stats) return [];
    const normalizedQuery = query.trim();
    return stats.studentUsage
      .flatMap((usage) => {
        const student = allStudents[usage.studentUid];
        if (!student) return [];
        if (role !== "all" && student.role !== role) return [];
        if (attack !== "all" && student.attackType !== attack) return [];
        if (normalizedQuery && !student.name.includes(normalizedQuery)) return [];
        const count =
          entry === "own"
            ? usage.ownCount
            : entry === "assist"
              ? usage.assistCount
              : usage.ownCount + usage.assistCount;
        if (count <= 0) return [];
        const total = usage.ownCount + usage.assistCount;
        return [
          {
            uid: usage.studentUid,
            usage,
            count,
            ratio: stats.sampleSize > 0 ? count / stats.sampleSize : 0,
            assistShare: total > 0 ? usage.assistCount / total : 0,
            impact: studentImpactState(usage.impact),
          },
        ];
      })
      .sort((left, right) => {
        if (sort === "assist") return right.assistShare - left.assistShare || right.count - left.count;
        if (sort === "impact") {
          const leftValue = left.impact.kind === "value" ? left.impact.diffSec : Number.POSITIVE_INFINITY;
          const rightValue = right.impact.kind === "value" ? right.impact.diffSec : Number.POSITIVE_INFINITY;
          return leftValue - rightValue || right.count - left.count;
        }
        return right.count - left.count;
      });
  }, [scopeStats.data, allStudents, role, attack, query, entry, sort]);

  // Across all difficulties, each row compares its usage and its clear-time effect per difficulty.
  const compareDifficulties = !hasRange && difficulty === null && difficulties.length > 1 ? difficulties : null;
  const impactColumns: ImpactColumn[] = compareDifficulties
    ? compareDifficulties.map((item) => ({ key: item, difficulty: item }))
    : [{ key: "scope", difficulty: hasRange ? null : (difficulty ?? difficulties[0] ?? null) }];

  const scopeBasisLabel = hasRange
    ? "선택 구간"
    : difficulty
      ? difficultyLabel(difficulty)
      : difficulties.length === 1
        ? difficultyLabel(difficulties[0])
        : "전체 난이도";
  const scopeChoices: FilterChoice<string>[] = [
    { value: "all", label: "전체" },
    ...difficulties.map((item) => ({ value: item, label: difficultyLabel(item) })),
  ];
  const filtersActive = entry !== "all" || role !== "all" || attack !== "all" || query !== "";
  const resetFilters = () => {
    setQuery("");
    updateParams({ entry: null, role: null, attack: null });
  };

  const filterPanel = (
    <PanelSheet
      panelId={FILTER_PANEL_ID}
      title="필터"
      Icon={FunnelIcon}
      headerAction={
        filtersActive ? (
          <PanelAction variant="danger" onClick={resetFilters}>
            초기화
          </PanelAction>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-v2-block-gap">
        <FilterChoiceRow
          title="출전 구분"
          choices={ENTRY_CHOICES}
          value={entry}
          onChange={(value) => updateParams({ entry: value === "all" ? null : value })}
        />
        <FilterChoiceRow
          title="역할"
          choices={ROLE_CHOICES}
          value={role}
          onChange={(value) => updateParams({ role: value === "all" ? null : value })}
        />
        <FilterChoiceRow
          title="공격 타입"
          choices={ATTACK_CHOICES}
          value={attack}
          onChange={(value) => updateParams({ attack: value === "all" ? null : value })}
        />
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold text-v2-fg-tertiary sm:text-xs">학생 검색</h3>
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value);
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label="학생 검색"
            placeholder="학생 이름"
          />
        </div>
      </div>
    </PanelSheet>
  );

  const stats = scopeStats.data;
  let list: React.ReactNode;
  if (scopeStats.status === "error") {
    list = <StatusNotice tone="danger">{`학생 통계를 불러오지 못했어요: ${scopeStats.message}`}</StatusNotice>;
  } else if (!stats) {
    list = <Skeleton className="h-96 w-full rounded-lg" />;
  } else if (rows.length === 0) {
    list = (
      <p className="rounded-lg bg-v2-surface p-v2-block-p text-center text-sm text-v2-fg-secondary">
        조건에 맞는 학생이 없어요
      </p>
    );
  } else {
    const hiddenCount = rows.length - visibleCount;
    list = (
      <div className="flex flex-col gap-v2-block-gap">
        <div
          className={cn("@container rounded-lg bg-v2-surface py-1", scopeStats.status === "loading" && "opacity-60")}
        >
          <MetaTableHeader
            view={view}
            entry={entry}
            compareDifficulties={compareDifficulties}
            impactColumns={impactColumns}
          />
          <ol className="flex flex-col">
            {rows.slice(0, visibleCount).map((row, index) => (
              <StudentMetaRow
                key={row.uid}
                rank={index + 1}
                row={row}
                view={view}
                sampleSize={stats.sampleSize}
                allStudents={allStudents}
                myTier={hasRecruitedStudentData ? myTierOf(row.uid, allStudents, recruitedStudentTiers) : null}
                difficulties={difficulties}
                compareDifficulties={compareDifficulties}
                impactColumns={impactColumns}
                byDifficulty={byDifficulty.data}
                expanded={expandedUid === row.uid}
                onToggle={() => setExpandedUid((current) => (current === row.uid ? null : row.uid))}
                includePath={seasonScreenPath(`${raidPath}/ranks`, defenseQuery, {
                  include: row.uid,
                  scoreGte,
                  scoreLt,
                })}
                excludePath={seasonScreenPath(`${raidPath}/ranks`, defenseQuery, {
                  exclude: row.uid,
                  scoreGte,
                  scoreLt,
                })}
              />
            ))}
          </ol>
          {rows.length > PAGE_SIZE ? (
            <div className="px-3.5 pt-1 pb-2">
              <button
                type="button"
                onClick={() => setVisibleCount(hiddenCount > 0 ? rows.length : PAGE_SIZE)}
                className={cn(
                  "flex min-h-8 w-full cursor-pointer items-center justify-center rounded-md bg-v2-inset text-sm text-v2-fg-secondary hover:bg-v2-filled-hover hover:text-v2-fg v2-interaction-transition",
                  v2FocusRing,
                )}
              >
                {hiddenCount > 0 ? `더 보기 (${hiddenCount.toLocaleString()}명)` : "접기"}
              </button>
            </div>
          ) : null}
        </div>
        <MetaLegend />
      </div>
    );
  }

  return (
    <RaidSeasonFrame
      filterPanel={filterPanel}
      mobilePanels={[{ panelId: FILTER_PANEL_ID, title: "필터", Icon: FunnelIcon }]}
    >
      <section aria-labelledby="raid-student-meta-title" className="flex flex-col gap-v2-block-gap">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="raid-student-meta-title" className="text-lg font-bold text-v2-fg">
            학생 메타
          </h2>
          <p className="text-sm text-v2-fg-secondary">{`플래티넘 기준 · ${scopeBasisLabel}`}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {difficulties.length > 1 ? (
              <SegmentedControl
                label="난이도"
                size="sm"
                options={scopeChoices}
                value={hasRange ? "" : (difficulty ?? "all")}
                onChange={(value) =>
                  updateParams({ difficulty: value === "all" ? null : value, scoreGte: null, scoreLt: null })
                }
              />
            ) : null}
            {hasRange ? (
              <RemovableChip
                label={`선택 구간 · ${formatScoreRangeLabel(scoreGte, scoreLt)}`}
                ariaLabel="선택 구간 해제"
                onRemove={() => updateParams({ scoreGte: null, scoreLt: null })}
              />
            ) : null}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <SegmentedControl
              label="보기"
              size="sm"
              options={VIEW_OPTIONS}
              value={view}
              onChange={(value) => updateParams({ view: value === "summary" ? null : value })}
            />
            <SegmentedControl
              label="정렬"
              size="sm"
              options={SORT_OPTIONS}
              value={sort}
              onChange={(value) => updateParams({ sort: value === "usage" ? null : value })}
              className="hidden sm:inline-flex"
            />
            <Select
              label="정렬"
              value={sort}
              options={SORT_OPTIONS}
              onChange={(value) => updateParams({ sort: value === "usage" ? null : value })}
              className="sm:hidden"
            />
          </div>
        </div>
        {list}
      </section>
    </RaidSeasonFrame>
  );
}

function myTierOf(
  uid: string,
  allStudents: RaidPartyStudentMap,
  recruitedStudentTiers: Record<string, number>,
): number | null {
  return recruitedStudentTiers[allStudents[uid]?.primaryUid ?? uid] ?? null;
}

type ImpactColumn = { key: string; difficulty: string | null };

// One grid for the header and every row: rank, student, usage, the view's columns, quick actions and the chevron. Below
// 36rem (a phone) the header hides and the view's columns move under the student. From 36rem the row is a table row,
// with narrower columns until 48rem; below 60rem the quick actions leave the row for the view's columns and stay in the
// details.
const ROW_GRID = cn(
  "grid grid-cols-[1.375rem_minmax(0,1fr)_auto_1.5rem] items-center gap-x-2.5 gap-y-1.5 px-3.5",
  "@min-[36rem]:grid-cols-[1.25rem_minmax(8.5rem,9rem)_5rem_minmax(0,1fr)_1.5rem] @min-[36rem]:gap-x-2",
  "@min-[48rem]:grid-cols-[1.375rem_minmax(10.5rem,12.5rem)_6.75rem_minmax(0,1fr)_1.5rem] @min-[48rem]:gap-x-2.5",
  "@min-[60rem]:grid-cols-[1.375rem_minmax(10.5rem,12.5rem)_6.75rem_minmax(0,1fr)_auto_1.5rem]",
);
const QUICK_ACTION = cn(
  "inline-flex min-h-[26px] items-center rounded-md bg-v2-surface px-2 text-xs whitespace-nowrap text-v2-fg-secondary ring-1 ring-v2-divider ring-inset hover:bg-v2-filled-hover hover:text-v2-fg v2-interaction-transition",
  v2FocusRing,
);
const DETAIL_ACTION = cn(
  "inline-flex min-h-7 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-v2-surface px-2.5 text-xs font-medium whitespace-nowrap text-v2-fg ring-1 ring-v2-divider ring-inset hover:bg-v2-filled-hover v2-interaction-transition",
  v2FocusRing,
);
const VIEW_CELL = "col-span-3 col-start-2 min-w-0 @min-[36rem]:col-span-1 @min-[36rem]:col-start-auto";

function summaryColumnsClassName(compare: boolean): string {
  return cn(
    "grid min-w-0 grid-cols-1 items-center gap-2 @min-[36rem]:gap-1.5 @min-[48rem]:gap-3",
    compare
      ? "@min-[36rem]:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)_minmax(0,1.2fr)] @min-[48rem]:grid-cols-[minmax(0,0.95fr)_minmax(0,1.1fr)_minmax(0,1.25fr)]"
      : "@min-[36rem]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]",
  );
}

function impactColumnLabel(column: ImpactColumn): string {
  return column.difficulty ? `${difficultyLabel(column.difficulty)} 중앙 시간 · 파티 변화` : "중앙 시간 · 파티 변화";
}

function MetaTableHeader({
  view,
  entry,
  compareDifficulties,
  impactColumns,
}: {
  view: ViewKey;
  entry: EntryKey;
  compareDifficulties: string[] | null;
  impactColumns: ImpactColumn[];
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        ROW_GRID,
        "hidden items-end border-b border-v2-divider pt-1.5 pb-1.5 text-[0.6875rem] text-v2-fg-tertiary @min-[36rem]:grid",
      )}
    >
      <span className="text-center">#</span>
      <span>학생</span>
      <span>{entry === "own" ? "출전율 (모집)" : entry === "assist" ? "출전율 (조력)" : "출전율"}</span>
      {view === "growth" ? (
        <span className="grid grid-cols-6 gap-1">
          {TIER_BUCKETS.map((bucket) => (
            <span key={bucket.key} className="inline-flex items-center justify-center gap-1">
              <span className={cn("size-1.5 rounded-sm", bucket.colorClassName)} />
              <TierBucketLabel bucket={bucket} />
            </span>
          ))}
        </span>
      ) : view === "impact" ? (
        <span className="grid gap-3" style={{ gridTemplateColumns: `repeat(${impactColumns.length}, minmax(0, 1fr))` }}>
          {impactColumns.map((column) => (
            <span key={column.key}>{impactColumnLabel(column)}</span>
          ))}
        </span>
      ) : (
        <span className={summaryColumnsClassName(compareDifficulties !== null)}>
          {/* The usage column beside it already says 출전율, so the narrow table drops the word. */}
          {compareDifficulties ? (
            <span className="whitespace-nowrap">
              {compareDifficulties.map(difficultyLabel).join(" · ")}
              <span className="hidden @min-[48rem]:inline"> 출전율</span>
            </span>
          ) : null}
          <span>모집 · 조력</span>
          <span>성장도 분포</span>
        </span>
      )}
      <span className="hidden @min-[60rem]:block" />
      <span />
    </div>
  );
}

function usageRatioIn(stats: RangeStats | undefined, uid: string): number {
  const usage = stats?.studentUsage.find((candidate) => candidate.studentUid === uid);
  return usage && stats && stats.sampleSize > 0 ? (usage.ownCount + usage.assistCount) / stats.sampleSize : 0;
}

function StudentMetaRow({
  rank,
  row,
  view,
  sampleSize,
  allStudents,
  myTier,
  difficulties,
  compareDifficulties,
  impactColumns,
  byDifficulty,
  expanded,
  onToggle,
  includePath,
  excludePath,
}: {
  rank: number;
  row: StudentRow;
  view: ViewKey;
  sampleSize: number;
  allStudents: RaidPartyStudentMap;
  myTier: number | null;
  difficulties: string[];
  compareDifficulties: string[] | null;
  impactColumns: ImpactColumn[];
  byDifficulty: Record<string, RangeStats> | null;
  expanded: boolean;
  onToggle: () => void;
  includePath: string;
  excludePath: string;
}) {
  const detailId = useId();
  const student = allStudents[row.uid];
  const studentName = student?.name ?? "알 수 없는 학생";
  const myBucket = myTier !== null ? tierBucketOf(myTier) : null;

  let viewCell: React.ReactNode;
  if (view === "growth") {
    viewCell = <TierHeatCells usage={row.usage} myBucket={myBucket} />;
  } else if (view === "impact") {
    viewCell = (
      <span className="grid gap-3" style={{ gridTemplateColumns: `repeat(${impactColumns.length}, minmax(0, 1fr))` }}>
        {impactColumns.map((column) => {
          const impact =
            compareDifficulties && column.difficulty
              ? studentImpactState(
                  byDifficulty?.[column.difficulty]?.studentUsage.find((usage) => usage.studentUid === row.uid)
                    ?.impact ?? null,
                )
              : row.impact;
          return (
            <span key={column.key} className="flex min-w-0 flex-col">
              <span className="text-xs text-v2-fg-tertiary @min-[36rem]:sr-only">{impactColumnLabel(column)}</span>
              {compareDifficulties && !byDifficulty ? (
                <Skeleton className="h-4 w-16 rounded-md" />
              ) : (
                <ImpactCell impact={impact} />
              )}
            </span>
          );
        })}
      </span>
    );
  } else {
    viewCell = (
      <span className={summaryColumnsClassName(compareDifficulties !== null)}>
        {compareDifficulties ? (
          <DifficultyUsageBars uid={row.uid} difficulties={compareDifficulties} byDifficulty={byDifficulty} />
        ) : null}
        <UsageSplitBar usage={row.usage} />
        <TierStack usage={row.usage} myBucket={myBucket} />
      </span>
    );
  }

  const detailImpactRows = compareDifficulties
    ? compareDifficulties.map((item) => ({
        key: item,
        difficulty: item,
        loading: byDifficulty === null,
        impact: studentImpactState(
          byDifficulty?.[item]?.studentUsage.find((usage) => usage.studentUid === row.uid)?.impact ?? null,
        ),
      }))
    : [{ key: "scope", difficulty: null, loading: false, impact: row.impact }];
  const showDetailImpact = detailImpactRows.some((item) => item.loading || item.impact.kind !== "unavailable");

  return (
    <li className="border-b border-v2-divider last:border-b-0">
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: The chevron button is the keyboard control; the row click is a larger target for it. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: The chevron button is the keyboard control; the row click is a larger target for it. */}
      <div
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a, button")) return;
          onToggle();
        }}
        className={cn(ROW_GRID, "cursor-pointer py-1.5 hover:bg-v2-hover v2-interaction-transition")}
      >
        <span className="text-center text-xs font-semibold text-v2-fg-tertiary tabular-nums">{rank}</span>
        <span className="flex min-w-0 items-center gap-2">
          <RoundStudentImage studentUid={row.uid} size={8} />
          <span className="flex min-w-0 flex-col">
            <span className="flex min-w-0 flex-wrap items-center gap-x-1">
              <span className="break-keep text-[0.8125rem] font-semibold text-v2-fg">{studentName}</span>
              {myTier !== null ? <MyTierChip tier={myTier} /> : null}
            </span>
            {student ? (
              <span className="flex items-center gap-1.5 text-xs whitespace-nowrap text-v2-fg-tertiary">
                {student.role ? <span>{roleLocale[student.role as keyof typeof roleLocale]}</span> : null}
                {student.role && student.attackType ? <span aria-hidden="true">·</span> : null}
                {student.attackType ? (
                  <span className="inline-flex items-center gap-1">
                    <span
                      aria-hidden="true"
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: `var(--v2-attr-${attackTypeColor[student.attackType]})` }}
                    />
                    {attackTypeLocale[student.attackType]}
                  </span>
                ) : null}
              </span>
            ) : null}
          </span>
        </span>
        <UsageCell ratio={row.ratio} usage={row.usage} sampleSize={sampleSize} />
        <span className={VIEW_CELL}>{viewCell}</span>
        <span className="hidden justify-end gap-1 @min-[60rem]:flex">
          <Link to={includePath} title="이 학생을 포함한 상위권 편성" className={QUICK_ACTION}>
            포함 편성
          </Link>
          <Link to={excludePath} title="이 학생을 제외한 상위권 편성" className={QUICK_ACTION}>
            제외
          </Link>
        </span>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailId}
          aria-label={`${studentName} 상세 ${expanded ? "접기" : "펼치기"}`}
          onClick={onToggle}
          className={cn(
            "col-start-4 row-start-1 flex size-6 cursor-pointer items-center justify-center rounded-md text-v2-fg-tertiary hover:bg-v2-filled-hover hover:text-v2-fg v2-interaction-transition @min-[36rem]:col-start-5 @min-[60rem]:col-start-6",
            v2FocusRing,
          )}
        >
          <ChevronDownIcon
            className={cn(
              "size-4 duration-v2-base ease-v2-standard transition-transform",
              expanded && "rotate-180 text-v2-fg",
            )}
            aria-hidden="true"
          />
        </button>
      </div>
      {expanded ? (
        <div
          id={detailId}
          className="mx-3.5 mb-2.5 grid gap-4 rounded-md bg-v2-inset p-3.5 @min-[44rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] @min-[44rem]:gap-5"
        >
          <DetailBlock
            title="성장도별 출전"
            legend={
              <span className="inline-flex items-center gap-2 text-[0.6875rem] font-normal text-v2-fg-tertiary">
                <span className="inline-flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-v2-fg-secondary" aria-hidden="true" />
                  모집
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-v2-fg-secondary opacity-40" aria-hidden="true" />
                  조력
                </span>
              </span>
            }
          >
            <TierRows usage={row.usage} myBucket={myBucket} />
          </DetailBlock>
          <div className="flex flex-col justify-between gap-3 @min-[44rem]:border-l @min-[44rem]:border-v2-divider @min-[44rem]:pl-5">
            <div className="flex flex-col gap-3">
              {showDetailImpact ? (
                <DetailBlock title="클리어 시간 · 파티 영향">
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 text-sm">
                    {detailImpactRows.map((item) => (
                      <Fragment key={item.key}>
                        {item.difficulty ? (
                          <dt className="text-xs text-v2-fg-tertiary">
                            <DifficultyName difficulty={item.difficulty} />
                          </dt>
                        ) : (
                          <dt className="sr-only">영향</dt>
                        )}
                        <dd className={cn(!item.difficulty && "col-span-2")}>
                          {item.loading ? (
                            <Skeleton className="h-4 w-32 rounded-md" />
                          ) : (
                            <ImpactValue impact={item.impact} />
                          )}
                        </dd>
                      </Fragment>
                    ))}
                  </dl>
                </DetailBlock>
              ) : null}
              {view !== "summary" ? (
                <DetailBlock title="출전 요약">
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 text-xs">
                    {difficulties.length > 1
                      ? difficulties.map((item) => (
                          <Fragment key={item}>
                            <dt className="text-v2-fg-tertiary">
                              <DifficultyName difficulty={item} />
                            </dt>
                            <dd className="text-v2-fg tabular-nums">
                              {byDifficulty ? formatShare(usageRatioIn(byDifficulty[item], row.uid)) : "…"}
                            </dd>
                          </Fragment>
                        ))
                      : null}
                    <dt className="text-v2-fg-tertiary">모집 · 조력</dt>
                    <dd className="text-v2-fg tabular-nums">
                      {`${formatShare(sampleSize > 0 ? row.usage.ownCount / sampleSize : 0)} · ${formatShare(sampleSize > 0 ? row.usage.assistCount / sampleSize : 0)}`}
                    </dd>
                  </dl>
                </DetailBlock>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Link to={`/students/${row.uid}`} className={DETAIL_ACTION}>
                학생부 보기 →
              </Link>
              <Link to={includePath} className={DETAIL_ACTION}>
                포함 편성 보기 →
              </Link>
              <Link to={excludePath} className={DETAIL_ACTION}>
                제외하고 보기 →
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function MyTierChip({ tier }: { tier: number }) {
  return (
    <span className="inline-flex h-4 shrink-0 items-center rounded-sm bg-v2-surface px-1 text-[0.6875rem] font-medium text-v2-fg-secondary ring-1 ring-v2-divider ring-inset">
      <TierFace tier={tier} iconClassName="size-2.5" />
      <span className="sr-only">내 학생 성장도</span>
    </span>
  );
}

function UsageCell({ ratio, usage, sampleSize }: { ratio: number; usage: RangeStatsStudentUsage; sampleSize: number }) {
  return (
    <span className="grid min-w-0 grid-cols-[auto] items-center gap-x-1.5 @min-[36rem]:grid-cols-[minmax(0,1fr)_2.75rem] @min-[48rem]:gap-x-2">
      <span className="hidden h-1.5 overflow-hidden rounded-full bg-v2-divider @min-[36rem]:block" aria-hidden="true">
        <span className="block h-full rounded-full bg-v2-accent" style={{ width: `${Math.min(1, ratio) * 100}%` }} />
      </span>
      <span className="text-right text-sm font-bold text-v2-fg tabular-nums">
        <span className="sr-only">출전율 </span>
        {formatShare(ratio)}
      </span>
      {/* Below 48rem the split bar carries this (under the student on a phone, in the next column from 36rem). */}
      <span className="col-span-full hidden text-[0.6875rem] whitespace-nowrap text-v2-fg-tertiary tabular-nums @min-[48rem]:block">
        {`모집 ${formatShare(sampleSize > 0 ? usage.ownCount / sampleSize : 0)} · 조력 ${formatShare(sampleSize > 0 ? usage.assistCount / sampleSize : 0)}`}
      </span>
    </span>
  );
}

function DifficultyUsageBars({
  uid,
  difficulties,
  byDifficulty,
}: {
  uid: string;
  difficulties: string[];
  byDifficulty: Record<string, RangeStats> | null;
}) {
  if (!byDifficulty) {
    return <Skeleton className="h-8 w-full rounded-md" />;
  }
  const values = difficulties.map((item) => ({ difficulty: item, ratio: usageRatioIn(byDifficulty[item], uid) }));
  const max = Math.max(0.01, ...values.map((value) => value.ratio));
  return (
    <span className="grid gap-0.5">
      {values.map((value) => (
        <span
          key={value.difficulty}
          className="grid grid-cols-[2.25rem_minmax(1rem,1fr)_2rem] items-center gap-1 text-[0.6875rem] whitespace-nowrap @min-[48rem]:grid-cols-[2.25rem_minmax(1.5rem,1fr)_2.5rem] @min-[48rem]:gap-1.5"
        >
          <span className="truncate text-v2-fg-tertiary">{difficultyLabel(value.difficulty)}</span>
          <span className="h-1.5 overflow-hidden rounded-full bg-v2-divider" aria-hidden="true">
            <span
              className="block h-full rounded-full"
              style={{ width: `${(value.ratio / max) * 100}%`, backgroundColor: difficultyColor(value.difficulty) }}
            />
          </span>
          <span className="text-right text-v2-fg-secondary tabular-nums">{formatShare(value.ratio)}</span>
        </span>
      ))}
    </span>
  );
}

function DetailBlock({
  title,
  legend,
  children,
}: {
  title: string;
  legend?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-v2-fg-tertiary">{title}</h3>
        {legend}
      </div>
      {children}
    </div>
  );
}

// 모집 in green and 조력 in blue, with both shares under the bar.
function UsageSplitBar({ usage }: { usage: RangeStatsStudentUsage }) {
  const total = usage.ownCount + usage.assistCount;
  const ownShare = total > 0 ? usage.ownCount / total : 0;
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="flex h-2 w-full overflow-hidden rounded-full bg-v2-divider" aria-hidden="true">
        <span className="bg-v2-attr-green" style={{ width: `${ownShare * 100}%` }} />
        <span className="bg-v2-accent" style={{ width: `${total > 0 ? (1 - ownShare) * 100 : 0}%` }} />
      </span>
      <span className="flex justify-between gap-x-1.5 overflow-hidden text-[0.6875rem] whitespace-nowrap tabular-nums">
        <span className="text-v2-attr-green">{`모집 ${formatShare(ownShare)}`}</span>
        <span className="text-v2-accent">{`조력 ${formatShare(total > 0 ? 1 - ownShare : 0)}`}</span>
      </span>
    </span>
  );
}

function TierBucketLabel({ bucket }: { bucket: (typeof TIER_BUCKETS)[number] }) {
  return bucket.weapon !== null ? (
    <span className="inline-flex items-center gap-0.5">
      <img src="/icons/exclusive_weapon.png" alt="" className="size-3 shrink-0" />
      {bucket.label}
    </span>
  ) : (
    <span>{bucket.label}</span>
  );
}

// Growth shares over every appearance: slotsByTier holds the own entries and assistsByTier the assists.
function tierShares(usage: RangeStatsStudentUsage) {
  const counts = bucketTierCounts([...usage.slotsByTier, ...usage.assistsByTier]);
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return TIER_BUCKETS.map((bucket) => ({ bucket, share: total > 0 ? counts[bucket.key] / total : 0 }));
}

// The six growth buckets as one stacked bar, the Sensei's own bucket outlined, and the three largest buckets named.
function TierStack({ usage, myBucket }: { usage: RangeStatsStudentUsage; myBucket: TierBucketKey | null }) {
  const shares = tierShares(usage);
  // Name the buckets with at least 10% of the appearances, up to three; a spread-out student keeps its largest one.
  const ranked = [...shares].filter((item) => item.share > 0).sort((left, right) => right.share - left.share);
  const major = ranked.filter((item) => item.share >= 0.1).slice(0, 3);
  const top = major.length > 0 ? major : ranked.slice(0, 1);
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="flex h-2.5 w-full rounded-sm bg-v2-divider" aria-hidden="true">
        {shares
          .filter((item) => item.share > 0)
          .map((item) => (
            <span
              key={item.bucket.key}
              className={cn(
                "h-full first:rounded-l-sm last:rounded-r-sm",
                item.bucket.colorClassName,
                item.bucket.key === myBucket &&
                  "relative z-10 outline-[1.5px] outline-offset-1 outline-v2-fg outline-solid",
              )}
              style={{ width: `${item.share * 100}%` }}
            />
          ))}
      </span>
      {/* One line: a name that does not fit wraps onto the hidden second line, so no name is cut in half. */}
      <span className="flex h-4 flex-wrap items-center gap-x-2 overflow-hidden text-[0.6875rem] leading-4 whitespace-nowrap text-v2-fg-tertiary tabular-nums">
        {top.map((item, index) => (
          // The third name needs the width the row has once the quick actions sit beside it.
          <span
            key={item.bucket.key}
            className={cn(
              "inline-flex shrink-0 items-center gap-0.5",
              index === 2 && "hidden @min-[60rem]:inline-flex",
            )}
          >
            <span className={cn("size-1.5 rounded-sm", item.bucket.colorClassName)} aria-hidden="true" />
            <TierBucketLabel bucket={item.bucket} />
            <span className="ml-0.5 text-v2-fg-secondary">{formatShare(item.share)}</span>
            {item.bucket.key === myBucket ? <span className="sr-only">내 학생 성장도</span> : null}
          </span>
        ))}
      </span>
    </span>
  );
}

// The 성장도 view: a cell per growth bucket, stronger for a larger share, the Sensei's own bucket outlined.
function TierHeatCells({ usage, myBucket }: { usage: RangeStatsStudentUsage; myBucket: TierBucketKey | null }) {
  const shares = tierShares(usage);
  const max = Math.max(0.0001, ...shares.map((item) => item.share));
  return (
    <span className="grid grid-cols-6 gap-1">
      {shares.map((item) => (
        <span
          key={item.bucket.key}
          className={cn(
            "relative flex h-8 items-center justify-center overflow-hidden rounded-md text-xs tabular-nums",
            item.bucket.key === myBucket && "ring-[1.5px] ring-v2-fg ring-inset",
          )}
        >
          <span
            aria-hidden="true"
            className={cn("absolute inset-0", item.bucket.colorClassName)}
            style={{ opacity: item.share > 0 ? 0.15 + 0.6 * (item.share / max) : 0 }}
          />
          <span className="sr-only">{`${item.bucket.weapon !== null ? `고유무기 ${item.bucket.label}` : item.bucket.label} `}</span>
          <span
            className={cn("relative", item.share > 0 ? "font-semibold text-v2-fg" : "font-normal text-v2-fg-tertiary")}
          >
            {item.share > 0 ? formatShare(item.share) : "—"}
          </span>
          {item.bucket.key === myBucket ? <span className="sr-only">내 학생 성장도</span> : null}
        </span>
      ))}
    </span>
  );
}

// The detail's growth rows: own entries in the bucket's color and assists lighter.
function TierRows({ usage, myBucket }: { usage: RangeStatsStudentUsage; myBucket: TierBucketKey | null }) {
  const own = bucketTierCounts(usage.slotsByTier);
  const assist = bucketTierCounts(usage.assistsByTier);
  const total = TIER_BUCKETS.reduce((sum, bucket) => sum + own[bucket.key] + assist[bucket.key], 0);
  return (
    <ul className="flex flex-col gap-1">
      {TIER_BUCKETS.map((bucket) => {
        const owned = own[bucket.key];
        const assisted = assist[bucket.key];
        const all = owned + assisted;
        const mine = bucket.key === myBucket;
        return (
          <li
            key={bucket.key}
            className={cn(
              "grid grid-cols-[2.5rem_3rem_minmax(0,1fr)] items-center gap-2 text-xs",
              mine && "font-semibold",
            )}
          >
            <TierBucketLabel bucket={bucket} />
            <span className="text-right text-v2-fg-secondary tabular-nums">
              {formatShare(total > 0 ? all / total : 0)}
            </span>
            <span className="flex items-center gap-2">
              <span className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-v2-surface" aria-hidden="true">
                <span
                  className={bucket.colorClassName}
                  style={{ width: `${total > 0 ? (owned / total) * 100 : 0}%` }}
                />
                <span
                  className={cn(bucket.colorClassName, "opacity-45")}
                  style={{ width: `${total > 0 ? (assisted / total) * 100 : 0}%` }}
                />
              </span>
              {mine ? (
                <span className="shrink-0 rounded-sm bg-v2-surface px-1.5 py-px text-[0.6875rem] font-medium text-v2-fg ring-1 ring-v2-divider ring-inset">
                  내 학생
                </span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// A shorter median clear time with the student is good news; a longer one is bad news.
function impactToneClassName(diffSec: number): string {
  return diffSec < 0 ? "text-v2-success" : diffSec > 0 ? "text-v2-danger" : "text-v2-fg-secondary";
}

function ImpactCell({ impact }: { impact: ImpactState }) {
  if (impact.kind === "insufficient") {
    return <span className="text-xs text-v2-fg-tertiary">비교군 부족</span>;
  }
  if (impact.kind === "unavailable") {
    return <span className="text-sm text-v2-fg-tertiary">—</span>;
  }
  return (
    <span className="flex flex-col tabular-nums">
      <span className={cn("text-sm font-bold", impactToneClassName(impact.diffSec))}>
        {formatSecondsDelta(impact.diffSec)}
      </span>
      <span className="text-[0.6875rem] text-v2-fg-tertiary">{`파티 ${formatPartyCountDelta(impact.partyCountDiff)}`}</span>
    </span>
  );
}

function ImpactValue({ impact }: { impact: ImpactState }) {
  if (impact.kind === "insufficient") {
    return <span className="text-sm text-v2-fg-secondary">비교군 부족</span>;
  }
  if (impact.kind === "unavailable") {
    return <span className="text-sm text-v2-fg-tertiary">—</span>;
  }
  return (
    <span className={cn("text-sm font-medium tabular-nums", impactToneClassName(impact.diffSec))}>
      {`중앙 시간 ${formatSecondsDelta(impact.diffSec)} · 파티 ${formatPartyCountDelta(impact.partyCountDiff)}`}
    </span>
  );
}

function MetaLegend() {
  return (
    <div className="flex flex-col gap-1.5 text-xs text-v2-fg-tertiary">
      <p>
        출전율 = 출전 횟수 ÷ 기록 수. 여러 파티로 클리어한 기록은 파티마다 조력 학생을 따로 쓸 수 있어 100%를 넘을 수
        있어요.
      </p>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {TIER_BUCKETS.map((bucket) => (
          <span key={bucket.key} className="inline-flex items-center gap-1">
            <span className={cn("size-2 rounded-sm", bucket.colorClassName)} aria-hidden="true" />
            <TierBucketLabel bucket={bucket} />
          </span>
        ))}
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-sm ring-[1.5px] ring-v2-fg ring-inset" aria-hidden="true" />내
          학생 성장도
        </span>
      </p>
    </div>
  );
}
