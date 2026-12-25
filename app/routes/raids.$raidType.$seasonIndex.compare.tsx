import { useMemo, useState } from "react";
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useSearchParams } from "react-router";
import { DefenseStripe } from "~/components/v2/features/raid-records/RaidRecordBits";
import { DifficultyName } from "~/components/v2/features/raids/DifficultyDot";
import { RoundStudentImage } from "~/components/v2/features/students/RoundStudentImage";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import {
  averagePartyCount,
  buildDisplayCutlines,
  compareDifficultyShares,
  compareStudentUsage,
  cutlineMatchKey,
  difficultyLabel,
  findPreviousComparableRaid,
  formatPercentPointDelta,
  formatShare,
  getSameBossComparableRaids,
  orderDifficulties,
  type StudentUsageChange,
  seasonScreenPath,
} from "~/domain/raid-season-detail";
import { buildRaidPartyStudentMap } from "~/domain/raid-party";
import type { Defense } from "~/graphql/graphql";
import { formatInstant } from "~/lib/date-time";
import { fetchClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";
import { fetchRaidOverview, type RaidOverview } from "~/lib/ranks/overview";
import { fetchRangeStats, type RangeStats } from "~/lib/ranks/range-stats";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import type { RaidType } from "~/models/content.d";
import { getAllStudentsMap } from "~/models/student";
import { loadRaidStudentNaming } from "~/views/raid-names";
import type { RaidPageContext } from "./raids.$raidType.$seasonIndex";
import { RaidSeasonFrame } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";
import { useRanksData } from "./raids.$raidType.$seasonIndex._components/use-ranks-data";

const messages = defineMessages({
  ko: {
    title: "시즌 비교",
    seasons: "비교할 시즌",
    loadFailed: (message: string) => `통계를 불러오지 못했어요: ${message}`,
    distributionFailed: (message: string) => `분포를 불러오지 못했어요: ${message}`,
    seasonNotFound: "비교할 시즌을 찾을 수 없어요",
    noEarlierSeason: "같은 보스의 이전 시즌이 없어요",
    noStats: (season: string) => `${season}의 통계 정보가 없어요`,
    current: "현재",
    difficultyShare: "난이도 비율",
    toCurrent: (season: string) => `${season} → 현재`,
    averagePartyCount: "평균 파티 수",
    cutlineChange: "컷라인 변화",
    usageChange: "학생 출전율 변화",
    basis: "비교 기준",
    allRecords: "전체 기록",
    basisOnly: (difficulty: string) => `${difficulty}끼리`,
    sort: "정렬",
    sortByChange: "변화폭순",
    sortByUsage: "현재 출전율순",
    rising: "상승",
    falling: "하락",
    showLess: "접기",
    showAll: "모두 보기",
    moverNote: "신규·이탈은 양쪽 시즌의 출전율 상위 목록 기준이에요. 목록 밖 학생은 0%로 계산해요.",
    fromHint: (season: string, difficulties: string, basis: string) =>
      `${season} 시즌은 ${difficulties}만 있어서 '${basis}'가 난이도 차이를 뺀 비교예요.`,
    currentHint: (difficulties: string, basis: string) =>
      `현재 시즌은 ${difficulties}만 있어서 '${basis}'가 난이도 차이를 뺀 비교예요.`,
    noClears: "클리어 정보가 없어요",
    noCutlines: "컷라인 정보가 없어요",
    noPartyCounts: "파티 수 정보가 없어요",
    rank: "순위",
    difficulty: "난이도",
    parties: (count: string) => `${count}파티`,
    students: (count: number) => `${count.toLocaleString()}명`,
    none: "없어요",
    unknownStudent: "알 수 없는 학생",
    added: "신규",
    dropped: "이탈",
  },
  en: {
    title: "Season Comparison",
    seasons: "Seasons to compare",
    loadFailed: (message: string) => `Couldn't load the stats: ${message}`,
    distributionFailed: (message: string) => `Couldn't load the distribution: ${message}`,
    seasonNotFound: "We couldn't find that season to compare.",
    noEarlierSeason: "There's no earlier season with this boss.",
    noStats: (season: string) => `There are no stats for ${season}.`,
    current: "Current",
    difficultyShare: "Difficulty Share",
    toCurrent: (season: string) => `${season} → Current`,
    averagePartyCount: "Average Team Count",
    cutlineChange: "Cutoff Changes",
    usageChange: "Student Usage Changes",
    basis: "Comparison basis",
    allRecords: "All Records",
    basisOnly: (difficulty: string) => `${difficulty} Only`,
    sort: "Sort",
    sortByChange: "Change",
    sortByUsage: "Current Usage",
    rising: "Rising",
    falling: "Falling",
    showLess: "Show less",
    showAll: "Show all",
    moverNote:
      "New and dropped are based on each season's list of most used students. Students outside the list count as 0%.",
    fromHint: (season: string, difficulties: string, basis: string) =>
      `${season} only has ${difficulties} clears, so “${basis}” compares within the same difficulty.`,
    currentHint: (difficulties: string, basis: string) =>
      `The current season only has ${difficulties} clears, so “${basis}” compares within the same difficulty.`,
    noClears: "No clear data.",
    noCutlines: "No cutoff data.",
    noPartyCounts: "No team count data.",
    rank: "Rank",
    difficulty: "Difficulty",
    parties: (count: string) => `${count} teams`,
    students: (count: number) => `${count.toLocaleString("en-US")} ${count === 1 ? "student" : "students"}`,
    none: "None.",
    unknownStudent: "Unknown student",
    added: "New",
    dropped: "Dropped",
  },
});

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const { env } = context.cloudflare;
  const [rawAllStudents, nameStudents] = await Promise.all([
    getAllStudentsMap(env, true),
    loadRaidStudentNaming(env, parseSiteAddress(new URL(request.url).pathname).language),
  ]);
  const students = nameStudents(buildRaidPartyStudentMap(rawAllStudents, {}));
  const studentNames: Record<string, string> = {};
  // Only the names that are not in the language of the page.
  const studentNameLanguages: Record<string, GameTextLanguage> = {};
  for (const [uid, student] of Object.entries(students)) {
    studentNames[uid] = student.name;
    if (student.nameLanguage) studentNameLanguages[uid] = student.nameLanguage;
  }
  return { studentNames, studentNameLanguages };
};

// Each mover list shows this many students until 모두 보기.
const MOVER_COUNT = 8;
// A change smaller than this (0.05%p) reads as no change.
const MOVER_MIN_DELTA = 0.0005;

type SeasonRaid = RaidPageContext["allRaids"][number];
type MoverSort = "delta" | "current";

// "총력전 #89" or "대결전 #32".
function seasonShortLabel(raid: { raidType: string; seasonIndex: number }, language: SiteLanguage): string {
  const { raidType } = gameTerms[language];
  return `${raidType[raid.raidType as keyof typeof raidType] ?? raid.raidType} #${raid.seasonIndex}`;
}

export default function RaidCompare() {
  const page = useOutletContext<RaidPageContext>();
  const { currentRaid, allRaids, defenseType, raidPath, defenseQuery } = page;
  const [searchParams] = useSearchParams();
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const text = messages[language];

  // Every other hosting of the boss with the same defense type, 총력전 and 대결전 alike, newest first.
  const history = useMemo(
    () => getSameBossComparableRaids(allRaids, currentRaid, defenseType),
    [allRaids, currentRaid, defenseType],
  );
  const currentSeason = currentRaid.jpSchedule?.seasonIndex ?? null;

  // The overview of the season on screen and of every candidate. A candidate the Ranks API holds no records for is
  // left out of the strip, since comparing against it would read every student as new.
  const seasonOverviews = useRanksData(
    currentSeason === null
      ? null
      : `season-overviews:${defenseType}:${[currentRaid, ...history].map((raid) => raid.uid).join(",")}`,
    () =>
      Promise.all(
        [currentRaid, ...history].map((raid) =>
          raid.jpSchedule
            ? fetchRaidOverview({
                raidType: raid.raidType as RaidType,
                season: raid.jpSchedule.seasonIndex,
                defenseType,
              })
            : Promise.resolve(null),
        ),
      ),
  );
  const overviewByUid = new Map(
    seasonOverviews.data?.map((overview, index) => [[currentRaid, ...history][index].uid, overview]) ?? [],
  );
  const recordedHistory = seasonOverviews.data
    ? history.filter((raid) => Object.keys(clearedLevels(overviewByUid.get(raid.uid) ?? undefined)).length > 0)
    : history;

  const fromUid = searchParams.get("from");
  const fromRaid = fromUid
    ? (recordedHistory.find((raid) => raid.uid === fromUid) ?? null)
    : findPreviousComparableRaid(recordedHistory, currentRaid.startAt ?? null, defenseType);

  const historyStrip =
    !seasonOverviews.data && seasonOverviews.status === "loading" ? (
      <div className="flex gap-2 overflow-hidden pb-1" aria-busy="true">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-[4.25rem] w-[8.25rem] shrink-0 rounded-lg" />
        ))}
      </div>
    ) : recordedHistory.length > 0 ? (
      <ul aria-label={text.seasons} className="relative flex gap-2 overflow-x-auto pb-1">
        {/* The season on screen comes first, marked, so the strip reads as "this one against which". */}
        <li className="shrink-0">
          <div aria-current="true" className="flex min-w-[8.25rem] flex-col gap-1 rounded-lg bg-v2-inset px-2.5 py-2">
            <SeasonCardBody raid={currentRaid} timeZone={timeZone} current />
          </div>
        </li>
        {recordedHistory.map((raid) => {
          const selected = raid.uid === fromRaid?.uid;
          return (
            <li key={raid.uid} className="shrink-0">
              <Link
                to={seasonScreenPath(`${raidPath}/compare`, defenseQuery, { from: raid.uid })}
                state={page.linkState}
                replace
                preventScrollReset
                aria-current={selected ? "true" : undefined}
                className={cn(
                  "flex min-w-[8.25rem] flex-col gap-1 rounded-lg px-2.5 py-2 v2-interaction-transition",
                  selected ? "bg-v2-inset ring-[1.5px] ring-v2-fg ring-inset" : "bg-v2-surface hover:bg-v2-inset",
                  v2FocusRing,
                )}
              >
                <SeasonCardBody raid={raid} timeZone={timeZone} />
              </Link>
            </li>
          );
        })}
      </ul>
    ) : null;

  const currentOverview = overviewByUid.get(currentRaid.uid);
  const fromOverview = fromRaid ? overviewByUid.get(fromRaid.uid) : undefined;
  let body: React.ReactNode;
  if (currentSeason === null) {
    body = <RaidUnavailableState />;
  } else if (seasonOverviews.status === "error") {
    body = <StatusNotice tone="danger">{text.loadFailed(seasonOverviews.message)}</StatusNotice>;
  } else if (!seasonOverviews.data) {
    body = <SeasonComparisonSkeleton />;
  } else if (!fromRaid) {
    body = (
      <p className="rounded-lg bg-v2-surface p-v2-block-p text-center text-sm text-v2-fg-secondary">
        {fromUid ? text.seasonNotFound : text.noEarlierSeason}
      </p>
    );
  } else if (!fromRaid.jpSchedule || !currentOverview || !fromOverview) {
    body = (
      <p className="rounded-lg bg-v2-surface p-v2-block-p text-center text-sm text-v2-fg-secondary">
        {text.noStats(seasonShortLabel(fromRaid, language))}
      </p>
    );
  } else {
    body = (
      <SeasonComparison
        key={`${fromRaid.uid}:${defenseType}`}
        currentRaid={currentRaid}
        currentSeason={currentSeason}
        currentOverview={currentOverview}
        fromRaid={fromRaid}
        fromSeason={fromRaid.jpSchedule.seasonIndex}
        fromOverview={fromOverview}
        defenseType={defenseType}
      />
    );
  }

  return (
    <RaidSeasonFrame>
      <div className="flex flex-col gap-v2-group-gap">
        <section aria-labelledby="raid-compare-title" className="flex flex-col gap-v2-block-gap">
          <h2 id="raid-compare-title" className="text-lg font-bold text-v2-fg">
            {text.title}
          </h2>
          {historyStrip}
        </section>
        {body}
      </div>
    </RaidSeasonFrame>
  );
}

function SeasonComparisonSkeleton() {
  return (
    <div className="flex flex-col gap-v2-block-gap" aria-busy="true">
      <div className="grid grid-cols-1 gap-v2-block-gap lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex flex-col gap-v2-block-gap">
          <Skeleton className="h-32 w-full rounded-lg" />
          <Skeleton className="h-32 w-full rounded-lg" />
        </div>
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
      <Skeleton className="h-64 w-full rounded-lg" />
    </div>
  );
}

function SeasonCardBody({
  raid,
  timeZone,
  current = false,
}: {
  raid: Pick<SeasonRaid, "raidType" | "seasonIndex" | "startAt" | "terrain" | "defenseTypeSets">;
  timeZone: string;
  current?: boolean;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  return (
    <>
      <span className="flex items-center gap-1.5 text-[0.8125rem] font-semibold whitespace-nowrap text-v2-fg">
        {seasonShortLabel(raid, language)}
        {current ? (
          <span className="inline-flex h-4 items-center rounded-xs bg-v2-accent-subtle px-1 text-[0.625rem] font-bold text-v2-accent">
            {text.current}
          </span>
        ) : null}
      </span>
      <span className="text-[0.6875rem] whitespace-nowrap text-v2-fg-tertiary tabular-nums">
        {`${raid.startAt ? formatInstant(raid.startAt, { timeZone, format: "YYYY/MM/DD" }) : "-"} · ${gameTerms[language].terrain[raid.terrain]}`}
      </span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.6875rem] whitespace-nowrap text-v2-fg-secondary">
        {raid.defenseTypeSets.map((set) => (
          <span key={`${set.primaryDefenseType}:${set.difficulty ?? ""}`} className="inline-flex items-center gap-1">
            <DefenseStripe defenseType={set.primaryDefenseType} className="h-2.5" />
            {set.difficulty ? difficultyLabel(set.difficulty, language) : null}
          </span>
        ))}
      </span>
    </>
  );
}

function clearedLevels(overview: RaidOverview | undefined): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [difficulty, count] of Object.entries(overview?.clearLevels ?? {})) {
    if (Number(count) > 0) result[difficulty] = Number(count);
  }
  return result;
}

type SeasonStats = { all: RangeStats; byDifficulty: Record<string, RangeStats> };

// The season's student and party statistics over every record and per cleared difficulty. A season with one
// difficulty reuses the overall numbers for it.
async function loadSeasonStats(
  raidType: RaidType,
  season: number,
  defenseType: Defense,
  difficulties: string[],
): Promise<SeasonStats> {
  const perDifficulty = difficulties.length > 1 ? difficulties : [];
  const [all, ...split] = await Promise.all([
    fetchRangeStats({ raidType, season, defenseType, topParties: 1 }),
    ...perDifficulty.map((difficulty) => fetchRangeStats({ raidType, season, defenseType, difficulty, topParties: 1 })),
  ]);
  const byDifficulty: Record<string, RangeStats> =
    difficulties.length === 1
      ? { [difficulties[0]]: all }
      : Object.fromEntries(perDifficulty.map((difficulty, index) => [difficulty, split[index]]));
  return { all, byDifficulty };
}

function SeasonComparison({
  currentRaid,
  currentSeason,
  currentOverview,
  fromRaid,
  fromSeason,
  fromOverview,
  defenseType,
}: {
  currentRaid: RaidPageContext["currentRaid"];
  currentSeason: number;
  currentOverview: RaidOverview;
  fromRaid: SeasonRaid;
  fromSeason: number;
  fromOverview: RaidOverview;
  defenseType: RaidPageContext["defenseType"];
}) {
  const { studentNames, studentNameLanguages } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const text = messages[language];
  const raidType = currentRaid.raidType as RaidType;
  const fromRaidType = fromRaid.raidType as RaidType;
  const seasonsKey = `${raidType}:${currentSeason}:${fromRaidType}:${fromSeason}:${defenseType}`;
  const [basis, setBasis] = useState("all");
  const [sort, setSort] = useState<MoverSort>("delta");
  const [showAll, setShowAll] = useState(false);

  const distributions = useRanksData(`distribution:${seasonsKey}`, () =>
    Promise.all([
      fetchClearTimeDistribution({ raidType, season: currentSeason, defenseType }),
      fetchClearTimeDistribution({ raidType: fromRaidType, season: fromSeason, defenseType }),
    ]),
  );
  const currentLevels = clearedLevels(currentOverview);
  const fromLevels = clearedLevels(fromOverview);
  const currentDifficulties = orderDifficulties(Object.keys(currentLevels));
  const fromDifficulties = orderDifficulties(Object.keys(fromLevels));
  const stats = useRanksData(`stats:${seasonsKey}:${currentDifficulties.join(",")}:${fromDifficulties.join(",")}`, () =>
    Promise.all([
      loadSeasonStats(raidType, currentSeason, defenseType, currentDifficulties),
      loadSeasonStats(fromRaidType, fromSeason, defenseType, fromDifficulties),
    ]),
  );

  const fromShort = seasonShortLabel(fromRaid, language);
  const currentShort = seasonShortLabel(currentRaid, language);

  // Comparing within one difficulty takes the difficulty mix out of the student comparison. Offered when both seasons
  // cleared a difficulty and the seasons are not both that one difficulty alone.
  const sharedDifficulties = currentDifficulties.filter((difficulty) => fromDifficulties.includes(difficulty));
  const mixesDiffer = !(currentDifficulties.length === 1 && fromDifficulties.length === 1);
  const basisOptions = sharedDifficulties.length > 0 && mixesDiffer ? sharedDifficulties : [];
  const activeBasis = basisOptions.includes(basis) ? basis : "all";
  const studentStats = stats.data
    ? activeBasis === "all"
      ? ([stats.data[0].all, stats.data[1].all] as const)
      : ([stats.data[0].byDifficulty[activeBasis], stats.data[1].byDifficulty[activeBasis]] as const)
    : null;
  const changes = studentStats?.[0] && studentStats[1] ? compareStudentUsage(studentStats[0], studentStats[1]) : [];
  const byChange = (direction: 1 | -1) => (left: StudentUsageChange, right: StudentUsageChange) =>
    sort === "current" ? right.current - left.current : direction * (right.delta - left.delta);
  const risers = changes.filter((change) => change.delta > MOVER_MIN_DELTA).sort(byChange(1));
  const fallers = changes.filter((change) => change.delta < -MOVER_MIN_DELTA).sort(byChange(-1));
  const maxAbsDelta = Math.max(0.01, ...changes.map((change) => Math.abs(change.delta)));
  const limit = showAll ? Number.POSITIVE_INFINITY : MOVER_COUNT;

  // A season with fewer cleared difficulties explains why the 끼리 basis differs from 전체 기록.
  let basisHint: string | null = null;
  if (activeBasis === "all" && basisOptions.length > 0) {
    const basisName = text.basisOnly(difficultyLabel(basisOptions[0], language));
    const listOf = (difficulties: string[]) =>
      difficulties.map((difficulty) => difficultyLabel(difficulty, language)).join(language === "ko" ? "·" : " and ");
    if (fromDifficulties.length < currentDifficulties.length) {
      basisHint = text.fromHint(fromShort, listOf(fromDifficulties), basisName);
    } else if (currentDifficulties.length < fromDifficulties.length) {
      basisHint = text.currentHint(listOf(currentDifficulties), basisName);
    }
  }

  return (
    <div className="flex flex-col gap-v2-group-gap">
      {/* The two short summaries stack on the left; the cutlines take the wider right column so each row stays on one
          line. */}
      <div className="grid grid-cols-1 gap-v2-block-gap lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex min-w-0 flex-col gap-v2-block-gap">
          <CompareCard title={text.difficultyShare} subtitle={text.toCurrent(fromShort)}>
            <DifficultyShareRows currentLevels={currentLevels} fromLevels={fromLevels} />
          </CompareCard>
          <CompareCard title={text.averagePartyCount}>
            {stats.status === "error" ? (
              <p className="text-xs text-v2-fg-tertiary">{text.loadFailed(stats.message)}</p>
            ) : !stats.data ? (
              <Skeleton className="h-28 w-full rounded-md" />
            ) : (
              <PartyCountRows difficulties={currentDifficulties} current={stats.data[0]} previous={stats.data[1]} />
            )}
          </CompareCard>
        </div>
        <CompareCard title={text.cutlineChange}>
          {distributions.status === "error" ? (
            <p className="text-xs text-v2-fg-tertiary">{text.distributionFailed(distributions.message)}</p>
          ) : !distributions.data ? (
            <Skeleton className="h-28 w-full rounded-md" />
          ) : (
            <CutlineChangeRows
              fromLabel={fromShort}
              currentLabel={currentShort}
              current={buildDisplayCutlines({
                cutlines: currentOverview.cutlines,
                bands: distributions.data[0].bands,
                includePlatinumCut: raidType === "total_assault",
                language,
              })}
              previous={buildDisplayCutlines({
                cutlines: fromOverview.cutlines,
                bands: distributions.data[1].bands,
                includePlatinumCut: fromRaidType === "total_assault",
                language,
              })}
            />
          )}
        </CompareCard>
      </div>

      <section aria-labelledby="raid-compare-students" className="flex flex-col gap-v2-block-gap">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h2 id="raid-compare-students" className="text-base font-semibold text-v2-fg">
            {text.usageChange}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {basisOptions.length > 0 ? (
              <SegmentedControl
                label={text.basis}
                size="sm"
                // The English choices do not fit on one line of a narrow phone.
                wrap={language !== "ko"}
                options={[
                  { value: "all", label: text.allRecords },
                  ...basisOptions.map((difficulty) => ({
                    value: difficulty,
                    label: text.basisOnly(difficultyLabel(difficulty, language)),
                  })),
                ]}
                value={activeBasis}
                onChange={setBasis}
              />
            ) : null}
            <SegmentedControl
              label={text.sort}
              size="sm"
              options={[
                { value: "delta", label: text.sortByChange },
                { value: "current", label: text.sortByUsage },
              ]}
              value={sort}
              onChange={setSort}
            />
          </div>
        </div>
        {stats.status === "error" ? (
          <StatusNotice tone="danger">{text.loadFailed(stats.message)}</StatusNotice>
        ) : !stats.data ? (
          <div className="grid grid-cols-1 gap-v2-block-gap lg:grid-cols-2">
            <Skeleton className="h-72 w-full rounded-lg" />
            <Skeleton className="h-72 w-full rounded-lg" />
          </div>
        ) : (
          <>
            <div
              className={cn(
                "grid grid-cols-1 gap-v2-block-gap lg:grid-cols-2",
                stats.status === "loading" && "opacity-60",
              )}
            >
              <MoverCard
                title={text.rising}
                tone="up"
                changes={risers}
                limit={limit}
                maxAbsDelta={maxAbsDelta}
                studentNames={studentNames}
                studentNameLanguages={studentNameLanguages}
              />
              <MoverCard
                title={text.falling}
                tone="down"
                changes={fallers}
                limit={limit}
                maxAbsDelta={maxAbsDelta}
                studentNames={studentNames}
                studentNameLanguages={studentNameLanguages}
              />
            </div>
            {Math.max(risers.length, fallers.length) > MOVER_COUNT ? (
              <button
                type="button"
                onClick={() => setShowAll((value) => !value)}
                className={cn(
                  "flex min-h-8 w-full cursor-pointer items-center justify-center rounded-md bg-v2-inset text-sm text-v2-fg-secondary hover:bg-v2-filled-hover hover:text-v2-fg v2-interaction-transition",
                  v2FocusRing,
                )}
              >
                {showAll ? text.showLess : text.showAll}
              </button>
            ) : null}
          </>
        )}
        <div className="flex flex-col gap-0.5 text-[0.6875rem] text-v2-fg-tertiary">
          <p>{text.moverNote}</p>
          {basisHint ? <p>{basisHint}</p> : null}
        </div>
      </section>
    </div>
  );
}

function deltaTone(delta: number): string {
  return delta > 0 ? "text-v2-success" : delta < 0 ? "text-v2-danger" : "text-v2-fg-secondary";
}

function CompareCard({
  title,
  subtitle,
  children,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2.5 rounded-lg bg-v2-surface p-v2-block-p">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <h3 className="text-base font-semibold text-v2-fg">{title}</h3>
        {subtitle ? <span className="text-sm text-v2-fg-secondary">{subtitle}</span> : null}
      </div>
      {children}
    </section>
  );
}

const SUMMARY_ROW = "flex items-center justify-between gap-2 text-[0.8125rem]";

function DifficultyShareRows({
  currentLevels,
  fromLevels,
}: {
  currentLevels: Record<string, number>;
  fromLevels: Record<string, number>;
}) {
  const language = useSiteLanguage();
  const changes = compareDifficultyShares(currentLevels, fromLevels);
  if (changes.length === 0) {
    return <p className="text-xs text-v2-fg-tertiary">{messages[language].noClears}</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {changes.map((change) => (
        <li key={change.difficulty} className={SUMMARY_ROW}>
          <DifficultyName difficulty={change.difficulty} className="text-v2-fg" />
          <span className="flex items-baseline gap-2 tabular-nums">
            <span className="text-v2-fg-secondary">{`${formatShare(change.previous)} → ${formatShare(change.current)}`}</span>
            <b className={cn("w-14 text-right font-bold", deltaTone(change.delta))}>
              {formatPercentPointDelta(change.delta, language)}
            </b>
          </span>
        </li>
      ))}
    </ul>
  );
}

function CutlineChangeRows({
  current,
  previous,
  fromLabel,
  currentLabel,
}: {
  current: ReturnType<typeof buildDisplayCutlines>;
  previous: ReturnType<typeof buildDisplayCutlines>;
  fromLabel: string;
  currentLabel: string;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  const numberLocale = language === "en" ? "en-US" : undefined;
  if (current.length === 0) {
    return <p className="text-xs text-v2-fg-tertiary">{text.noCutlines}</p>;
  }
  const previousByKey = new Map(previous.map((cutline) => [cutlineMatchKey(cutline), cutline]));
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-xs sm:text-[0.8125rem]">
        <thead>
          <tr className="text-left text-[0.6875rem] text-v2-fg-tertiary">
            <th scope="col" className="pr-2 pb-1 font-medium whitespace-nowrap sm:pr-3">
              {text.rank}
            </th>
            <th scope="col" className="pr-2 pb-1 text-right font-medium whitespace-nowrap sm:pr-3">
              {fromLabel}
            </th>
            <th scope="col" className="pr-2 pb-1 text-right font-medium whitespace-nowrap sm:pr-3">
              {currentLabel}
            </th>
            <th scope="col" className="pb-1 pl-0.5 font-medium whitespace-nowrap sm:pl-1">
              {text.difficulty}
            </th>
          </tr>
        </thead>
        <tbody>
          {current.map((cutline) => {
            const matched = previousByKey.get(cutlineMatchKey(cutline));
            const boundary = cutline.kind === "difficulty_boundary";
            return (
              <tr
                key={cutline.key}
                className={cn(
                  "border-t border-v2-divider",
                  boundary && "border-y border-dashed border-y-v2-control-border-strong",
                )}
              >
                <th scope="row" className="py-1.5 pr-2 text-left font-semibold text-v2-fg sm:pr-3">
                  <span className="inline-flex items-center gap-1 whitespace-nowrap sm:gap-1.5">
                    {cutline.kind === "platinum_cut" ? (
                      <img src="/icons/raid-tier-platinum.png" alt="" className="h-3.5 w-4.5 shrink-0 object-contain" />
                    ) : null}
                    {cutline.label}
                  </span>
                </th>
                <td className="py-1.5 pr-2 text-right whitespace-nowrap text-v2-fg-secondary tabular-nums sm:pr-3">
                  {matched ? (
                    matched.score.toLocaleString(numberLocale)
                  ) : (
                    <span className="text-v2-fg-tertiary">—</span>
                  )}
                </td>
                <td className="py-1.5 pr-2 text-right font-semibold whitespace-nowrap text-v2-fg tabular-nums sm:pr-3">
                  {cutline.score.toLocaleString(numberLocale)}
                </td>
                <td className="py-1.5 pl-0.5 whitespace-nowrap sm:pl-1">
                  <DifficultyName difficulty={cutline.difficulty} className="text-xs text-v2-fg-secondary" />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PartyCountRows({
  difficulties,
  current,
  previous,
}: {
  difficulties: string[];
  current: SeasonStats;
  previous: SeasonStats;
}) {
  const text = messages[useSiteLanguage()];
  const rows = difficulties.flatMap((difficulty) => {
    const currentAverage = averagePartyCount(current.byDifficulty[difficulty]?.partyCounts ?? []);
    if (currentAverage === null) return [];
    const previousAverage = averagePartyCount(previous.byDifficulty[difficulty]?.partyCounts ?? []);
    return [{ difficulty, currentAverage, previousAverage }];
  });
  if (rows.length === 0) {
    return <p className="text-xs text-v2-fg-tertiary">{text.noPartyCounts}</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map((row) => (
        <li key={row.difficulty} className={SUMMARY_ROW}>
          <DifficultyName difficulty={row.difficulty} className="text-v2-fg" />
          <span className="text-v2-fg-secondary tabular-nums">
            {row.previousAverage !== null ? (
              row.previousAverage.toFixed(1)
            ) : (
              <span className="text-v2-fg-tertiary">—</span>
            )}
            {" → "}
            <span className="text-v2-fg">{text.parties(row.currentAverage.toFixed(1))}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function MoverCard({
  title,
  tone,
  changes,
  limit,
  maxAbsDelta,
  studentNames,
  studentNameLanguages,
}: {
  title: string;
  tone: "up" | "down";
  changes: StudentUsageChange[];
  limit: number;
  maxAbsDelta: number;
  studentNames: Record<string, string>;
  studentNameLanguages: Record<string, GameTextLanguage>;
}) {
  const text = messages[useSiteLanguage()];
  return (
    <CompareCard
      title={<span className={tone === "up" ? "text-v2-success" : "text-v2-danger"}>{title}</span>}
      subtitle={text.students(changes.length)}
    >
      {changes.length === 0 ? (
        <p className="text-xs text-v2-fg-tertiary">{text.none}</p>
      ) : (
        <ul className="-mt-1 flex flex-col">
          {changes.slice(0, limit).map((change) => (
            <MoverRow
              key={change.studentUid}
              change={change}
              tone={tone}
              maxAbsDelta={maxAbsDelta}
              name={studentNames[change.studentUid] || text.unknownStudent}
              nameLanguage={studentNameLanguages[change.studentUid]}
            />
          ))}
        </ul>
      )}
    </CompareCard>
  );
}

function MoverRow({
  change,
  tone,
  maxAbsDelta,
  name,
  nameLanguage,
}: {
  change: StudentUsageChange;
  tone: "up" | "down";
  maxAbsDelta: number;
  name: string;
  nameLanguage?: GameTextLanguage;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  const isNew = change.previous === 0 && change.current > 0;
  const isOut = change.previous > 0 && change.current === 0;
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 px-1 py-1.5 sm:grid-cols-[2rem_minmax(0,1fr)_4.5rem_4rem] xl:grid-cols-[2rem_minmax(0,1fr)_7rem_4rem] xl:gap-2.5">
      <Link to={`/students/${change.studentUid}`} aria-label={name} className={cn("rounded-full", v2FocusRing)}>
        <RoundStudentImage studentUid={change.studentUid} size={8} />
      </Link>
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 flex-wrap items-center gap-x-1">
          <span lang={nameLanguage} className="break-keep text-[0.8125rem] font-semibold text-v2-fg">
            {name}
          </span>
          {isNew ? (
            <span className="shrink-0 rounded-xs bg-v2-success-subtle px-1 text-[0.625rem] font-bold text-v2-success">
              {text.added}
            </span>
          ) : null}
          {isOut ? (
            <span className="shrink-0 rounded-xs bg-v2-danger-subtle px-1 text-[0.625rem] font-bold text-v2-danger">
              {text.dropped}
            </span>
          ) : null}
        </span>
        <span className="text-[0.6875rem] whitespace-nowrap text-v2-fg-tertiary tabular-nums">
          {`${formatShare(change.previous)} → ${formatShare(change.current)}`}
        </span>
      </span>
      <span aria-hidden="true" className="relative hidden h-1.5 overflow-hidden rounded-full bg-v2-inset sm:block">
        <span
          className={cn(
            "absolute inset-y-0 rounded-full",
            tone === "up" ? "left-0 bg-v2-success" : "right-0 bg-v2-danger",
          )}
          style={{ width: `${(Math.abs(change.delta) / maxAbsDelta) * 100}%` }}
        />
      </span>
      <span className={cn("text-right text-[0.8125rem] font-bold tabular-nums", deltaTone(change.delta))}>
        {formatPercentPointDelta(change.delta, language)}
      </span>
    </li>
  );
}
