import { Link } from "react-router";
import { RaidPartySlots } from "~/components/v2/features/raids/RaidPartyCard";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { partySlotsFromServer, type RaidPartyStudentMap } from "~/domain/raid-party";
import { formatShare } from "~/domain/raid-season-detail";
import type { RangeStats } from "~/lib/ranks/range-stats";
import { cn } from "~/lib/utils";
import { StudentValueRows } from "./StudentValueRows";

export type RangeLinks = { students: string; ranks: string };

const TOP_STUDENT_COUNT = 6;
const TOP_COMBO_COUNT = 3;

const linkClassName = cn(
  "rounded text-sm font-medium text-v2-accent hover:underline underline-offset-2 v2-interaction-transition",
  v2FocusRing,
);

function SnapshotHeading({ children }: { children: string }) {
  return <h3 className="text-xs font-semibold text-v2-fg-tertiary">{children}</h3>;
}

// What the selected part of the distribution holds: its share of the sample, its party counts, the students and the
// formations used most, and links to the student meta and top parties of the same scores.
export function RaidRangeSnapshot({
  rangeStats,
  loading,
  sampleSize,
  totalCount,
  links,
  allStudents,
  recruitedStudentTiers,
  hasRecruitedStudentData,
}: {
  rangeStats: RangeStats | null;
  loading: boolean;
  sampleSize: number;
  totalCount: number;
  links: RangeLinks;
  allStudents: RaidPartyStudentMap;
  recruitedStudentTiers: Record<string, number>;
  hasRecruitedStudentData: boolean;
}) {
  if (loading && !rangeStats) {
    return <Skeleton className="h-56 w-full rounded-lg" />;
  }
  if (!rangeStats || rangeStats.sampleSize === 0) {
    return (
      <section className="rounded-lg bg-v2-surface p-v2-block-p text-center text-sm text-v2-fg-secondary">
        선택한 구간의 상세 통계가 없어요
      </section>
    );
  }

  const size = rangeStats.sampleSize || sampleSize;
  const partyCountTotal = rangeStats.partyCounts.reduce((sum, bucket) => sum + bucket.entryCount, 0);
  const partyCounts = [...rangeStats.partyCounts].sort((a, b) => a.partyCount - b.partyCount);
  const topStudents = [...rangeStats.studentUsage]
    .sort((a, b) => b.ownCount + b.assistCount - (a.ownCount + a.assistCount))
    .slice(0, TOP_STUDENT_COUNT);
  const topCombos = rangeStats.oftenUsedParties.slice(0, TOP_COMBO_COUNT);

  return (
    <section
      aria-labelledby="raid-range-snapshot-title"
      className={cn(
        "@container flex flex-col gap-v2-block-gap rounded-lg bg-v2-surface p-v2-block-p",
        loading && "opacity-60",
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="raid-range-snapshot-title" className="text-base font-semibold text-v2-fg">
          선택 구간
        </h2>
        <p className="text-sm text-v2-fg-secondary tabular-nums">
          {`전체 기록의 ${formatShare(totalCount > 0 ? size / totalCount : 0)}`}
        </p>
      </div>

      {/* Party counts, students and formations sit side by side on a wide section (3 : 4 : 5), stacked below that. */}
      <div className="grid gap-v2-block-gap @min-[44rem]:grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,5fr)]">
        <div className="flex flex-col gap-2">
          <SnapshotHeading>파티 수</SnapshotHeading>
          <ul className="flex flex-col gap-1.5">
            {partyCounts.map((bucket) => {
              const ratio = partyCountTotal > 0 ? bucket.entryCount / partyCountTotal : 0;
              return (
                <li key={bucket.partyCount} className="grid grid-cols-[3rem_minmax(0,1fr)_3.5rem] items-center gap-2">
                  <span className="text-sm text-v2-fg-secondary">{`${bucket.partyCount}파티`}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-v2-inset">
                    <span className="block h-full rounded-full bg-v2-accent" style={{ width: `${ratio * 100}%` }} />
                  </span>
                  <span className="text-right text-sm text-v2-fg tabular-nums">{formatShare(ratio)}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex flex-col gap-2">
          <SnapshotHeading>많이 쓴 학생</SnapshotHeading>
          <StudentValueRows
            rows={topStudents.map((usage) => ({
              studentUid: usage.studentUid,
              value: formatShare((usage.ownCount + usage.assistCount) / size),
            }))}
            allStudents={allStudents}
            className="@min-[30rem]:grid-cols-2 @min-[44rem]:grid-cols-1"
          />
        </div>

        {topCombos.length > 0 ? (
          <div className="flex flex-col gap-2">
            <SnapshotHeading>많이 쓴 편성</SnapshotHeading>
            <ol className="flex flex-col gap-3">
              {topCombos.map((combo, index) => (
                <li
                  // biome-ignore lint/suspicious/noArrayIndexKey: The list keeps the service's order.
                  key={index}
                  className="grid grid-cols-[minmax(0,24rem)_auto] items-center justify-start gap-3"
                >
                  <div className="flex min-w-0 flex-col gap-1.5">
                    {combo.parties.map((party, partyIndex) => (
                      <RaidPartySlots
                        // biome-ignore lint/suspicious/noArrayIndexKey: Parties keep their recorded order.
                        key={partyIndex}
                        label={`${index + 1}번째 편성 ${partyIndex + 1}파티`}
                        slots={partySlotsFromServer(
                          party,
                          allStudents,
                          hasRecruitedStudentData ? recruitedStudentTiers : null,
                        )}
                      />
                    ))}
                  </div>
                  <p className="text-sm font-semibold text-v2-fg tabular-nums">{formatShare(combo.count / size)}</p>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap justify-end gap-x-4 gap-y-1">
        <Link to={links.students} className={linkClassName}>
          이 구간 학생 메타 보기 →
        </Link>
        <Link to={links.ranks} className={linkClassName}>
          이 구간 상위권 편성 보기 →
        </Link>
      </div>
    </section>
  );
}
