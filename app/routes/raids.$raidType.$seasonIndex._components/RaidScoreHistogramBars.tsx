import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { difficultyColor } from "~/components/v2/features/raids/DifficultyDot";
import type { HistogramChartData, HistogramChartRow, ScoreMarker, ScoreRange } from "./RaidScoreHistogram";
import { CHART_MARGIN_RIGHT, formatDifficulty, formatTimeLabel } from "./raid-score-histogram-format";

type DisplayRange = { xStart: number; xEnd: number };

// The recharts part of RaidScoreHistogram, loaded lazily so recharts stays out of the route's initial bundle.
export default function RaidScoreHistogramBars({
  chartData,
  yAxisMax,
  highlightRange,
  previewRange,
  difficultyBoundaryLines,
  myScoreMarker,
}: {
  chartData: HistogramChartData;
  yAxisMax: number;
  highlightRange: DisplayRange | null;
  previewRange: DisplayRange | null;
  difficultyBoundaryLines: { key: string; x: number }[];
  myScoreMarker: ScoreMarker | null;
}) {
  const { rows } = chartData;

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} margin={{ top: 8, right: CHART_MARGIN_RIGHT, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--v2-divider)" />
        <XAxis
          dataKey="x"
          type="number"
          domain={chartData.xDomain}
          ticks={chartData.xTicks}
          // Every tick is a difficulty or a time the axis was built to show, so none is skipped for space.
          interval={0}
          tick={(props: unknown) => <XAxisTick props={props} chartData={chartData} />}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          width={42}
          orientation="right"
          domain={[0, yAxisMax]}
          tickFormatter={(value) => formatCount(Number(value))}
          tick={{ fontSize: 11, fill: "var(--v2-fg-tertiary)" }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          cursor={{ fill: "var(--v2-hover)" }}
          content={({ active, payload }) => {
            const row = active ? getTooltipRow(payload) : null;
            if (!row) {
              return null;
            }
            return (
              <div className="rounded-md bg-v2-popover-surface p-3 text-xs shadow-v2-popover">
                <p className="font-semibold text-v2-fg">{formatTooltipTitle(row)}</p>
                {row.scoreRange && <p className="mt-1 text-v2-fg-secondary">{formatScoreRange(row.scoreRange)}</p>}
                <p className="mt-1 text-v2-fg-secondary">{row.count.toLocaleString()}명</p>
              </div>
            );
          }}
        />
        {highlightRange && (
          <ReferenceArea
            x1={highlightRange.xStart}
            x2={highlightRange.xEnd}
            fill="var(--v2-hover)"
            fillOpacity={1}
            strokeOpacity={0}
            style={{ pointerEvents: "none" }}
          />
        )}
        {previewRange && (
          <ReferenceArea
            x1={previewRange.xStart}
            x2={previewRange.xEnd}
            fill="var(--v2-accent-subtle)"
            fillOpacity={1}
            strokeOpacity={0}
            style={{ pointerEvents: "none" }}
          />
        )}
        <Bar dataKey="count" maxBarSize={12} isAnimationActive={false}>
          {rows.map((row) => (
            <Cell key={row.id} fill={difficultyColor(row.difficulty)} />
          ))}
        </Bar>
        {difficultyBoundaryLines.map((line) => (
          <ReferenceLine
            key={line.key}
            x={line.x}
            stroke="var(--v2-fg-tertiary)"
            strokeDasharray="4 4"
            strokeOpacity={0.7}
            ifOverflow="extendDomain"
          />
        ))}
        {myScoreMarker && (
          <ReferenceLine
            x={myScoreMarker.x}
            stroke="var(--v2-accent)"
            strokeDasharray="3 3"
            strokeWidth={1.5}
            ifOverflow="hidden"
            label={{
              content: MyScoreReferenceLineLabel,
            }}
          />
        )}
      </BarChart>
    </ResponsiveContainer>
  );
}

function MyScoreReferenceLineLabel(props: unknown) {
  const viewBox =
    typeof props === "object" && props !== null && "viewBox" in props
      ? (props.viewBox as { x?: unknown; y?: unknown } | undefined)
      : undefined;

  if (typeof viewBox?.x !== "number" || typeof viewBox.y !== "number") {
    return <g />;
  }

  return (
    <text
      x={viewBox.x + 6}
      y={viewBox.y + 12}
      fill="var(--v2-accent)"
      fontSize={11}
      fontWeight={700}
      textAnchor="start"
    >
      내 점수
    </text>
  );
}

function getTooltipRow(payload: unknown): HistogramChartRow | null {
  if (!Array.isArray(payload) || payload.length === 0) {
    return null;
  }
  return (payload[0] as { payload?: HistogramChartRow }).payload ?? null;
}

function formatXAxisTick(value: number, chartData: HistogramChartData): string {
  return chartData.xTickLabels?.[value.toString()] ?? "";
}

// A label near either end of the axis is anchored inward so it is never cut off at the chart's edge.
function XAxisTick({ props, chartData }: { props: unknown; chartData: HistogramChartData }) {
  const tick = props as { x?: number; y?: number; payload?: { value?: number } };
  if (typeof tick.x !== "number" || typeof tick.y !== "number" || typeof tick.payload?.value !== "number") {
    return <g />;
  }
  const value = tick.payload.value;
  const [start, end] = chartData.xDomain;
  const span = end - start;
  const position = span > 0 ? (value - start) / span : 0.5;
  const textAnchor = position < 0.08 ? "start" : position > 0.92 ? "end" : "middle";
  return (
    <text
      x={textAnchor === "start" ? tick.x - 4 : textAnchor === "end" ? tick.x + 4 : tick.x}
      y={tick.y + 12}
      fontSize={11}
      fill="var(--v2-fg-tertiary)"
      textAnchor={textAnchor}
    >
      {formatXAxisTick(value, chartData)}
    </text>
  );
}

function formatTooltipTitle(row: HistogramChartRow): string {
  const timeRange = `${formatTimeLabel(row.timeStartSec)}-${formatTimeLabel(row.timeEndSec)}`;
  if (!row.difficulty) {
    return timeRange;
  }
  return `${formatDifficulty(row.difficulty)} ${timeRange}`;
}

function formatScoreRange(range: ScoreRange): string {
  if (range.lt === undefined) {
    return `${range.gte.toLocaleString()}점 이상`;
  }
  return `${range.gte.toLocaleString()}-${(range.lt - 1).toLocaleString()}점`;
}

function formatCount(value: number): string {
  if (value >= 10_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}k`;
  }
  return value.toString();
}
