import { useMemo, useState } from "react";
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useSearchParams } from "react-router";
import { DifficultyName } from "~/components/v2/features/raids/DifficultyDot";
import { RaidListItem } from "~/components/v2/features/raids/RaidSelector";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { Switch } from "~/components/v2/primitives/Switch";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { getSameOccurrenceRaids } from "~/domain/raid-group";
import {
  compareCutlines,
  compareDifficultyShares,
  compareStudentUsage,
  difficultyLabel,
  findPreviousComparableRaid,
  formatPercentPointDelta,
  formatShare,
  orderDifficulties,
  type StudentUsageChange,
  seasonScreenPath,
} from "~/domain/raid-season-detail";
import { fetchRaidOverview, type RaidOverview } from "~/lib/ranks/overview";
import { fetchRangeStats } from "~/lib/ranks/range-stats";
import { cn } from "~/lib/utils";
import { raidTypeLocale } from "~/locales/ko";
import type { RaidType } from "~/models/content.d";
import { getAllStudentsMap } from "~/models/student";
import type { RaidPageContext } from "./raids.$raidType.$seasonIndex";
import { RaidSeasonFrame } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";
import { useRanksData } from "./raids.$raidType.$seasonIndex._components/use-ranks-data";

export const loader = async ({ context, params }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const rawAllStudents = await getAllStudentsMap(context.cloudflare.env, true);
  return {
    studentNames: Object.fromEntries(Object.entries(rawAllStudents).map(([uid, student]) => [uid, student.name])),
  };
};

const STUDENT_CHANGE_COUNT = 8;

type SeasonRaid = RaidPageContext["allRaids"][number];

function seasonLabel(raid: { raidType: string; seasonIndex: number }): string {
  return `${raidTypeLocale[raid.raidType as keyof typeof raidTypeLocale] ?? raid.raidType} 시즌 #${raid.seasonIndex}`;
}

export default function RaidCompare() {
  const page = useOutletContext<RaidPageContext>();
  const { currentRaid, allRaids, defenseType, raidPath, defenseQuery } = page;
  const [searchParams] = useSearchParams();
  const timeZone = useDisplayTimeZone();

  // The hostings of the same boss and terrain with the same defense type, newest first.
  const history = useMemo(
    () =>
      getSameOccurrenceRaids(allRaids, currentRaid).filter((raid) =>
        raid.defenseTypeSets.some((set) => set.primaryDefenseType === defenseType),
      ),
    [allRaids, currentRaid, defenseType],
  );
  const fromUid = searchParams.get("from");
  const fromRaid = fromUid
    ? (history.find((raid) => raid.uid === fromUid) ?? null)
    : findPreviousComparableRaid(history, currentRaid.startAt ?? null, defenseType);

  const historyStrip =
    history.length > 0 ? (
      <section aria-labelledby="raid-compare-history" className="flex flex-col gap-2">
        <h2 id="raid-compare-history" className="text-sm font-semibold text-v2-fg-secondary">
          비교할 시즌
        </h2>
        <ul className="flex gap-v2-list-gap overflow-x-auto pb-1">
          {/* The season on screen comes first, marked, so the strip reads as "this one against which". */}
          <li className="w-64 shrink-0">
            <div className="flex flex-col gap-1.5 rounded-lg bg-v2-inset px-3 py-2.5">
              <span className="self-start rounded-sm bg-v2-accent-subtle px-1.5 text-xs leading-5 font-semibold text-v2-accent">
                현재
              </span>
              <RaidListItem raid={currentRaid} timeZone={timeZone} />
            </div>
          </li>
          {history.map((raid) => {
            const selected = raid.uid === fromRaid?.uid;
            return (
              <li key={raid.uid} className="w-64 shrink-0">
                <Link
                  to={seasonScreenPath(`${raidPath}/compare`, defenseQuery, { from: raid.uid })}
                  replace
                  preventScrollReset
                  aria-current={selected ? "true" : undefined}
                  className={cn(
                    "flex rounded-lg bg-v2-surface px-3 py-2.5 v2-interaction-transition hover:bg-v2-hover",
                    selected && "bg-v2-accent-subtle hover:bg-v2-accent-subtle",
                    v2FocusRing,
                  )}
                >
                  <RaidListItem raid={raid} timeZone={timeZone} />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    ) : null;

  const currentSeason = currentRaid.jpSchedule?.seasonIndex ?? null;
  let body: React.ReactNode;
  if (currentSeason === null) {
    body = <RaidUnavailableState />;
  } else if (!fromRaid) {
    body = (
      <p className="rounded-lg bg-v2-surface p-v2-block-p text-center text-sm text-v2-fg-secondary">
        {fromUid ? "비교할 시즌을 찾을 수 없어요" : "같은 보스의 이전 시즌이 없어요"}
      </p>
    );
  } else if (fromRaid.jpSchedule?.seasonIndex === undefined || fromRaid.jpSchedule === null) {
    body = (
      <p className="rounded-lg bg-v2-surface p-v2-block-p text-center text-sm text-v2-fg-secondary">
        {`${seasonLabel(fromRaid)}의 통계 정보가 없어요`}
      </p>
    );
  } else {
    body = (
      <SeasonComparison
        key={`${fromRaid.uid}:${defenseType}`}
        currentRaid={currentRaid}
        currentSeason={currentSeason}
        fromRaid={fromRaid}
        fromSeason={fromRaid.jpSchedule.seasonIndex}
        defenseType={defenseType}
      />
    );
  }

  return (
    <RaidSeasonFrame>
      <div className="flex flex-col gap-v2-section-gap">
        {historyStrip}
        {body}
      </div>
    </RaidSeasonFrame>
  );
}

function SeasonComparison({
  currentRaid,
  currentSeason,
  fromRaid,
  fromSeason,
  defenseType,
}: {
  currentRaid: RaidPageContext["currentRaid"];
  currentSeason: number;
  fromRaid: SeasonRaid;
  fromSeason: number;
  defenseType: RaidPageContext["defenseType"];
}) {
  const { studentNames } = useLoaderData<typeof loader>();
  const raidType = currentRaid.raidType as RaidType;
  const fromRaidType = fromRaid.raidType as RaidType;
  const [sameDifficulty, setSameDifficulty] = useState(false);

  const overviews = useRanksData(`${currentSeason}:${fromSeason}:${defenseType}`, () =>
    Promise.all([
      fetchRaidOverview({ raidType, season: currentSeason, defenseType }),
      fetchRaidOverview({ raidType: fromRaidType, season: fromSeason, defenseType }),
    ]),
  );
  const levels = (overview: RaidOverview | undefined) => {
    const result: Record<string, number> = {};
    for (const [difficulty, count] of Object.entries(overview?.clearLevels ?? {})) result[difficulty] = Number(count);
    return result;
  };
  const currentLevels = levels(overviews.data?.[0]);
  const fromLevels = levels(overviews.data?.[1]);
  // The highest difficulty both seasons cleared, for comparing students within one difficulty.
  const sharedDifficulty =
    orderDifficulties(Object.keys(currentLevels).filter((d) => currentLevels[d] > 0 && (fromLevels[d] ?? 0) > 0))[0] ??
    null;
  const studentDifficulty = sameDifficulty ? sharedDifficulty : null;

  const stats = useRanksData(
    overviews.data ? `${currentSeason}:${fromSeason}:${defenseType}:${studentDifficulty ?? "all"}` : null,
    () =>
      Promise.all([
        fetchRangeStats({
          raidType,
          season: currentSeason,
          defenseType,
          difficulty: studentDifficulty ?? undefined,
          topParties: 1,
        }),
        fetchRangeStats({
          raidType: fromRaidType,
          season: fromSeason,
          defenseType,
          difficulty: studentDifficulty ?? undefined,
          topParties: 1,
        }),
      ]),
  );

  if (overviews.status === "error") {
    return <StatusNotice tone="danger">{`통계를 불러오지 못했어요: ${overviews.message}`}</StatusNotice>;
  }
  if (!overviews.data) {
    return (
      <div className="flex flex-col gap-v2-block-gap" aria-busy="true">
        <Skeleton className="h-48 w-full rounded-lg" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }

  const fromLabel = seasonLabel(fromRaid);
  const currentLabel = seasonLabel(currentRaid);
  const difficultyChanges = compareDifficultyShares(currentLevels, fromLevels);
  const [currentOverview, fromOverview] = overviews.data;
  const cutlineChanges =
    currentOverview.cutlines.length > 0 && fromOverview.cutlines.length > 0
      ? compareCutlines(currentOverview.cutlines, fromOverview.cutlines)
      : [];
  const studentChanges = stats.data ? compareStudentUsage(stats.data[0], stats.data[1]) : [];
  const risers = studentChanges
    .filter((change) => change.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, STUDENT_CHANGE_COUNT);
  const fallers = studentChanges
    .filter((change) => change.delta < 0)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, STUDENT_CHANGE_COUNT);

  return (
    <div className="flex flex-col gap-v2-section-gap">
      <p className="text-sm text-v2-fg-secondary">{`${fromLabel} → ${currentLabel}`}</p>
      <div className={cn("grid gap-v2-block-gap", cutlineChanges.length > 0 && "lg:grid-cols-2")}>
        <CompareCard id="raid-compare-difficulty" title="난이도별 클리어 비율">
          {difficultyChanges.length === 0 ? (
            <p className="text-sm text-v2-fg-secondary">클리어 정보가 없어요</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-v2-fg-tertiary">
                  <th scope="col" className="py-1.5 pr-3 font-medium">
                    난이도
                  </th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                    {`#${fromRaid.seasonIndex}`}
                  </th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                    {`#${currentRaid.seasonIndex}`}
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    증감
                  </th>
                </tr>
              </thead>
              <tbody>
                {difficultyChanges.map((change) => (
                  <tr key={change.difficulty} className="border-t border-v2-divider">
                    <th scope="row" className="py-2 pr-3 text-left font-medium text-v2-fg">
                      <DifficultyName difficulty={change.difficulty} />
                    </th>
                    <td className="py-2 pr-3 text-right text-v2-fg-secondary tabular-nums">
                      {formatShare(change.previous)}
                    </td>
                    <td className="py-2 pr-3 text-right text-v2-fg tabular-nums">{formatShare(change.current)}</td>
                    <td className={cn("py-2 text-right font-medium tabular-nums", deltaTone(change.delta))}>
                      {formatPercentPointDelta(change.delta)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CompareCard>
        {cutlineChanges.length > 0 ? (
          <CompareCard id="raid-compare-cutlines" title="순위 컷라인">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-v2-fg-tertiary">
                  <th scope="col" className="py-1.5 pr-3 font-medium">
                    순위
                  </th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                    {`#${fromRaid.seasonIndex}`}
                  </th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                    {`#${currentRaid.seasonIndex}`}
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    증감
                  </th>
                </tr>
              </thead>
              <tbody>
                {cutlineChanges.map((change) => {
                  const diff = change.current - change.previous;
                  return (
                    <tr key={change.key} className="border-t border-v2-divider">
                      <th scope="row" className="py-2 pr-3 text-left font-medium text-v2-fg">
                        {change.label}
                      </th>
                      <td className="py-2 pr-3 text-right text-v2-fg-secondary tabular-nums">
                        {change.previous.toLocaleString()}
                      </td>
                      <td className="py-2 pr-3 text-right text-v2-fg tabular-nums">
                        {change.current.toLocaleString()}
                      </td>
                      <td className={cn("py-2 text-right font-medium tabular-nums", deltaTone(diff))}>
                        {`${diff > 0 ? "+" : diff < 0 ? "−" : ""}${Math.abs(diff).toLocaleString()}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CompareCard>
        ) : null}
      </div>
      <CompareCard
        id="raid-compare-students"
        title="학생 출전율 변화"
        action={
          sharedDifficulty ? (
            <Switch
              id="raid-compare-same-difficulty"
              size="sm"
              checked={sameDifficulty}
              onCheckedChange={setSameDifficulty}
              label={`${difficultyLabel(sharedDifficulty)}끼리 비교`}
            />
          ) : null
        }
      >
        {stats.status === "error" ? (
          <StatusNotice tone="danger">{`통계를 불러오지 못했어요: ${stats.message}`}</StatusNotice>
        ) : !stats.data ? (
          <Skeleton className="h-48 w-full rounded-md" />
        ) : risers.length === 0 && fallers.length === 0 ? (
          <p className="text-sm text-v2-fg-secondary">비교할 통계가 없어요</p>
        ) : (
          <div className={cn("grid gap-v2-block-gap md:grid-cols-2", stats.status === "loading" && "opacity-60")}>
            <StudentChangeList title="오른 학생" changes={risers} studentNames={studentNames} />
            <StudentChangeList title="내린 학생" changes={fallers} studentNames={studentNames} />
          </div>
        )}
      </CompareCard>
    </div>
  );
}

function deltaTone(delta: number): string {
  return delta > 0 ? "text-v2-accent" : delta < 0 ? "text-v2-danger" : "text-v2-fg-secondary";
}

function CompareCard({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-v2-block-gap rounded-lg bg-v2-surface p-v2-block-p"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="text-base font-semibold text-v2-fg">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function StudentChangeList({
  title,
  changes,
  studentNames,
}: {
  title: string;
  changes: StudentUsageChange[];
  studentNames: Record<string, string>;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 className="text-sm font-semibold text-v2-fg-secondary">{title}</h3>
      {changes.length === 0 ? (
        <p className="text-sm text-v2-fg-tertiary">없어요</p>
      ) : (
        <ul className="flex flex-col">
          {changes.map((change) => {
            const { name, variant } = splitVisibleStudentName(studentNames[change.studentUid] ?? "알 수 없는 학생");
            return (
              <li
                key={change.studentUid}
                className="flex items-center gap-3 border-t border-v2-divider py-2 first:border-t-0"
              >
                <div className="w-10 shrink-0">
                  <StudentThumb
                    studentUid={change.studentUid}
                    name={name}
                    variant={variant}
                    fluid
                    showCaption={false}
                    linkTo={`/students/${change.studentUid}`}
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-v2-fg">
                    {studentNames[change.studentUid] ?? "알 수 없는 학생"}
                  </span>
                  <span className="text-xs text-v2-fg-tertiary tabular-nums">
                    {`${formatShare(change.previous)} → ${formatShare(change.current)}`}
                  </span>
                </div>
                <span className={cn("shrink-0 text-sm font-semibold tabular-nums", deltaTone(change.delta))}>
                  {formatPercentPointDelta(change.delta)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
