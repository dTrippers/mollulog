import { lazy, type MouseEvent, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { DifficultyDot } from "~/components/v2/features/raids/DifficultyDot";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import type { Attack, Defense } from "~/graphql/graphql";
import {
  type ClearTimeDifficultyBand,
  type ClearTimeDistribution,
  fetchClearTimeDistribution,
} from "~/lib/ranks/clear-time-distribution";
import { fetchRangeStats, type RangeStats } from "~/lib/ranks/range-stats";
import { cn } from "~/lib/utils";
import type { RaidType, Role } from "~/models/content.d";
import type { RaidChartRecordContextView } from "~/views/raid-records";
import { RaidChartRecordLine, RaidChartSaveToast, RaidChartServerChoice } from "./RaidChartMyRecord";
import { RaidRangeSnapshot, type RangeLinks } from "./RaidRangeSnapshot";
import { CHART_MARGIN_RIGHT, formatDifficulty, formatTimeLabel } from "./raid-score-histogram-format";
import { parseChartScoreInput, type RaidChartMyScore } from "./use-raid-chart-my-score";

// recharts is large, so the bars load separately and the distribution fetch is not held behind that download.
const RaidScoreHistogramBars = lazy(() => import("./RaidScoreHistogramBars"));

type StudentInfo = {
  name: string;
  role: Role;
  attackType: Attack;
  defenseType: Defense;
};

type RaidScoreHistogramProps = {
  raidType: RaidType;
  season: number;
  defenseType: Defense;
  clearLevels: Record<string, number>;
  allStudents: Record<string, StudentInfo>;
  recruitedStudentTiers: Record<string, number>;
  hasRecruitedStudentData: boolean;
  // The signed-in Sensei's record of the season, which "내 점수" reads and saves. Null for guests.
  myRecordContext: RaidChartRecordContextView | null;
  // "내 점수", kept by the season page so a save on its way survives this chart unmounting for another defense type.
  myScore: RaidChartMyScore;
  // The season's whole distribution once it loads, for the cutlines and the difficulty summary beside the chart.
  onOverviewDistributionChange?: (distribution: ClearTimeDistribution | null) => void;
  // Links to the student meta and top-party screens, filtered to a selected range's scores, or unfiltered for the
  // whole season.
  rangeLinks: (range: { scoreGte?: number; scoreLt?: number }) => RangeLinks;
};

export type ScoreRange = {
  gte: number;
  lt?: number;
};

export type SelectedRange = {
  // Set when the range is a whole difficulty band chosen from the rail, not a drag. Range stats
  // are then requested by difficulty, which names the band's entries directly.
  difficulty?: string;
  scoreRanges: ScoreRange[];
  displayRange: {
    xStart: number;
    xEnd: number;
  };
};

export type HistogramChartRow = {
  id: string;
  x: number;
  xStart: number;
  xEnd: number;
  count: number;
  difficulty?: string;
  // The row holds clear times above timeStartSec up to and including timeEndSec.
  timeStartSec: number;
  timeEndSec: number;
  scoreRange?: ScoreRange;
};

type DifficultyBandStat = ClearTimeDifficultyBand & {
  count: number;
  ratio: number;
};

export type HistogramChartData = {
  rows: HistogramChartRow[];
  xDomain: [number, number];
  xTicks?: number[];
  xTickLabels?: Record<string, string>;
};

export type ScoreMarker = {
  x: number;
  difficulty: string;
  timeSec: number;
};

const rangeStatsCache = new Map<string, RangeStats>();
const reportedDifficultyBandStatsMismatches = new Set<string>();
const RANGE_STATS_CACHE_MAX_SIZE = 50;
const CHART_PADDING_PX = 12;
const Y_AXIS_WIDTH = 42;
const CHART_SKELETON_BARS = [
  { key: "bar-1", heightClassName: "h-1/3" },
  { key: "bar-2", heightClassName: "h-1/2" },
  { key: "bar-3", heightClassName: "h-1/4" },
  { key: "bar-4", heightClassName: "h-2/3" },
  { key: "bar-5", heightClassName: "h-2/5" },
  { key: "bar-6", heightClassName: "h-3/4" },
  { key: "bar-7", heightClassName: "h-1/2" },
  { key: "bar-8", heightClassName: "h-1/4" },
  { key: "bar-9", heightClassName: "h-3/5" },
  { key: "bar-10", heightClassName: "h-1/3" },
  { key: "bar-11", heightClassName: "h-2/5" },
  { key: "bar-12", heightClassName: "h-3/5" },
] as const;

export default function RaidScoreHistogram({
  raidType,
  season,
  defenseType,
  clearLevels,
  allStudents,
  recruitedStudentTiers,
  hasRecruitedStudentData,
  myRecordContext,
  myScore,
  onOverviewDistributionChange,
  rangeLinks,
}: RaidScoreHistogramProps) {
  const [overviewDistribution, setOverviewDistribution] = useState<ClearTimeDistribution | null>(null);
  const [chartDistribution, setChartDistribution] = useState<ClearTimeDistribution | null>(null);
  const [selectedRange, setSelectedRange] = useState<SelectedRange | null>(null);
  const [selectedBandKey, setSelectedBandKey] = useState<string>("all");
  const [distributionLoading, setDistributionLoading] = useState(false);
  const [rangeStats, setRangeStats] = useState<RangeStats | null>(null);
  const [rangeStatsLoading, setRangeStatsLoading] = useState(false);
  const [rangeStatsLoadedKey, setRangeStatsLoadedKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setOverviewDistribution(null);
    setChartDistribution(null);
    setSelectedBandKey("all");
    setSelectedRange(null);
    setDistributionLoading(true);
    setRangeStats(null);
    setRangeStatsLoading(false);
    setRangeStatsLoadedKey(null);

    const loadDistribution = async () => {
      try {
        const response = await fetchClearTimeDistribution({
          raidType,
          season,
          defenseType,
        });
        if (cancelled) {
          return;
        }
        if (response.axis.binCount === 0 || response.totalCount === 0) {
          setOverviewDistribution(null);
          setChartDistribution(null);
          setRangeStats(null);
          setRangeStatsLoading(false);
          setRangeStatsLoadedKey(null);
          setDistributionLoading(false);
          return;
        }
        setOverviewDistribution(response);
        setChartDistribution(response);
        setDistributionLoading(false);
      } catch {
        if (!cancelled) {
          setOverviewDistribution(null);
          setChartDistribution(null);
          setRangeStats(null);
          setRangeStatsLoading(false);
          setRangeStatsLoadedKey(null);
          setDistributionLoading(false);
        }
      }
    };

    loadDistribution();

    return () => {
      cancelled = true;
    };
  }, [raidType, season, defenseType]);

  const bands = overviewDistribution?.bands ?? [];
  useEffect(() => {
    onOverviewDistributionChange?.(overviewDistribution);
  }, [onOverviewDistributionChange, overviewDistribution]);

  useEffect(() => {
    if (!overviewDistribution) {
      return;
    }

    if (selectedBandKey === "all") {
      setChartDistribution(overviewDistribution);
      setSelectedRange(null);
      setDistributionLoading(false);
      setRangeStats(null);
      setRangeStatsLoadedKey(null);
      return;
    }

    let cancelled = false;
    setSelectedRange(null);
    setDistributionLoading(true);
    setRangeStats(null);
    setRangeStatsLoadedKey(null);

    const loadDifficultyDistribution = async () => {
      try {
        const response = await fetchClearTimeDistribution({
          raidType,
          season,
          defenseType,
          difficulty: selectedBandKey,
        });
        if (cancelled) {
          return;
        }
        setChartDistribution(response);
        setSelectedRange(distributionToSelectedRange(response, selectedBandKey));
        setDistributionLoading(false);
      } catch {
        if (!cancelled) {
          setChartDistribution(overviewDistribution);
          setSelectedRange(null);
          setDistributionLoading(false);
          setRangeStatsLoading(false);
          setRangeStatsLoadedKey(null);
        }
      }
    };

    loadDifficultyDistribution();

    return () => {
      cancelled = true;
    };
  }, [defenseType, overviewDistribution, raidType, season, selectedBandKey]);

  const selectedSampleSize = useMemo(() => {
    if (selectedBandKey === "all") {
      return overviewDistribution?.totalCount ?? 0;
    }
    return overviewDistribution?.bands.find((band) => band.difficulty === selectedBandKey)?.sampleCount ?? 0;
  }, [overviewDistribution, selectedBandKey]);

  // With no range selected, the details below the chart show the whole season.
  const currentRangeStatsCacheKey = useMemo(() => {
    if (!overviewDistribution) {
      return null;
    }
    return getRangeStatsCacheKey({ raidType, season, defenseType, range: selectedRange });
  }, [defenseType, overviewDistribution, raidType, season, selectedRange]);

  useEffect(() => {
    // A difficulty chosen on the rail selects its range once its distribution loads, so the whole season is not
    // fetched in between.
    if (!selectedRange && selectedBandKey !== "all" && distributionLoading) {
      setRangeStats(null);
      setRangeStatsLoading(true);
      return;
    }

    const cacheKey = getRangeStatsCacheKey({ raidType, season, defenseType, range: selectedRange });
    const cached = getCachedRangeStats(cacheKey);
    if (cached) {
      setRangeStats(cached);
      setRangeStatsLoading(false);
      setRangeStatsLoadedKey(cacheKey);
      return;
    }

    let cancelled = false;
    setRangeStats(null);
    setRangeStatsLoadedKey(null);
    setRangeStatsLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetchSelectedRangeStats({ raidType, season, defenseType, range: selectedRange });
        if (cancelled) {
          return;
        }
        setCachedRangeStats(cacheKey, response);
        setRangeStats(response);
        setRangeStatsLoading(false);
        setRangeStatsLoadedKey(cacheKey);
      } catch {
        if (!cancelled) {
          setRangeStats(null);
          setRangeStatsLoading(false);
          setRangeStatsLoadedKey(cacheKey);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [raidType, season, defenseType, selectedBandKey, selectedRange, distributionLoading]);

  if (!overviewDistribution || !chartDistribution) {
    if (distributionLoading) {
      return <RaidScoreHistogramSkeleton />;
    }
    return null;
  }

  const selectBand = (bandKey: string) => {
    if (bandKey !== selectedBandKey) {
      setSelectedBandKey(bandKey);
      return;
    }
    const reselected = getReselectedBandRange({
      bandKey,
      selectedRange,
      chartDistribution: distributionLoading ? null : chartDistribution,
    });
    if (reselected !== undefined) {
      setSelectedRange(reselected);
    }
  };

  // Clearing goes back to the whole season, so a difficulty chosen on the rail is cleared with it.
  const clearRange = () => {
    setSelectedBandKey("all");
    setSelectedRange(null);
  };

  const selectRange = (range: SelectedRange) => {
    setSelectedRange((current) => (current && isSameSelectedRange(current, range) ? current : range));
  };

  const displayedRangeStats = currentRangeStatsCacheKey
    ? (rangeStats ?? getCachedRangeStats(currentRangeStatsCacheKey) ?? null)
    : rangeStats;
  const rangeStatsReady =
    currentRangeStatsCacheKey === null ||
    rangeStatsLoadedKey === currentRangeStatsCacheKey ||
    rangeStatsCache.has(currentRangeStatsCacheKey);
  const waitingForSelectedRange = selectedBandKey !== "all" && !selectedRange && distributionLoading;
  const detailLoading = rangeStatsLoading || !rangeStatsReady || waitingForSelectedRange;

  return (
    <div className="flex flex-col gap-v2-block-gap">
      <section
        aria-labelledby="raid-clear-time-title"
        className="flex flex-col gap-v2-block-gap rounded-lg bg-v2-surface p-v2-block-p"
      >
        <HistogramChart
          titleId="raid-clear-time-title"
          overviewDistribution={overviewDistribution}
          chartDistribution={chartDistribution}
          bands={bands}
          clearLevels={clearLevels}
          selectedRange={selectedRange}
          selectedBandKey={selectedBandKey}
          myScoreInput={myScore.value}
          onMyScoreInputChange={myScore.onChange}
          myScoreExtras={
            myScore.serverOptions ? (
              <RaidChartServerChoice value={myScore.server} onChange={myScore.selectServer} />
            ) : null
          }
          myRecordLine={
            <RaidChartRecordLine
              mode={myScore.mode}
              server={myScore.server}
              seasonIndex={myScore.serverOptions?.[myScore.server] ?? myRecordContext?.kr.seasonIndex ?? null}
              showSeasonIndex={myScore.serverOptions !== null}
              raidType={myRecordContext?.raidType ?? null}
              defenseType={defenseType}
              record={myScore.record}
              savedScore={myScore.savedScore}
              inputEmpty={parseChartScoreInput(myScore.value) === null}
              status={myScore.status}
              onRetry={myScore.retry}
              username={myRecordContext?.username ?? null}
            />
          }
          onSelectRange={selectRange}
          onSelectBand={selectBand}
        />

        <RaidRangeSnapshot
          rangeStats={displayedRangeStats}
          loading={detailLoading}
          sampleSize={selectedSampleSize}
          totalCount={overviewDistribution.totalCount}
          links={rangeLinks(selectedRange ? selectedRangeScoreBounds(selectedRange, overviewDistribution) : {})}
          allStudents={allStudents}
          recruitedStudentTiers={recruitedStudentTiers}
          hasRecruitedStudentData={hasRecruitedStudentData}
          onClear={selectedRange ? clearRange : null}
        />
      </section>

      <RaidChartSaveToast visible={myScore.toastVisible} />
    </div>
  );
}

function RaidScoreHistogramSkeleton() {
  return (
    <div className="flex flex-col gap-v2-block-gap" aria-hidden="true">
      <section className="rounded-lg bg-v2-surface p-v2-block-p">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-v2-fg">{HISTOGRAM_TITLE}</h2>
          <Skeleton className="h-7 w-44" />
        </div>
        <Skeleton className="mt-2 h-4 w-48" />
        <div className="mt-3 flex h-48 items-end gap-1 rounded-md bg-v2-inset p-3">
          {CHART_SKELETON_BARS.map(({ key, heightClassName }) => (
            <span key={key} className={`min-w-1 flex-1 rounded-t bg-v2-surface ${heightClassName}`} />
          ))}
        </div>
      </section>
    </div>
  );
}

const HISTOGRAM_TITLE = "점수 · 클리어 시간 분포";

function HistogramChart({
  titleId,
  overviewDistribution,
  chartDistribution,
  bands,
  clearLevels,
  selectedRange,
  selectedBandKey,
  myScoreInput,
  onMyScoreInputChange,
  myScoreExtras,
  myRecordLine,
  onSelectRange,
  onSelectBand,
}: {
  overviewDistribution: ClearTimeDistribution;
  chartDistribution: ClearTimeDistribution;
  bands: ClearTimeDifficultyBand[];
  clearLevels: Record<string, number>;
  selectedRange: SelectedRange | null;
  selectedBandKey: string;
  myScoreInput: string;
  onMyScoreInputChange: (value: string) => void;
  myScoreExtras: ReactNode;
  myRecordLine: ReactNode;
  onSelectRange: (range: SelectedRange) => void;
  onSelectBand: (bandKey: string) => void;
  titleId: string;
}) {
  const [dragStart, setDragStart] = useState<HistogramChartRow | null>(null);
  const [dragCurrent, setDragCurrent] = useState<HistogramChartRow | null>(null);
  const [highlightDifficulty, setHighlightDifficulty] = useState<string | null>(null);
  const dragStartRef = useRef<HistogramChartRow | null>(null);
  const dragCurrentRef = useRef<HistogramChartRow | null>(null);
  const chartData = useMemo(
    () => buildClearTimeChartData(chartDistribution, selectedBandKey),
    [chartDistribution, selectedBandKey],
  );
  const { rows } = chartData;
  const yAxisMax = Math.max(...rows.map((row) => row.count), 1);
  const difficultyBandStats = useMemo(
    () => buildDifficultyBandStats({ bands, clearLevels, totalCount: overviewDistribution.totalCount }),
    [bands, clearLevels, overviewDistribution.totalCount],
  );
  const previewRange =
    dragStart && dragCurrent
      ? rowsToDisplayRange(rowsBetween(dragStart, dragCurrent, rows))
      : (selectedRange?.displayRange ?? null);
  const highlightRange =
    selectedBandKey !== "all" && highlightDifficulty === selectedBandKey ? rowsToDisplayRange(rows) : null;
  const difficultyBoundaryLines = useMemo(
    () => (selectedBandKey === "all" ? buildDifficultyBoundaryLines(rows) : []),
    [rows, selectedBandKey],
  );
  const myScore = parseChartScoreInput(myScoreInput);
  const myScoreMarker = useMemo(
    () =>
      myScore === null
        ? null
        : buildScoreMarker({
            score: myScore,
            rows,
            bands: chartDistribution.bands,
            timeBudgetSec: chartDistribution.timeBudgetSec,
          }),
    [chartDistribution.bands, chartDistribution.timeBudgetSec, myScore, rows],
  );

  const updateDragStart = (row: HistogramChartRow | null) => {
    dragStartRef.current = row;
    dragCurrentRef.current = row;
    setDragStart(row);
    setDragCurrent(row);
  };

  const updateDragCurrent = (row: HistogramChartRow | null) => {
    dragCurrentRef.current = row;
    setDragCurrent(row);
  };

  const getPointerRow = (event: MouseEvent<HTMLDivElement>) =>
    getRowFromPointer({ event, rows, xDomain: chartData.xDomain });

  const handleDragEnd = () => {
    if (dragStartRef.current && dragCurrentRef.current) {
      const range = rowsToSelection(rowsBetween(dragStartRef.current, dragCurrentRef.current, rows));
      if (range) {
        onSelectRange(range);
      }
    }
    updateDragStart(null);
  };

  const draggable = rows.length > 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id={titleId} className="text-base font-semibold text-v2-fg">
          {HISTOGRAM_TITLE}
        </h2>
        {difficultyBandStats.length > 1 ? (
          <DifficultySwitcher
            stats={difficultyBandStats}
            selectedBandKey={selectedBandKey}
            onSelectBand={onSelectBand}
            onHighlightDifficulty={setHighlightDifficulty}
          />
        ) : null}
      </div>
      <DifficultyLegend stats={difficultyBandStats} selectedBandKey={selectedBandKey} />

      {/* biome-ignore lint/a11y/noStaticElementInteractions: Pointer drag supplements the keyboard-accessible difficulty controls. */}
      <div
        className={cn(
          "h-48 w-full rounded-md bg-v2-inset p-3 select-none",
          draggable ? "cursor-crosshair" : "cursor-default",
        )}
        onMouseDown={(event) => {
          if (!draggable) {
            return;
          }
          if (event.button !== 0) {
            return;
          }
          event.preventDefault();
          updateDragStart(getPointerRow(event));
        }}
        onMouseMove={(event) => {
          if (draggable && dragStartRef.current) {
            updateDragCurrent(getPointerRow(event));
          }
        }}
        onMouseUp={handleDragEnd}
        onMouseLeave={handleDragEnd}
      >
        <Suspense fallback={null}>
          <RaidScoreHistogramBars
            chartData={chartData}
            yAxisMax={yAxisMax}
            highlightRange={highlightRange}
            previewRange={previewRange}
            difficultyBoundaryLines={difficultyBoundaryLines}
            myScoreMarker={myScoreMarker}
          />
        </Suspense>
      </div>

      <MyScoreInput
        value={myScoreInput}
        marker={myScoreMarker}
        selectedBandKey={selectedBandKey}
        onChange={onMyScoreInputChange}
        before={myScoreExtras}
        recordLine={myRecordLine}
      />
    </div>
  );
}

function MyScoreInput({
  value,
  marker,
  selectedBandKey,
  onChange,
  before,
  recordLine,
}: {
  value: string;
  marker: ScoreMarker | null;
  selectedBandKey: string;
  onChange: (value: string) => void;
  before: ReactNode;
  recordLine: ReactNode;
}) {
  const parsedScore = parseChartScoreInput(value);
  const helperText =
    parsedScore === null
      ? "내 점수 위치를 표시해요"
      : marker
        ? `${formatDifficulty(marker.difficulty)} · ${formatTimeLabelWithMilliseconds(marker.timeSec)}`
        : selectedBandKey === "all"
          ? "범위 밖의 점수예요"
          : "선택한 난이도 밖의 점수예요";
  const hasValidMarker = parsedScore !== null && marker !== null;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {before}
          <label htmlFor="raid-clear-time-my-score" className="text-sm font-medium text-v2-fg-secondary">
            내 점수
          </label>
          <input
            id="raid-clear-time-my-score"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            placeholder="점수 입력"
            onChange={(event) => onChange(event.target.value)}
            className={cn(
              "min-h-v2-control-min w-36 rounded-md border border-v2-control-border bg-v2-surface px-2.5 text-right text-sm font-medium text-v2-fg tabular-nums placeholder:font-normal placeholder:text-v2-fg-tertiary focus:border-v2-control-border-strong",
              v2FocusRing,
            )}
          />
        </div>
        {parsedScore !== null ? (
          <p
            className={cn(
              "text-sm font-medium tabular-nums",
              hasValidMarker ? "text-v2-accent" : "text-v2-fg-tertiary",
            )}
          >
            {helperText}
          </p>
        ) : null}
        <p className="ml-auto text-xs text-v2-fg-tertiary max-md:hidden">막대를 드래그해 구간 선택</p>
      </div>
      {hasValidMarker ? <p className="text-xs text-v2-fg-tertiary">일본 서버 기록 기준 위치예요</p> : null}
      {recordLine}
    </div>
  );
}

function DifficultySwitcher({
  stats,
  selectedBandKey,
  onSelectBand,
  onHighlightDifficulty,
}: {
  stats: DifficultyBandStat[];
  selectedBandKey: string;
  onSelectBand: (bandKey: string) => void;
  onHighlightDifficulty: (difficulty: string | null) => void;
}) {
  // Hovering or focusing a difficulty previews its bars; 전체 previews nothing.
  const highlightFrom = (target: EventTarget) => {
    const value = (target as HTMLElement).closest("label")?.querySelector("input")?.value ?? null;
    onHighlightDifficulty(value && value !== "all" ? value : null);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: The wrapper only previews the band on hover and focus.
    <div
      className="inline-flex"
      onMouseOver={(event) => highlightFrom(event.target)}
      onMouseLeave={() => onHighlightDifficulty(null)}
      onFocus={(event) => highlightFrom(event.target)}
      onBlur={() => onHighlightDifficulty(null)}
    >
      <SegmentedControl
        label="난이도"
        size="sm"
        options={[
          { value: "all", label: "전체" },
          ...stats.map((stat) => ({ value: stat.difficulty, label: formatDifficulty(stat.difficulty) })),
        ]}
        value={selectedBandKey}
        onChange={onSelectBand}
      />
    </div>
  );
}

// Each difficulty's color in the bars and its share of the clears.
function DifficultyLegend({ stats, selectedBandKey }: { stats: DifficultyBandStat[]; selectedBandKey: string }) {
  if (stats.length === 0) {
    return null;
  }
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {stats.map((stat) => (
        <li
          key={stat.difficulty}
          className={cn(
            "inline-flex items-center gap-1.5",
            selectedBandKey !== "all" && selectedBandKey !== stat.difficulty && "opacity-50",
          )}
        >
          <DifficultyDot difficulty={stat.difficulty} />
          <span className="text-v2-fg-secondary">{formatDifficulty(stat.difficulty)}</span>
          <span className="font-medium text-v2-fg tabular-nums">{formatRatio(stat.ratio)}</span>
        </li>
      ))}
    </ul>
  );
}

export function buildClearTimeChartData(
  distribution: ClearTimeDistribution,
  selectedBandKey: string,
): HistogramChartData {
  if (selectedBandKey === "all") {
    return buildAllDifficultyClearTimeChartData(distribution);
  }
  return buildSingleDifficultyClearTimeChartData(distribution, selectedBandKey);
}

function buildAllDifficultyClearTimeChartData(distribution: ClearTimeDistribution): HistogramChartData {
  const rows: HistogramChartRow[] = [];
  const { axis } = distribution;
  const seriesByDifficulty = new Map(distribution.series.map((series) => [series.difficulty, series]));

  if (axis.binCount <= 0 || axis.binWidthSec <= 0) {
    return {
      rows,
      xDomain: [0, 0],
    };
  }

  let segmentCount = 0;
  for (const band of distribution.bands) {
    const series = seriesByDifficulty.get(band.difficulty);
    if (!series) {
      continue;
    }
    segmentCount += 1;
    const segmentRows = buildRowsForBand({ distribution, band, counts: series.counts });
    for (const row of trimEmptyEdgeRows(segmentRows)) {
      const xStart = rows.length;
      rows.push({
        ...row,
        id: `${row.id}:${xStart}`,
        x: xStart + 0.5,
        xStart,
        xEnd: xStart + 1,
      });
    }
  }

  // A season of one difficulty has no segments to name, so its axis shows clear times like a single band does.
  const { ticks, labels } = segmentCount === 1 ? buildTimeTicksForRows(rows) : buildDifficultySegmentTicks(rows);

  return {
    rows,
    xDomain: [0, rows.length],
    xTicks: ticks,
    xTickLabels: labels,
  };
}

function buildSingleDifficultyClearTimeChartData(
  distribution: ClearTimeDistribution,
  selectedBandKey: string,
): HistogramChartData {
  const { axis } = distribution;
  const selectedBand = distribution.bands.find((band) => band.difficulty === selectedBandKey);
  const selectedSeries = distribution.series.find((series) => series.difficulty === selectedBandKey);

  if (axis.binCount <= 0 || axis.binWidthSec <= 0 || !selectedBand || !selectedSeries) {
    return {
      rows: [],
      xDomain: [0, 0],
    };
  }

  const rows = trimEmptyEdgeRows(
    buildRowsForBand({
      distribution,
      band: selectedBand,
      counts: selectedSeries.counts,
    }),
  ).map((row, index) => ({
    ...row,
    id: `${row.id}:${index}`,
    x: index + 0.5,
    xStart: index,
    xEnd: index + 1,
  }));
  const { ticks, labels } = buildTimeTicksForRows(rows);

  return {
    rows,
    xDomain: [0, rows.length],
    xTicks: ticks,
    xTickLabels: labels,
  };
}

function buildRowsForBand({
  distribution,
  band,
  counts,
}: {
  distribution: ClearTimeDistribution;
  band: ClearTimeDifficultyBand;
  counts: number[];
}): HistogramChartRow[] {
  const rows: HistogramChartRow[] = [];
  const { axis } = distribution;
  // The ranks service puts a clear in the bin of its clear time rounded up to a whole second, and
  // gives the band's fastest and slowest clears in those seconds too. So bin i, labelled
  // minSec + i * binWidthSec, holds the clear times above one second before its label, and the
  // band holds the clear times above one second before band.minSec up to band.maxSec.
  const bandStartSec = band.minSec - 1;

  for (let bucketIndex = axis.binCount - 1; bucketIndex >= 0; bucketIndex -= 1) {
    const bucketStartSec = axis.minSec + bucketIndex * axis.binWidthSec - 1;
    const bucketEndSec = bucketStartSec + axis.binWidthSec;
    const overlapStartSec = Math.max(bucketStartSec, bandStartSec);
    const overlapEndSec = Math.min(bucketEndSec, band.maxSec);
    if (overlapStartSec >= overlapEndSec) {
      continue;
    }

    rows.push({
      id: `${band.difficulty}:${bucketIndex}`,
      x: rows.length + 0.5,
      xStart: rows.length,
      xEnd: rows.length + 1,
      count: counts[bucketIndex] ?? 0,
      difficulty: band.difficulty,
      timeStartSec: overlapStartSec,
      timeEndSec: overlapEndSec,
      scoreRange: timeBucketToScoreRange(band, distribution.timeBudgetSec, overlapStartSec, overlapEndSec),
    });
  }

  return rows;
}

function trimEmptyEdgeRows(rows: HistogramChartRow[]): HistogramChartRow[] {
  const firstNonEmptyIndex = rows.findIndex((row) => row.count > 0);
  if (firstNonEmptyIndex < 0) {
    return [];
  }
  let lastNonEmptyIndex = rows.length - 1;
  while (lastNonEmptyIndex > firstNonEmptyIndex && rows[lastNonEmptyIndex].count === 0) {
    lastNonEmptyIndex -= 1;
  }
  return rows.slice(firstNonEmptyIndex, lastNonEmptyIndex + 1);
}

function buildDifficultyBandStats({
  bands,
  clearLevels,
  totalCount,
}: {
  bands: ClearTimeDifficultyBand[];
  clearLevels: Record<string, number>;
  totalCount: number;
}): DifficultyBandStat[] {
  const totalClearCount = Object.values(clearLevels).reduce((sum, count) => sum + count, 0);
  const hasClearLevels = totalClearCount > 0;
  const denominator = hasClearLevels ? totalClearCount : totalCount;
  if (denominator <= 0) {
    return [];
  }

  reportDifficultyBandStatsMismatch({ bands, clearLevels, totalCount });

  return bands.flatMap<DifficultyBandStat>((band) => {
    const count = hasClearLevels ? (clearLevels[band.difficulty] ?? 0) : band.sampleCount;
    if (count <= 0) {
      return [];
    }
    return [
      {
        ...band,
        count,
        ratio: count / denominator,
      },
    ];
  });
}

function reportDifficultyBandStatsMismatch({
  bands,
  clearLevels,
  totalCount,
}: {
  bands: ClearTimeDifficultyBand[];
  clearLevels: Record<string, number>;
  totalCount: number;
}): void {
  const bandSampleCounts = new Map(bands.map((band) => [band.difficulty, band.sampleCount]));
  const missingClearLevels = bands
    .filter((band) => band.sampleCount > 0 && clearLevels[band.difficulty] === undefined)
    .map((band) => band.difficulty);
  const missingBands = Object.entries(clearLevels)
    .filter(([difficulty, count]) => count > 0 && !bandSampleCounts.has(difficulty))
    .map(([difficulty]) => difficulty);
  const mismatchedCounts = bands.flatMap((band) => {
    const overviewCount = clearLevels[band.difficulty];
    if (overviewCount === undefined || overviewCount === band.sampleCount) {
      return [];
    }

    return [{ difficulty: band.difficulty, overviewCount, distributionCount: band.sampleCount }];
  });

  if (missingClearLevels.length === 0 && missingBands.length === 0 && mismatchedCounts.length === 0) {
    return;
  }

  const reportKey = JSON.stringify({ missingClearLevels, missingBands, mismatchedCounts });
  if (reportedDifficultyBandStatsMismatches.has(reportKey)) {
    return;
  }

  reportedDifficultyBandStatsMismatches.add(reportKey);
  console.error("Raid difficulty stats mismatch between overview and clear-time distribution.", {
    clearLevels,
    totalCount,
    missingClearLevels,
    missingBands,
    mismatchedCounts,
  });
}

function getCachedRangeStats(cacheKey: string): RangeStats | undefined {
  const cached = rangeStatsCache.get(cacheKey);
  if (!cached) {
    return undefined;
  }

  rangeStatsCache.delete(cacheKey);
  rangeStatsCache.set(cacheKey, cached);
  return cached;
}

function setCachedRangeStats(cacheKey: string, stats: RangeStats): void {
  rangeStatsCache.delete(cacheKey);
  rangeStatsCache.set(cacheKey, stats);

  while (rangeStatsCache.size > RANGE_STATS_CACHE_MAX_SIZE) {
    const oldestKey = rangeStatsCache.keys().next().value;
    if (!oldestKey) {
      return;
    }
    rangeStatsCache.delete(oldestKey);
  }
}

// Pressing the active rail button again replaces a dragged range with the whole selection the
// button stands for. A drag never carries `difficulty`, so this is the way back to the band
// request. Returns undefined when the selection should stay as it is.
export function getReselectedBandRange({
  bandKey,
  selectedRange,
  chartDistribution,
}: {
  bandKey: string;
  selectedRange: SelectedRange | null;
  chartDistribution: ClearTimeDistribution | null;
}): SelectedRange | null | undefined {
  if (!selectedRange || selectedRange.difficulty) {
    return undefined;
  }
  if (bandKey === "all") {
    return null;
  }
  return chartDistribution ? distributionToSelectedRange(chartDistribution, bandKey) : undefined;
}

export function distributionToSelectedRange(
  distribution: ClearTimeDistribution,
  selectedBandKey: string,
): SelectedRange | null {
  const selection = rowsToSelection(buildClearTimeChartData(distribution, selectedBandKey).rows);
  return selection ? { ...selection, difficulty: selectedBandKey } : null;
}

function timeBucketToScoreRange(
  band: ClearTimeDifficultyBand,
  timeBudgetSec: number,
  startSec: number,
  endSec: number,
): ScoreRange {
  // A slower clear scores less, so the inclusive end time gives the inclusive lowest score and the
  // exclusive start time the exclusive highest score.
  return {
    gte: timeToScoreFromBand(band, timeBudgetSec, endSec),
    lt: timeToScoreFromBand(band, timeBudgetSec, startSec),
  };
}

function timeToScoreFromBand(band: ClearTimeDifficultyBand, timeBudgetSec: number, sec: number): number {
  return band.floorScore + band.scorePerSecond * (timeBudgetSec - sec);
}

function scoreToTimeFromBand(band: ClearTimeDifficultyBand, timeBudgetSec: number, score: number): number {
  return timeBudgetSec - (score - band.floorScore) / band.scorePerSecond;
}

function buildScoreMarker({
  score,
  rows,
  bands,
  timeBudgetSec,
}: {
  score: number;
  rows: HistogramChartRow[];
  bands: ClearTimeDifficultyBand[];
  timeBudgetSec: number;
}): ScoreMarker | null {
  const row = rows.find(
    (item) =>
      item.scoreRange && score >= item.scoreRange.gte && score < (item.scoreRange.lt ?? Number.POSITIVE_INFINITY),
  );
  if (!row?.difficulty) {
    return null;
  }

  const band = bands.find((item) => item.difficulty === row.difficulty);
  if (!band) {
    return null;
  }

  const timeSec = scoreToTimeFromBand(band, timeBudgetSec, score);
  if (timeSec < row.timeStartSec || timeSec > row.timeEndSec) {
    return {
      x: row.x,
      difficulty: row.difficulty,
      timeSec,
    };
  }

  const timeWidth = row.timeEndSec - row.timeStartSec;
  const x =
    timeWidth > 0
      ? row.xStart + Math.min(Math.max((row.timeEndSec - timeSec) / timeWidth, 0), 1) * (row.xEnd - row.xStart)
      : row.x;

  return {
    x,
    difficulty: row.difficulty,
    timeSec,
  };
}

function rowsBetween(
  start: HistogramChartRow,
  current: HistogramChartRow,
  rows: HistogramChartRow[],
): HistogramChartRow[] {
  const xStart = Math.min(start.x, current.x);
  const xEnd = Math.max(start.x, current.x);
  return rows.filter((row) => row.x >= xStart && row.x <= xEnd);
}

export function rowsToSelection(rows: HistogramChartRow[]): SelectedRange | null {
  if (rows.length === 0) {
    return null;
  }
  const scoreRanges = mergeScoreRanges(rows.flatMap<ScoreRange>((row) => (row.scoreRange ? [row.scoreRange] : [])));
  if (scoreRanges.length === 0) {
    return null;
  }

  return {
    scoreRanges,
    displayRange: rowsToDisplayRange(rows),
  };
}

function mergeScoreRanges(ranges: ScoreRange[]): ScoreRange[] {
  const sortedRanges = [...ranges].sort((a, b) => a.gte - b.gte);
  const mergedRanges: ScoreRange[] = [];

  for (const range of sortedRanges) {
    const lastRange = mergedRanges.at(-1);
    if (!lastRange) {
      mergedRanges.push({ ...range });
      continue;
    }

    const lastLt = lastRange.lt ?? Number.POSITIVE_INFINITY;
    const rangeLt = range.lt ?? Number.POSITIVE_INFINITY;
    if (range.gte <= lastLt) {
      lastRange.lt = Math.max(lastLt, rangeLt);
      continue;
    }
    mergedRanges.push({ ...range });
  }

  return mergedRanges;
}

function rowsToDisplayRange(rows: HistogramChartRow[]): { xStart: number; xEnd: number } {
  if (rows.length === 0) {
    return { xStart: 0, xEnd: 0 };
  }
  return {
    xStart: Math.min(...rows.map((row) => row.xStart)),
    xEnd: Math.max(...rows.map((row) => row.xEnd)),
  };
}

function buildDifficultyBoundaryLines(rows: HistogramChartRow[]): { key: string; x: number }[] {
  if (rows.length === 0) {
    return [];
  }

  const lines: { key: string; x: number }[] = [];
  for (let index = 1; index < rows.length; index += 1) {
    const previous = rows[index - 1];
    const current = rows[index];
    if (previous.difficulty !== current.difficulty) {
      lines.push({ key: `${previous.difficulty}:${current.difficulty}:${index}`, x: index });
    }
  }
  return lines;
}

function buildDifficultySegmentTicks(rows: HistogramChartRow[]): {
  ticks: number[];
  labels: Record<string, string>;
} {
  const labels: Record<string, string> = {};
  const ticks: number[] = [];
  let segmentStartIndex = 0;

  for (let index = 1; index <= rows.length; index += 1) {
    if (index < rows.length && rows[index - 1].difficulty === rows[index].difficulty) {
      continue;
    }

    const startRow = rows[segmentStartIndex];
    const endRow = rows[index - 1];
    if (startRow?.difficulty && endRow) {
      const tick = (startRow.xStart + endRow.xEnd) / 2;
      const key = tick.toString();
      ticks.push(tick);
      labels[key] = formatDifficulty(startRow.difficulty);
    }
    segmentStartIndex = index;
  }

  return { ticks, labels };
}

function buildTimeTicksForRows(rows: HistogramChartRow[]): {
  ticks: number[];
  labels: Record<string, string>;
} {
  const labels: Record<string, string> = {};
  const ticks: number[] = [];
  if (rows.length === 0) {
    return { ticks, labels };
  }

  const maxIndex = rows.length - 1;
  const fractions =
    rows.length >= 5 ? [0, 0.25, 0.5, 0.75, 1] : rows.map((_, index) => (maxIndex > 0 ? index / maxIndex : 0));
  const seenLabels = new Set<string>();

  for (const fraction of fractions) {
    const row = rows[Math.round(fraction * maxIndex)];
    if (!row) {
      continue;
    }
    const tick = row.x;
    const key = tick.toString();
    const label = formatTimeLabel(row.timeEndSec >= 3_600 ? row.timeEndSec : row.timeStartSec);
    if (labels[key] || seenLabels.has(label)) {
      continue;
    }
    seenLabels.add(label);
    ticks.push(tick);
    labels[key] = label;
  }

  return { ticks, labels };
}

function mergeRangeStats(stats: RangeStats[]): RangeStats {
  if (stats.length === 0) {
    return {
      sampleSize: 0,
      partyCounts: [],
      studentUsage: [],
      oftenUsedParties: [],
    };
  }
  if (stats.length === 1) {
    return stats[0];
  }

  const partyCounts = new Map<number, number>();
  const studentUsage = new Map<
    string,
    {
      ownCount: number;
      assistCount: number;
      slotsByTier: Map<number, number>;
      assistsByTier: Map<number, number>;
    }
  >();
  const oftenUsedParties = new Map<string, RangeStats["oftenUsedParties"][number]>();

  for (const item of stats) {
    for (const bucket of item.partyCounts) {
      partyCounts.set(bucket.partyCount, (partyCounts.get(bucket.partyCount) ?? 0) + bucket.entryCount);
    }

    for (const usage of item.studentUsage) {
      const merged = studentUsage.get(usage.studentUid) ?? {
        ownCount: 0,
        assistCount: 0,
        slotsByTier: new Map<number, number>(),
        assistsByTier: new Map<number, number>(),
      };
      merged.ownCount += usage.ownCount;
      merged.assistCount += usage.assistCount;
      for (const tier of usage.slotsByTier) {
        merged.slotsByTier.set(tier.tier, (merged.slotsByTier.get(tier.tier) ?? 0) + tier.count);
      }
      for (const tier of usage.assistsByTier) {
        merged.assistsByTier.set(tier.tier, (merged.assistsByTier.get(tier.tier) ?? 0) + tier.count);
      }
      studentUsage.set(usage.studentUid, merged);
    }

    for (const party of item.oftenUsedParties) {
      const key = getOftenUsedPartySignature(party);
      const current = oftenUsedParties.get(key);
      if (!current) {
        oftenUsedParties.set(key, { ...party });
        continue;
      }
      current.count += party.count;
      current.maxRank = Math.min(current.maxRank, party.maxRank);
      current.maxScore = Math.max(current.maxScore, party.maxScore);
    }
  }

  return {
    sampleSize: stats.reduce((sum, item) => sum + item.sampleSize, 0),
    partyCounts: Array.from(partyCounts.entries())
      .map(([partyCount, entryCount]) => ({ partyCount, entryCount }))
      .sort((a, b) => a.partyCount - b.partyCount),
    studentUsage: Array.from(studentUsage.entries())
      .map(([studentUid, usage]) => ({
        studentUid,
        ownCount: usage.ownCount,
        assistCount: usage.assistCount,
        slotsByTier: mapTierCountsToSortedArray(usage.slotsByTier),
        assistsByTier: mapTierCountsToSortedArray(usage.assistsByTier),
        // Form usage and the with/without comparison of separate ranges do not add up, so a merged range has neither.
        formUsage: [],
        impact: null,
      }))
      .sort((a, b) => b.ownCount + b.assistCount - (a.ownCount + a.assistCount)),
    oftenUsedParties: Array.from(oftenUsedParties.values()).sort((a, b) => {
      if (a.count !== b.count) {
        return b.count - a.count;
      }
      return a.maxRank - b.maxRank;
    }),
  };
}

function mapTierCountsToSortedArray(tierCounts: Map<number, number>): { tier: number; count: number }[] {
  return Array.from(tierCounts.entries())
    .map(([tier, count]) => ({ tier, count }))
    .sort((a, b) => b.tier - a.tier);
}

function getOftenUsedPartySignature(party: RangeStats["oftenUsedParties"][number]): string {
  return JSON.stringify(party.parties);
}

export async function fetchSelectedRangeStats({
  raidType,
  season,
  defenseType,
  range,
}: {
  raidType: RaidType;
  season: number;
  defenseType: Defense;
  range: SelectedRange | null;
}): Promise<RangeStats> {
  if (!range) {
    return fetchRangeStats({ raidType, season, defenseType, topParties: 5 });
  }
  if (range.difficulty) {
    return fetchRangeStats({ raidType, season, defenseType, difficulty: range.difficulty, topParties: 5 });
  }
  return mergeRangeStats(
    await Promise.all(
      range.scoreRanges.map((scoreRange) =>
        fetchRangeStats({
          raidType,
          season,
          defenseType,
          scoreGte: scoreRange.gte,
          scoreLt: scoreRange.lt,
          topParties: range.scoreRanges.length > 1 ? 20 : 5,
        }),
      ),
    ),
  );
}

export function getRangeStatsCacheKey(params: {
  raidType: RaidType;
  season: number;
  defenseType: Defense;
  range: SelectedRange | null;
}) {
  if (!params.range) {
    return `${params.raidType}:${params.season}:${params.defenseType}:all`;
  }
  if (params.range.difficulty) {
    return `${params.raidType}:${params.season}:${params.defenseType}:difficulty:${params.range.difficulty}`;
  }
  const rangeKey = params.range.scoreRanges.map((range) => `${range.gte}:${range.lt ?? "open"}`).join(",");
  return `${params.raidType}:${params.season}:${params.defenseType}:${rangeKey}`;
}

function isSameRange(left: ScoreRange, right: ScoreRange): boolean {
  return left.gte === right.gte && left.lt === right.lt;
}

export function isSameSelectedRange(left: SelectedRange, right: SelectedRange): boolean {
  if (left.difficulty !== right.difficulty || left.scoreRanges.length !== right.scoreRanges.length) {
    return false;
  }
  return left.scoreRanges.every((range, index) => isSameRange(range, right.scoreRanges[index]));
}

function getRowFromPointer({
  event,
  rows,
  xDomain,
}: {
  event: MouseEvent<HTMLDivElement>;
  rows: HistogramChartRow[];
  xDomain: [number, number];
}): HistogramChartRow | null {
  const rect = event.currentTarget.getBoundingClientRect();
  const plotLeft = rect.left + CHART_PADDING_PX;
  const plotRight = rect.right - CHART_PADDING_PX - Y_AXIS_WIDTH - CHART_MARGIN_RIGHT;
  const plotWidth = plotRight - plotLeft;
  if (plotWidth <= 0) {
    return null;
  }

  const ratio = Math.min(Math.max((event.clientX - plotLeft) / plotWidth, 0), 1);
  const x = xDomain[0] + (xDomain[1] - xDomain[0]) * ratio;
  return getClosestRow(rows, x);
}

function getClosestRow(rows: HistogramChartRow[], x: number): HistogramChartRow | null {
  return rows.reduce<HistogramChartRow | null>((closest, row) => {
    if (!closest) {
      return row;
    }
    return Math.abs(row.x - x) < Math.abs(closest.x - x) ? row : closest;
  }, null);
}

function formatTimeLabelWithMilliseconds(totalSeconds: number): string {
  const totalMilliseconds = Math.round(totalSeconds * 1_000);
  const minute = Math.floor(totalMilliseconds / 60_000);
  const second = Math.floor((totalMilliseconds % 60_000) / 1_000);
  const millisecond = totalMilliseconds % 1_000;
  return `${minute.toString().padStart(2, "0")}:${second.toString().padStart(2, "0")}.${millisecond.toString().padStart(3, "0")}`;
}

function formatRatio(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

// The lowest and highest score of a selected range, or of the whole season when nothing is selected.
export function selectedRangeScoreBounds(
  range: SelectedRange | null,
  distribution: ClearTimeDistribution,
): { scoreGte: number; scoreLt?: number } {
  const ranges = range?.scoreRanges ?? [];
  if (ranges.length === 0) {
    const minScore = Math.min(...distribution.bands.map((band) => band.minScore));
    return { scoreGte: Number.isFinite(minScore) ? minScore : 0 };
  }
  const scoreGte = Math.min(...ranges.map((scoreRange) => scoreRange.gte));
  const open = ranges.some((scoreRange) => scoreRange.lt === undefined);
  const scoreLt = open ? undefined : Math.max(...ranges.map((scoreRange) => scoreRange.lt ?? 0));
  return scoreLt === undefined ? { scoreGte } : { scoreGte, scoreLt };
}
