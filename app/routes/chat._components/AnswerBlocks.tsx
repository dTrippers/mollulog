import { type CSSProperties, Fragment } from "react";
import { Link } from "react-router";
import { DifficultyName } from "~/components/v2/features/raids/DifficultyDot";
import { RaidPartyCard } from "~/components/v2/features/raids/RaidPartyCard";
import StudentPortrait from "~/components/v2/features/students/StudentPortrait";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import {
  type RaidComboBlock,
  type RaidPartyBlock,
  raidComboRanksPath,
  raidComboSlots,
  raidPartyButtonPaths,
  raidPartyDifficultyAndTime,
  raidPartySlots,
} from "~/domain/chat-raid-party";
import { formatShare } from "~/domain/format-share";
import { cn } from "~/lib/utils";
import { difficultyLocale } from "~/locales/ko";
import type { AnswerBlock, AnswerChartSeries } from "~/models/al1s-question-contract";
import { ScoreWithTime } from "../raids.$raidType.$seasonIndex._components/RaidPartyListParts";
import { AnswerMarkdown } from "./AnswerMarkdown";

// One series fills with the AI gradient. Two or three get distinct solid AI colors, which the legend repeats.
const seriesColors = ["bg-v2-ai-hue-sky", "bg-v2-ai-hue-violet", "bg-v2-ai-hue-amber"];
type ChartUnit = "percent" | "fraction" | "count" | "none";

function percentValue(unit: "percent" | "fraction", value: number) {
  return unit === "fraction" ? value * 100 : value;
}

function valueFormatter(unit: ChartUnit, values: Array<number | null>) {
  const percentages = values.filter((value): value is number => value !== null).map((value) => unit === "fraction" ? value * 100 : value);
  const decimal = percentages.some((value) => Math.round(value * 10) % 10 !== 0);
  return (value: number | null) => {
    if (value === null) return "–";
    if (unit === "percent" || unit === "fraction") {
      const percentage = percentValue(unit, value);
      if (percentage > 0 && percentage < 0.1) return "<0.1%";
      return `${decimal ? percentage.toFixed(1) : Math.round(percentage)}%`;
    }
    return unit === "count" ? value.toLocaleString("ko-KR") : String(value);
  };
}

// A live answer's parts appear one after another: `n` is a part's place in the line. A stored answer shows at once.
export function revealProps(reveal: boolean, n: number): { className?: string; style?: CSSProperties } {
  return reveal ? { className: "v2-chat-enter", style: { "--n": n } as CSSProperties } : {};
}

function seriesKey(series: AnswerChartSeries) {
  return series.name === null ? series.sourceIds.join(",") : series.sourceId;
}

function AnswerBarChart({
  block,
  reveal,
  n,
}: {
  block: Extract<AnswerBlock, { type: "bar_chart" }>;
  reveal: boolean;
  n: number;
}) {
  const max = Math.max(0, ...block.series.flatMap((series) => series.values.filter((value): value is number => value !== null)));
  const percent = block.unit === "percent" || block.unit === "fraction";
  const allValues = block.series.flatMap((series) => series.values);
  const format = valueFormatter(block.unit, allValues);
  const scale = (value: number) => percent ? percentValue(block.unit as "percent" | "fraction", value) : max > 0 ? value / max * 100 : 0;
  const seriesCount = block.series.length;
  const barColor = (seriesIndex: number) => (seriesCount === 1 ? "bg-v2-ai-bar" : seriesColors[seriesIndex]);
  const entrance = revealProps(reveal, n);
  // Faces take their room in the label column, so it is wider by one face and keeps the same width for the words.
  const columns = block.categoryStudents
    ? "grid-cols-[fit-content(7.625rem)_minmax(0,1fr)_auto]"
    : "grid-cols-[fit-content(6rem)_minmax(0,1fr)_auto]";
  return (
    <figure
      style={entrance.style}
      className={cn("v2-chat-chart my-5 max-w-[30rem] rounded-[1rem] px-[1.125rem] py-4", entrance.className)}
    >
      <figcaption className="text-sm font-semibold leading-5 text-v2-fg">{block.title}</figcaption>
      {block.series.some((series) => series.name !== null) ? <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs leading-5 text-v2-fg-secondary">
        {block.series.map((series, index) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: source IDs may repeat; the series position keeps each legend item distinct.
            key={`${seriesKey(series)}:${index}`}
            className="inline-flex min-w-0 items-center gap-1.5"
          >
            {seriesCount > 1 ? <span aria-hidden="true" className={`size-2 shrink-0 rounded-sm ${barColor(index)}`} /> : null}
            {"subject" in series && series.subject?.type === "student" ? <StudentPortrait uid={series.subject.uid} className="size-5 shrink-0 rounded-full object-cover" /> : null}
            <span>{series.name}</span>
          </li>
        ))}
      </ul> : null}
      <div aria-hidden="true" className={cn("mt-2.5 grid items-center gap-x-2 gap-y-1", columns)}>
        {block.categories.map((category, categoryIndex) => block.series.map((series, seriesIndex) => {
          const value = series.values[categoryIndex] ?? null;
          const row = categoryIndex * seriesCount + seriesIndex + 1;
          const groupClass = categoryIndex > 0 && seriesIndex === 0 ? "mt-1.5" : "";
          const studentUid = block.categoryStudents?.[categoryIndex] ?? null;
          return <Fragment
            // biome-ignore lint/suspicious/noArrayIndexKey: source IDs may repeat; the series position keeps each chart row distinct.
            key={`${seriesKey(series)}:${category}:${seriesIndex}`}
          >
            {seriesIndex === 0 ? <span key={`cat:${category}`} className={`col-start-1 flex min-w-0 items-center gap-1.5 break-keep text-[0.8125rem] leading-4 text-v2-fg-secondary [overflow-wrap:anywhere] ${groupClass}`} style={{ gridRow: `${categoryIndex * seriesCount + 1} / span ${seriesCount}` }}>
              {studentUid ? <StudentPortrait uid={studentUid} className="size-5 shrink-0 rounded-full object-cover" /> : null}
              <span className="min-w-0">{category}</span>
            </span> : null}
            <span className={`col-start-2 flex h-4 min-w-0 items-center ${groupClass}`} style={{ gridRow: row }}><span className={`h-2.5 w-full overflow-hidden rounded-full ${percent ? "bg-v2-fg/10" : ""}`}><span className={`block h-2.5 rounded-full ${value !== null && value > 0 ? "min-w-[2px]" : ""} ${barColor(seriesIndex)} ${reveal ? "v2-chat-grow" : ""}`} style={{ width: `${Math.max(0, Math.min(100, scale(value ?? 0)))}%`, ...(reveal ? { "--n": n } as CSSProperties : {}) }} /></span></span>
            <span className={`col-start-3 min-w-10 whitespace-nowrap text-right text-[0.8125rem] leading-4 tabular-nums text-v2-fg ${value === null ? "text-v2-fg-tertiary" : ""} ${groupClass}`} style={{ gridRow: row }}>{format(value)}</span>
          </Fragment>;
        }))}
      </div>
      {/* sr-only goes on a wrapper: Firefox clips a table's own overflow and clip-path without its caption. */}
      <div className="sr-only">
        <table>
          <caption>{block.title}</caption>
          <thead><tr><th scope="col">항목</th>{block.series.map((series, index) => <th
            scope="col"
            // biome-ignore lint/suspicious/noArrayIndexKey: source IDs may repeat; the series position keeps each column distinct.
            key={`${seriesKey(series)}:${index}`}
          >{series.name ?? "값"}</th>)}</tr></thead>
          <tbody>{block.categories.map((category, index) => <tr key={category}><th scope="row">{category}</th>{block.series.map((series, seriesIndex) => <td
            // biome-ignore lint/suspicious/noArrayIndexKey: source IDs may repeat; the series position keeps each cell distinct.
            key={`${seriesKey(series)}:${seriesIndex}`}
          >{format(series.values[index] ?? null)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </figure>
  );
}

// One ranked record as the ranks screen draws it, with a button to that screen opened with the answer's season and conditions.
function AnswerRaidPartyCard({
  block,
  buttonPath,
  reveal,
  n,
}: {
  block: RaidPartyBlock;
  buttonPath: string | null;
  reveal: boolean;
  n: number;
}) {
  const entrance = revealProps(reveal, n);
  const placed = raidPartyDifficultyAndTime(block);
  return (
    <div style={entrance.style} className={cn("my-5 max-w-[30rem]", entrance.className)}>
      <RaidPartyCard
        heading={
          <span className="flex items-center gap-2">
            <span>{`${block.rank.toLocaleString()}위`}</span>
            {placed ? (
              <DifficultyName difficulty={placed.difficulty} className="text-xs font-medium text-v2-fg-secondary" />
            ) : null}
          </span>
        }
        parties={raidPartySlots(block)}
        stats={[{ label: "점수/시간", value: <ScoreWithTime score={block.score} time={placed?.time} /> }]}
        actions={
          buttonPath === null ? undefined : (
            <Link to={buttonPath} className={v2ButtonClassName({ variant: "secondary", size: "sm" })}>
              상위권 편성 탐색 →
            </Link>
          )
        }
      />
    </div>
  );
}

// A popular formation as the 인기 조합 screen draws it, with that screen's button to the records of the formation.
function AnswerRaidComboCard({ block, reveal, n }: { block: RaidComboBlock; reveal: boolean; n: number }) {
  const entrance = revealProps(reveal, n);
  const time = raidPartyDifficultyAndTime({ boss: block.boss, score: block.maxScore })?.time;
  const buttonPath = raidComboRanksPath(block);
  return (
    <div style={entrance.style} className={cn("my-5 max-w-[30rem]", entrance.className)}>
      <RaidPartyCard
        heading={
          <span className="flex flex-wrap items-baseline gap-2">
            <span className="text-sm font-semibold text-v2-fg">{`#${block.place}`}</span>
            <span className="text-sm text-v2-fg-secondary tabular-nums">
              {`사용 비율 ${formatShare(block.count / block.sampleSize)}`}
            </span>
            {/* A difficulty the locale cannot name yet would show as its code. */}
            {block.difficulty === undefined ? (
              <span className="text-xs font-medium text-v2-fg-secondary">전체 난이도</span>
            ) : Object.hasOwn(difficultyLocale, block.difficulty) ? (
              <DifficultyName difficulty={block.difficulty} className="text-xs font-medium text-v2-fg-secondary" />
            ) : null}
          </span>
        }
        parties={raidComboSlots(block)}
        stats={[
          { label: "최고 점수/시간", value: <ScoreWithTime score={block.maxScore} time={time} /> },
          { label: "최고 순위", value: `${block.maxRank.toLocaleString()}위` },
        ]}
        actions={
          buttonPath === null ? undefined : (
            <Link to={buttonPath} className={v2ButtonClassName({ variant: "secondary", size: "sm" })}>
              이 편성 순위 보기 →
            </Link>
          )
        }
      />
    </div>
  );
}

export function AnswerBlocks({ blocks, reveal = false }: { blocks: AnswerBlock[]; reveal?: boolean }) {
  if (blocks.length === 1 && blocks[0]?.type === "plaintext") {
    const entrance = revealProps(reveal, 0);
    return (
      <p
        style={entrance.style}
        className={cn("whitespace-pre-wrap break-keep text-base leading-7 text-v2-fg", entrance.className)}
      >
        {blocks[0].text}
      </p>
    );
  }
  const buttonPaths = raidPartyButtonPaths(blocks);
  return <div className="[&>:first-child]:mt-0 [&>:last-child]:mb-0">
    {blocks.map((block, index) => block.type === "raid_party" ? (
      <AnswerRaidPartyCard
        // biome-ignore lint/suspicious/noArrayIndexKey: answer blocks must retain source order and may repeat identical content.
        key={index}
        block={block}
        buttonPath={buttonPaths[index] ?? null}
        reveal={reveal}
        n={index}
      />
    ) : block.type === "raid_combo" ? (
      <AnswerRaidComboCard
        // biome-ignore lint/suspicious/noArrayIndexKey: answer blocks must retain source order and may repeat identical content.
        key={index}
        block={block}
        reveal={reveal}
        n={index}
      />
    ) : block.type === "bar_chart" ? (
      <AnswerBarChart
        // biome-ignore lint/suspicious/noArrayIndexKey: answer blocks must retain source order and may repeat identical content.
        key={index}
        block={block}
        reveal={reveal}
        n={index}
      />
    ) : block.type === "markdown" ? (
      <div
        // biome-ignore lint/suspicious/noArrayIndexKey: answer blocks must retain source order and may repeat identical content.
        key={index}
        style={revealProps(reveal, index).style}
        className={cn(
          "my-3 break-keep text-base leading-7 text-v2-fg [overflow-wrap:anywhere] [&>:first-child]:mt-0 [&>:last-child]:mb-0 [&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_li::marker]:text-v2-ai-hue-indigo [&_li::marker]:tabular-nums [&_strong]:font-semibold",
          reveal && "v2-chat-enter",
        )}
      >
        {block.html === undefined ? block.text : <AnswerMarkdown html={block.html} />}
      </div>
    ) : null)}
  </div>;
}
