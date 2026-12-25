import { ChevronDownIcon } from "@heroicons/react/16/solid";
import { FunnelIcon } from "@heroicons/react/24/outline";
import { Fragment, useId, useMemo, useState } from "react";
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { DifficultyName, difficultyColor } from "~/components/v2/features/raids/DifficultyDot";
import { TierBucketLabel, TierLegend, TierStack } from "~/components/v2/features/raids/TierStack";
import { AttributeMark } from "~/components/v2/features/students/DirectoryFilterPanel";
import { RoundStudentImage } from "~/components/v2/features/students/RoundStudentImage";
import { PanelAction, PanelSheet } from "~/components/v2/layout";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { RemovableChip } from "~/components/v2/primitives/RemovableChip";
import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { Select } from "~/components/v2/primitives/Select";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { buildRaidPartyStudentMap, type RaidPartyStudentMap } from "~/domain/raid-party";
import {
  bucketTierCounts,
  difficultyLabel,
  formatClearTimeImpact,
  formatPartyCountImpact,
  formatScoreRangeLabel,
  formatShare,
  type ImpactState,
  seasonDifficulties,
  seasonScreenPath,
  studentImpactState,
  TIER_BUCKETS,
  type TierBucketKey,
  tierBucketOf,
  tierBucketShares,
} from "~/domain/raid-season-detail";
import { filterStudentByName } from "~/filters/student";
import { Attack } from "~/graphql/graphql";
import { fetchRaidOverview } from "~/lib/ranks/overview";
import { fetchRangeStats, type RangeStats, type RangeStatsStudentUsage } from "~/lib/ranks/range-stats";
import { defineMessages } from "~/lib/messages";
import { parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { attackTypeColor, roleColor } from "~/locales/ko";
import type { RaidType } from "~/models/content.d";
import { getRecruitedStudentTiers } from "~/models/recruited-student";
import { getAllStudentsMap, getStudentForms } from "~/models/student";
import { loadRaidStudentNaming } from "~/views/raid-names";
import type { RaidPageContext } from "./raids.$raidType.$seasonIndex";
import { type FilterChoice, FilterChoiceRow } from "./raids.$raidType.$seasonIndex._components/FilterChoiceRow";
import { RaidSeasonFrame } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";
import { useRanksData } from "./raids.$raidType.$seasonIndex._components/use-ranks-data";

const messages = defineMessages({
  ko: {
    title: "학생 메타",
    views: { summary: "요약", growth: "성장도", impact: "클리어 영향" },
    sorts: { usage: "출전율순", assist: "조력 의존도순", impact: "클리어 시간 영향순" },
    all: "전체",
    own: "모집",
    assist: "조력",
    selectedRange: "선택 구간",
    selectedRangeChip: (range: string) => `선택 구간 · ${range}`,
    clearRange: "선택 구간 해제",
    allDifficulties: "전체 난이도",
    filter: "필터",
    reset: "초기화",
    entryType: "출전 구분",
    role: "역할",
    attackType: "공격 타입",
    searchStudents: "학생 검색",
    studentName: "학생 이름",
    loadFailed: (message: string) => `학생 통계를 불러오지 못했어요: ${message}`,
    empty: "조건에 맞는 학생이 없어요",
    showMore: (count: number) => `더 보기 (${count.toLocaleString()}명)`,
    showLess: "접기",
    platinumBasis: "플래티넘 기준",
    defenseTypeBasis: "방어 타입별 상위권 기준",
    difficulty: "난이도",
    view: "보기",
    sort: "정렬",
    difficultyImpact: (difficulty: string) => `${difficulty} 클리어 영향`,
    impact: "클리어 영향",
    student: "학생",
    usage: "출전율",
    usageOwn: "출전율 (모집)",
    usageAssist: "출전율 (조력)",
    // The column beside the difficulty names already says 출전율.
    difficultyUsageSuffix: " 출전율",
    growthSpread: "성장도 분포",
    teamsWithStudent: "포함한 편성 보기",
    teamsWithStudentLink: "포함한 편성 보기 →",
    details: (name: string, expanded: boolean) => `${name} 상세 ${expanded ? "접기" : "펼치기"}`,
    unknownStudent: "알 수 없는 학생",
    usageByGrowth: "성장도별 출전",
    clearChange: "편성 시 클리어 변화",
    impactLabel: "영향",
    usageByDifficulty: "난이도별 출전율",
    studentPage: "학생부 보기 →",
    ownShare: (share: string) => `모집 ${share}`,
    assistShare: (share: string) => `조력 ${share}`,
    weapon: "고유무기",
    myGrowth: "내 학생 성장도",
    insufficient: "비교군 부족",
    usageNote: "출전율 : 출전 횟수 ÷ 기록 수. 조력 학생으로 두 번 편성한 경우 100%를 넘을 수 있어요.",
    impactNote: "클리어 영향 : 해당 학생을 포함한 편성과 포함하지 않는 편성의 기록 차이.",
  },
  en: {
    title: "Student Meta",
    views: { summary: "Summary", growth: "Growth", impact: "Clear Impact" },
    sorts: { usage: "Usage Rate", assist: "Assist Reliance", impact: "Time Impact" },
    all: "All",
    own: "Own",
    assist: "Assist",
    selectedRange: "Selected Range",
    selectedRangeChip: (range: string) => `Range: ${range}`,
    clearRange: "Clear selected range",
    allDifficulties: "All difficulties",
    filter: "Filters",
    reset: "Reset",
    entryType: "Entry Type",
    role: "Role",
    attackType: "Attack Type",
    searchStudents: "Search Students",
    studentName: "Student name",
    loadFailed: (message: string) => `Couldn't load the student stats: ${message}`,
    empty: "No students match these filters.",
    showMore: (count: number) => `Show ${count.toLocaleString("en-US")} more`,
    showLess: "Show less",
    platinumBasis: "JP Platinum clears",
    defenseTypeBasis: "JP top ranks for this defense type",
    difficulty: "Difficulty",
    view: "View",
    sort: "Sort",
    difficultyImpact: (difficulty: string) => `${difficulty} Impact`,
    impact: "Clear Impact",
    student: "Student",
    usage: "Usage Rate",
    usageOwn: "Usage (Own)",
    usageAssist: "Usage (Assist)",
    difficultyUsageSuffix: " Usage",
    growthSpread: "Growth Spread",
    teamsWithStudent: "View teams",
    teamsWithStudentLink: "View teams →",
    details: (name: string, expanded: boolean) => `${expanded ? "Hide" : "Show"} details for ${name}`,
    unknownStudent: "Unknown student",
    usageByGrowth: "Usage by Growth",
    clearChange: "Clear Impact When Fielded",
    impactLabel: "Impact",
    usageByDifficulty: "Usage Rate by Difficulty",
    studentPage: "Student page →",
    ownShare: (share: string) => `Own ${share}`,
    assistShare: (share: string) => `Assist ${share}`,
    weapon: "Exclusive Weapon",
    myGrowth: "My growth",
    insufficient: "Too few to compare",
    usageNote: "Usage rate: appearances ÷ records. It can exceed 100% when a student appears twice, once as an assist.",
    impactNote:
      "Clear impact: the difference in clear time and team count between clears with and without the student.",
  },
});

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const { env } = context.cloudflare;
  const [rawAllStudents, studentForms, nameStudents, sensei] = await Promise.all([
    getAllStudentsMap(env, true),
    getStudentForms(env),
    loadRaidStudentNaming(env, parseSiteAddress(new URL(request.url).pathname).language),
    getActiveSensei(env, request),
  ]);
  return {
    allStudents: nameStudents(buildRaidPartyStudentMap(rawAllStudents, studentForms)),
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

const VIEW_KEYS = ["summary", "growth", "impact"] as const;
const SORT_KEYS = ["usage", "assist", "impact"] as const;
const ENTRY_KEYS = ["all", "own", "assist"] as const;
const ATTACK_TYPES = [Attack.Explosive, Attack.Piercing, Attack.Mystic, Attack.Sonic, Attack.Chemical] as const;

function filterChoices(language: SiteLanguage) {
  const text = messages[language];
  const { role, attackType } = gameTerms[language];
  const entries: FilterChoice<EntryKey>[] = ENTRY_KEYS.map((value) => ({ value, label: text[value] }));
  const roles: FilterChoice<RoleKey>[] = [
    { value: "all", label: text.all },
    { value: "striker", label: role.striker, mark: <AttributeMark color={roleColor.striker} /> },
    { value: "special", label: role.special, mark: <AttributeMark color={roleColor.special} /> },
  ];
  const attacks: FilterChoice<string>[] = [
    { value: "all", label: text.all },
    ...ATTACK_TYPES.map((attack) => ({
      value: attack,
      label: attackType[attack],
      mark: <AttributeMark color={attackTypeColor[attack]} />,
    })),
  ];
  return { entries, roles, attacks };
}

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
  const language = useSiteLanguage();
  const text = messages[language];
  const choices = filterChoices(language);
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
      { replace: true, preventScrollReset: true, state: page.linkState },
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

  // A single-difficulty season still passes that difficulty so ranks.baql.net returns clear-time impact.
  const effectiveDifficulty = hasRange ? null : (difficulty ?? (difficulties.length === 1 ? difficulties[0] : null));
  const scopeKey = hasRange ? `range:${scoreGte ?? ""}:${scoreLt ?? ""}` : `difficulty:${effectiveDifficulty ?? "all"}`;
  const scopeStats = useRanksData(`${raidType}:${season}:${defenseType}:${scopeKey}`, () =>
    hasRange
      ? fetchRangeStats({ raidType, season, defenseType, scoreGte, scoreLt, topParties: 1 })
      : effectiveDifficulty
        ? fetchRangeStats({ raidType, season, defenseType, difficulty: effectiveDifficulty, topParties: 1 })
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

  // Across all difficulties, each row compares its usage and its clear-time effect per difficulty.
  const compareDifficulties = !hasRange && difficulty === null && difficulties.length > 1 ? difficulties : null;
  const sortOptions = SORT_KEYS.filter((key) => !hasRange || key !== "impact").map((value) => ({
    value,
    label: text.sorts[value],
  }));
  const effectiveSort: SortKey = hasRange && sort === "impact" ? "usage" : sort;

  const rows = useMemo<StudentRow[]>(() => {
    const stats = scopeStats.data;
    if (!stats) return [];
    const normalizedQuery = query.trim();
    const byDifficultyImpact =
      compareDifficulties && byDifficulty.data
        ? new Map(
            compareDifficulties.map((item) => [
              item,
              new Map(
                (byDifficulty.data?.[item]?.studentUsage ?? []).map((usage) => [
                  usage.studentUid,
                  studentImpactState(usage.impact),
                ]),
              ),
            ]),
          )
        : null;
    const sortImpactOf = (row: StudentRow): ImpactState => {
      if (!compareDifficulties || !byDifficultyImpact) return row.impact;
      for (const item of compareDifficulties) {
        const state = byDifficultyImpact.get(item)?.get(row.uid);
        if (state?.kind === "value") return state;
      }
      return row.impact;
    };
    return stats.studentUsage
      .flatMap((usage) => {
        const student = allStudents[usage.studentUid];
        if (!student) return [];
        if (role !== "all" && student.role !== role) return [];
        if (attack !== "all" && student.attackType !== attack) return [];
        if (normalizedQuery && filterStudentByName(normalizedQuery, [student], undefined, language).length === 0)
          return [];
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
        if (effectiveSort === "assist") return right.assistShare - left.assistShare || right.count - left.count;
        if (effectiveSort === "impact") {
          const leftImpact = sortImpactOf(left);
          const rightImpact = sortImpactOf(right);
          const leftValue = leftImpact.kind === "value" ? leftImpact.diffSec : Number.POSITIVE_INFINITY;
          const rightValue = rightImpact.kind === "value" ? rightImpact.diffSec : Number.POSITIVE_INFINITY;
          return leftValue - rightValue || right.count - left.count;
        }
        return right.count - left.count;
      });
  }, [
    scopeStats.data,
    allStudents,
    language,
    role,
    attack,
    query,
    entry,
    effectiveSort,
    compareDifficulties,
    byDifficulty.data,
  ]);

  const impactColumns: ImpactColumn[] = compareDifficulties
    ? compareDifficulties.map((item) => ({ key: item, difficulty: item }))
    : [{ key: "scope", difficulty: hasRange ? null : (difficulty ?? difficulties[0] ?? null) }];

  const scopeBasisLabel = hasRange
    ? text.selectedRange
    : difficulty
      ? difficultyLabel(difficulty, language)
      : difficulties.length === 1
        ? difficultyLabel(difficulties[0], language)
        : text.allDifficulties;
  const scopeChoices: FilterChoice<string>[] = [
    { value: "all", label: text.all },
    ...difficulties.map((item) => ({ value: item, label: difficultyLabel(item, language) })),
  ];
  const filtersActive = entry !== "all" || role !== "all" || attack !== "all" || query !== "";
  const resetFilters = () => {
    setQuery("");
    updateParams({ entry: null, role: null, attack: null });
  };

  const filterPanel = (
    <PanelSheet
      panelId={FILTER_PANEL_ID}
      title={text.filter}
      Icon={FunnelIcon}
      headerAction={
        filtersActive ? (
          <PanelAction variant="danger" onClick={resetFilters}>
            {text.reset}
          </PanelAction>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-v2-block-gap">
        <FilterChoiceRow
          title={text.entryType}
          choices={choices.entries}
          value={entry}
          onChange={(value) => updateParams({ entry: value === "all" ? null : value })}
        />
        <FilterChoiceRow
          title={text.role}
          choices={choices.roles}
          value={role}
          onChange={(value) => updateParams({ role: value === "all" ? null : value })}
        />
        <FilterChoiceRow
          title={text.attackType}
          choices={choices.attacks}
          value={attack}
          onChange={(value) => updateParams({ attack: value === "all" ? null : value })}
        />
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold text-v2-fg-tertiary sm:text-xs">{text.searchStudents}</h3>
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value);
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label={text.searchStudents}
            placeholder={text.studentName}
          />
        </div>
      </div>
    </PanelSheet>
  );

  const stats = scopeStats.data;
  let list: React.ReactNode;
  if (scopeStats.status === "error") {
    list = <StatusNotice tone="danger">{text.loadFailed(scopeStats.message)}</StatusNotice>;
  } else if (!stats) {
    list = <Skeleton className="h-96 w-full rounded-lg" />;
  } else if (rows.length === 0) {
    list = (
      <p className="rounded-lg bg-v2-surface p-v2-block-p text-center text-sm text-v2-fg-secondary">{text.empty}</p>
    );
  } else {
    const hiddenCount = rows.length - visibleCount;
    list = (
      <div className="flex flex-col gap-v2-block-gap">
        <TierLegend />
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
                entry={entry}
                view={view}
                sampleSize={stats.sampleSize}
                allStudents={allStudents}
                myTier={hasRecruitedStudentData ? myTierOf(row.uid, allStudents, recruitedStudentTiers) : null}
                difficulties={difficulties}
                compareDifficulties={compareDifficulties}
                impactColumns={impactColumns}
                byDifficulty={byDifficulty.data}
                byDifficultyError={byDifficulty.status === "error"}
                expanded={expandedUid === row.uid}
                onToggle={() => setExpandedUid((current) => (current === row.uid ? null : row.uid))}
                includePath={seasonScreenPath(`${raidPath}/ranks`, defenseQuery, {
                  include: row.uid,
                  scoreGte,
                  scoreLt,
                })}
                linkState={page.linkState}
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
                {hiddenCount > 0 ? text.showMore(hiddenCount) : text.showLess}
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
      mobilePanels={[{ panelId: FILTER_PANEL_ID, title: text.filter, Icon: FunnelIcon }]}
    >
      <section aria-labelledby="raid-student-meta-title" className="flex flex-col gap-v2-block-gap">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="raid-student-meta-title" className="text-lg font-bold text-v2-fg">
            {text.title}
          </h2>
          <p className="text-sm text-v2-fg-secondary">
            {`${raidType === "elimination" ? text.defenseTypeBasis : text.platinumBasis} · ${scopeBasisLabel}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {difficulties.length > 1 ? (
              <SegmentedControl
                label={text.difficulty}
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
                label={text.selectedRangeChip(formatScoreRangeLabel(scoreGte, scoreLt, language))}
                ariaLabel={text.clearRange}
                onRemove={() => updateParams({ scoreGte: null, scoreLt: null })}
              />
            ) : null}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <SegmentedControl
              label={text.view}
              size="sm"
              options={VIEW_KEYS.map((value) => ({ value, label: text.views[value] }))}
              value={view}
              onChange={(value) => updateParams({ view: value === "summary" ? null : value })}
            />
            <SegmentedControl
              label={text.sort}
              size="sm"
              options={sortOptions}
              value={effectiveSort}
              onChange={(value) => updateParams({ sort: value === "usage" ? null : value })}
              className="hidden sm:inline-flex"
            />
            <Select
              label={text.sort}
              value={effectiveSort}
              options={sortOptions}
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
  "grid grid-cols-[1.375rem_minmax(0,1fr)_auto_1.5rem] items-center gap-x-3 gap-y-2 px-4",
  "@min-[36rem]:grid-cols-[1.25rem_minmax(8.5rem,9.5rem)_8rem_minmax(0,1fr)_1.5rem] @min-[36rem]:gap-x-3",
  "@min-[48rem]:grid-cols-[1.375rem_minmax(10.5rem,12.5rem)_9.5rem_minmax(0,1fr)_1.5rem] @min-[48rem]:gap-x-4",
  "@min-[60rem]:grid-cols-[1.375rem_minmax(10.5rem,12.5rem)_9.75rem_minmax(0,1fr)_auto_1.5rem]",
);
const VIEW_CELL = "col-span-3 col-start-2 min-w-0 @min-[36rem]:col-span-1 @min-[36rem]:col-start-auto";

function summaryColumnsClassName(compare: boolean, language: SiteLanguage): string {
  return cn(
    "grid min-w-0 grid-cols-1 items-center gap-2.5 @min-[36rem]:gap-3.5 @min-[48rem]:gap-5",
    compare
      ? // The English difficulty names do not fit beside the growth bar in the narrow table, so the two stack there.
        language === "ko"
        ? "@min-[36rem]:grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)]"
        : "@min-[48rem]:grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)]"
      : "grid-cols-1",
  );
}

function impactColumnLabel(column: ImpactColumn, language: SiteLanguage): string {
  const text = messages[language];
  return column.difficulty ? text.difficultyImpact(difficultyLabel(column.difficulty, language)) : text.impact;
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
  const language = useSiteLanguage();
  const text = messages[language];
  return (
    <div
      aria-hidden="true"
      className={cn(
        ROW_GRID,
        "hidden items-end border-b border-v2-divider py-2.5 text-[0.6875rem] text-v2-fg-tertiary @min-[36rem]:grid",
      )}
    >
      <span className="text-center">#</span>
      <span>{text.student}</span>
      <span>{entry === "own" ? text.usageOwn : entry === "assist" ? text.usageAssist : text.usage}</span>
      {view === "growth" ? (
        <span className="grid grid-cols-7 gap-1">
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
            <span key={column.key}>{impactColumnLabel(column, language)}</span>
          ))}
        </span>
      ) : (
        <span className={summaryColumnsClassName(compareDifficulties !== null, language)}>
          {/* The usage column beside it already says 출전율, so the narrow table drops the word. English names are longer
              than the column, so they wrap. */}
          {compareDifficulties ? (
            <span className={language === "ko" ? "whitespace-nowrap" : undefined}>
              {compareDifficulties.map((item) => difficultyLabel(item, language)).join(" · ")}
              <span className="hidden @min-[48rem]:inline">{text.difficultyUsageSuffix}</span>
            </span>
          ) : null}
          <span>{text.growthSpread}</span>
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
  entry,
  view,
  sampleSize,
  allStudents,
  myTier,
  difficulties,
  compareDifficulties,
  impactColumns,
  byDifficulty,
  byDifficultyError,
  expanded,
  onToggle,
  includePath,
  linkState,
}: {
  rank: number;
  row: StudentRow;
  entry: EntryKey;
  view: ViewKey;
  sampleSize: number;
  allStudents: RaidPartyStudentMap;
  myTier: number | null;
  difficulties: string[];
  compareDifficulties: string[] | null;
  impactColumns: ImpactColumn[];
  byDifficulty: Record<string, RangeStats> | null;
  byDifficultyError: boolean;
  expanded: boolean;
  onToggle: () => void;
  includePath: string;
  linkState: unknown;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  const terms = gameTerms[language];
  const detailId = useId();
  const student = allStudents[row.uid];
  const studentName = student?.name || text.unknownStudent;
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
              <span className="text-xs text-v2-fg-tertiary @min-[36rem]:sr-only">
                {impactColumnLabel(column, language)}
              </span>
              {compareDifficulties && !byDifficulty && !byDifficultyError ? (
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
      <span className={summaryColumnsClassName(compareDifficulties !== null, language)}>
        {compareDifficulties ? (
          <DifficultyUsageBars
            uid={row.uid}
            difficulties={compareDifficulties}
            byDifficulty={byDifficulty}
            error={byDifficultyError}
          />
        ) : null}
        <TierStack shares={tierShares(row.usage)} myBucket={myBucket} />
      </span>
    );
  }

  const detailImpactRows = compareDifficulties
    ? compareDifficulties.map((item) => ({
        key: item,
        difficulty: item,
        loading: byDifficulty === null && !byDifficultyError,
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
        className={cn(ROW_GRID, "cursor-pointer py-2.5 hover:bg-v2-canvas/60 v2-interaction-transition")}
      >
        <span className="text-center text-xs font-semibold text-v2-fg-tertiary tabular-nums">{rank}</span>
        <span className="flex min-w-0 items-center gap-2.5">
          <RoundStudentImage studentUid={row.uid} size={8} />
          <span className="flex min-w-0 flex-col">
            <span lang={student?.nameLanguage} className="break-keep text-[0.8125rem] font-semibold text-v2-fg">
              {studentName}
            </span>
            {student ? (
              <span
                className={cn(
                  "flex items-center gap-x-1.5 text-xs text-v2-fg-tertiary",
                  // The English role and attack type wrap in the phone's narrow column.
                  language === "ko" ? "whitespace-nowrap" : "flex-wrap",
                )}
              >
                {student.role ? <span>{terms.role[student.role]}</span> : null}
                {student.role && student.attackType ? <span aria-hidden="true">·</span> : null}
                {student.attackType ? (
                  <span className="inline-flex items-center gap-1">
                    <span
                      aria-hidden="true"
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: `var(--v2-attr-${attackTypeColor[student.attackType]})` }}
                    />
                    {terms.attackType[student.attackType]}
                  </span>
                ) : null}
              </span>
            ) : null}
          </span>
        </span>
        <UsageCell ratio={row.ratio} usage={row.usage} sampleSize={sampleSize} entry={entry} />
        <span className={VIEW_CELL}>{viewCell}</span>
        <span className="hidden justify-end @min-[60rem]:flex">
          <Link to={includePath} state={linkState} className={v2ButtonClassName({ variant: "secondary", size: "sm" })}>
            {text.teamsWithStudent}
          </Link>
        </span>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailId}
          aria-label={text.details(studentName, expanded)}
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
          className="mx-4 grid gap-5 border-t border-v2-divider py-4 @min-[44rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] @min-[44rem]:gap-6"
        >
          <DetailBlock
            title={text.usageByGrowth}
            legend={
              <span className="inline-flex items-center gap-2 text-[0.6875rem] font-normal text-v2-fg-tertiary">
                <span className="inline-flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-v2-fg-secondary" aria-hidden="true" />
                  {text.own}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-v2-fg-secondary opacity-40" aria-hidden="true" />
                  {text.assist}
                </span>
              </span>
            }
          >
            <TierRows usage={row.usage} myBucket={myBucket} />
          </DetailBlock>
          <div className="flex flex-col justify-between gap-3 @min-[44rem]:border-l @min-[44rem]:border-v2-divider @min-[44rem]:pl-5">
            <div className="flex flex-col gap-3">
              {showDetailImpact ? (
                <DetailBlock title={text.clearChange}>
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 text-sm">
                    {detailImpactRows.map((item) => (
                      <Fragment key={item.key}>
                        {item.difficulty ? (
                          <dt className="text-xs text-v2-fg-tertiary">
                            <DifficultyName difficulty={item.difficulty} />
                          </dt>
                        ) : (
                          <dt className="sr-only">{text.impactLabel}</dt>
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
              {view !== "summary" && difficulties.length > 1 ? (
                <DetailBlock title={text.usageByDifficulty}>
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 text-xs">
                    {difficulties.map((item) => (
                      <Fragment key={item}>
                        <dt className="text-v2-fg-tertiary">
                          <DifficultyName difficulty={item} />
                        </dt>
                        <dd className="text-v2-fg tabular-nums">
                          {byDifficulty
                            ? formatShare(usageRatioIn(byDifficulty[item], row.uid))
                            : byDifficultyError
                              ? "—"
                              : "…"}
                        </dd>
                      </Fragment>
                    ))}
                  </dl>
                </DetailBlock>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Link to={`/students/${row.uid}`} className={v2ButtonClassName({ variant: "secondary", size: "sm" })}>
                {text.studentPage}
              </Link>
              <Link
                to={includePath}
                state={linkState}
                className={v2ButtonClassName({ variant: "secondary", size: "sm" })}
              >
                {text.teamsWithStudentLink}
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </li>
  );
}

// Total usage bar split by own (green) and assist (blue), with the two shares against all clears underneath.
function UsageCell({
  ratio,
  usage,
  sampleSize,
  entry,
}: {
  ratio: number;
  usage: RangeStatsStudentUsage;
  sampleSize: number;
  entry: EntryKey;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  const filledPercent = Math.min(1, ratio) * 100;
  const totalCount = usage.ownCount + usage.assistCount;
  const ownPortion = entry === "own" ? 1 : entry === "assist" ? 0 : totalCount > 0 ? usage.ownCount / totalCount : 0;
  const assistPortion =
    entry === "assist" ? 1 : entry === "own" ? 0 : totalCount > 0 ? usage.assistCount / totalCount : 0;
  const ownRatio = sampleSize > 0 ? usage.ownCount / sampleSize : 0;
  const assistRatio = sampleSize > 0 ? usage.assistCount / sampleSize : 0;
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="grid min-w-0 grid-cols-[auto] items-center gap-x-1.5 @min-[36rem]:grid-cols-[minmax(0,1fr)_2.75rem] @min-[48rem]:gap-x-2">
        <span className="hidden h-2 overflow-hidden rounded-full bg-v2-divider @min-[36rem]:flex" aria-hidden="true">
          {ownPortion > 0 ? (
            <span className="block h-full bg-v2-attr-green" style={{ width: `${filledPercent * ownPortion}%` }} />
          ) : null}
          {assistPortion > 0 ? (
            <span className="block h-full bg-v2-accent" style={{ width: `${filledPercent * assistPortion}%` }} />
          ) : null}
        </span>
        <span className="text-right text-sm font-bold text-v2-fg tabular-nums">
          <span className="sr-only">{`${text.usage} `}</span>
          {formatShare(ratio)}
        </span>
      </span>
      {entry === "all" ? (
        <span
          className={cn(
            "flex justify-end gap-x-1 text-[0.6875rem] whitespace-nowrap tabular-nums @min-[36rem]:justify-start",
            // The English shares do not fit beside each other in the phone's narrow column.
            language === "ko" ? "items-center" : "flex-col items-end @min-[36rem]:flex-row @min-[36rem]:items-center",
          )}
        >
          <span className="text-v2-attr-green">{text.ownShare(formatShare(ownRatio))}</span>
          <span
            className={cn("text-v2-fg-tertiary", language !== "ko" && "hidden @min-[36rem]:inline")}
            aria-hidden="true"
          >
            ·
          </span>
          <span className="text-v2-accent">{text.assistShare(formatShare(assistRatio))}</span>
        </span>
      ) : null}
    </span>
  );
}

function DifficultyUsageBars({
  uid,
  difficulties,
  byDifficulty,
  error,
}: {
  uid: string;
  difficulties: string[];
  byDifficulty: Record<string, RangeStats> | null;
  error: boolean;
}) {
  const language = useSiteLanguage();
  if (error) {
    return <span className="text-xs text-v2-fg-tertiary">—</span>;
  }
  if (!byDifficulty) {
    return <Skeleton className="h-8 w-full rounded-md" />;
  }
  const values = difficulties.map((item) => ({ difficulty: item, ratio: usageRatioIn(byDifficulty[item], uid) }));
  const max = Math.max(0.01, ...values.map((value) => value.ratio));
  return (
    <span className="grid gap-1">
      {values.map((value) => (
        <span
          key={value.difficulty}
          className={cn(
            "grid items-center gap-1 text-[0.6875rem] whitespace-nowrap @min-[48rem]:gap-1.5",
            // English difficulty names are wider than the Korean ones.
            language === "ko"
              ? "grid-cols-[2.25rem_minmax(1rem,1fr)_2rem] @min-[48rem]:grid-cols-[2.25rem_minmax(1.5rem,1fr)_2.5rem]"
              : "grid-cols-[3.25rem_minmax(1rem,1fr)_2rem] @min-[48rem]:grid-cols-[3.25rem_minmax(1.5rem,1fr)_2.5rem]",
          )}
        >
          <span className="truncate text-v2-fg-tertiary">{difficultyLabel(value.difficulty, language)}</span>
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

// Growth shares over every appearance: slotsByTier holds the own entries and assistsByTier the assists.
function tierShares(usage: RangeStatsStudentUsage) {
  return tierBucketShares([...usage.slotsByTier, ...usage.assistsByTier]);
}

// The 성장도 view: a cell per growth bucket, stronger for a larger share, the Sensei's own bucket outlined.
function TierHeatCells({ usage, myBucket }: { usage: RangeStatsStudentUsage; myBucket: TierBucketKey | null }) {
  const text = messages[useSiteLanguage()];
  const shares = tierShares(usage);
  const max = Math.max(0.0001, ...shares.map((item) => item.share));
  return (
    <span className="grid grid-cols-7 gap-1">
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
          <span className="sr-only">{`${item.bucket.weapon !== null ? `${text.weapon} ${item.bucket.label}` : item.bucket.label} `}</span>
          <span
            className={cn("relative", item.share > 0 ? "font-semibold text-v2-fg" : "font-normal text-v2-fg-tertiary")}
          >
            {item.share > 0 ? formatShare(item.share) : "—"}
          </span>
          {item.bucket.key === myBucket ? <span className="sr-only">{text.myGrowth}</span> : null}
        </span>
      ))}
    </span>
  );
}

// The detail's growth rows: own entries in the bucket's color and assists lighter.
function TierRows({ usage, myBucket }: { usage: RangeStatsStudentUsage; myBucket: TierBucketKey | null }) {
  const text = messages[useSiteLanguage()];
  const own = bucketTierCounts(usage.slotsByTier);
  const assist = bucketTierCounts(usage.assistsByTier);
  const total = TIER_BUCKETS.reduce((sum, bucket) => sum + own[bucket.key] + assist[bucket.key], 0);
  return (
    <ul className="flex flex-col gap-1.5">
      {TIER_BUCKETS.map((bucket) => {
        const owned = own[bucket.key];
        const assisted = assist[bucket.key];
        const all = owned + assisted;
        const mine = bucket.key === myBucket;
        return (
          <li
            key={bucket.key}
            className={cn(
              "grid grid-cols-[6.75rem_minmax(0,1fr)] items-center gap-2.5 text-xs",
              mine && "font-semibold",
            )}
          >
            <span
              className={cn(
                "grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-1.5 rounded-full px-2 py-0.5",
                mine && "bg-v2-inset text-v2-fg ring-1 ring-v2-control-border-strong ring-inset",
              )}
            >
              <TierBucketLabel bucket={bucket} />
              <span className={cn("text-right tabular-nums", mine ? "text-v2-fg" : "text-v2-fg-secondary")}>
                {formatShare(total > 0 ? all / total : 0)}
              </span>
              {mine ? <span className="sr-only">{text.myGrowth}</span> : null}
            </span>
            <span className="flex h-1.5 overflow-hidden rounded-full bg-v2-inset" aria-hidden="true">
              <span className={bucket.colorClassName} style={{ width: `${total > 0 ? (owned / total) * 100 : 0}%` }} />
              <span
                className={cn(bucket.colorClassName, "opacity-45")}
                style={{ width: `${total > 0 ? (assisted / total) * 100 : 0}%` }}
              />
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
  const language = useSiteLanguage();
  const text = messages[language];
  if (impact.kind === "insufficient") {
    return <span className="text-xs text-v2-fg-tertiary">{text.insufficient}</span>;
  }
  if (impact.kind === "unavailable") {
    return <span className="text-sm text-v2-fg-tertiary">—</span>;
  }
  return (
    <span className="flex flex-col tabular-nums">
      <span className={cn("text-sm font-bold", impactToneClassName(impact.diffSec))}>
        {formatClearTimeImpact(impact.diffSec, language)}
      </span>
      <span className="text-[0.6875rem] text-v2-fg-tertiary">
        {formatPartyCountImpact(impact.partyCountDiff, language)}
      </span>
    </span>
  );
}

function ImpactValue({ impact }: { impact: ImpactState }) {
  const language = useSiteLanguage();
  const text = messages[language];
  if (impact.kind === "insufficient") {
    return <span className="text-sm text-v2-fg-secondary">{text.insufficient}</span>;
  }
  if (impact.kind === "unavailable") {
    return <span className="text-sm text-v2-fg-tertiary">—</span>;
  }
  return (
    <span className="text-sm tabular-nums">
      <span className={cn("font-semibold", impactToneClassName(impact.diffSec))}>
        {formatClearTimeImpact(impact.diffSec, language)}
      </span>
      <span className="text-v2-fg-secondary">{` · ${formatPartyCountImpact(impact.partyCountDiff, language)}`}</span>
    </span>
  );
}

function MetaLegend() {
  const text = messages[useSiteLanguage()];
  return (
    <div className="flex flex-col gap-1.5 text-xs text-v2-fg-tertiary">
      <p>{text.usageNote}</p>
      <p>{text.impactNote}</p>
    </div>
  );
}
