import { ChevronDownIcon, ChevronRightIcon } from "@heroicons/react/16/solid";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { DefenseTypeLabel } from "~/components/v2/features/raid-records/RaidRecordBits";
import { RoundStudentImage } from "~/components/v2/features/students/RoundStudentImage";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import {
  aggregateStudentUsage,
  formatUsageRate,
  RAID_PORTAL_DEFENSE_TYPES,
  type RaidPortalBattle,
  type RaidPortalRaidType,
  type RaidPortalSeason,
  type RaidPortalStudentRole,
  type RaidPortalUsageColumn,
  type RaidPortalUsagePeriod,
  type RaidPortalUsageRow,
  selectUsageColumns,
  sortUsageRows,
  usageHeatLevel,
} from "~/domain/raid-portal";
import { formatInstant } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import type { RaidPortalStudent } from "~/views/raid-portal";
import {
  BossThumb,
  bossLabel,
  DefenseMarks,
  defenseName,
  formatMonthDay,
  isKnownDefense,
  seasonName,
} from "./raid-portal-parts";

const PAGE_SIZE = 10;
const DETAIL_SEASON_CAP = 15;

const PERIODS: RaidPortalUsagePeriod[] = ["next", "6m", "1y", "2y"];
const TYPES: RaidPortalRaidType[] = ["total_assault", "elimination"];
const ROLES: RaidPortalStudentRole[] = ["striker", "special"];

const messages = defineMessages({
  ko: {
    title: "학생 출전율",
    periods: { next: "다가오는 시즌", "6m": "최근 6개월", "1y": "최근 1년", "2y": "최근 2년" },
    all: "전체",
    period: "기간",
    type: "종류",
    role: "역할",
    defenseType: "방어 타입",
    allDefenses: "방어 전체",
    unknownStudent: "학생 정보 확인 불가",
    fullName: (name: string, variant: string) => `${name}(${variant})`,
    forecast: "일정 예상",
    student: "학생",
    average: "평균",
    averageOf: (rate: string) => `평균 ${rate}`,
    notUsed: "출전 없음",
    moreSeasons: (count: number) => `나머지 ${count}개 시즌 보기`,
    studentDetails: "학생 정보",
    sort: "정렬",
    byAverage: "평균 출전율순",
    bySeason: (date: string, boss: string, type: string) => `${date} ${boss} · ${type} 출전율순`,
    year: (year: string) => `${year}년`,
    basis: (count: number, range: string) => `${count}개 시즌${range} · 플래티넘 기준`,
    upcomingBasis: (count: number) => `다가오는 ${count}개 시즌 · 플래티넘 기준`,
    empty: "조건에 맞는 시즌이 없어요",
    usedSeasons: (used: number, count: number) => `${used}/${count}개 시즌 출전`,
    more: (rest: number) => `더 보기 (${rest.toLocaleString("ko-KR")})`,
  },
  en: {
    title: "Student Usage Rate",
    periods: { next: "Upcoming", "6m": "6 Months", "1y": "1 Year", "2y": "2 Years" },
    all: "All",
    period: "Period",
    type: "Type",
    role: "Role",
    defenseType: "Defense Type",
    allDefenses: "All Defenses",
    unknownStudent: "Unknown student",
    fullName: (name: string, variant: string) => `${name} (${variant})`,
    forecast: "estimated dates",
    student: "Student",
    average: "Average",
    averageOf: (rate: string) => `Avg. ${rate}`,
    notUsed: "Not used",
    moreSeasons: (count: number) => (count === 1 ? "Show 1 more season" : `Show ${count} more seasons`),
    studentDetails: "Student details",
    sort: "Sort",
    byAverage: "Average Usage Rate",
    bySeason: (date: string, boss: string, type: string) => `${date} ${boss} · ${type} Usage Rate`,
    year: (year: string) => year,
    basis: (count: number, range: string) =>
      `${count === 1 ? "1 season" : `${count} seasons`}${range} · Platinum clears`,
    upcomingBasis: (count: number) =>
      `${count === 1 ? "1 upcoming season" : `${count} upcoming seasons`} · Platinum clears`,
    empty: "No seasons match these filters.",
    usedSeasons: (used: number, count: number) => `Used in ${used}/${count} ${count === 1 ? "season" : "seasons"}`,
    more: (rest: number) => `Show more (${rest.toLocaleString("en-US")})`,
  },
});

// Spelled out so Tailwind sees every class.
const HEAT_CLASS = [
  "bg-v2-treasure-heat-0",
  "bg-v2-treasure-heat-1",
  "bg-v2-treasure-heat-2",
  "bg-v2-treasure-heat-3",
  "bg-v2-treasure-heat-4",
  "bg-v2-treasure-heat-5",
] as const;

// How the board fits its seasons: big cells with the boss and the rate, cells with the rate as a number, colour-only
// cells, or a list with a small trend strip per student when even those do not fit.
type BoardMode = "full" | "mid" | "dense" | "list";

const ROW_FIXED_WIDTH = 22 + 220 + 112 + 30;
const BOARD_PADDING = 24;
const PHONE_MAX_WIDTH = 640;

function boardModeFor(boardWidth: number, viewportWidth: number, columnCount: number): BoardMode {
  if (viewportWidth < PHONE_MAX_WIDTH || columnCount <= 0) return "list";
  const available = boardWidth - BOARD_PADDING - ROW_FIXED_WIDTH;
  const width = (available - (columnCount - 1) * 3) / columnCount;
  if (width >= 58) return "full";
  if (width >= 30) return "mid";
  if ((available - (columnCount - 1) * 2) / columnCount >= 11) return "dense";
  return "list";
}

// The list until the first measurement, so the server and the first client render agree and a phone never sees the
// wide board.
function useBoardMode(ref: RefObject<HTMLElement | null>, columnCount: number): BoardMode {
  const [size, setSize] = useState<{ board: number; viewport: number } | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const measure = () => setSize({ board: element.clientWidth, viewport: window.innerWidth });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size ? boardModeFor(size.board, size.viewport, columnCount) : "list";
}

function studentLabel(student: RaidPortalStudent | undefined, language: SiteLanguage) {
  if (!student) return messages[language].unknownStudent;
  const { name, variant } = splitVisibleStudentName(student.name);
  return variant ? messages[language].fullName(name, variant) : name;
}

function yearOf(instant: string, timeZone: string) {
  return formatInstant(instant, { timeZone, format: "YYYY" });
}

function columnTitle(column: RaidPortalUsageColumn, timeZone: string, language: SiteLanguage) {
  const { season } = column;
  const parts = [
    `${formatMonthDay(season.startAt, timeZone)} ${seasonName(season, language)} ${bossLabel(season, language)}`,
    column.battles.map((battle) => defenseName(battle.defenseType, language)).join("·"),
  ];
  if (season.isForecast) parts.push(messages[language].forecast);
  return parts.join(" · ");
}

// A season column never grows past this, so a few seasons keep their cells compact.
const CELL_MAX_WIDTH = 131;

function columnsStyle(count: number, gap: number) {
  return {
    gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
    columnGap: `${gap}px`,
    maxWidth: `${count * CELL_MAX_WIDTH}px`,
  };
}

// The board ends where its last capped column does, so a period with few seasons leaves no empty band to the right.
function boardMaxWidth(mode: BoardMode, count: number) {
  return mode === "list" ? undefined : `${BOARD_PADDING + ROW_FIXED_WIDTH + count * CELL_MAX_WIDTH}px`;
}

// The year and month rows above dense columns: each label spans the columns of its year or month.
function AxisRow({
  columns,
  keyOf,
  labelOf,
  minSpan,
  gap,
}: {
  columns: RaidPortalUsageColumn[];
  keyOf: (column: RaidPortalUsageColumn) => string;
  labelOf: (key: string) => string;
  minSpan: number;
  gap: number;
}) {
  const spans: { key: string; count: number }[] = [];
  for (const column of columns) {
    const key = keyOf(column);
    const last = spans.at(-1);
    if (last && last.key === key) last.count += 1;
    else spans.push({ key, count: 1 });
  }
  return (
    <div aria-hidden="true" className="grid" style={columnsStyle(columns.length, gap)}>
      {spans.map((span) => (
        <span
          key={span.key}
          className="overflow-hidden border-l border-v2-divider pl-0.75 text-[0.625rem] leading-3.5 whitespace-nowrap text-v2-fg-tertiary tabular-nums"
          style={{ gridColumn: `span ${span.count}` }}
        >
          {span.count >= minSpan ? labelOf(span.key) : ""}
        </span>
      ))}
    </div>
  );
}

function BoardHeader({
  columns,
  mode,
  focus,
  onFocus,
}: {
  columns: RaidPortalUsageColumn[];
  mode: Exclude<BoardMode, "list">;
  focus: string | null;
  onFocus: (key: string | null) => void;
}) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const t = messages[language];
  const gap = mode === "dense" ? 2 : 3;
  const yearRow = (
    <AxisRow
      columns={columns}
      keyOf={(column) => yearOf(column.season.startAt, timeZone)}
      labelOf={(key) => key}
      minSpan={mode === "dense" ? 3 : 1}
      gap={gap}
    />
  );
  const monthRow = (
    <AxisRow
      columns={columns}
      keyOf={(column) => formatInstant(column.season.startAt, { timeZone, format: "YYYY-M" })}
      labelOf={(key) => key.split("-")[1] ?? ""}
      minSpan={1}
      gap={gap}
    />
  );
  return (
    <div className="mb-1 grid grid-cols-[1.375rem_minmax(0,13.75rem)_7rem_minmax(0,1fr)] items-end gap-x-2.5 border-b border-v2-divider px-3 pt-1.25 pb-1.5">
      <span />
      <span className="text-xs text-v2-fg-tertiary">{t.student}</span>
      <button
        type="button"
        aria-pressed={focus === null}
        onClick={() => onFocus(null)}
        className={cn(
          "cursor-pointer justify-self-stretch rounded-sm px-1 py-0.5 text-right text-[0.6875rem] text-v2-fg-tertiary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
          focus === null && "font-bold text-v2-fg",
          v2FocusRing,
        )}
      >
        {t.average}
        {focus === null ? " ↓" : ""}
      </button>
      <div className="grid min-w-0 gap-0.5">
        {mode === "mid" ? yearRow : null}
        {mode === "dense" ? (
          <>
            {yearRow}
            {monthRow}
          </>
        ) : null}
        <div className="grid" style={columnsStyle(columns.length, gap)}>
          {columns.map((column) => {
            const pressed = focus === column.season.key;
            const defenseTypes = column.battles.map((battle) => battle.defenseType);
            return (
              <button
                key={column.season.key}
                type="button"
                aria-pressed={pressed}
                lang={column.season.bossNameLanguage}
                title={columnTitle(column, timeZone, language)}
                onClick={() => onFocus(pressed ? null : column.season.key)}
                className={cn(
                  "flex min-w-0 cursor-pointer flex-col items-center gap-0.75 rounded-sm py-0.75 text-[0.625rem] leading-tight text-v2-fg-tertiary tabular-nums hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
                  pressed && "bg-v2-inset font-bold text-v2-fg",
                  v2FocusRing,
                )}
              >
                <span className="sr-only">{columnTitle(column, timeZone, language)}</span>
                {mode === "full" ? (
                  <>
                    <BossThumb bossUid={column.season.bossUid} className="h-8.5 w-[calc(100%-0.375rem)]" />
                    <span aria-hidden="true">
                      {formatMonthDay(column.season.startAt, timeZone)}
                      {pressed ? " ↓" : ""}
                    </span>
                    <span
                      aria-hidden="true"
                      lang={column.season.bossNameLanguage}
                      className={cn(
                        "max-w-[calc(100%-0.25rem)] truncate text-[0.6875rem]",
                        pressed ? "text-v2-fg" : "text-v2-fg-secondary",
                      )}
                    >
                      {bossLabel(column.season, language)}
                    </span>
                    <DefenseMarks defenseTypes={defenseTypes} />
                  </>
                ) : mode === "mid" ? (
                  <>
                    <span aria-hidden="true">
                      {formatMonthDay(column.season.startAt, timeZone)}
                      {pressed ? " ↓" : ""}
                    </span>
                    <DefenseMarks defenseTypes={defenseTypes} />
                  </>
                ) : (
                  <DefenseMarks defenseTypes={defenseTypes} vertical />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function UsageCells({
  row,
  columns,
  mode,
  focus,
}: {
  row: RaidPortalUsageRow;
  columns: RaidPortalUsageColumn[];
  mode: BoardMode;
  focus: string | null;
}) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const gap = mode === "list" ? 1 : mode === "dense" ? 2 : 3;
  return (
    <span
      aria-hidden="true"
      className={cn("grid min-w-0", mode === "list" && "col-[2/-1]")}
      style={
        mode === "list"
          ? { gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`, columnGap: "1px" }
          : columnsStyle(columns.length, gap)
      }
    >
      {columns.map((column) => {
        const usage = row.bySeason[column.season.key];
        const focused = focus === column.season.key;
        const label =
          mode === "full"
            ? usage
              ? formatUsageRate(usage.rate)
              : "–"
            : mode === "mid"
              ? usage
                ? String(Math.round(usage.rate * 100))
                : "–"
              : "";
        return (
          <span
            key={column.season.key}
            lang={column.season.bossNameLanguage}
            title={`${formatMonthDay(column.season.startAt, timeZone)} ${bossLabel(column.season, language)} ${usage ? formatUsageRate(usage.rate) : messages[language].notUsed}`}
            className={cn(
              "flex items-center justify-center overflow-hidden text-[0.6875rem] font-semibold text-v2-fg tabular-nums",
              mode === "list" ? "h-2 rounded-[1px]" : mode === "dense" ? "h-6 rounded-[3px]" : "h-6.5 rounded-sm",
              usage ? HEAT_CLASS[usageHeatLevel(usage.rate)] : "bg-v2-canvas font-normal text-v2-fg-disabled",
              focused &&
                (mode === "list"
                  ? "outline-1 outline-offset-1 outline-v2-fg"
                  : "inset-ring inset-ring-v2-fg-secondary"),
            )}
          >
            {label}
          </span>
        );
      })}
    </span>
  );
}

function RowDetail({
  id,
  row,
  isNext,
  nearestFirst,
  showAll,
  onShowAll,
  mode,
}: {
  id: string;
  row: RaidPortalUsageRow;
  isNext: boolean;
  nearestFirst: RaidPortalUsageColumn[];
  showAll: boolean;
  onShowAll: () => void;
  mode: BoardMode;
}) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const t = messages[language];
  const cap = showAll ? nearestFirst.length : Math.min(nearestFirst.length, DETAIL_SEASON_CAP);
  const rest = nearestFirst.length - cap;
  return (
    <div id={id} className={cn("pt-1.5 pr-3 pb-3", mode === "list" ? "pl-3" : "pl-11")}>
      <ul
        className={cn(
          "grid gap-x-4 gap-y-1",
          mode === "list" ? "grid-cols-1" : "grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]",
        )}
      >
        {nearestFirst.slice(0, cap).map((column) => {
          const usage = row.bySeason[column.season.key];
          return (
            <li
              key={column.season.key}
              className="grid grid-cols-[3.5rem_minmax(0,1fr)] content-start gap-x-2 py-1 text-xs text-v2-fg-secondary"
            >
              <span className="text-v2-fg-tertiary tabular-nums">
                {isNext
                  ? formatMonthDay(column.season.startAt, timeZone)
                  : formatInstant(column.season.startAt, { timeZone, format: "YY.M.D" })}
              </span>
              <span className="truncate">
                {seasonName(column.season, language)}{" "}
                <span lang={column.season.bossNameLanguage}>{bossLabel(column.season, language)}</span>
              </span>
              <span className="col-start-2 flex flex-wrap gap-x-3 tabular-nums">
                {column.battles.map((battle) => {
                  const rate = usage?.byDefense.find((item) => item.defenseType === battle.defenseType)?.rate;
                  return (
                    <span key={battle.defenseType} className="inline-flex items-center">
                      {isKnownDefense(battle.defenseType) ? (
                        <DefenseTypeLabel defenseType={battle.defenseType} />
                      ) : (
                        battle.defenseType
                      )}
                      <span
                        className={cn("ml-1", rate === undefined ? "text-v2-fg-disabled" : "font-semibold text-v2-fg")}
                      >
                        {rate === undefined ? "–" : formatUsageRate(rate)}
                      </span>
                    </span>
                  );
                })}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        {rest > 0 ? (
          <button
            type="button"
            onClick={onShowAll}
            className={v2ButtonClassName({ variant: "link", size: "sm", className: "min-h-0 tabular-nums" })}
          >
            {t.moreSeasons(rest)}
          </button>
        ) : null}
        <Link
          to={`/students/${row.studentUid}`}
          className={v2ButtonClassName({ variant: "link", size: "sm", className: "min-h-0 gap-0.5" })}
        >
          {t.studentDetails}
          <ChevronRightIcon className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

function SortSelect({
  columns,
  focus,
  onFocus,
}: {
  columns: RaidPortalUsageColumn[];
  focus: string | null;
  onFocus: (key: string | null) => void;
}) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const t = messages[language];
  const byYear = new Map<string, RaidPortalUsageColumn[]>();
  for (const column of columns) {
    const year = yearOf(column.season.startAt, timeZone);
    byYear.set(year, [...(byYear.get(year) ?? []), column]);
  }
  return (
    <label className="flex min-w-0 items-center gap-1.5 text-xs text-v2-fg-tertiary max-[639px]:w-full">
      <span className="shrink-0">{t.sort}</span>
      <span className="relative inline-flex min-w-0 max-[639px]:flex-1">
        <select
          value={focus ?? ""}
          onChange={(event) => onFocus(event.currentTarget.value || null)}
          className={cn(
            "min-h-7 w-full max-w-65 min-w-0 appearance-none truncate rounded-md bg-v2-inset py-1 pr-7 pl-2.5 text-xs text-v2-fg hover:bg-v2-filled-hover v2-interaction-transition max-[639px]:max-w-none",
            v2FocusRing,
          )}
        >
          <option value="">{t.byAverage}</option>
          {[...byYear].map(([year, items]) => (
            <optgroup key={year} label={t.year(year)}>
              {items.map((column) => (
                <option key={column.season.key} value={column.season.key} lang={column.season.bossNameLanguage}>
                  {t.bySeason(
                    formatMonthDay(column.season.startAt, timeZone),
                    bossLabel(column.season, language),
                    gameTerms[language].raidType[column.season.raidType],
                  )}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <ChevronDownIcon
          className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-v2-fg-tertiary"
          aria-hidden="true"
        />
      </span>
    </label>
  );
}

function HeatLegend() {
  const t = messages[useSiteLanguage()];
  return (
    <span
      aria-hidden="true"
      className="flex items-center gap-0.75 text-[0.6875rem] whitespace-nowrap text-v2-fg-tertiary tabular-nums"
    >
      <span>0</span>
      {HEAT_CLASS.map((className) => (
        <span key={className} className={cn("h-2 w-3 rounded-xs", className)} />
      ))}
      <span>100%</span>
      <span className="ml-2 h-2 w-3 rounded-xs bg-v2-canvas inset-ring inset-ring-v2-fg-tertiary/50" />
      <span>{t.notUsed}</span>
    </span>
  );
}

type UsageState = {
  period: RaidPortalUsagePeriod;
  raidType: RaidPortalRaidType | null;
  role: RaidPortalStudentRole | null;
  defenseType: string | null;
};

// Student usage across seasons: each season's rate is the share of its platinum clears that used the student, and the
// ranking goes by the mean over the period's seasons or by one season's rate.
export default function RaidPortalStudentUsage({
  seasons,
  battles,
  students,
  now,
}: {
  seasons: RaidPortalSeason[];
  battles: RaidPortalBattle[];
  students: Record<string, RaidPortalStudent>;
  now: string;
}) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const t = messages[language];
  const terms = gameTerms[language];
  const [filter, setFilter] = useState<UsageState>({ period: "1y", raidType: null, role: null, defenseType: null });
  const [focus, setFocus] = useState<string | null>(null);
  const [openUid, setOpenUid] = useState<string | null>(null);
  const [showAllSeasons, setShowAllSeasons] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const boardRef = useRef<HTMLDivElement>(null);

  const columns = useMemo(
    () =>
      selectUsageColumns(
        seasons,
        battles,
        { period: filter.period, raidType: filter.raidType, defenseType: filter.defenseType },
        now,
      ),
    [seasons, battles, filter.period, filter.raidType, filter.defenseType, now],
  );
  const roles = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(students)
          .filter(([, student]) => student.representative)
          .map(([uid, student]) => [uid, student.role]),
      ),
    [students],
  );
  const activeFocus = focus && columns.some((column) => column.season.key === focus) ? focus : null;
  const rows = useMemo(
    () => sortUsageRows(aggregateStudentUsage(columns, roles, filter.role), activeFocus),
    [columns, roles, filter.role, activeFocus],
  );
  const mode = useBoardMode(boardRef, columns.length);

  const updateFilter = (patch: Partial<UsageState>) => {
    setFilter((current) => ({ ...current, ...patch }));
    setOpenUid(null);
    setShowAllSeasons(false);
    setLimit(PAGE_SIZE);
  };

  const count = columns.length;
  const shown = rows.slice(0, limit);
  const maxAverage = Math.max(0, ...rows.map((row) => row.average)) || 1;
  const isNext = filter.period === "next";
  const nearestFirst = isNext ? columns : [...columns].reverse();
  const range =
    count > 0 && !isNext
      ? ` · ${formatInstant(columns[0].season.startAt, { timeZone, format: "YYYY.MM" })} ~ ${formatInstant(columns[count - 1].season.startAt, { timeZone, format: "YYYY.MM" })}`
      : "";
  const basis = isNext ? t.upcomingBasis(count) : t.basis(count, range);
  const periodOptions = PERIODS.map((value) => ({ value, label: t.periods[value] }));
  const typeOptions: { value: "all" | RaidPortalRaidType; label: string }[] = [
    { value: "all", label: t.all },
    ...TYPES.map((value) => ({ value, label: terms.raidType[value] })),
  ];
  const roleOptions: { value: "all" | RaidPortalStudentRole; label: string }[] = [
    { value: "all", label: t.all },
    ...ROLES.map((value) => ({ value, label: terms.role[value] })),
  ];
  const listEdge = (column: RaidPortalUsageColumn) =>
    isNext
      ? formatMonthDay(column.season.startAt, timeZone)
      : formatInstant(column.season.startAt, { timeZone, format: "YYYY.MM" });

  return (
    <section aria-labelledby="raid-portal-usage-title">
      <h2 id="raid-portal-usage-title" className="mb-2.5 text-base font-semibold text-v2-fg">
        {t.title}
      </h2>
      <div className="mb-3 flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <SegmentedControl
          label={t.period}
          options={periodOptions}
          value={filter.period}
          onChange={(period) => updateFilter({ period })}
        />
        <SegmentedControl
          label={t.type}
          options={typeOptions}
          value={filter.raidType ?? "all"}
          onChange={(value) => updateFilter({ raidType: value === "all" ? null : value })}
        />
        <SegmentedControl
          label={t.role}
          options={roleOptions}
          value={filter.role ?? "all"}
          onChange={(value) => updateFilter({ role: value === "all" ? null : value })}
        />
        <fieldset aria-label={t.defenseType} className="m-0 flex min-w-0 flex-wrap items-center gap-1 border-0 p-0">
          <ToggleChip pressed={filter.defenseType === null} onPressedChange={() => updateFilter({ defenseType: null })}>
            {t.allDefenses}
          </ToggleChip>
          {RAID_PORTAL_DEFENSE_TYPES.map((defenseType) => (
            <ToggleChip
              key={defenseType}
              pressed={filter.defenseType === defenseType}
              onPressedChange={(pressed) => updateFilter({ defenseType: pressed ? defenseType : null })}
            >
              <DefenseTypeLabel defenseType={defenseType} />
            </ToggleChip>
          ))}
        </fieldset>
      </div>

      <div ref={boardRef}>
        {count === 0 ? (
          <p className="rounded-lg bg-v2-surface px-3 py-6 text-center text-[0.8125rem] text-v2-fg-tertiary">
            {t.empty}
          </p>
        ) : (
          <>
            <div
              className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5"
              style={{ maxWidth: boardMaxWidth(mode, count) }}
            >
              <span className="text-xs text-v2-fg-tertiary tabular-nums">{basis}</span>
              <span className="flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-1.5 max-[639px]:w-full">
                {mode === "list" ? null : <HeatLegend />}
                <SortSelect columns={columns} focus={activeFocus} onFocus={setFocus} />
              </span>
            </div>
            <div
              className="rounded-lg bg-v2-surface py-1.5"
              style={{ maxWidth: boardMaxWidth(mode, count) }}
              data-mode={mode}
              data-columns={count}
            >
              {mode === "list" ? (
                <div
                  aria-hidden="true"
                  className="flex justify-between gap-2 pt-0.5 pr-3 pb-1 pl-11 text-[0.6875rem] text-v2-fg-tertiary tabular-nums"
                >
                  <span>{listEdge(columns[0])}</span>
                  <span>{count > 1 ? listEdge(columns[count - 1]) : ""}</span>
                </div>
              ) : (
                <BoardHeader columns={columns} mode={mode} focus={activeFocus} onFocus={setFocus} />
              )}
              <ol>
                {shown.map((row, index) => {
                  const open = openUid === row.studentUid;
                  const detailId = `raid-portal-usage-${row.studentUid}`;
                  const student = students[row.studentUid];
                  const focusUsage = activeFocus ? row.bySeason[activeFocus] : null;
                  const listFocus = activeFocus !== null && mode === "list";
                  return (
                    <li key={row.studentUid}>
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={detailId}
                        onClick={() => {
                          setOpenUid(open ? null : row.studentUid);
                          setShowAllSeasons(false);
                        }}
                        className={cn(
                          "grid w-full cursor-pointer items-center gap-x-2.5 px-3 py-1.25 text-left hover:bg-v2-hover v2-interaction-transition",
                          mode === "list"
                            ? "grid-cols-[1.375rem_minmax(0,1fr)_auto] gap-y-1.25"
                            : "grid-cols-[1.375rem_minmax(0,13.75rem)_7rem_minmax(0,1fr)]",
                          v2FocusRing,
                        )}
                      >
                        <span className="text-center text-xs font-semibold text-v2-fg-tertiary tabular-nums">
                          {index + 1}
                        </span>
                        <span className="flex min-w-0 items-center gap-2">
                          <RoundStudentImage studentUid={row.studentUid} size="md" />
                          <span className="block min-w-0">
                            <span
                              lang={student?.nameLanguage}
                              className="block truncate text-[0.8125rem] font-semibold text-v2-fg"
                            >
                              {studentLabel(student, language)}
                            </span>
                            <span className="block text-[0.6875rem] whitespace-nowrap text-v2-fg-tertiary tabular-nums">
                              {t.usedSeasons(row.usedSeasonCount, count)}
                            </span>
                          </span>
                        </span>
                        <span
                          className={cn(
                            "grid items-center gap-2",
                            mode === "list" ? "grid-cols-1" : "grid-cols-[minmax(0,1fr)_2.5rem]",
                          )}
                        >
                          {mode === "list" ? null : (
                            <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-v2-inset">
                              <span
                                className="block h-full rounded-full bg-v2-accent"
                                style={{ width: `${Math.min(100, (row.average / maxAverage) * 100)}%` }}
                              />
                            </span>
                          )}
                          <span className="text-right text-[0.8125rem] font-semibold text-v2-fg tabular-nums">
                            {listFocus
                              ? focusUsage
                                ? formatUsageRate(focusUsage.rate)
                                : "–"
                              : formatUsageRate(row.average)}
                            {listFocus ? (
                              <span className="block text-[0.6875rem] font-normal text-v2-fg-tertiary">
                                {t.averageOf(formatUsageRate(row.average))}
                              </span>
                            ) : null}
                          </span>
                        </span>
                        <UsageCells row={row} columns={columns} mode={mode} focus={activeFocus} />
                      </button>
                      {open ? (
                        <RowDetail
                          id={detailId}
                          row={row}
                          isNext={isNext}
                          nearestFirst={nearestFirst}
                          showAll={showAllSeasons}
                          onShowAll={() => setShowAllSeasons(true)}
                          mode={mode}
                        />
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            </div>
            {rows.length > shown.length ? (
              <button
                type="button"
                onClick={() => setLimit((current) => current + PAGE_SIZE)}
                style={{ maxWidth: boardMaxWidth(mode, count) }}
                className={v2ButtonClassName({
                  variant: "secondary",
                  className: "mt-2 w-full text-v2-fg-secondary tabular-nums",
                })}
              >
                {t.more(rows.length - shown.length)}
              </button>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
