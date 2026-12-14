import { XMarkIcon } from "@heroicons/react/16/solid";
import { Link } from "react-router";
import { RaidPartySlots } from "~/components/v2/features/raids/RaidPartyCard";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { partySlotsFromServer, type RaidPartyStudentMap } from "~/domain/raid-party";
import { formatShare, groupPartyCountTail } from "~/domain/raid-season-detail";
import type { RangeStats } from "~/lib/ranks/range-stats";
import { cn } from "~/lib/utils";
import { StudentValueRows } from "./StudentValueRows";

export type RangeLinks = { students: string; ranks: string };

const TOP_STUDENT_COUNT = 6;
const TOP_COMBO_COUNT = 3;
// A formation previews its first parties; the rest are counted under them.
const PREVIEW_PARTY_COUNT = 2;

// The panel sits inside the distribution card, so it takes the inset fill and its buttons take the card's fill.
const PANEL_CLASS_NAME = "rounded-lg bg-v2-inset p-3.5 md:p-4";
const actionClassName = v2ButtonClassName({ variant: "secondary", size: "sm", className: "bg-v2-surface" });

// Columns stack with a divider between them, and sit side by side with one between them once the panel is wide.
const COLUMN_CLASS_NAME =
  "flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0 @min-[44rem]:py-0 @min-[44rem]:px-4 @min-[44rem]:first:pl-0 @min-[44rem]:last:pr-0";

function SnapshotHeading({ children }: { children: string }) {
  return <h4 className="text-sm font-semibold text-v2-fg-secondary">{children}</h4>;
}

// What the selected part of the distribution holds: its share of the sample, its party counts, the students and the
// formations used most, and links to the student meta and top parties of the same scores. It renders inside the
// distribution card, under the chart.
export function RaidRangeSnapshot({
  rangeStats,
  loading,
  sampleSize,
  totalCount,
  links,
  allStudents,
  recruitedStudentTiers,
  hasRecruitedStudentData,
  onClear,
}: {
  rangeStats: RangeStats | null;
  loading: boolean;
  sampleSize: number;
  totalCount: number;
  links: RangeLinks;
  allStudents: RaidPartyStudentMap;
  recruitedStudentTiers: Record<string, number>;
  hasRecruitedStudentData: boolean;
  onClear: () => void;
}) {
  if (loading && !rangeStats) {
    return <Skeleton className="h-56 w-full rounded-lg" />;
  }
  if (!rangeStats || rangeStats.sampleSize === 0) {
    return (
      <div
        className={cn(
          PANEL_CLASS_NAME,
          "flex flex-wrap items-center justify-between gap-3 text-sm text-v2-fg-secondary",
        )}
      >
        선택한 구간의 상세 통계가 없어요
        <ClearButton onClear={onClear} />
      </div>
    );
  }

  const size = rangeStats.sampleSize || sampleSize;
  const partyCountTotal = rangeStats.partyCounts.reduce((sum, bucket) => sum + bucket.entryCount, 0);
  const partyCounts = groupPartyCountTail(rangeStats.partyCounts);
  const topStudents = [...rangeStats.studentUsage]
    .sort((a, b) => b.ownCount + b.assistCount - (a.ownCount + a.assistCount))
    .slice(0, TOP_STUDENT_COUNT);
  const topCombos = rangeStats.oftenUsedParties.slice(0, TOP_COMBO_COUNT);

  return (
    <section
      aria-labelledby="raid-range-snapshot-title"
      className={cn("@container flex flex-col gap-3.5", PANEL_CLASS_NAME, loading && "opacity-60")}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 id="raid-range-snapshot-title" className="text-base font-semibold text-v2-fg">
            선택 구간
          </h3>
          <p className="text-sm text-v2-fg-secondary tabular-nums">
            {`전체 기록의 ${formatShare(totalCount > 0 ? size / totalCount : 0)}`}
          </p>
        </div>
        <ClearButton onClear={onClear} />
      </div>

      {/* Party counts, students and formations sit side by side on a wide panel (3 : 4 : 5), stacked below that. */}
      <div className="grid divide-y divide-v2-divider @min-[44rem]:grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,5fr)] @min-[44rem]:divide-x @min-[44rem]:divide-y-0">
        <div className={COLUMN_CLASS_NAME}>
          <SnapshotHeading>파티 수</SnapshotHeading>
          <ul className="flex flex-col gap-1.5">
            {partyCounts.map((bucket) => {
              const ratio = partyCountTotal > 0 ? bucket.entryCount / partyCountTotal : 0;
              return (
                <li key={bucket.key} className="grid grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] items-center gap-2">
                  <span className="text-sm text-v2-fg-secondary">{bucket.label}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-v2-canvas">
                    <span className="block h-full rounded-full bg-v2-accent" style={{ width: `${ratio * 100}%` }} />
                  </span>
                  <span className="text-right text-sm text-v2-fg tabular-nums">{formatShare(ratio)}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className={COLUMN_CLASS_NAME}>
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
          <div className={COLUMN_CLASS_NAME}>
            <SnapshotHeading>많이 쓴 편성</SnapshotHeading>
            <ol className="flex flex-col gap-2">
              {topCombos.map((combo, index) => {
                const hiddenPartyCount = combo.parties.length - PREVIEW_PARTY_COUNT;
                return (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: The list keeps the service's order.
                    key={index}
                    className="flex flex-col gap-1.5 rounded-md bg-v2-surface p-2.5"
                  >
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="flex items-baseline gap-2">
                        <span className="font-semibold text-v2-fg-tertiary tabular-nums">{`#${index + 1}`}</span>
                        <span className="font-semibold text-v2-fg tabular-nums">{formatShare(combo.count / size)}</span>
                      </span>
                      <span className="text-xs text-v2-fg-secondary tabular-nums">{`${combo.parties.length}파티`}</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {combo.parties.slice(0, PREVIEW_PARTY_COUNT).map((party, partyIndex) => (
                        <div
                          // biome-ignore lint/suspicious/noArrayIndexKey: Parties keep their recorded order.
                          key={partyIndex}
                          className="grid grid-cols-[0.75rem_minmax(0,1fr)] items-center gap-2"
                        >
                          <span aria-hidden="true" className="text-center text-xs text-v2-fg-tertiary tabular-nums">
                            {partyIndex + 1}
                          </span>
                          <RaidPartySlots
                            label={`${index + 1}번째 편성 ${partyIndex + 1}파티`}
                            slots={partySlotsFromServer(
                              party,
                              allStudents,
                              hasRecruitedStudentData ? recruitedStudentTiers : null,
                            )}
                          />
                        </div>
                      ))}
                    </div>
                    {hiddenPartyCount > 0 ? (
                      <p className="text-xs text-v2-fg-tertiary">{`외 ${hiddenPartyCount}파티`}</p>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Link to={links.students} className={actionClassName}>
          이 구간 학생 메타 보기 →
        </Link>
        <Link to={links.ranks} className={actionClassName}>
          이 구간 상위권 편성 보기 →
        </Link>
      </div>
    </section>
  );
}

function ClearButton({ onClear }: { onClear: () => void }) {
  return (
    <Button variant="text" size="sm" onClick={onClear} className="gap-1">
      구간 해제
      <XMarkIcon className="size-3.5" aria-hidden="true" />
    </Button>
  );
}
