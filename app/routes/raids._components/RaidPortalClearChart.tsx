import { type RefObject, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import {
  formatClearShare,
  PLATINUM_CLEAR_LEVELS,
  type PlatinumClearShares,
  platinumClearShares,
  type RaidPortalBattle,
  type RaidPortalSeason,
} from "~/domain/raid-portal";
import { cn } from "~/lib/utils";
import { difficultyLocale } from "~/locales/ko";
import {
  BossThumb,
  bossLabel,
  CLEAR_LEVEL_FILL_CLASS,
  ClearLevelSwatch,
  DefenseMarks,
  defenseName,
  formatMonthDay,
  seasonName,
  seasonPath,
} from "./raid-portal-parts";

type ClearColumn = { season: RaidPortalSeason; shares: PlatinumClearShares["shares"] | null; upcoming: boolean };

function columnLabel(column: ClearColumn, timeZone: string) {
  const { season, shares } = column;
  const parts = [
    `${formatMonthDay(season.startAt, timeZone)} ${seasonName(season)} ${bossLabel(season)}`,
    season.defenses.map(({ defenseType }) => defenseName(defenseType)).join("·"),
  ];
  if (season.isForecast) parts.push("일정 예상");
  if (shares) {
    parts.push(
      PLATINUM_CLEAR_LEVELS.map((level) => `${difficultyLocale[level]} ${formatClearShare(shares[level])}`).join(" "),
    );
  }
  return parts.join(" · ");
}

function uniqueDefenses(season: RaidPortalSeason) {
  return [...new Set(season.defenses.map(({ defenseType }) => defenseType))];
}

// The grid needs this much per season so neighbouring "100%" labels keep a clear gap between them; below it the
// seasons go to the list. Widths are in px: the label column (4rem), each column's track, and the 0.375rem gap before it.
const GRID_LABEL_WIDTH = 64;
const GRID_COLUMN_MIN_TRACK = 30;
const GRID_COLUMN_GAP = 6;
// The grid's padding inside the card (p-3 on both sides).
const GRID_PADDING = 24;

function gridFits(sectionWidth: number, columnCount: number) {
  return sectionWidth - GRID_PADDING >= GRID_LABEL_WIDTH + columnCount * (GRID_COLUMN_MIN_TRACK + GRID_COLUMN_GAP);
}

// Whether the grid fits once the section is measured; null before that, when the container query alone decides.
function useGridFits(ref: RefObject<HTMLElement | null>, columnCount: number): boolean | null {
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width === null ? null : gridFits(width, columnCount);
}

// Wide layout: one column per season, a stacked bar of its platinum clears, and each difficulty's share under it.
function ClearGrid({ columns, pastCount }: { columns: ClearColumn[]; pastCount: number }) {
  const timeZone = useDisplayTimeZone();
  const upcomingCount = columns.length - pastCount;
  const gridStyle = { gridTemplateColumns: `4rem repeat(${columns.length}, minmax(0, 1fr))` };
  return (
    <div className="grid items-end gap-x-1.5 gap-y-1" style={gridStyle}>
      <span />
      {pastCount > 0 ? (
        <span
          className="truncate border-l border-v2-divider pl-1 text-[0.6875rem] leading-4 text-v2-fg-tertiary"
          style={{ gridColumn: `span ${pastCount}` }}
        >
          최근 2년
        </span>
      ) : null}
      {upcomingCount > 0 ? (
        <span
          className="truncate border-l border-v2-divider pl-1 text-[0.6875rem] leading-4 text-v2-fg-tertiary"
          style={{ gridColumn: `span ${upcomingCount}` }}
        >
          예정
        </span>
      ) : null}

      <span />
      {columns.map((column) => (
        <Link
          key={column.season.key}
          to={seasonPath(column.season)}
          title={columnLabel(column, timeZone)}
          className={cn(
            "flex min-w-0 flex-col items-center gap-0.75 rounded-sm py-0.75 text-[0.625rem] leading-tight text-v2-fg-tertiary tabular-nums hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
            v2FocusRing,
          )}
        >
          <span className="sr-only">{columnLabel(column, timeZone)}</span>
          <BossThumb bossUid={column.season.bossUid} className="h-7.5 w-[calc(100%-0.375rem)] max-w-18" />
          <span aria-hidden="true">{formatMonthDay(column.season.startAt, timeZone)}</span>
          <span
            aria-hidden="true"
            className="max-w-[calc(100%-0.25rem)] truncate text-[0.6875rem] text-v2-fg-secondary"
          >
            {bossLabel(column.season)}
          </span>
          <DefenseMarks defenseTypes={uniqueDefenses(column.season)} />
        </Link>
      ))}

      <span />
      {columns.map((column) => (
        <span
          key={column.season.key}
          aria-hidden="true"
          className="mt-1 flex h-24 w-full max-w-10 flex-col-reverse justify-self-center overflow-hidden rounded-sm bg-v2-inset"
        >
          {column.shares
            ? PLATINUM_CLEAR_LEVELS.map((level) =>
                column.shares && column.shares[level] > 0 ? (
                  <span
                    key={level}
                    className={cn("block shrink-0", CLEAR_LEVEL_FILL_CLASS[level])}
                    style={{ height: `${column.shares[level] * 100}%` }}
                  />
                ) : null,
              )
            : null}
        </span>
      ))}

      <span aria-hidden="true" className="col-span-full mt-1 mb-0.5 h-px bg-v2-divider" />

      {PLATINUM_CLEAR_LEVELS.map((level) => (
        <div key={level} aria-hidden="true" className="contents">
          <span className="flex items-center gap-1 text-[0.6875rem] leading-5 whitespace-nowrap text-v2-fg-secondary">
            <ClearLevelSwatch level={level} />
            {difficultyLocale[level]}
          </span>
          {columns.map((column) => {
            const share = column.shares?.[level] ?? 0;
            return (
              <span
                key={column.season.key}
                className={cn(
                  "text-center text-[0.6875rem] leading-5 tabular-nums",
                  share > 0 ? "font-semibold text-v2-fg" : "text-v2-fg-disabled",
                )}
              >
                {formatClearShare(share)}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function ClearListRow({ column }: { column: ClearColumn }) {
  const timeZone = useDisplayTimeZone();
  const { season, shares } = column;
  return (
    <li>
      <Link
        to={seasonPath(season)}
        className={cn(
          "grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-2.5 px-3 py-1.5 hover:bg-v2-hover v2-interaction-transition",
          v2FocusRing,
        )}
      >
        <BossThumb bossUid={season.bossUid} className="h-7.5 w-12 rounded-sm" />
        <span className="min-w-0">
          <span className="flex min-w-0 items-baseline gap-1.5 text-[0.8125rem] font-semibold text-v2-fg">
            <span className="truncate">{bossLabel(season)}</span>
            <span className="shrink-0 text-xs font-normal text-v2-fg-tertiary tabular-nums">
              {formatMonthDay(season.startAt, timeZone)}
            </span>
          </span>
          <span aria-hidden="true" className="mt-1 flex h-2 overflow-hidden rounded-full bg-v2-inset">
            {shares
              ? [...PLATINUM_CLEAR_LEVELS]
                  .reverse()
                  .map((level) =>
                    shares[level] > 0 ? (
                      <span
                        key={level}
                        className={cn("block h-full", CLEAR_LEVEL_FILL_CLASS[level])}
                        style={{ width: `${shares[level] * 100}%` }}
                      />
                    ) : null,
                  )
              : null}
          </span>
          <span className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[0.6875rem] text-v2-fg-tertiary">
            {shares ? (
              PLATINUM_CLEAR_LEVELS.filter((level) => shares[level] > 0).map((level) => (
                <span key={level} className="inline-flex items-center gap-1">
                  <ClearLevelSwatch level={level} />
                  {difficultyLocale[level]}
                  <span className="tabular-nums">{formatClearShare(shares[level])}</span>
                </span>
              ))
            ) : (
              <span>데이터 없음</span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

function ClearList({ columns, pastCount }: { columns: ClearColumn[]; pastCount: number }) {
  const past = columns.slice(0, pastCount).reverse();
  const upcoming = columns.slice(pastCount);
  const groups = [
    { label: "예정", items: upcoming },
    { label: "최근 2년", items: past },
  ].filter((group) => group.items.length > 0);
  return (
    <div>
      {groups.map((group) => (
        <div key={group.label}>
          <h3 className="px-3 pt-1.5 pb-0.5 text-xs font-semibold text-v2-fg-tertiary">{group.label}</h3>
          <ul className="grid grid-cols-1 @min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-3">
            {group.items.map((column) => (
              <ClearListRow key={column.season.key} column={column} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

// 총력전 seasons of the last two years and the upcoming ones, by how their platinum clears split between difficulties.
export default function RaidPortalClearChart({
  seasons,
  battles,
  now,
}: {
  seasons: RaidPortalSeason[];
  battles: RaidPortalBattle[];
  now: string;
}) {
  const nowMs = Date.parse(now);
  const fromMs = nowMs - 730 * 24 * 60 * 60 * 1000;
  const battlesBySeason = new Map<string, RaidPortalBattle[]>();
  for (const battle of battles) {
    battlesBySeason.set(battle.seasonKey, [...(battlesBySeason.get(battle.seasonKey) ?? []), battle]);
  }
  const columns: ClearColumn[] = seasons
    .filter((season) => season.raidType === "total_assault" && Date.parse(season.startAt) >= fromMs)
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))
    .map((season) => ({
      season,
      shares: platinumClearShares(battlesBySeason.get(season.key) ?? [])?.shares ?? null,
      upcoming: Date.parse(season.startAt) > nowMs,
    }));
  const sectionRef = useRef<HTMLElement>(null);
  const fits = useGridFits(sectionRef, columns.length);
  if (columns.length === 0) return null;
  const pastCount = columns.filter((column) => !column.upcoming).length;
  // Before the first measurement (null) the container query picks the layout, so the server render matches most screens.
  const showGrid = fits;

  return (
    <section ref={sectionRef} aria-labelledby="raid-portal-clear-title" className="@container">
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="raid-portal-clear-title" className="text-base font-semibold text-v2-fg">
          플래티넘 클리어 난이도
        </h2>
        <span className="text-xs text-v2-fg-tertiary tabular-nums">총력전 {columns.length}개 시즌</span>
      </div>
      <div
        className={cn(
          "rounded-lg bg-v2-surface",
          showGrid === null ? "py-1.5 @min-[45rem]:p-3" : showGrid ? "p-3" : "py-1.5",
        )}
      >
        {showGrid !== false ? (
          <div className={cn(showGrid === null && "hidden @min-[45rem]:block")}>
            <ClearGrid columns={columns} pastCount={pastCount} />
          </div>
        ) : null}
        {showGrid !== true ? (
          <div className={cn(showGrid === null && "@min-[45rem]:hidden")}>
            <ClearList columns={columns} pastCount={pastCount} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
