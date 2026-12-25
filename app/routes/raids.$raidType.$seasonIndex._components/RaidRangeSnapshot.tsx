import { XMarkIcon } from "@heroicons/react/16/solid";
import { Link } from "react-router";
import { RaidPartySlots } from "~/components/v2/features/raids/RaidPartyCard";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { partySlotsFromServer, type RaidPartyStudentMap } from "~/domain/raid-party";
import { formatShare, groupPartyCountTail } from "~/domain/raid-season-detail";
import { defineMessages } from "~/lib/messages";
import type { RangeStats } from "~/lib/ranks/range-stats";
import { cn } from "~/lib/utils";
import { StudentValueRows } from "./StudentValueRows";

export type RangeLinks = { students: string; ranks: string };

// Focus targets kept after 구간 해제 or 다시 시도 removes the focused button.
export const RANGE_SNAPSHOT_TITLE_ID = "raid-range-snapshot-title";
export const RANGE_SNAPSHOT_CLEAR_ID = "raid-range-snapshot-clear";

const TOP_STUDENT_COUNT = 6;
const TOP_COMBO_COUNT = 3;

// The panel sits inside the distribution card, so it takes the inset fill and its buttons take the card's fill.
const PANEL_CLASS_NAME = "rounded-lg bg-v2-inset p-3.5 md:p-4";
const actionClassName = v2ButtonClassName({ variant: "secondary", size: "sm", className: "bg-v2-surface" });

// Columns stack with a divider between them, and sit side by side with one between them once the panel is wide.
const COLUMN_CLASS_NAME =
  "flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0 @min-[44rem]:py-0 @min-[44rem]:px-4 @min-[44rem]:first:pl-0 @min-[44rem]:last:pr-0";

const messages = defineMessages({
  ko: {
    failed: "구간 통계를 불러오지 못했어요",
    retry: "다시 시도",
    noWholeStats: "전체 구간의 상세 통계가 없어요",
    noRangeStats: "선택한 구간의 상세 통계가 없어요",
    share: (share: string) => `전체 기록의 ${share}`,
    partyCount: "파티 수",
    topStudents: "많이 쓴 학생",
    topCombos: "많이 쓴 편성",
    partyLabel: (combo: number, party: number) => `${combo}번째 편성 ${party}파티`,
    students: "학생 메타 보기 →",
    rangeStudents: "이 구간 학생 메타 보기 →",
    ranks: "상위권 편성 탐색 →",
    rangeRanks: "이 구간 편성 탐색 →",
    wholeRange: "전체 구간",
    selectedRange: "선택 구간",
    clear: "구간 해제",
  },
  en: {
    failed: "Couldn't load the stats for this range.",
    retry: "Try again",
    noWholeStats: "There are no detailed stats for this season.",
    noRangeStats: "There are no detailed stats for the selected range.",
    share: (share: string) => `${share} of all records`,
    partyCount: "Team Count",
    topStudents: "Most Used Students",
    topCombos: "Most Used Comps",
    partyLabel: (combo: number, party: number) => `Comp ${combo}, team ${party}`,
    students: "Student Meta →",
    rangeStudents: "Student Meta for this range →",
    ranks: "Top Teams →",
    rangeRanks: "Top Teams for this range →",
    wholeRange: "All Scores",
    selectedRange: "Selected Range",
    clear: "Clear range",
  },
});

function SnapshotHeading({ children }: { children: string }) {
  return <h4 className="text-sm font-semibold text-v2-fg-secondary">{children}</h4>;
}

// What the selected part of the distribution holds, or the whole season when nothing is selected: its share of the
// sample, its party counts, the students and the formations used most, and links to the student meta and top parties
// of the same scores. It renders inside the distribution card, under the chart. onClear is null for the whole season,
// which has nothing to clear. While the chart cannot show its range (chartFailed), a selected range keeps only its
// heading and the whole season shows nothing.
export function RaidRangeSnapshot({
  rangeStats,
  loading,
  failed,
  chartFailed,
  onRetry,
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
  failed: boolean;
  chartFailed: boolean;
  onRetry: () => void;
  sampleSize: number;
  totalCount: number;
  links: RangeLinks;
  allStudents: RaidPartyStudentMap;
  recruitedStudentTiers: Record<string, number>;
  hasRecruitedStudentData: boolean;
  onClear: (() => void) | null;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  const wholeRange = onClear === null;
  if (chartFailed) {
    return wholeRange ? null : (
      <section aria-labelledby={RANGE_SNAPSHOT_TITLE_ID} className={cn("flex flex-col gap-3.5", PANEL_CLASS_NAME)}>
        <SnapshotHead wholeRange={false} share={null} onClear={onClear} />
      </section>
    );
  }
  if (loading && !rangeStats) {
    return wholeRange ? (
      <Skeleton className="h-56 w-full rounded-lg" />
    ) : (
      <section aria-labelledby={RANGE_SNAPSHOT_TITLE_ID} className={cn("flex flex-col gap-3.5", PANEL_CLASS_NAME)}>
        <SnapshotHead wholeRange={false} share={null} onClear={onClear} />
        <Skeleton className="h-45 w-full bg-v2-surface" />
      </section>
    );
  }
  if (failed) {
    return (
      <section aria-labelledby={RANGE_SNAPSHOT_TITLE_ID} className={cn("flex flex-col gap-3.5", PANEL_CLASS_NAME)}>
        <SnapshotHead wholeRange={wholeRange} share={null} onClear={onClear} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-sm font-medium text-v2-danger">{text.failed}</p>
          <button type="button" className={actionClassName} onClick={onRetry}>
            {text.retry}
          </button>
        </div>
      </section>
    );
  }
  if (!rangeStats || rangeStats.sampleSize === 0) {
    return (
      <div
        className={cn(
          PANEL_CLASS_NAME,
          "flex flex-wrap items-center justify-between gap-3 text-sm text-v2-fg-secondary",
        )}
      >
        {wholeRange ? text.noWholeStats : text.noRangeStats}
        {onClear ? <ClearButton onClear={onClear} /> : null}
      </div>
    );
  }

  const size = rangeStats.sampleSize || sampleSize;
  const partyCountTotal = rangeStats.partyCounts.reduce((sum, bucket) => sum + bucket.entryCount, 0);
  const partyCounts = groupPartyCountTail(rangeStats.partyCounts, undefined, language);
  const topStudents = [...rangeStats.studentUsage]
    .sort((a, b) => b.ownCount + b.assistCount - (a.ownCount + a.assistCount))
    .slice(0, TOP_STUDENT_COUNT);
  const topCombos = rangeStats.oftenUsedParties.slice(0, TOP_COMBO_COUNT);

  return (
    <section
      aria-labelledby={RANGE_SNAPSHOT_TITLE_ID}
      className={cn("@container flex flex-col gap-3.5", PANEL_CLASS_NAME, loading && "opacity-60")}
    >
      <SnapshotHead
        wholeRange={wholeRange}
        share={wholeRange ? null : text.share(formatShare(totalCount > 0 ? size / totalCount : 0))}
        onClear={onClear}
      />

      {/* Party counts, students and formations sit side by side on a wide panel (3 : 4 : 5), stacked below that. */}
      <div className="grid divide-y divide-v2-divider @min-[44rem]:grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,5fr)] @min-[44rem]:divide-x @min-[44rem]:divide-y-0">
        <div className={COLUMN_CLASS_NAME}>
          <SnapshotHeading>{text.partyCount}</SnapshotHeading>
          <ul className="flex flex-col gap-1.5">
            {partyCounts.map((bucket) => {
              const ratio = partyCountTotal > 0 ? bucket.entryCount / partyCountTotal : 0;
              return (
                <li
                  key={bucket.key}
                  className={cn(
                    "grid items-center gap-2",
                    language === "ko"
                      ? "grid-cols-[3.5rem_minmax(0,1fr)_3.5rem]"
                      : "grid-cols-[4.25rem_minmax(0,1fr)_3.5rem]",
                  )}
                >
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
          <SnapshotHeading>{text.topStudents}</SnapshotHeading>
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
            <SnapshotHeading>{text.topCombos}</SnapshotHeading>
            <ol className="flex flex-col gap-2">
              {topCombos.map((combo, index) => (
                <li
                  // biome-ignore lint/suspicious/noArrayIndexKey: The list keeps the service's order.
                  key={index}
                  className="flex flex-col gap-1.5 rounded-md bg-v2-surface p-2.5"
                >
                  <div className="flex items-baseline gap-2 text-sm">
                    <span className="font-semibold text-v2-fg-tertiary tabular-nums">{`#${index + 1}`}</span>
                    <span className="font-semibold text-v2-fg tabular-nums">{formatShare(combo.count / size)}</span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {combo.parties.map((party, partyIndex) => (
                      <div
                        // biome-ignore lint/suspicious/noArrayIndexKey: Parties keep their recorded order.
                        key={partyIndex}
                        className="grid grid-cols-[0.75rem_minmax(0,1fr)] items-center gap-2"
                      >
                        <span aria-hidden="true" className="text-center text-xs text-v2-fg-tertiary tabular-nums">
                          {partyIndex + 1}
                        </span>
                        <RaidPartySlots
                          label={text.partyLabel(index + 1, partyIndex + 1)}
                          slots={partySlotsFromServer(
                            party,
                            allStudents,
                            hasRecruitedStudentData ? recruitedStudentTiers : null,
                          )}
                        />
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Link to={links.students} className={actionClassName}>
          {wholeRange ? text.students : text.rangeStudents}
        </Link>
        <Link to={links.ranks} className={actionClassName}>
          {wholeRange ? text.ranks : text.rangeRanks}
        </Link>
      </div>
    </section>
  );
}

function SnapshotHead({
  wholeRange,
  share,
  onClear,
}: {
  wholeRange: boolean;
  share: string | null;
  onClear: (() => void) | null;
}) {
  const text = messages[useSiteLanguage()];
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 id={RANGE_SNAPSHOT_TITLE_ID} tabIndex={-1} className="text-base font-semibold text-v2-fg">
          {wholeRange ? text.wholeRange : text.selectedRange}
        </h3>
        {share ? <p className="text-sm text-v2-fg-secondary tabular-nums">{share}</p> : null}
      </div>
      {onClear ? <ClearButton onClear={onClear} /> : null}
    </div>
  );
}

function ClearButton({ onClear, id = RANGE_SNAPSHOT_CLEAR_ID }: { onClear: () => void; id?: string }) {
  const text = messages[useSiteLanguage()];
  return (
    <Button id={id} variant="text" size="sm" onClick={onClear} className="gap-1">
      {text.clear}
      <XMarkIcon className="size-3.5" aria-hidden="true" />
    </Button>
  );
}
