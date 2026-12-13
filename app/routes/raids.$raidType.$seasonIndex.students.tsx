import { ChevronDownIcon } from "@heroicons/react/16/solid";
import { FunnelIcon } from "@heroicons/react/24/outline";
import { useId, useMemo, useState } from "react";
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import { PanelAction, PanelSheet } from "~/components/v2/layout";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Button } from "~/components/v2/primitives/Button";
import { RemovableChip } from "~/components/v2/primitives/RemovableChip";
import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { SectionTabs } from "~/components/v2/primitives/SectionTabs";
import { Select } from "~/components/v2/primitives/Select";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { buildRaidPartyStudentMap, type RaidPartyStudentMap } from "~/domain/raid-party";
import {
  bucketTierCounts,
  difficultyLabel,
  formatPartyCountDelta,
  formatSecondsDelta,
  formatScoreRangeLabel,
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
import { attackTypeLocale, roleLocale } from "~/locales/ko";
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

const VIEW_ITEMS: { id: ViewKey; label: string }[] = [
  { id: "summary", label: "요약" },
  { id: "growth", label: "성장도" },
  { id: "impact", label: "클리어 영향" },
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
  { value: "striker", label: roleLocale.striker },
  { value: "special", label: roleLocale.special },
];
const ATTACK_TYPES = [Attack.Explosive, Attack.Piercing, Attack.Mystic, Attack.Sonic, Attack.Chemical] as const;
const ATTACK_CHOICES: FilterChoice<string>[] = [
  { value: "all", label: "전체" },
  ...ATTACK_TYPES.map((attack) => ({ value: attack, label: attackTypeLocale[attack] })),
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
          <h3 className="text-xs font-semibold text-v2-fg-tertiary">학생 검색</h3>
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
    list = (
      <div className="flex flex-col gap-v2-block-gap">
        <ol className={cn("flex flex-col gap-v2-list-gap", scopeStats.status === "loading" && "opacity-60")}>
          {rows.slice(0, visibleCount).map((row, index) => (
            <StudentMetaRow
              key={row.uid}
              rank={index + 1}
              row={row}
              view={view}
              allStudents={allStudents}
              myTier={hasRecruitedStudentData ? myTierOf(row.uid, allStudents, recruitedStudentTiers) : null}
              difficulties={difficulties}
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
        {rows.length > visibleCount ? (
          <div className="flex justify-center">
            <Button variant="secondary" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
              더 보기
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <RaidSeasonFrame
      filterPanel={filterPanel}
      mobilePanels={[{ panelId: FILTER_PANEL_ID, title: "필터", Icon: FunnelIcon }]}
    >
      <section aria-labelledby="raid-student-meta-title" className="flex flex-col gap-v2-block-gap">
        <h2 id="raid-student-meta-title" className="sr-only">
          학생 메타
        </h2>
        <div className="flex flex-wrap items-center gap-1.5">
          <FilterChoiceRow
            choices={scopeChoices}
            value={hasRange ? "" : (difficulty ?? "all")}
            onChange={(value) =>
              updateParams({ difficulty: value === "all" ? null : value, scoreGte: null, scoreLt: null })
            }
          />
          {hasRange ? (
            <RemovableChip
              label={`선택 구간 · ${formatScoreRangeLabel(scoreGte, scoreLt)}`}
              ariaLabel="선택 구간 해제"
              onRemove={() => updateParams({ scoreGte: null, scoreLt: null })}
            />
          ) : null}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <SectionTabs
            items={VIEW_ITEMS}
            selectedId={view}
            label="보기"
            onChange={(id) => updateParams({ view: id === "summary" ? null : id })}
          />
          <Select
            label="정렬"
            value={sort}
            options={SORT_OPTIONS}
            onChange={(value) => updateParams({ sort: value === "usage" ? null : value })}
          />
        </div>
        {stats ? (
          <p className="text-sm text-v2-fg-secondary tabular-nums">{`학생 ${rows.length.toLocaleString()}명`}</p>
        ) : null}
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

function StudentMetaRow({
  rank,
  row,
  view,
  allStudents,
  myTier,
  difficulties,
  byDifficulty,
  expanded,
  onToggle,
  includePath,
  excludePath,
}: {
  rank: number;
  row: StudentRow;
  view: ViewKey;
  allStudents: RaidPartyStudentMap;
  myTier: number | null;
  difficulties: string[];
  byDifficulty: Record<string, RangeStats> | null;
  expanded: boolean;
  onToggle: () => void;
  includePath: string;
  excludePath: string;
}) {
  const detailId = useId();
  const student = allStudents[row.uid];
  const { name, variant } = splitVisibleStudentName(student?.name ?? "알 수 없는 학생");
  const myBucket = myTier !== null ? tierBucketOf(myTier) : null;

  return (
    <li className="rounded-lg bg-v2-surface">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailId}
        onClick={onToggle}
        className={cn(
          "grid w-full cursor-pointer grid-cols-[1.5rem_3rem_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-v2-row-x py-v2-row-y text-left hover:bg-v2-hover v2-interaction-transition md:grid-cols-[1.5rem_3rem_minmax(0,10rem)_minmax(0,1fr)_auto]",
          v2FocusRing,
        )}
      >
        <span className="text-sm text-v2-fg-tertiary tabular-nums">{rank}</span>
        <span className="w-12">
          <StudentThumb studentUid={row.uid} name={name} variant={variant} fluid showCaption={false} />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium text-v2-fg">{student?.name ?? name}</span>
          <span className="text-sm text-v2-fg-secondary tabular-nums">{`출전율 ${formatShare(row.ratio)}`}</span>
        </span>
        <span className="col-span-4 row-start-2 min-w-0 md:col-span-1 md:row-start-auto">
          {view === "summary" ? (
            <UsageSplitBar usage={row.usage} />
          ) : view === "growth" ? (
            <TierBreakdown usage={row.usage} myBucket={myBucket} />
          ) : (
            <ImpactValue impact={row.impact} />
          )}
        </span>
        <ChevronDownIcon
          className={cn(
            "col-start-4 row-start-1 size-4 text-v2-fg-tertiary duration-v2-base ease-v2-standard transition-transform md:col-start-5",
            expanded && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      {expanded ? (
        <div
          id={detailId}
          className="flex flex-col gap-v2-block-gap border-t border-v2-divider px-v2-row-x py-v2-block-p"
        >
          {difficulties.length > 1 ? (
            <DetailBlock title="난이도별 출전율">
              {byDifficulty ? (
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {difficulties.map((item) => {
                    const stats = byDifficulty[item];
                    const usage = stats?.studentUsage.find((candidate) => candidate.studentUid === row.uid);
                    const ratio =
                      usage && stats.sampleSize > 0 ? (usage.ownCount + usage.assistCount) / stats.sampleSize : 0;
                    return (
                      <li key={item} className="flex gap-1.5">
                        <span className="text-v2-fg-secondary">{difficultyLabel(item)}</span>
                        <span className="text-v2-fg tabular-nums">{formatShare(ratio)}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <Skeleton className="h-5 w-48 rounded-md" />
              )}
            </DetailBlock>
          ) : null}
          <DetailBlock title="모집 · 조력">
            <UsageSplitBar usage={row.usage} />
          </DetailBlock>
          <DetailBlock title="성장도">
            <TierBreakdown usage={row.usage} myBucket={myBucket} showLegend />
          </DetailBlock>
          <DetailBlock title="클리어 시간 영향">
            <ImpactValue impact={row.impact} />
          </DetailBlock>
          <div className="flex flex-wrap justify-end gap-x-4 gap-y-1">
            <Link to={includePath} className={detailLinkClassName}>
              이 학생 포함 편성 보기 →
            </Link>
            <Link to={excludePath} className={detailLinkClassName}>
              제외하고 보기 →
            </Link>
          </div>
        </div>
      ) : null}
    </li>
  );
}

const detailLinkClassName = cn(
  "rounded text-sm font-medium text-v2-accent hover:underline underline-offset-2 v2-interaction-transition",
  v2FocusRing,
);

function DetailBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-xs font-semibold text-v2-fg-tertiary">{title}</h3>
      {children}
    </div>
  );
}

function UsageSplitBar({ usage }: { usage: RangeStatsStudentUsage }) {
  const total = usage.ownCount + usage.assistCount;
  const ownShare = total > 0 ? usage.ownCount / total : 0;
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-v2-inset" aria-hidden="true">
        <span className="bg-v2-accent" style={{ width: `${ownShare * 100}%` }} />
        <span className="bg-v2-attr-blue" style={{ width: `${(1 - ownShare) * 100}%` }} />
      </span>
      <span className="flex justify-between gap-2 text-xs text-v2-fg-secondary tabular-nums">
        <span>{`모집 ${formatShare(ownShare)}`}</span>
        <span>{`조력 ${formatShare(total > 0 ? 1 - ownShare : 0)}`}</span>
      </span>
    </span>
  );
}

function TierBucketLabel({ bucket }: { bucket: (typeof TIER_BUCKETS)[number] }) {
  return bucket.weapon !== null ? (
    <span className="inline-flex items-center gap-0.5">
      <img src="/icons/exclusive_weapon.png" alt="" className="size-3" />
      {bucket.label}
    </span>
  ) : (
    <span>{bucket.label}</span>
  );
}

function TierBreakdown({
  usage,
  myBucket,
  showLegend = false,
}: {
  usage: RangeStatsStudentUsage;
  myBucket: TierBucketKey | null;
  showLegend?: boolean;
}) {
  const counts = bucketTierCounts(usage.slotsByTier);
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-v2-inset" aria-hidden="true">
        {TIER_BUCKETS.map((bucket) => (
          <span
            key={bucket.key}
            className={bucket.colorClassName}
            style={{ width: `${total > 0 ? (counts[bucket.key] / total) * 100 : 0}%` }}
          />
        ))}
      </span>
      <span className={cn("flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs tabular-nums", !showLegend && "max-md:hidden")}>
        {TIER_BUCKETS.map((bucket) => {
          const mine = bucket.key === myBucket;
          return (
            <span
              key={bucket.key}
              className={cn(
                "inline-flex items-center gap-1 rounded px-0.5",
                mine ? "bg-v2-accent-subtle font-semibold text-v2-fg" : "text-v2-fg-secondary",
              )}
            >
              <span className={cn("size-2 rounded-full", bucket.colorClassName)} aria-hidden="true" />
              <TierBucketLabel bucket={bucket} />
              <span>{formatShare(total > 0 ? counts[bucket.key] / total : 0)}</span>
              {mine ? <span className="sr-only">내 학생 성장도</span> : null}
            </span>
          );
        })}
      </span>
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
    <span
      className={cn("text-sm font-medium tabular-nums", impact.diffSec < 0 ? "text-v2-accent" : "text-v2-fg-secondary")}
    >
      {`중앙 시간 ${formatSecondsDelta(impact.diffSec)} · 파티 ${formatPartyCountDelta(impact.partyCountDiff)}`}
    </span>
  );
}
