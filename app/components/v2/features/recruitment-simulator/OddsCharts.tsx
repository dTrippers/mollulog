import { type PointerEvent, useRef } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  getOddsBins,
  probabilityObtainedBy,
  probabilityWithin,
  type RecruitmentOdds,
} from "~/domain/recruitment-simulation";
import { cn } from "~/lib/utils";
import { formatCount, getAxisTicks, getProbabilityTicks } from "./simulator-format";
import { useElementWidth } from "./simulator-hooks";
import { messages as recruitmentSimulatorMessages } from "~/messages/recruitment-simulator/simulator";

const PULLS_PER_BIN = 10;
const MARGIN = { left: 34, right: 10, top: 14, bottom: 20 };
const MIN_WIDTH = 240;
const FALLBACK_WIDTH = 320;
const axisTextClassName = "fill-v2-fg-tertiary text-[0.6875rem] tabular-nums";

function tickAnchor(pulls: number, axisMax: number): "start" | "middle" | "end" {
  return pulls === 0 ? "start" : pulls === axisMax ? "end" : "middle";
}

function useChartWidth() {
  const ref = useRef<SVGSVGElement>(null);
  const width = Math.max(MIN_WIDTH, useElementWidth(ref, FALLBACK_WIDTH));
  return { ref, width };
}

/**
 * The cumulative curve of "every target is obtained within n pulls", with a cursor the user moves along the axis.
 * Without `onCursorChange` the cursor is only drawn, and another control (the guide's slider) moves it.
 */
export function OddsCurve({
  odds,
  axisMax,
  cursor,
  pullsMade,
  onCursorChange,
  height = 140,
  ariaLabel,
  coloredToCursor = false,
}: {
  odds: RecruitmentOdds;
  axisMax: number;
  cursor: number;
  /** The pulls already made, drawn as a dashed line; 0 draws none. */
  pullsMade: number;
  onCursorChange?: (pulls: number) => void;
  height?: number;
  /** The chart's text equivalent. */
  ariaLabel?: string;
  /**
   * Colors only the pulls up to the cursor, and draws the curve pull by pull instead of per ten pulls, so the guaranteed
   * pulls (100 and 200) show as the jumps they are.
   */
  coloredToCursor?: boolean;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const { ref, width } = useChartWidth();
  const dragging = useRef(false);
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = height - MARGIN.top - MARGIN.bottom;
  const x = (pulls: number) => MARGIN.left + (pulls / axisMax) * plotWidth;
  const y = (probability: number) => MARGIN.top + (1 - probability) * plotHeight;

  const step = coloredToCursor ? 1 : PULLS_PER_BIN;
  const probabilityAt = coloredToCursor ? probabilityObtainedBy : probabilityWithin;
  const curve = (from: number, to: number) => {
    let path = "";
    for (let pulls = from; pulls <= to; pulls += step) {
      path += `${pulls === from ? "M" : "L"}${x(pulls).toFixed(1)},${y(probabilityAt(odds, pulls)).toFixed(1)}`;
    }
    return path;
  };
  const coloredEnd = coloredToCursor ? cursor : axisMax;
  const line = curve(0, coloredEnd);
  const area = `${line}L${x(coloredEnd).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z`;
  const cursorProbability = probabilityWithin(odds, cursor);
  const madeX = x(Math.min(pullsMade, axisMax));
  const madeLabelOnLeft = madeX > width - 80;

  const moveCursor = (event: PointerEvent<SVGSVGElement>) => {
    if (!onCursorChange) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const scaled = ((event.clientX - rect.left) / rect.width) * width;
    const pulls = Math.round((((scaled - MARGIN.left) / plotWidth) * axisMax) / PULLS_PER_BIN) * PULLS_PER_BIN;
    onCursorChange(Math.min(Math.max(pulls, PULLS_PER_BIN), axisMax));
  };

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${width} ${height}`}
      height={height}
      role="img"
      aria-label={ariaLabel ?? t.curveLabel}
      className={cn(
        "mt-2.5 block w-full overflow-visible select-none",
        onCursorChange && "cursor-ew-resize touch-pan-y",
      )}
      onPointerDown={(event) => {
        if (!onCursorChange) return;
        dragging.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        moveCursor(event);
      }}
      onPointerMove={(event) => {
        if (dragging.current) moveCursor(event);
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
    >
      <line className="stroke-v2-divider" x1={MARGIN.left} x2={width - MARGIN.right} y1={y(0)} y2={y(0)} />
      {[0.5, 1].map((probability) => (
        <line
          key={probability}
          className="stroke-v2-divider"
          strokeDasharray="3 3"
          x1={MARGIN.left}
          x2={width - MARGIN.right}
          y1={y(probability)}
          y2={y(probability)}
        />
      ))}
      {[1, 0.5, 0].map((probability) => (
        <text
          key={probability}
          className={axisTextClassName}
          x={MARGIN.left - 6}
          y={y(probability) + 4}
          textAnchor="end"
        >
          {probability * 100}%
        </text>
      ))}
      {getAxisTicks(axisMax).map((pulls) => (
        <text
          key={pulls}
          className={axisTextClassName}
          x={x(pulls)}
          y={height - 4}
          textAnchor={tickAnchor(pulls, axisMax)}
        >
          {formatCount(pulls)}
        </text>
      ))}
      {coloredEnd < axisMax ? (
        <path
          className="fill-none stroke-v2-fg-tertiary/60 stroke-2"
          strokeLinejoin="round"
          d={curve(coloredEnd, axisMax)}
        />
      ) : null}
      <path className="fill-v2-accent/15" d={area} />
      <path className="fill-none stroke-v2-accent stroke-2" strokeLinejoin="round" d={line} />
      {pullsMade > 0 ? (
        <>
          <line
            className="stroke-v2-fg-secondary"
            strokeWidth={1.5}
            strokeDasharray="4 3"
            x1={madeX}
            x2={madeX}
            y1={MARGIN.top - 2}
            y2={y(0)}
          />
          <text
            className="fill-v2-fg-secondary text-[0.6875rem] font-semibold tabular-nums"
            x={madeX + (madeLabelOnLeft ? -4 : 4)}
            y={MARGIN.top + 8}
            textAnchor={madeLabelOnLeft ? "end" : "start"}
          >
            {t.nowBefore}
            {formatCount(pullsMade)}
            {t.nowAfter}
          </text>
        </>
      ) : null}
      <line
        className="stroke-v2-fg"
        strokeWidth={1.5}
        x1={x(cursor)}
        x2={x(cursor)}
        y1={y(cursorProbability)}
        y2={y(0)}
      />
      <circle className="fill-v2-accent stroke-v2-surface stroke-2" cx={x(cursor)} cy={y(cursorProbability)} r={5} />
    </svg>
  );
}

/**
 * The distribution of the pulls it takes to obtain every target, as bars per ten pulls. With a finished run, the share of
 * runs that finish by the same pull is tinted and the run is marked; with a run in progress, the pulls made are marked.
 */
export function PositionHistogram({
  odds,
  axisMax,
  pullsMade,
  completedAt,
}: {
  odds: RecruitmentOdds;
  axisMax: number;
  pullsMade: number;
  /** The pull at which the run obtained its last target; null while it has not. */
  completedAt: number | null;
}) {
  const language = useSiteLanguage();
  const t = recruitmentSimulatorMessages[language];
  const { ref, width } = useChartWidth();
  const height = 120;
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = height - MARGIN.top - MARGIN.bottom;
  // The marker's label sits in the 14px above the bars.
  const barArea = plotHeight - 14;
  const x = (pulls: number) => MARGIN.left + (pulls / axisMax) * plotWidth;
  const barWidth = (PULLS_PER_BIN / axisMax) * plotWidth;
  const bins = getOddsBins(odds, axisMax);
  const tallest = Math.max(...bins.map((bin) => bin.probability), Number.MIN_VALUE);
  const baseline = MARGIN.top + plotHeight;
  const barHeightOf = (probability: number) => (probability / tallest) * barArea;

  const marker = (pulls: number, label: string, tone: "hit" | "now") => {
    const markerX = Math.min(x(pulls), width - MARGIN.right);
    const onLeft = markerX > width - 90;
    return (
      <>
        <line
          className={tone === "hit" ? "stroke-v2-accent" : "stroke-v2-fg-secondary"}
          strokeWidth={1.5}
          strokeDasharray={tone === "hit" ? undefined : "4 3"}
          x1={markerX}
          x2={markerX}
          y1={MARGIN.top - 4}
          y2={baseline}
        />
        <text
          className={cn(
            "text-[0.6875rem] font-semibold tabular-nums",
            tone === "hit" ? "fill-v2-accent font-bold" : "fill-v2-fg-secondary",
          )}
          x={markerX + (onLeft ? -5 : 5)}
          y={MARGIN.top + 6}
          textAnchor={onLeft ? "end" : "start"}
        >
          {label}
        </text>
      </>
    );
  };

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${width} ${height}`}
      height={height}
      role="img"
      aria-label={t.distributionLabel}
      className="mt-2.5 block w-full overflow-visible"
    >
      {/* The English word is wider than the margin of the tick labels, so it starts at the left edge instead. */}
      <text
        className={axisTextClassName}
        x={language === "ko" ? MARGIN.left - 6 : 0}
        y={MARGIN.top - 2}
        textAnchor={language === "ko" ? "end" : "start"}
      >
        {t.probability}
      </text>
      {getProbabilityTicks(tallest).map((probability) => (
        <g key={probability}>
          <line
            className="stroke-v2-divider"
            strokeDasharray={probability === 0 ? undefined : "3 3"}
            x1={MARGIN.left}
            x2={width - MARGIN.right}
            y1={baseline - barHeightOf(probability)}
            y2={baseline - barHeightOf(probability)}
          />
          <text
            className={axisTextClassName}
            x={MARGIN.left - 6}
            y={baseline - barHeightOf(probability) + 4}
            textAnchor="end"
          >
            {Number((probability * 100).toFixed(4))}%
          </text>
        </g>
      ))}
      {bins.map((bin) => {
        if (bin.probability <= 0) return null;
        const start = bin.pulls - PULLS_PER_BIN;
        const barHeight = Math.max(1.5, barHeightOf(bin.probability));
        // Of the run's own bar only the part that comes by the same pull is tinted, from the bottom up.
        const isRunBar = completedAt !== null && start < completedAt && completedAt <= bin.pulls;
        const tinted = isRunBar
          ? barHeight *
            Math.min(1, (probabilityObtainedBy(odds, completedAt) - probabilityWithin(odds, start)) / bin.probability)
          : completedAt !== null && bin.pulls < completedAt
            ? barHeight
            : 0;
        const bar = (top: number, tone: string) => (
          <rect
            className={tone}
            x={(x(start) + 0.75).toFixed(1)}
            y={(baseline - top).toFixed(1)}
            width={Math.max(1, barWidth - 1.5).toFixed(1)}
            height={top.toFixed(1)}
            rx={1}
          />
        );
        return (
          <g key={bin.pulls}>
            {tinted < barHeight
              ? bar(
                  barHeight,
                  completedAt === null && pullsMade > 0 && bin.pulls <= pullsMade
                    ? "fill-v2-fg-tertiary/25 dark:fill-v2-fg-tertiary/15"
                    : "fill-v2-fg-tertiary/55 dark:fill-v2-fg-tertiary/40",
                )
              : null}
            {tinted > 0 ? bar(tinted, isRunBar ? "fill-v2-accent" : "fill-v2-accent/40") : null}
          </g>
        );
      })}
      {getAxisTicks(axisMax).map((pulls) => (
        <text
          key={pulls}
          className={axisTextClassName}
          x={x(pulls)}
          y={height - 4}
          textAnchor={tickAnchor(pulls, axisMax)}
        >
          {formatCount(pulls)}
        </text>
      ))}
      {odds.mean !== null ? (
        <line
          className="stroke-v2-fg-tertiary"
          strokeWidth={2}
          x1={x(odds.mean)}
          x2={x(odds.mean)}
          y1={baseline}
          y2={baseline + 5}
        />
      ) : null}
      {completedAt !== null
        ? marker(Math.min(completedAt, axisMax), t.pulls({ count: formatCount(completedAt) }), "hit")
        : pullsMade > 0
          ? marker(Math.min(pullsMade, axisMax), t.pulls({ count: formatCount(pullsMade) }), "now")
          : null}
    </svg>
  );
}
