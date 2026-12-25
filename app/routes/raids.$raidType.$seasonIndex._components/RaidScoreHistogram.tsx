import { type ReactNode, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router";
import { DifficultyDot } from "~/components/v2/features/raids/DifficultyDot";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { Attack, Defense } from "~/graphql/graphql";
import {
  type ClearTimeDifficultyBand,
  type ClearTimeDistribution,
  fetchClearTimeDistribution,
} from "~/lib/ranks/clear-time-distribution";
import type { RangeStats } from "~/lib/ranks/range-stats";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import type { RaidType, Role } from "~/models/content.d";
import type { RaidChartRecordContextView } from "~/views/raid-records";
import { RaidChartRecordLine, RaidChartSaveToast, RaidChartServerChoice } from "./RaidChartMyRecord";
import {
  RANGE_SNAPSHOT_CLEAR_ID,
  RANGE_SNAPSHOT_TITLE_ID,
  RaidRangeSnapshot,
  type RangeLinks,
} from "./RaidRangeSnapshot";
import { type ChartBody, type ChartMotion, RaidScoreHistogramBars } from "./RaidScoreHistogramBars";
import {
  fetchSelectedRangeStats,
  getCachedRangeStats,
  getRangeStatsCacheKey,
  type SelectedRange,
  selectedRangeScoreBounds,
  setCachedRangeStats,
} from "./raid-range-stats";
import {
  assignBarCounts,
  bandOf,
  bandView,
  type DistributionModel,
  type DistributionView,
  formatClockMilliseconds,
  type LaidOutBar,
  layoutDistribution,
  narrowToPrevious,
  normalizeDragPieces,
  pieceScoreRange,
  piecesFromBars,
  planDistribution,
  planDistributionBounds,
  previousRangeInLayout,
  type ScoreMarker,
  scoreMarker,
  searchWithView,
  toDistributionModel,
  viewContains,
  viewFromSearch,
  viewPieces,
  WHOLE_SEASON_VIEW,
  widenToSecond,
} from "./raid-score-distribution-model";
import { formatDifficulty } from "./raid-score-histogram-format";
import { parseChartScoreInput, type RaidChartMyScore } from "./use-raid-chart-my-score";
import { useScoreDistribution } from "./use-score-distribution";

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
  // The page query after the chart wrote its view into it.
  onAddressChange?: (search: string) => void;
};

type DifficultyBandStat = ClearTimeDifficultyBand & {
  count: number;
  ratio: number;
};

type RangeStatsState = { key: string; stats: RangeStats | null; failed: boolean };

// Where focus goes when the focused button disappears: the first of these that is on the page.
type PendingFocus = { from: Element; targets: (() => HTMLElement | null)[] };

const reportedDifficultyBandStatsMismatches = new Set<string>();
// Range stats wait this long after the range settles, so a quick series of changes sends one request.
const RANGE_STATS_DELAY = 250;
const messages = defineMessages({
  ko: {
    title: "점수 · 클리어 시간 분포",
    outOfRange: "범위 밖의 점수예요",
    outOfDifficulty: "선택한 난이도 밖의 점수예요",
    myScore: "내 점수",
    scorePlaceholder: "점수 입력",
    touchZoomHint: "막대를 가로로 드래그해 구간 확대",
    zoomHint: "막대를 드래그해 구간 확대",
    positionBasis: "일본 서버 기록 기준 위치예요",
    difficulty: "난이도",
    all: "전체",
  },
  en: {
    title: "Score and Clear Time Distribution",
    outOfRange: "This score is outside the range.",
    outOfDifficulty: "This score is outside the selected difficulty.",
    myScore: "My Score",
    scorePlaceholder: "Enter score",
    touchZoomHint: "Drag sideways across bars to zoom",
    zoomHint: "Drag across bars to zoom",
    positionBasis: "Position is based on Japanese server records.",
    difficulty: "Difficulty",
    all: "All",
  },
});
const HISTOGRAM_TITLE_ID = "raid-clear-time-title";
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
  onAddressChange,
}: RaidScoreHistogramProps) {
  const [overviewDistribution, setOverviewDistribution] = useState<ClearTimeDistribution | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [view, setView] = useState<DistributionView>(WHOLE_SEASON_VIEW);
  // The view has been read from the address; until then nothing is written back.
  const [addressRead, setAddressRead] = useState(false);
  // The history entry (router location key) the view was read from. The chart replaces its own entry's address without
  // a navigation, so a new key means another entry (Back, Forward, or a link), whose address the view is read from again.
  const location = useLocation();
  const locationKeyRef = useRef(location.key);
  locationKeyRef.current = location.key;
  const [viewEntryKey, setViewEntryKey] = useState<string | null>(null);
  const [motion, setMotion] = useState<ChartMotion | null>(null);
  const motionIdRef = useRef(0);
  const [plotWidth, setPlotWidth] = useState(0);
  const [hoveredDifficulty, setHoveredDifficulty] = useState<string | null>(null);
  const switcherRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<PendingFocus | null>(null);

  useEffect(() => {
    let cancelled = false;
    setOverviewDistribution(null);
    setOverviewLoading(true);
    setView(WHOLE_SEASON_VIEW);
    setAddressRead(false);
    setMotion(null);

    const loadDistribution = async () => {
      try {
        const response = await fetchClearTimeDistribution({ raidType, season, defenseType });
        if (cancelled) {
          return;
        }
        if (response.axis.binCount === 0 || response.totalCount === 0) {
          setOverviewDistribution(null);
          setOverviewLoading(false);
          return;
        }
        // D7: the address opens the view it names; anything invalid in it opens the whole season.
        setView(viewFromSearch(toDistributionModel(response), new URLSearchParams(window.location.search)));
        setViewEntryKey(locationKeyRef.current);
        setAddressRead(true);
        setOverviewDistribution(response);
        setOverviewLoading(false);
      } catch {
        if (!cancelled) {
          setOverviewDistribution(null);
          setOverviewLoading(false);
        }
      }
    };

    loadDistribution();

    return () => {
      cancelled = true;
    };
  }, [raidType, season, defenseType]);

  useEffect(() => {
    onOverviewDistributionChange?.(overviewDistribution);
  }, [onOverviewDistributionChange, overviewDistribution]);

  const model = useMemo(
    () => (overviewDistribution ? toDistributionModel(overviewDistribution) : null),
    [overviewDistribution],
  );

  // Restored during render, so no effect ever sees the old entry's view with the new entry's address (and writes it there).
  if (model && addressRead && viewEntryKey !== location.key) {
    setViewEntryKey(location.key);
    setView(viewFromSearch(model, new URLSearchParams(location.search)));
  }

  // The view is kept in the address (difficulty, range) without a navigation, so a shared link opens the same bars. A
  // navigation would rerun the page's loaders and reset its scroll, so the history entry is replaced directly and the
  // query goes to the page through onAddressChange instead, for the links that follow the chosen difficulty.
  useEffect(() => {
    if (!model || !addressRead) {
      return;
    }
    const query = searchWithView(model, new URLSearchParams(window.location.search), view).toString();
    const url = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
    if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(window.history.state, "", url);
    }
    onAddressChange?.(query);
  }, [addressRead, model, onAddressChange, view]);

  const pieces = useMemo(() => (model ? viewPieces(model, view) : []), [model, view]);
  const plan = useMemo(() => (model ? planDistribution(model, pieces) : null), [model, pieces]);
  const requestPlan = useMemo(() => (model && plan ? planDistributionBounds(model, plan) : null), [model, plan]);
  const distribution = useScoreDistribution(
    requestPlan && requestPlan.bounds.length >= 2
      ? { raidType, season, defenseType, bounds: requestPlan.bounds }
      : null,
  );
  const layout = useMemo(() => (plan && plotWidth > 0 ? layoutDistribution(plan, plotWidth) : null), [plan, plotWidth]);

  const body = useMemo<ChartBody>(() => {
    if (!plan || !requestPlan || plan.bars.length === 0 || distribution.status === "idle") {
      return { kind: "empty" };
    }
    if (distribution.status === "loading") {
      return { kind: "loading" };
    }
    if (distribution.status === "error" || !distribution.bins) {
      return { kind: "failed" };
    }
    const counts = assignBarCounts(requestPlan.bounds, requestPlan.barBins, distribution.bins);
    return counts.some((count) => count.count > 0) ? { kind: "bars", counts } : { kind: "empty" };
  }, [distribution.bins, distribution.status, plan, requestPlan]);
  const live = body.kind === "bars" && layout !== null && layout.bars.length > 0;
  const viewKey = useMemo(() => viewKeyOf(view), [view]);

  // The details under the chart: a difficulty by name, a zoom by its score ranges, or the whole season.
  const selectedRange = useMemo(() => (model ? selectedRangeOf(model, view) : null), [model, view]);
  const rangeStatsKey = model ? getRangeStatsCacheKey({ raidType, season, defenseType, range: selectedRange }) : null;
  const [rangeStatsState, setRangeStatsState] = useState<RangeStatsState | null>(null);
  const [rangeStatsAttempt, setRangeStatsAttempt] = useState(0);
  const selectedRangeRef = useRef(selectedRange);
  selectedRangeRef.current = selectedRange;

  // biome-ignore lint/correctness/useExhaustiveDependencies: The key stands for the range; the attempt re-runs a failed request.
  useEffect(() => {
    if (!rangeStatsKey) {
      return;
    }
    const cached = getCachedRangeStats(rangeStatsKey);
    if (cached) {
      setRangeStatsState({ key: rangeStatsKey, stats: cached, failed: false });
      return;
    }
    let cancelled = false;
    const range = selectedRangeRef.current;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetchSelectedRangeStats({ raidType, season, defenseType, range });
        if (cancelled) {
          return;
        }
        setCachedRangeStats(rangeStatsKey, response);
        setRangeStatsState({ key: rangeStatsKey, stats: response, failed: false });
      } catch {
        if (!cancelled) {
          setRangeStatsState({ key: rangeStatsKey, stats: null, failed: true });
        }
      }
    }, RANGE_STATS_DELAY);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [rangeStatsKey, rangeStatsAttempt]);

  // Focus restore after 구간 해제 or 다시 시도 removed the focused button.
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) {
      return;
    }
    pendingFocusRef.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) {
      return;
    }
    for (const target of pending.targets) {
      const element = target();
      if (element) {
        element.focus({ preventScroll: true });
        return;
      }
    }
  });

  const onPlotWidth = useCallback((width: number) => setPlotWidth(width), []);

  if (!overviewDistribution || !model || !plan) {
    return overviewLoading ? <RaidScoreHistogramSkeleton /> : null;
  }

  const keepFocus = (targets: PendingFocus["targets"]) => {
    const active = document.activeElement;
    if (active && active !== document.body) {
      pendingFocusRef.current = { from: active, targets };
    }
  };
  const byId = (id: string) => () => document.getElementById(id);
  const checkedDifficulty = () => switcherRef.current?.querySelector<HTMLElement>("input:checked") ?? null;

  const changeView = (next: DistributionView, nextMotion: Omit<ChartMotion, "id">) => {
    motionIdRef.current += 1;
    setMotion({ id: motionIdRef.current, ...nextMotion });
    setView(next);
  };

  // A 난이도 button, including the one already selected: it returns to that difficulty's (or the season's) whole range.
  const goBand = (bandKey: string) => {
    const next = bandKey === "all" ? WHOLE_SEASON_VIEW : bandView(model, bandKey);
    if (next.bandKey === view.bandKey && view.source !== "drag") {
      return;
    }
    const previous = view.pieces;
    if (previous && viewContains(model, next, previous)) {
      const nextLayout =
        plotWidth > 0 ? layoutDistribution(planDistribution(model, viewPieces(model, next)), plotWidth) : null;
      changeView(next, { kind: "out", to: nextLayout ? previousRangeInLayout(previous, nextLayout) : null });
      return;
    }
    changeView(next, { kind: "cross" });
  };

  // D3: the dragged bars become the view; P8 widens anything shorter than a second, inside the range on screen.
  const commitDrag = (bars: LaidOutBar[], from: [number, number]) => {
    if (bars.length === 0) {
      return;
    }
    const nextPieces = piecesFromBars(bars).map((piece) => {
      const segment = layout?.segments.find((item) => item.band.difficulty === piece.difficulty);
      const band = bandOf(model, piece.difficulty);
      const widened = widenToSecond(piece, segment?.a ?? band?.kMin ?? piece.a, segment?.b ?? band?.kMax ?? piece.b);
      return narrowToPrevious(model, widened, view.pieces);
    });
    changeView(
      { bandKey: view.bandKey, pieces: normalizeDragPieces(model, nextPieces), source: "drag" },
      { kind: "in", from },
    );
  };

  const clearRange = () => {
    keepFocus([checkedDifficulty, byId(RANGE_SNAPSHOT_CLEAR_ID), byId(RANGE_SNAPSHOT_TITLE_ID)]);
    goBand("all");
  };

  const retryChart = () => {
    keepFocus([byId(HISTOGRAM_TITLE_ID)]);
    distribution.retry();
  };

  const retryRangeStats = () => {
    keepFocus([byId(RANGE_SNAPSHOT_TITLE_ID), byId(HISTOGRAM_TITLE_ID)]);
    setRangeStatsState(null);
    setRangeStatsAttempt((value) => value + 1);
  };

  const cachedRangeStats = rangeStatsKey ? getCachedRangeStats(rangeStatsKey) : undefined;
  const settledRangeStats = rangeStatsState?.key === rangeStatsKey ? rangeStatsState : null;
  const displayedRangeStats = settledRangeStats?.stats ?? cachedRangeStats ?? null;
  const rangeStatsFailed = settledRangeStats?.failed === true;
  const rangeStatsLoading = !settledRangeStats && !cachedRangeStats;
  const selectedSampleSize =
    view.bandKey === "all"
      ? overviewDistribution.totalCount
      : (bandOf(model, view.bandKey)?.sampleCount ?? overviewDistribution.totalCount);

  const parsedMyScore = parseChartScoreInput(myScore.value);
  const marker = parsedMyScore === null ? null : scoreMarker(model, layout, view.pieces, parsedMyScore);
  const visibleDifficulties = new Set(pieces.map((piece) => piece.difficulty));

  return (
    <div className="flex flex-col gap-v2-block-gap">
      <section
        aria-labelledby={HISTOGRAM_TITLE_ID}
        className="flex flex-col gap-v2-block-gap rounded-lg bg-v2-surface p-v2-block-p"
      >
        <HistogramChart
          clearLevels={clearLevels}
          overviewDistribution={overviewDistribution}
          bandKey={view.bandKey}
          visibleDifficulties={visibleDifficulties}
          switcherRef={switcherRef}
          onSelectBand={goBand}
          onHighlightDifficulty={setHoveredDifficulty}
        >
          <RaidScoreHistogramBars
            layerKey={`${viewKey}|${body.kind}`}
            layout={layout}
            body={body}
            motion={motion}
            markerX={live ? (marker?.x ?? null) : null}
            highlightDifficulty={
              view.bandKey !== "all" && hoveredDifficulty === view.bandKey ? hoveredDifficulty : null
            }
            titleId={HISTOGRAM_TITLE_ID}
            onPlotWidth={onPlotWidth}
            onCommitDrag={commitDrag}
            onRetry={retryChart}
          />

          <MyScoreInput
            value={myScore.value}
            marker={live ? marker : null}
            dragView={view.source === "drag"}
            onChange={myScore.onChange}
            before={
              myScore.serverOptions ? (
                <RaidChartServerChoice value={myScore.server} onChange={myScore.selectServer} />
              ) : null
            }
            recordLine={
              <RaidChartRecordLine
                mode={myScore.mode}
                server={myScore.server}
                seasonIndex={myScore.serverOptions?.[myScore.server] ?? myRecordContext?.kr.seasonIndex ?? null}
                showSeasonIndex={myScore.serverOptions !== null}
                raidType={myRecordContext?.raidType ?? null}
                defenseType={defenseType}
                record={myScore.record}
                savedScore={myScore.savedScore}
                inputEmpty={parsedMyScore === null}
                status={myScore.status}
                onRetry={myScore.retry}
                username={myRecordContext?.username ?? null}
              />
            }
          />
        </HistogramChart>

        <RaidRangeSnapshot
          rangeStats={displayedRangeStats}
          loading={rangeStatsLoading}
          failed={rangeStatsFailed}
          chartFailed={body.kind === "failed"}
          onRetry={retryRangeStats}
          sampleSize={selectedSampleSize}
          totalCount={overviewDistribution.totalCount}
          links={rangeLinks(selectedRange ? selectedRangeScoreBounds(selectedRange, overviewDistribution) : {})}
          allStudents={allStudents}
          recruitedStudentTiers={recruitedStudentTiers}
          hasRecruitedStudentData={hasRecruitedStudentData}
          onClear={view.pieces ? clearRange : null}
        />
      </section>

      <RaidChartSaveToast visible={myScore.toastVisible} />
    </div>
  );
}

function RaidScoreHistogramSkeleton() {
  const text = messages[useSiteLanguage()];
  return (
    <div className="flex flex-col gap-v2-block-gap" aria-hidden="true">
      <section className="rounded-lg bg-v2-surface p-v2-block-p">
        <div className="flex flex-wrap items-center justify-between gap-3 max-md:flex-col max-md:items-start max-md:gap-2">
          <h2 className="text-base font-semibold text-v2-fg">{text.title}</h2>
          <Skeleton className="h-7 w-44" />
        </div>
        <Skeleton className="mt-2 h-4 w-48" />
        <div className="mt-3 flex h-59 items-end gap-1 rounded-lg bg-v2-inset p-3 max-md:h-55">
          {CHART_SKELETON_BARS.map(({ key, heightClassName }) => (
            <span key={key} className={`min-w-1 flex-1 rounded-t bg-v2-surface ${heightClassName}`} />
          ))}
        </div>
      </section>
    </div>
  );
}

function HistogramChart({
  clearLevels,
  overviewDistribution,
  bandKey,
  visibleDifficulties,
  switcherRef,
  onSelectBand,
  onHighlightDifficulty,
  children,
}: {
  clearLevels: Record<string, number>;
  overviewDistribution: ClearTimeDistribution;
  bandKey: string;
  visibleDifficulties: Set<string>;
  switcherRef: RefObject<HTMLDivElement | null>;
  onSelectBand: (bandKey: string) => void;
  onHighlightDifficulty: (difficulty: string | null) => void;
  children: ReactNode;
}) {
  const text = messages[useSiteLanguage()];
  const difficultyBandStats = useMemo(
    () =>
      buildDifficultyBandStats({
        bands: overviewDistribution.bands,
        clearLevels,
        totalCount: overviewDistribution.totalCount,
      }),
    [overviewDistribution, clearLevels],
  );

  return (
    <div className="flex flex-col gap-2">
      {/* On mobile the difficulty switcher sits under the title, as in the approved prototype. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 max-md:flex-col max-md:items-start">
        <h2 id={HISTOGRAM_TITLE_ID} tabIndex={-1} className="text-base font-semibold text-v2-fg">
          {text.title}
        </h2>
        {difficultyBandStats.length > 1 ? (
          <DifficultySwitcher
            stats={difficultyBandStats}
            bandKey={bandKey}
            switcherRef={switcherRef}
            onSelectBand={onSelectBand}
            onHighlightDifficulty={onHighlightDifficulty}
          />
        ) : null}
      </div>
      <DifficultyLegend stats={difficultyBandStats} visibleDifficulties={visibleDifficulties} />
      {children}
    </div>
  );
}

function MyScoreInput({
  value,
  marker,
  dragView,
  onChange,
  before,
  recordLine,
}: {
  value: string;
  // Null while the chart shows no bars (loading, failed, or empty): no position is claimed then.
  marker: ScoreMarker | null;
  dragView: boolean;
  onChange: (value: string) => void;
  before: ReactNode;
  recordLine: ReactNode;
}) {
  const coarsePointer = useCoarsePointer();
  const language = useSiteLanguage();
  const text = messages[language];
  // P5: outside a zoom the difficulty and time stay and only the line goes; outside the selected difficulty says so.
  let helper: { text: string; position: boolean } | null = null;
  if (marker) {
    if (!marker.band) {
      helper = { text: text.outOfRange, position: false };
    } else if (marker.x === null && !dragView) {
      helper = { text: text.outOfDifficulty, position: false };
    } else {
      helper = {
        text: `${formatDifficulty(marker.band.difficulty, language)} · ${formatClockMilliseconds(marker.timeSec)}`,
        position: true,
      };
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {before}
          <label htmlFor="raid-clear-time-my-score" className="text-sm font-medium text-v2-fg-secondary">
            {text.myScore}
          </label>
          <input
            id="raid-clear-time-my-score"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            placeholder={text.scorePlaceholder}
            onChange={(event) => onChange(event.target.value)}
            className={cn(
              "min-h-v2-control-min w-36 rounded-md border border-v2-control-border bg-v2-surface px-2.5 text-right text-sm font-medium text-v2-fg tabular-nums placeholder:font-normal placeholder:text-v2-fg-tertiary focus:border-v2-control-border-strong",
              v2FocusRing,
            )}
          />
        </div>
        {helper ? (
          <p
            className={cn(
              "text-sm font-medium tabular-nums",
              helper.position ? "text-v2-accent" : "text-v2-fg-tertiary",
            )}
          >
            {helper.text}
          </p>
        ) : null}
        <p className="ml-auto text-xs whitespace-nowrap text-v2-fg-tertiary">
          {coarsePointer ? text.touchZoomHint : text.zoomHint}
        </p>
      </div>
      {helper?.position ? <p className="text-xs text-v2-fg-tertiary">{text.positionBasis}</p> : null}
      {recordLine}
    </div>
  );
}

// A touch screen without a mouse gets the touch hint; the last pointer used decides on devices with both.
function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    setCoarse(
      window.matchMedia("(pointer: coarse)").matches ||
        (navigator.maxTouchPoints > 0 && window.matchMedia("(hover: none)").matches),
    );
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        setCoarse(true);
      } else if (event.pointerType === "mouse") {
        setCoarse(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, []);
  return coarse;
}

function DifficultySwitcher({
  stats,
  bandKey,
  switcherRef,
  onSelectBand,
  onHighlightDifficulty,
}: {
  stats: DifficultyBandStat[];
  bandKey: string;
  switcherRef: RefObject<HTMLDivElement | null>;
  onSelectBand: (bandKey: string) => void;
  onHighlightDifficulty: (difficulty: string | null) => void;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  // Hovering with a mouse or focusing by keyboard previews a difficulty's bars; 전체 previews nothing. A tap fires
  // pointerover and focus but nothing to undo them, so a touch or a pointer focus would leave the preview on.
  const highlightFrom = (target: EventTarget) => {
    const value = (target as HTMLElement).closest("label")?.querySelector("input")?.value ?? null;
    onHighlightDifficulty(value && value !== "all" ? value : null);
  };
  // The radios report only a change, so pressing the selected one (click, Space, or Enter) is caught here: it returns
  // to that button's whole range.
  const reselectFrom = (target: EventTarget) => {
    if (target instanceof HTMLInputElement && target.type === "radio" && target.value === bandKey) {
      onSelectBand(target.value);
    }
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: The wrapper previews the band and catches a press on the selected radio.
    <div
      ref={switcherRef}
      className="inline-flex"
      onPointerOver={(event) => {
        if (event.pointerType === "mouse") {
          highlightFrom(event.target);
        }
      }}
      onPointerLeave={() => onHighlightDifficulty(null)}
      onFocus={(event) => {
        if (event.target.matches(":focus-visible")) {
          highlightFrom(event.target);
        }
      }}
      onBlur={() => onHighlightDifficulty(null)}
      onClick={(event) => reselectFrom(event.target)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          reselectFrom(event.target);
        }
      }}
    >
      <SegmentedControl
        label={text.difficulty}
        size="sm"
        options={[
          { value: "all", label: text.all },
          ...stats.map((stat) => ({ value: stat.difficulty, label: formatDifficulty(stat.difficulty, language) })),
        ]}
        value={bandKey}
        onChange={onSelectBand}
      />
    </div>
  );
}

// Each difficulty's color in the bars and its share of the clears; difficulties outside the view are dimmed.
function DifficultyLegend({
  stats,
  visibleDifficulties,
}: {
  stats: DifficultyBandStat[];
  visibleDifficulties: Set<string>;
}) {
  const language = useSiteLanguage();
  if (stats.length === 0) {
    return null;
  }
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {stats.map((stat) => {
        const visible = visibleDifficulties.has(stat.difficulty);
        return (
          <li key={stat.difficulty} className="inline-flex items-center gap-1.5">
            <DifficultyDot difficulty={stat.difficulty} className={visible ? undefined : "opacity-45"} />
            <span className={visible ? "text-v2-fg-secondary" : "text-v2-fg-tertiary"}>
              {formatDifficulty(stat.difficulty, language)}
            </span>
            <span className={cn("tabular-nums", visible ? "font-medium text-v2-fg" : "text-v2-fg-tertiary")}>
              {formatRatio(stat.ratio)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function viewKeyOf(view: DistributionView): string {
  const pieces = (view.pieces ?? [])
    .map(
      (piece) =>
        `${piece.difficulty}:${piece.a}-${piece.b}${piece.scores ? `:${piece.scores.gte}-${piece.scores.lt}` : ""}`,
    )
    .join(",");
  return `${view.bandKey}|${view.source ?? "all"}|${pieces}`;
}

// The range the details describe: a difficulty by name, a zoom by its score ranges, or null for the whole season.
function selectedRangeOf(model: DistributionModel, view: DistributionView): SelectedRange | null {
  if (!view.pieces) {
    return null;
  }
  if (view.source === "band") {
    const band = bandOf(model, view.bandKey);
    return band ? { difficulty: band.difficulty, scoreRanges: [{ gte: band.minScore, lt: band.maxScore + 1 }] } : null;
  }
  return { scoreRanges: view.pieces.map((piece) => pieceScoreRange(model, piece)) };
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

function formatRatio(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}
