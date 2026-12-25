import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { TooltipBubble, useHoldTooltip } from "~/components/v2/primitives/Tooltip";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import {
  formatClearShare,
  PLATINUM_CLEAR_LEVELS,
  type PlatinumClearShares,
  platinumClearShares,
  type RaidPortalBattle,
  type RaidPortalSeason,
} from "~/domain/raid-portal";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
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

const messages = defineMessages({
  ko: {
    forecast: "일정 예상",
    recent: "최근 2년",
    upcoming: "예정",
    title: "플래티넘 클리어 난이도",
    seasonCount: (count: number) => `총력전 ${count}개 시즌`,
  },
  en: {
    forecast: "estimated dates",
    recent: "Last 2 Years",
    upcoming: "Upcoming",
    title: "Platinum Clear Difficulty",
    seasonCount: (count: number) => (count === 1 ? "1 Total Assault season" : `${count} Total Assault seasons`),
  },
});

function defenseNames(season: RaidPortalSeason, language: SiteLanguage) {
  return season.defenses.map(({ defenseType }) => defenseName(defenseType, language)).join("·");
}

function columnLabel(column: ClearColumn, timeZone: string, language: SiteLanguage) {
  const { season, shares } = column;
  const parts = [
    `${formatMonthDay(season.startAt, timeZone)} ${seasonName(season, language)} ${bossLabel(season, language)}`,
    defenseNames(season, language),
  ];
  if (season.isForecast) parts.push(messages[language].forecast);
  if (shares) {
    parts.push(
      PLATINUM_CLEAR_LEVELS.map(
        (level) => `${gameTerms[language].difficulty[level]} ${formatClearShare(shares[level])}`,
      ).join(" "),
    );
  }
  return parts.join(" · ");
}

function uniqueDefenses(season: RaidPortalSeason) {
  return [...new Set(season.defenses.map(({ defenseType }) => defenseType))];
}

// Each season's column is at least 1.875rem wide with a 0.25rem gap before it, so neighbouring "100%" labels keep a gap
// between them. A section narrower than the label column plus every season at that pitch scrolls the chart sideways.
// The label column holds the difficulty names, which are longer in English.
const GRID_LABEL_WIDTH_REM = { ko: 3, en: 4 } as const;
const GRID_COLUMN_PITCH_REM = 1.875 + 0.25;

// A cell of the label column: it stays at the left edge while the seasons scroll under it.
const STICKY_LABEL_CLASS = "sticky left-0 z-1 bg-v2-surface";

// The seasons wholly in view: from the first one clear of the label column to the last one inside the right edge. The
// others hide their date and shares, so a clipped "23%" does not read as "3%".
type VisibleRange = { from: number; to: number };

function visibleColumnRange(scroller: HTMLElement): VisibleRange {
  const links = [...scroller.querySelectorAll("[data-clear-column]")];
  const label = scroller.querySelector("[data-clear-label]");
  if (!label) return { from: 0, to: links.length - 1 };
  const visibleLeft = label.getBoundingClientRect().right - 0.5;
  const visibleRight = scroller.getBoundingClientRect().right + 0.5;
  const rects = links.map((link) => link.getBoundingClientRect());
  const from = rects.findIndex((rect) => rect.left >= visibleLeft);
  let to = rects.length - 1;
  while (to >= 0 && rects[to].right > visibleRight) to -= 1;
  return { from: from === -1 ? links.length : from, to };
}

// A group of seasons (최근 2년, 예정) over its columns. Its name sticks beside the label column while any of the group's
// seasons are in view; `overflow-clip` keeps a long name inside the group without making a scroll container.
const GROUP_CLASS = "overflow-clip border-l border-v2-divider text-[0.6875rem] leading-4 text-v2-fg-tertiary";
// Its offset is the label column's width.
const GROUP_TEXT_CLASS = { ko: "sticky left-12", en: "sticky left-16" } as const;

// A season that gets keyboard focus under the label column, or past the right edge, scrolls fully into view; the
// browser counts a column under the sticky label column as already visible.
function revealFocusedColumn(target: HTMLElement) {
  const scroller = target.closest("[data-clear-scroller]");
  if (!scroller) return;
  const label = scroller.querySelector("[data-clear-label]");
  if (!label) return;
  const gap = 4;
  const visibleLeft = label.getBoundingClientRect().right + gap;
  const visibleRight = scroller.getBoundingClientRect().right;
  const { left, right } = target.getBoundingClientRect();
  if (left < visibleLeft) scroller.scrollLeft -= visibleLeft - left;
  else if (right > visibleRight) scroller.scrollLeft += right - visibleRight;
}

// One season's column head: the boss image, the start date, and the defense types. The season and the boss show in a
// tooltip on hover, keyboard focus, or a touch hold; a tap opens the season.
function ClearColumnLink({ column, clipped }: { column: ClearColumn; clipped: boolean }) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const { season } = column;
  const { open, triggerRef, triggerProps, triggerClassName } = useHoldTooltip<HTMLAnchorElement>();
  const details = [formatMonthDay(season.startAt, timeZone), defenseNames(season, language)];
  if (season.isForecast) details.push(messages[language].forecast);
  return (
    <>
      <Link
        {...triggerProps}
        onFocus={(event) => {
          triggerProps.onFocus(event);
          // Only keyboard focus: a press that focuses the column must not move it before the click lands.
          if (event.currentTarget.matches(":focus-visible")) revealFocusedColumn(event.currentTarget);
        }}
        to={seasonPath(season)}
        data-clear-column
        className={cn(
          "flex min-w-0 flex-col items-center gap-0.75 rounded-sm py-0.75 text-[0.625rem] leading-tight text-v2-fg-tertiary tabular-nums hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
          triggerClassName,
          v2FocusRing,
        )}
      >
        <span className="sr-only" lang={season.bossNameLanguage}>
          {columnLabel(column, timeZone, language)}
        </span>
        <BossThumb bossUid={season.bossUid} className="h-7.5 w-[calc(100%-0.375rem)] max-w-18" />
        <span aria-hidden="true" className={cn(clipped && "opacity-0")}>
          {formatMonthDay(season.startAt, timeZone)}
        </span>
        <DefenseMarks defenseTypes={uniqueDefenses(season)} />
      </Link>
      <TooltipBubble open={open} anchorRef={triggerRef} hiddenFromAssistiveTech>
        <span className="block font-semibold">
          {seasonName(season, language)} <span lang={season.bossNameLanguage}>{bossLabel(season, language)}</span>
        </span>
        <span className="block tabular-nums">{details.join(" · ")}</span>
      </TooltipBubble>
    </>
  );
}

// One column per season, a stacked bar of its platinum clears, and each difficulty's share under it. The newest seasons
// are on the right, so a chart that scrolls starts at its end.
function ClearGrid({ columns, pastCount }: { columns: ClearColumn[]; pastCount: number }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState<VisibleRange | null>(null);
  // Before the first measurement every season shows, as on a section wide enough for all of them.
  const isClipped = (index: number) => visible !== null && (index < visible.from || index > visible.to);
  const upcomingCount = columns.length - pastCount;
  const language = useSiteLanguage();
  const t = messages[language];
  const labelWidth = GRID_LABEL_WIDTH_REM[language];
  const groupTextClassName = cn(GROUP_TEXT_CLASS[language], "inline-block pl-1 whitespace-nowrap");
  const gridStyle = {
    gridTemplateColumns: `${labelWidth}rem repeat(${columns.length}, minmax(0, 1fr))`,
    minWidth: `${labelWidth + columns.length * GRID_COLUMN_PITCH_REM}rem`,
  };
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollLeft = element.scrollWidth;
    const measure = () => setVisible(visibleColumnRange(element));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={scrollRef}
      onScroll={(event) => setVisible(visibleColumnRange(event.currentTarget))}
      data-clear-scroller
      className="relative overflow-x-auto overscroll-x-contain"
    >
      <div className="grid items-end gap-x-1 gap-y-1" style={gridStyle}>
        <span className={cn(STICKY_LABEL_CLASS, "self-stretch")} />
        {pastCount > 0 ? (
          <span className={GROUP_CLASS} style={{ gridColumn: `span ${pastCount}` }}>
            <span className={groupTextClassName}>{t.recent}</span>
          </span>
        ) : null}
        {upcomingCount > 0 ? (
          <span className={GROUP_CLASS} style={{ gridColumn: `span ${upcomingCount}` }}>
            <span className={groupTextClassName}>{t.upcoming}</span>
          </span>
        ) : null}

        <span data-clear-label className={cn(STICKY_LABEL_CLASS, "self-stretch")} />
        {columns.map((column, index) => (
          <ClearColumnLink key={column.season.key} column={column} clipped={isClipped(index)} />
        ))}

        <span className={cn(STICKY_LABEL_CLASS, "self-stretch")} />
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
            <span
              className={cn(
                STICKY_LABEL_CLASS,
                "flex items-center gap-1 text-[0.6875rem] leading-5 whitespace-nowrap text-v2-fg-secondary",
              )}
            >
              <ClearLevelSwatch level={level} />
              {gameTerms[language].difficulty[level]}
            </span>
            {columns.map((column, index) => {
              const share = column.shares?.[level] ?? 0;
              return (
                <span
                  key={column.season.key}
                  className={cn(
                    "text-center text-[0.6875rem] leading-5 tabular-nums",
                    share > 0 ? "font-semibold text-v2-fg" : "text-v2-fg-disabled",
                    isClipped(index) && "opacity-0",
                  )}
                >
                  {formatClearShare(share)}
                </span>
              );
            })}
          </div>
        ))}
      </div>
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
  const t = messages[useSiteLanguage()];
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
  if (columns.length === 0) return null;
  const pastCount = columns.filter((column) => !column.upcoming).length;

  return (
    <section aria-labelledby="raid-portal-clear-title" className="min-w-0">
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="raid-portal-clear-title" className="text-base font-semibold text-v2-fg">
          {t.title}
        </h2>
        <span className="text-xs text-v2-fg-tertiary tabular-nums">{t.seasonCount(columns.length)}</span>
      </div>
      <div className="rounded-lg bg-v2-surface p-3">
        <ClearGrid columns={columns} pastCount={pastCount} />
      </div>
    </section>
  );
}
