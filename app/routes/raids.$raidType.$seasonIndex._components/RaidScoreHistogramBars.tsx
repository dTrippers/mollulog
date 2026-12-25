import { type KeyboardEvent, type PointerEvent, type Ref, useEffect, useLayoutEffect, useRef, useState } from "react";
import { difficultyColor } from "~/components/v2/features/raids/DifficultyDot";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Button } from "~/components/v2/primitives/Button";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import {
  type BarCount,
  barTimeLabel,
  type DistributionLayout,
  formatBinStep,
  type LaidOutBar,
  layoutSegmentTicks,
  niceYAxis,
} from "./raid-score-distribution-model";
import { formatDifficulty } from "./raid-score-histogram-format";

// The bars of the 점수 · 클리어 시간 분포 card: one segment per difficulty in view, slower clears on the left. A drag
// across bars zooms into them; a click or tap shows a bar's tooltip. The plot is one tab stop: Left and Right move the
// tooltip from bar to bar, and the same text goes to assistive technology.

export type ChartBody =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "empty" }
  | { kind: "bars"; counts: BarCount[] };

// A view change from a drag ("in", from = the dragged range in the old view), a 난이도 button whose view holds the old
// one ("out", to = the old view in the new one), or anything else ("cross").
export type ChartMotion = {
  id: number;
  kind: "in" | "out" | "cross";
  from?: [number, number] | null;
  to?: [number, number] | null;
};

type LayerData = { key: string; layout: DistributionLayout; body: ChartBody };

const SKELETON_BARS = Array.from({ length: 24 }, (_, index) => ({
  key: `skeleton-${index}`,
  height: `${18 + ((index * 41) % 64)}%`,
}));
const MOUSE_DRAG_PX = 4;
const TOUCH_DRAG_PX = 8;
const numberFormats = { ko: new Intl.NumberFormat("ko-KR"), en: new Intl.NumberFormat("en-US") };
const messages = defineMessages({
  ko: {
    scoreRange: (from: string, to: string) => `${from}~${to}점`,
    people: (_count: number, value: string) => `${value}명`,
    rank: (rank: string) => `${rank}위`,
    ranks: (from: string, to: string) => `${from}~${to}위`,
    binStep: (step: string) => `${step} 단위`,
    myScore: "내 점수",
    loadFailed: "분포를 불러오지 못했어요",
    retry: "다시 시도",
    empty: "이 구간에는 기록이 없어요",
  },
  en: {
    scoreRange: (from: string, to: string) => `${from}–${to} pts`,
    people: (count: number, value: string) => `${value} ${count === 1 ? "player" : "players"}`,
    rank: (rank: string) => `#${rank}`,
    ranks: (from: string, to: string) => `#${from}–${to}`,
    binStep: (step: string) => `${step} bins`,
    myScore: "My Score",
    loadFailed: "Couldn't load the distribution.",
    retry: "Try again",
    empty: "No records in this range.",
  },
});

export function RaidScoreHistogramBars({
  layerKey,
  layout,
  body,
  motion,
  markerX,
  highlightDifficulty,
  titleId,
  retryRef,
  onPlotWidth,
  onCommitDrag,
  onRetry,
}: {
  // Changes whenever the bars stand for something else (another range, or another state of the same range).
  layerKey: string;
  layout: DistributionLayout | null;
  body: ChartBody;
  motion: ChartMotion | null;
  markerX: number | null;
  // The selected difficulty while its own 난이도 button is hovered or focused.
  highlightDifficulty: string | null;
  titleId: string;
  retryRef?: Ref<HTMLButtonElement>;
  onPlotWidth: (width: number) => void;
  onCommitDrag: (bars: LaidOutBar[], from: [number, number]) => void;
  onRetry: () => void;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  const numberFormat = numberFormats[language];
  const chartRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const oldLayerRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    mouse: boolean;
    startX: number;
    startY: number;
    start: number;
    current: number;
    active: boolean;
  } | null>(null);
  const [plotHeight, setPlotHeight] = useState(0);
  const [tipIndex, setTipIndex] = useState<number | null>(null);
  // Whether the keyboard moved the tooltip, so only those moves are announced.
  const [tipByKey, setTipByKey] = useState(false);
  const [dragRange, setDragRange] = useState<[number, number] | null>(null);

  // The old layer stays for its motion while the new one comes in.
  const snapshotRef = useRef<LayerData | null>(null);
  const [shownKey, setShownKey] = useState(layerKey);
  const [usedMotionId, setUsedMotionId] = useState<number | null>(motion?.id ?? null);
  const [oldLayer, setOldLayer] = useState<{ data: LayerData; motion: ChartMotion | null } | null>(null);
  if (shownKey !== layerKey) {
    const freshMotion = motion && motion.id !== usedMotionId ? motion : null;
    const previous = snapshotRef.current;
    setShownKey(layerKey);
    setUsedMotionId(motion?.id ?? null);
    setTipIndex(null);
    // Old bars are never left standing for the new range: without a motion they go at once.
    setOldLayer(
      previous && previous.body.kind === "bars" && freshMotion ? { data: previous, motion: freshMotion } : null,
    );
  }
  useEffect(() => {
    snapshotRef.current = layout ? { key: layerKey, layout, body } : null;
  });

  useLayoutEffect(() => {
    const plot = plotRef.current;
    if (!plot) {
      return;
    }
    const measure = () => {
      const rect = plot.getBoundingClientRect();
      onPlotWidth(rect.width);
      setPlotHeight(rect.height);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(plot);
    return () => observer.disconnect();
  }, [onPlotWidth]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: The motion runs once per layer change.
  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer || !layout) {
      return;
    }
    const old = oldLayerRef.current;
    const tokens = motionTokens();
    const width = layout.width;
    const entering = body.kind === "bars";
    const kind = oldLayer?.motion?.kind ?? null;
    const animations: Animation[] = [];
    const finishOld = () => setOldLayer((current) => (current?.data.key === oldLayer?.data.key ? null : current));
    if (tokens.reduce || !old || !oldLayer) {
      animations.push(layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: tokens.fast, fill: "backwards" }));
      if (old) {
        const fade = old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: tokens.fast, fill: "forwards" });
        fade.onfinish = finishOld;
        animations.push(fade);
      }
      return () => {
        for (const animation of animations) {
          animation.cancel();
        }
      };
    }
    const from = oldLayer.motion?.from;
    const to = oldLayer.motion?.to;
    if (kind === "in" && from) {
      const k = width / Math.max(4, from[1] - from[0]);
      const stretch = old.animate(
        [
          { transform: "none", opacity: 1 },
          { transform: `translateX(${-from[0] * k}px) scaleX(${k})`, opacity: 0 },
        ],
        { duration: tokens.slow, easing: tokens.standard, fill: "forwards" },
      );
      stretch.onfinish = finishOld;
      animations.push(
        stretch,
        layer.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: tokens.base,
          delay: tokens.slow - tokens.base + tokens.fast / 3,
          easing: tokens.enter,
          fill: "backwards",
        }),
      );
    } else if (kind === "out" && to && entering) {
      const k = width / Math.max(4, to[1] - to[0]);
      const fade = old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: tokens.fast, fill: "forwards" });
      fade.onfinish = finishOld;
      animations.push(
        fade,
        layer.animate(
          [
            { transform: `translateX(${-to[0] * k}px) scaleX(${k})`, opacity: 0 },
            { transform: "none", opacity: 1 },
          ],
          { duration: tokens.slow, easing: tokens.standard, fill: "backwards" },
        ),
      );
    } else {
      const fade = old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: tokens.base, fill: "forwards" });
      fade.onfinish = finishOld;
      animations.push(
        fade,
        layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: tokens.base, fill: "backwards" }),
      );
    }
    return () => {
      for (const animation of animations) {
        animation.cancel();
      }
    };
  }, [layerKey]);

  const live = body.kind === "bars" && layout !== null && layout.bars.length > 0;
  const counts = body.kind === "bars" ? body.counts : null;
  const maxCount = counts ? Math.max(0, ...counts.map((item) => item.count)) : 0;
  const yAxis = niceYAxis(maxCount);

  // A tap or click outside the chart closes the tooltip.
  useEffect(() => {
    if (tipIndex === null) {
      return;
    }
    const close = (event: globalThis.PointerEvent) => {
      if (!chartRef.current?.contains(event.target as Node)) {
        setTipIndex(null);
      }
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [tipIndex]);

  // The tooltip sits beside its bar, flipped to the other side when it would leave the chart.
  useLayoutEffect(() => {
    const tip = tipRef.current;
    const chart = chartRef.current;
    const plot = plotRef.current;
    if (!tip || !chart || !plot || tipIndex === null || !layout) {
      return;
    }
    const bar = layout.bars[tipIndex];
    if (!bar) {
      return;
    }
    const chartRect = chart.getBoundingClientRect();
    const plotRect = plot.getBoundingClientRect();
    const tipWidth = tip.offsetWidth;
    const center = plotRect.left - chartRect.left + (bar.x0 + bar.x1) / 2;
    let left = center + 14;
    if (left + tipWidth > chartRect.width - 4) {
      left = center - 14 - tipWidth;
    }
    if (left < 4) {
      left = Math.max(4, Math.min(chartRect.width - tipWidth - 4, center - tipWidth / 2));
    }
    tip.style.left = `${left}px`;
  }, [tipIndex, layout]);

  const barAt = (clientX: number): number | null => {
    const plot = plotRef.current;
    if (!plot || !layout || layout.bars.length === 0) {
      return null;
    }
    const x = clientX - plot.getBoundingClientRect().left;
    let best: number | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const [index, bar] of layout.bars.entries()) {
      if (x >= bar.x0 && x < bar.x1) {
        return index;
      }
      const distance = Math.min(Math.abs(x - bar.x0), Math.abs(x - bar.x1));
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    }
    return best;
  };

  const showTipAt = (clientX: number) => {
    setTipIndex(barAt(clientX));
    setTipByKey(false);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!live || (event.pointerType === "mouse" && event.button !== 0)) {
      return;
    }
    if ((event.target as HTMLElement).closest("button")) {
      return;
    }
    const index = barAt(event.clientX);
    if (index === null) {
      return;
    }
    const mouse = event.pointerType === "mouse";
    dragRef.current = {
      pointerId: event.pointerId,
      mouse,
      startX: event.clientX,
      startY: event.clientY,
      start: index,
      current: index,
      active: false,
    };
    if (mouse) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.active) {
        // Only a drag zooms. A mouse moves 4px; a finger pulls 8px sideways (a vertical pull scrolls the page).
        const passed = Math.abs(dx) > (drag.mouse ? MOUSE_DRAG_PX : TOUCH_DRAG_PX);
        if (passed && (drag.mouse || Math.abs(dx) > Math.abs(dy))) {
          drag.active = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          setTipIndex(null);
        } else {
          if (drag.mouse) {
            showTipAt(event.clientX);
          }
          return;
        }
      }
      drag.current = barAt(event.clientX) ?? drag.current;
      setDragRange([Math.min(drag.start, drag.current), Math.max(drag.start, drag.current)]);
      return;
    }
    if (event.pointerType === "mouse" && live && !(event.target as HTMLElement).closest("button")) {
      showTipAt(event.clientX);
    }
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>, cancel: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    dragRef.current = null;
    setDragRange(null);
    if (cancel || !layout) {
      return;
    }
    if (drag.active) {
      const start = Math.min(drag.start, drag.current);
      const end = Math.max(drag.start, drag.current);
      const bars = layout.bars.slice(start, end + 1);
      if (bars.length > 0) {
        onCommitDrag(bars, [bars[0].x0, bars[bars.length - 1].x1]);
      }
    } else {
      // A click or tap only shows the tooltip.
      showTipAt(event.clientX);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!live || !layout) {
      return;
    }
    const last = layout.bars.length - 1;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      setTipIndex((current) =>
        current === null ? (step > 0 ? 0 : last) : Math.min(Math.max(current + step, 0), last),
      );
      setTipByKey(true);
    } else if (event.key === "Escape" && tipIndex !== null) {
      event.preventDefault();
      setTipIndex(null);
    }
  };

  const tipBar = tipIndex !== null && live ? layout?.bars[tipIndex] : undefined;
  const tipCount = tipIndex !== null ? counts?.[tipIndex] : undefined;
  const tipSegment = tipBar ? layout?.segments[tipBar.segmentIndex] : undefined;
  const tipLines =
    tipBar && tipSegment && tipCount
      ? [
          `${formatDifficulty(tipBar.band.difficulty, language)} ${barTimeLabel(tipBar, tipSegment.binTenths)}`,
          text.scoreRange(numberFormat.format(tipBar.gte), numberFormat.format(tipBar.lt - 1)),
          text.people(tipCount.count, numberFormat.format(tipCount.count)),
          ...(tipCount.rank
            ? [
                tipCount.rank[0] === tipCount.rank[1]
                  ? text.rank(numberFormat.format(tipCount.rank[0]))
                  : text.ranks(numberFormat.format(tipCount.rank[0]), numberFormat.format(tipCount.rank[1])),
              ]
            : []),
        ]
      : null;
  const ticks = live && layout ? layout.segments.flatMap((segment) => layoutSegmentTicks(segment)) : [];

  return (
    <div
      ref={chartRef}
      className={cn(
        "relative h-59 touch-pan-y overflow-hidden rounded-lg bg-v2-inset select-none max-md:h-55",
        live ? "cursor-crosshair" : "cursor-default",
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => endDrag(event, false)}
      onPointerCancel={(event) => endDrag(event, true)}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse" && !dragRef.current) {
          setTipIndex(null);
        }
      }}
    >
      <div className="absolute top-2 right-15 left-3 h-7.5 max-md:right-14.5 max-md:left-2.5">
        {live && layout
          ? layout.segments.map((segment) => {
              const stacked = segment.width < 128;
              return (
                <div
                  key={segment.band.difficulty}
                  className={cn(
                    "absolute top-0 flex overflow-hidden text-[11.5px] leading-3.5 whitespace-nowrap",
                    stacked ? "flex-col" : "items-baseline gap-1",
                  )}
                  style={{ left: segment.x0, maxWidth: segment.width }}
                >
                  <span className="truncate font-semibold text-v2-fg-secondary">
                    {formatDifficulty(segment.band.difficulty, language)}
                  </span>
                  {stacked ? null : <span className="text-v2-fg-tertiary">·</span>}
                  <span className="truncate text-v2-fg-tertiary tabular-nums">
                    {text.binStep(formatBinStep(segment.binTenths, language))}
                  </span>
                </div>
              );
            })
          : null}
      </div>

      <div
        ref={plotRef}
        className={cn(
          "absolute top-10 right-15 bottom-7.5 left-3 overflow-hidden max-md:right-14.5 max-md:bottom-7 max-md:left-2.5",
          live && v2FocusRing,
        )}
        {...(live
          ? {
              tabIndex: 0,
              role: "application",
              "aria-labelledby": titleId,
              onKeyDown,
              onBlur: () => setTipIndex(null),
            }
          : {})}
      >
        {dragRange && layout && plotHeight > 0 ? (
          // The drag preview sits under the bars.
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox={`0 0 ${layout.width} ${plotHeight}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <rect
              x={layout.bars[dragRange[0]].x0}
              y={0}
              width={layout.bars[dragRange[1]].x1 - layout.bars[dragRange[0]].x0}
              height={plotHeight}
              fill="var(--v2-accent-subtle)"
              fillOpacity={0.85}
            />
          </svg>
        ) : null}
        {oldLayer ? (
          <div ref={oldLayerRef} className="absolute inset-0 origin-left" aria-hidden="true">
            <ChartLayer data={oldLayer.data} height={plotHeight} titleId={titleId} onRetry={onRetry} />
          </div>
        ) : null}
        {layout ? (
          <div ref={layerRef} key={layerKey} className="absolute inset-0 origin-left">
            <ChartLayer
              data={{ key: layerKey, layout, body }}
              height={plotHeight}
              titleId={titleId}
              retryRef={retryRef}
              onRetry={onRetry}
            />
          </div>
        ) : null}
        {live && layout && plotHeight > 0 ? (
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            viewBox={`0 0 ${layout.width} ${plotHeight}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {highlightDifficulty
              ? layout.segments
                  .filter((segment) => segment.band.difficulty === highlightDifficulty)
                  .map((segment) => (
                    <rect
                      key={segment.band.difficulty}
                      x={segment.x0}
                      y={0}
                      width={segment.width}
                      height={plotHeight}
                      fill="var(--v2-hover)"
                    />
                  ))
              : null}
            {tipBar && !dragRange ? (
              <rect x={tipBar.x0} y={0} width={tipBar.x1 - tipBar.x0} height={plotHeight} fill="var(--v2-hover)" />
            ) : null}
            {markerX !== null ? (
              <>
                <line
                  x1={markerX}
                  x2={markerX}
                  y1={0}
                  y2={plotHeight}
                  stroke="var(--v2-accent)"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                />
                <text
                  x={markerX > layout.width - 60 ? markerX - 6 : markerX + 6}
                  y={12}
                  fill="var(--v2-accent)"
                  fontSize={11}
                  fontWeight={700}
                  textAnchor={markerX > layout.width - 60 ? "end" : "start"}
                >
                  {text.myScore}
                </text>
              </>
            ) : null}
          </svg>
        ) : null}
      </div>

      <div className="absolute top-10 right-2 bottom-7.5 w-11.5 max-md:right-1.5 max-md:bottom-7" aria-hidden="true">
        {live && maxCount > 0
          ? yAxis.ticks.map((tick) => (
              <span
                key={tick}
                className="absolute right-0 -translate-y-1/2 text-[11px] whitespace-nowrap text-v2-fg-tertiary tabular-nums"
                style={{ top: plotHeight - (tick / yAxis.top) * plotHeight }}
              >
                {numberFormat.format(tick)}
              </span>
            ))
          : null}
      </div>

      <div
        className="absolute right-15 bottom-2 left-3 h-4 max-md:right-14.5 max-md:bottom-1.5 max-md:left-2.5"
        aria-hidden="true"
      >
        {ticks.map((tick) => (
          <span
            key={tick.key}
            className="absolute top-0 text-[11px] whitespace-nowrap text-v2-fg-tertiary tabular-nums"
            style={{ left: tick.left }}
          >
            {tick.label}
          </span>
        ))}
      </div>

      <div
        ref={tipRef}
        role="tooltip"
        className={cn(
          "pointer-events-none absolute top-9 z-10 max-w-65 min-w-42 rounded-lg bg-v2-popover-surface px-3 py-2.5 text-xs leading-[1.45] tabular-nums shadow-v2-popover backdrop-blur-md transition-opacity duration-v2-fast ease-v2-standard",
          tipBar ? "opacity-100" : "opacity-0",
        )}
      >
        {tipLines
          ? tipLines.map((line, index) => (
              <div
                key={line}
                className={
                  index === 0 ? "font-semibold text-v2-fg" : cn("text-v2-fg-secondary", index === 1 ? "mt-1" : "mt-0.5")
                }
              >
                {line}
              </div>
            ))
          : null}
      </div>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {tipLines && tipByKey ? tipLines.join(", ") : ""}
      </div>
    </div>
  );
}

function ChartLayer({
  data,
  height,
  titleId,
  retryRef,
  onRetry,
}: {
  data: LayerData;
  height: number;
  titleId: string;
  retryRef?: Ref<HTMLButtonElement>;
  onRetry: () => void;
}) {
  const { layout, body } = data;
  const text = messages[useSiteLanguage()];
  if (body.kind === "loading") {
    return (
      <div className="absolute inset-0 flex items-end gap-0.75" aria-hidden="true">
        {SKELETON_BARS.map((bar) => (
          <span key={bar.key} className="flex-1 rounded-t-sm bg-v2-surface" style={{ height: bar.height }} />
        ))}
      </div>
    );
  }
  if (body.kind === "failed") {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-sm font-medium text-v2-danger">
        <span>{text.loadFailed}</span>
        {/* The plot is already bg-v2-inset, the secondary fill, so the button takes the surface fill to stand out. */}
        <Button ref={retryRef} size="sm" className="bg-v2-surface" aria-describedby={titleId} onClick={onRetry}>
          {text.retry}
        </Button>
      </div>
    );
  }
  if (body.kind === "empty" || layout.bars.length === 0) {
    return (
      <div className="absolute inset-0 flex items-center justify-center text-center text-sm text-v2-fg-secondary">
        {text.empty}
      </div>
    );
  }
  if (height <= 0) {
    return null;
  }
  const max = Math.max(0, ...body.counts.map((item) => item.count));
  const yAxis = niceYAxis(max);
  return (
    <svg
      className="absolute inset-0 h-full w-full overflow-visible"
      viewBox={`0 0 ${layout.width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {yAxis.ticks.map((tick) => {
        const y = height - (tick / yAxis.top) * height;
        return (
          <line key={tick} x1={0} x2={layout.width} y1={y} y2={y} stroke="var(--v2-divider)" strokeDasharray="3 3" />
        );
      })}
      {layout.bars.map((bar, index) => {
        const count = body.counts[index]?.count ?? 0;
        if (count <= 0) {
          return null;
        }
        const slot = bar.x1 - bar.x0;
        const barWidth = Math.max(1, Math.min(slot * 0.74, 24));
        const barHeight = Math.max(1.5, (count / yAxis.top) * height);
        return (
          <rect
            key={bar.key}
            x={bar.x0 + (slot - barWidth) / 2}
            y={height - barHeight}
            width={barWidth}
            height={barHeight}
            rx={barWidth > 4 ? 1.5 : 0}
            fill={difficultyColor(bar.band.difficulty)}
          />
        );
      })}
      {layout.segments.slice(1).map((segment, index) => {
        const previous = layout.segments[index];
        const x = (previous.x0 + previous.width + segment.x0) / 2;
        return (
          <line
            key={segment.band.difficulty}
            x1={x}
            x2={x}
            y1={0}
            y2={height}
            stroke="var(--v2-fg-tertiary)"
            strokeOpacity={0.7}
            strokeDasharray="4 4"
          />
        );
      })}
    </svg>
  );
}

// The v2 motion tokens, read at run time so the code holds no literal durations or curves. Under reduced motion the
// tokens are short already; the chart then only fades.
function motionTokens() {
  const style = getComputedStyle(document.documentElement);
  const duration = (name: string) => {
    const value = style.getPropertyValue(name).trim();
    const amount = Number.parseFloat(value);
    if (!Number.isFinite(amount)) {
      return 0;
    }
    return value.endsWith("ms") ? amount : amount * 1000;
  };
  const easing = (name: string) => style.getPropertyValue(name).trim() || "linear";
  return {
    fast: duration("--transition-duration-v2-fast"),
    base: duration("--transition-duration-v2-base"),
    slow: duration("--transition-duration-v2-slow"),
    standard: easing("--ease-v2-standard"),
    enter: easing("--ease-v2-enter"),
    reduce: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
}
