import { BoltIcon } from "@heroicons/react/16/solid";
import { ExclamationTriangleIcon } from "@heroicons/react/20/solid";
import { useRef, useState } from "react";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { HoverTooltip } from "~/components/primitives";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  formatPlannerPeriodPoint,
  formatPlannerPeriodRangeParts,
  getPlannerEventScheduleGroupsForDate,
  type PlannerCalendarDay,
  type PlannerCalendarStrip,
  type PlannerDayResources,
  type PlannerPeriod,
  type PlannerRaidScheduleFact,
  type PlannerWeekLayout,
  plannerPeriodRangeLabel,
} from "~/domain/integrated-planner";
import { PYROXENE_RESOURCE_UIDS } from "~/domain/pyroxene-sources";
import { formatInstant, getInstantTime } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { resourceImageUrl } from "~/models/assets";
import StudentPortrait from "~/components/primitives/StudentPortrait";
import {
  hasPlannerPlanMark,
  type PlannerPlanMarkState,
  PlannerPlanMarks,
  plannerPlanMarkLabels,
  plannerPlanMarkState,
} from "./PlannerPlanMarks";
import { calendarViewMessages, plannerCalendarMessages } from "./planner-calendar-messages";

export type PlannerForecastStatus = "ready" | "pending" | "input-needed" | "unavailable";

export const RESOURCE_PRESENTATION = {
  pyroxene: { label: "청휘석", uid: PYROXENE_RESOURCE_UIDS.pyroxene, imageType: "currency" },
  oneTimeTicket: { label: "1회 모집 티켓", uid: PYROXENE_RESOURCE_UIDS.oneTimeTicket, imageType: "item" },
  tenTimeTicket: { label: "10회 모집 티켓", uid: PYROXENE_RESOURCE_UIDS.tenTimeTicket, imageType: "item" },
} as const;

const resourceLabels = defineMessages({
  ko: {
    pyroxene: RESOURCE_PRESENTATION.pyroxene.label,
    oneTimeTicket: RESOURCE_PRESENTATION.oneTimeTicket.label,
    tenTimeTicket: RESOURCE_PRESENTATION.tenTimeTicket.label,
  },
  en: { pyroxene: "Pyroxenes", oneTimeTicket: "1-Recruitment Ticket", tenTimeTicket: "10-Recruitment Ticket" },
});

export function resourceLabel(key: keyof typeof RESOURCE_PRESENTATION, language: SiteLanguage): string {
  return resourceLabels[language][key];
}

export function formatSignedQuantity(quantity: number): string {
  if (quantity === 0) return "0";
  const sign = quantity > 0 ? "+" : "−";
  return `${sign}${new Intl.NumberFormat("ko-KR").format(Math.abs(quantity))}`;
}

export function formatCompactSignedQuantity(quantity: number, language: SiteLanguage = "ko"): string {
  if (Math.abs(quantity) < 10_000) return formatSignedQuantity(quantity);
  const sign = quantity > 0 ? "+" : "−";
  const compactValue = new Intl.NumberFormat(NUMBER_LOCALES[language], {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Math.abs(quantity));
  return `${sign}${compactValue}`;
}

export function DailyResourceChanges({
  changes,
  compact = false,
}: {
  changes: PlannerDayResources["changes"];
  compact?: boolean;
}) {
  const language = useSiteLanguage();
  if (changes.length === 0) return null;
  return (
    <div
      className={
        compact ? "flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 text-xs" : "flex flex-wrap items-center gap-2"
      }
    >
      {changes.map(({ key, quantity }) => {
        const resource = RESOURCE_PRESENTATION[key];
        return (
          <span
            key={key}
            className="inline-flex min-w-0 items-center gap-0.5 whitespace-nowrap"
            title={resourceLabel(key, language)}
          >
            <img
              src={resourceImageUrl(resource.imageType, resource.uid)}
              alt={resourceLabel(key, language)}
              className={compact ? "size-4 shrink-0 object-contain" : "size-5 shrink-0 object-contain"}
              loading="lazy"
            />
            <span className="tabular-nums text-xs leading-none">{formatSignedQuantity(quantity)}</span>
          </span>
        );
      })}
    </div>
  );
}

const ENGLISH_SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Keeps a start marker's left rule visually separate from a strip that ends right before it. */
const START_MARKER_GAP_PX = 3;

function formatDate(dateKey: string, language: SiteLanguage): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat(language === "en" ? "en-US" : "ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatShortDate(dateKey: string): string {
  const [, month, day] = dateKey.split("-");
  return `${Number(month)}/${Number(day)}`;
}

function plannerRunTypeLabel(period: PlannerPeriod, language: SiteLanguage): string | null {
  const { runTypes } = plannerCalendarMessages[language];
  if (period.runType === "first" || period.runType === "rerun" || period.runType === "permanent") {
    return runTypes[period.runType];
  }
  return null;
}

function plannerRaidTypeLabel(period: PlannerPeriod, language: SiteLanguage): string {
  const { raidTypes } = plannerCalendarMessages[language];
  return period.raidType === "elimination" ? raidTypes.elimination : raidTypes.totalAssault;
}

function calendarStripKindLabel(strip: PlannerCalendarStrip, language: SiteLanguage): string | null {
  if (strip.kind === "recruitment") return plannerCalendarMessages[language].recruitment;
  if (strip.kind === "raid") return plannerRaidTypeLabel(strip.period, language);
  return plannerRunTypeLabel(strip.period, language);
}

function stripClasses(timingStatus: PlannerCalendarStrip["timingStatus"]): string {
  return timingStatus === "exact" ? "" : "ring-1 ring-inset ring-amber-500/50";
}

function PlannerResourceSlot({ changes, stale }: { changes: PlannerDayResources["changes"]; stale: boolean }) {
  const language = useSiteLanguage();
  if (changes.length === 0) {
    return (
      <div
        data-planner-resource-slot="true"
        aria-busy={stale || undefined}
        className="hidden overflow-visible sm:grid sm:h-[34px] sm:grid-cols-2 sm:grid-rows-2"
      />
    );
  }

  const valueFor = (key: keyof typeof RESOURCE_PRESENTATION) => changes.find((change) => change.key === key)?.quantity;
  const renderResource = (key: keyof typeof RESOURCE_PRESENTATION, placement: string) => {
    const quantity = valueFor(key);
    if (quantity === undefined) return null;
    const resource = RESOURCE_PRESENTATION[key];
    return (
      <span
        key={key}
        className={`flex min-w-0 items-center justify-start gap-0.5 whitespace-nowrap ${placement}`}
      >
        <img
          src={resourceImageUrl(resource.imageType, resource.uid)}
          alt={resourceLabel(key, language)}
          title={resourceLabel(key, language)}
          className="size-3.5 shrink-0 object-contain sm:size-4"
          loading="lazy"
        />
        <span className="tabular-nums text-[10px] leading-none sm:text-xs">
          <span className="max-[380px]:hidden">{formatSignedQuantity(quantity)}</span>
          <span className="hidden max-[380px]:inline">{formatCompactSignedQuantity(quantity, language)}</span>
        </span>
      </span>
    );
  };

  return (
    <div
      data-planner-resource-slot="true"
      aria-busy={stale || undefined}
      className={`mt-1 flex flex-col items-start gap-y-0.5 overflow-visible px-0.5 sm:mt-0 sm:grid sm:h-[34px] sm:grid-cols-2 sm:grid-rows-2 sm:gap-y-0 sm:px-0 ${stale ? "opacity-40" : ""}`}
    >
      {renderResource("pyroxene", "col-span-2 row-start-1")}
      {renderResource("oneTimeTicket", "col-span-2 row-start-2 sm:col-span-1")}
      {renderResource("tenTimeTicket", "col-span-2 row-start-3 sm:col-span-1 sm:row-start-2")}
    </div>
  );
}

function uniqueStudents(periods: readonly PlannerPeriod[]) {
  const students = periods.flatMap((period) => period.allRecruitmentStudents ?? period.students ?? []);
  return students.filter((student, index) => students.findIndex((other) => other.uid === student.uid) === index);
}

function PlannerRecruitmentAvatars({ students }: { students: ReturnType<typeof uniqueStudents> }) {
  if (students.length === 0) return null;
  const visibleStudents = students.length <= 4 ? students : students.slice(0, 3);
  return (
    <span className="inline-flex shrink-0 items-center pl-0.5">
      {visibleStudents.map((student, index) => (
        <HoverTooltip
          key={student.uid}
          content={<ForeignText>{student.name}</ForeignText>}
          className={`inline-flex shrink-0 ${index > 0 ? "-ml-1.5" : ""}`}
        >
          <StudentPortrait
            uid={student.uid}
            imageUid={student.imageUid}
            alt={student.name}
            className="size-5 shrink-0 rounded-full bg-muted object-contain object-top ring-1 ring-card"
            loading="lazy"
          />
        </HoverTooltip>
      ))}
      {students.length > visibleStudents.length ? (
        <span className="ml-1 shrink-0 text-[10px] font-normal text-muted-foreground">
          +{students.length - visibleStudents.length}
        </span>
      ) : null}
    </span>
  );
}

function formatStripInterval(strip: PlannerCalendarStrip, timeZone: string, language: SiteLanguage): string {
  if (strip.timingStatus === "exact" && strip.period.startAt) {
    const parts = formatPlannerPeriodRangeParts(strip.period.startAt, strip.period.endAt, timeZone);
    if (parts) return plannerPeriodRangeLabel(parts);
  }
  return calendarViewMessages[language].fromTo(
    formatDate(strip.period.startDate, language),
    formatDate(strip.period.endDate, language),
  );
}

/**
 * A standalone event strip or start marker leaves the recruitment mark to its own recruitment
 * strip, so a plan with differing event/recruitment periods shows one heart, not two.
 */
function calendarEventPlanMarkState(
  period: PlannerPeriod,
  shopPlannedEventUids: ReadonlySet<string>,
): PlannerPlanMarkState {
  return { ...plannerPlanMarkState(period, shopPlannedEventUids), recruitment: false };
}

function recruitmentStudentsForStrip(strip: PlannerCalendarStrip) {
  if (strip.kind === "combined") return uniqueStudents(strip.recruitmentPeriods);
  if (strip.kind === "recruitment") return uniqueStudents([strip.period]);
  return [];
}

function stripAccessibleName(
  strip: PlannerCalendarStrip,
  timeZone: string,
  planLabels: readonly string[],
  language: SiteLanguage,
): string {
  const words = plannerCalendarMessages[language];
  const t = calendarViewMessages[language];
  const students = recruitmentStudentsForStrip(strip);
  const runType = plannerRunTypeLabel(strip.period, language);
  const name = `${runType ? `${runType} · ` : ""}${strip.period.name}`;
  const title =
    strip.kind === "combined"
      ? `${name} · ${words.recruitment}`
      : strip.kind === "recruitment"
        ? `${words.recruitment} · ${strip.period.name}`
        : strip.kind === "raid"
          ? `${plannerRaidTypeLabel(strip.period, language)} · ${strip.period.name}`
          : name;
  const studentNames =
    students.length > 0 ? ` · ${t.recruitableStudents(students.map(({ name }) => name).join(", "))}` : "";
  const timing = strip.timingStatus === "invalid" ? ` · ${t.unknownPeriod}` : "";
  const continuation = `${strip.continuesBefore ? ` · ${t.continuesBefore}` : ""}${strip.continuesAfter ? ` · ${t.continuesAfter}` : ""}`;
  const plan = planLabels.map((label) => `${label} · `).join("");
  const apPlan = strip.period.isApPlanned ? ` · ${words.apPlan}` : "";
  return `${plan}${title}${apPlan} · ${formatStripInterval(strip, timeZone, language)}${studentNames}${continuation}${timing}`;
}

function visualStripTitle(strip: PlannerCalendarStrip): string | null {
  if (strip.kind === "combined") return strip.period.name;
  return strip.kind === "recruitment" ? null : strip.period.name;
}

function stripStartOrder(strip: PlannerCalendarStrip): number {
  return strip.timingStatus === "exact" && strip.period.startAt
    ? getInstantTime(strip.period.startAt)
    : Date.parse(`${strip.period.startDate}T00:00:00Z`);
}

export default function PlannerCalendarWeek({
  week,
  periods,
  calendarResources,
  forecastStatus,
  hasPreviousCalendarResources,
  weekLayout,
  raidScheduleFacts,
  timeZone,
  todayDateKey,
  selectedDate,
  isFirstWeek,
  isLastWeek,
  onSelectDate,
  onSelectPeriod,
  onTodayCellRef,
  shopPlannedEventUids,
}: {
  week: PlannerCalendarDay[];
  periods: PlannerPeriod[];
  calendarResources: Record<string, PlannerDayResources>;
  forecastStatus: PlannerForecastStatus;
  hasPreviousCalendarResources: boolean;
  weekLayout: PlannerWeekLayout;
  raidScheduleFacts: readonly PlannerRaidScheduleFact[];
  timeZone: string;
  todayDateKey: string;
  selectedDate: string | null;
  isFirstWeek: boolean;
  isLastWeek: boolean;
  onSelectDate: (dateKey: string, trigger: HTMLButtonElement) => void;
  onSelectPeriod: (dateKey: string, trigger: HTMLButtonElement, period: PlannerPeriod) => void;
  onTodayCellRef?: (element: HTMLButtonElement | null) => void;
  shopPlannedEventUids: ReadonlySet<string>;
}) {
  const language = useSiteLanguage();
  const words = plannerCalendarMessages[language];
  const t = calendarViewMessages[language];
  const strips: { strip: PlannerCalendarStrip; laneIndex: number }[] = [
    ...weekLayout.eventStrips.map((strip) => ({ strip, laneIndex: strip.track })),
    ...weekLayout.recruitmentStrips.map((strip) => ({ strip, laneIndex: strip.track })),
    ...weekLayout.raidStrips.map((strip) => ({ strip, laneIndex: weekLayout.laneCount + strip.track })),
  ].sort(
    (left, right) =>
      stripStartOrder(left.strip) - stripStartOrder(right.strip) ||
      left.strip.period.name.localeCompare(right.strip.period.name) ||
      left.strip.key.localeCompare(right.strip.key),
  );
  const eventStartMarkers = weekLayout.eventStartMarkers.map((marker) => ({ marker, laneIndex: marker.track }));
  const weekLabel = t.weekLabel(formatDate(week[0].dateKey, language), formatDate(week[6].dateKey, language));
  const gridTemplateRows =
    weekLayout.laneCount + weekLayout.raidLaneCount > 0
      ? `minmax(40px, auto) repeat(${weekLayout.laneCount + weekLayout.raidLaneCount}, 28px)`
      : "minmax(40px, auto)";
  const boundaryClasses = [
    "relative grid grid-cols-7 border-x border-border/70 max-sm:border-x-0",
    isFirstWeek ? "border-t-2" : "border-t",
    isLastWeek ? "border-b-2" : "",
  ].join(" ");
  const laneRows = Array.from({ length: weekLayout.laneCount + weekLayout.raidLaneCount }, (_, index) => ({
    key: index,
    gridRow: index + 2,
  }));

  // The date button stays in row 1 so its content keeps sizing that row; a hidden hit area below it
  // extends the click target through the strip lanes, and hover state shades the whole column.
  const dayButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);

  return (
    <section aria-label={weekLabel} className={boundaryClasses} style={{ gridTemplateRows }}>
      {week.map((day, index) => (
        <div
          key={`background:${day.dateKey}`}
          aria-hidden="true"
          className={`pointer-events-none relative z-0 ${index < 6 ? "border-r border-border/70" : ""} ${
            day.inMonth ? "bg-card" : "bg-muted/30"
          }`}
          style={{ gridColumn: index + 1, gridRow: "1 / -1" }}
        >
          {selectedDate === day.dateKey ? <span className="absolute inset-0 bg-primary/7" /> : null}
          {hoveredDateKey === day.dateKey ? <span className="absolute inset-0 bg-muted/60" /> : null}
        </div>
      ))}
      {laneRows.length > 0
        ? week.map((day, index) => (
            <button
              key={`hit-area:${day.dateKey}`}
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              className="relative z-10 cursor-pointer bg-transparent"
              style={{ gridColumn: index + 1, gridRow: "2 / -1" }}
              onClick={() => dayButtonRefs.current[index]?.click()}
              onPointerEnter={() => setHoveredDateKey(day.dateKey)}
              onPointerLeave={() => setHoveredDateKey(null)}
            />
          ))
        : null}
      {week.map((day, index) => {
        const daySummary = calendarResources[day.dateKey];
        const isToday = day.inMonth && day.dateKey === todayDateKey;
        const isSelected = selectedDate === day.dateKey;
        const scheduleGroups = getPlannerEventScheduleGroupsForDate(periods, day.dateKey, todayDateKey);
        const eventDescriptions = scheduleGroups.flatMap(({ group, isPlanned, recruitmentPeriods }) => {
          const raidPeriod = group.periods.find((period) => period.kind === "raid");
          if (raidPeriod) return [`${plannerRaidTypeLabel(raidPeriod, language)} · ${group.name}`];
          const eventPeriod = group.periods.find((period) => period.kind === "event");
          const eventPlanLabels = plannerPlanMarkLabels(
            eventPeriod
              ? calendarEventPlanMarkState(eventPeriod, shopPlannedEventUids)
              : { recruitment: isPlanned, shop: false },
            language,
          );
          return [
            [group.name, ...eventPlanLabels].join(" · "),
            ...recruitmentPeriods.map((period) =>
              period.isPlanned ? `${words.recruitment} · ${words.recruitmentPlan}` : words.recruitment,
            ),
          ];
        });
        const describedRaidUids = new Set(
          scheduleGroups.flatMap(({ group }) =>
            group.periods.flatMap((period) => (period.kind === "raid" && period.raidUid ? [period.raidUid] : [])),
          ),
        );
        const raidFactDescriptions = raidScheduleFacts
          .filter((fact) => formatInstant(fact.at, { timeZone, format: "YYYY-MM-DD" }) === day.dateKey)
          .flatMap((fact) => {
            if (describedRaidUids.has(fact.raidUid)) return [];
            const raid = periods.find((period) => period.kind === "raid" && period.raidUid === fact.raidUid);
            if (!raid) return [];
            const factLabel =
              fact.kind === "raid-reward"
                ? words.rewardAt(formatPlannerPeriodPoint(fact.at, timeZone))
                : words.ticketExpiresAt(formatPlannerPeriodPoint(fact.at, timeZone));
            return [`${plannerRaidTypeLabel(raid, language)} · ${raid.name}, ${factLabel}`];
          });
        const accessibleSummary = [
          formatDate(day.dateKey, language),
          ...eventDescriptions,
          ...raidFactDescriptions,
          ...(daySummary?.changes.map(
            ({ key, quantity }) => `${resourceLabel(key, language)} ${formatSignedQuantity(quantity)}`,
          ) ?? []),
          ...(forecastStatus === "pending" && hasPreviousCalendarResources ? [words.calculating] : []),
        ].join(", ");
        return (
          <button
            key={day.dateKey}
            ref={(element) => {
              dayButtonRefs.current[index] = element;
              if (isToday) onTodayCellRef?.(element);
            }}
            type="button"
            aria-label={t.viewSchedule(accessibleSummary)}
            aria-current={isToday ? "date" : undefined}
            aria-pressed={selectedDate === day.dateKey}
            className={`relative z-10 flex h-auto min-h-10 min-w-0 cursor-pointer flex-col items-stretch justify-start bg-transparent px-2 py-0 text-left text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 max-sm:min-h-11 max-sm:px-0 ${
              day.inMonth ? "" : "text-muted-foreground"
            }`}
            style={{ gridColumn: index + 1, gridRow: 1 }}
            onPointerEnter={() => setHoveredDateKey(day.dateKey)}
            onPointerLeave={() => setHoveredDateKey(null)}
            onClick={(event) => onSelectDate(day.dateKey, event.currentTarget)}
          >
            <span className="flex w-full items-center justify-end gap-1 whitespace-nowrap px-1.5 pt-1.5 text-xs leading-none tabular-nums">
              {day.dateKey.endsWith("-01") ? (
                <span className="whitespace-nowrap font-semibold max-sm:text-[11px]">
                  {language === "en"
                    ? ENGLISH_SHORT_MONTHS[Number(day.dateKey.slice(5, 7)) - 1]
                    : `${Number(day.dateKey.slice(5, 7))}월`}
                </span>
              ) : null}
              <span
                className={
                  isToday
                    ? "grid size-5 place-items-center rounded-full bg-primary font-semibold text-primary-foreground ring-2 ring-primary/30"
                    : isSelected
                      ? "grid size-5 place-items-center rounded-full font-semibold text-primary ring-[1.5px] ring-primary"
                      : "grid size-5 place-items-center"
                }
              >
                {Number(day.dateKey.slice(-2))}
              </span>
            </span>
            <PlannerResourceSlot
              changes={daySummary?.changes ?? []}
              stale={forecastStatus === "pending" && hasPreviousCalendarResources}
            />
          </button>
        );
      })}
      {laneRows.map(({ key, gridRow }) => (
        <div
          key={`lane:${key}`}
          className="pointer-events-none relative col-span-7 h-7"
          style={{ gridColumn: "1 / -1", gridRow }}
        >
          {strips
            .filter(({ laneIndex }) => laneIndex === gridRow - 2)
            .map(({ strip }) => {
              const students = recruitmentStudentsForStrip(strip);
              const planMarks =
                strip.kind === "event"
                  ? calendarEventPlanMarkState(strip.period, shopPlannedEventUids)
                  : plannerPlanMarkState(strip.period, shopPlannedEventUids);
              const isPlanned = hasPlannerPlanMark(planMarks) || strip.period.isApPlanned === true;
              const accessibleName = stripAccessibleName(
                strip,
                timeZone,
                plannerPlanMarkLabels(planMarks, language),
                language,
              );
              const kindLabel = calendarStripKindLabel(strip, language);
              const visualTitle = visualStripTitle(strip);
              const hideStripTextOnMobile = strip.widthPercent < 30;
              const hideKindLabelOnMobile = hideStripTextOnMobile && visualTitle !== null;
              // 짧은 띠에서는 제목이 0px까지 줄지 않도록 종류 라벨이 먼저 줄어들 수 있게 둡니다.
              const kindLabelClasses = isPlanned
                ? "min-w-0 shrink truncate font-normal text-foreground/70"
                : "min-w-0 shrink truncate font-normal text-muted-foreground/80";
              const endsThisWeek = strip.period.endDate >= week[0].dateKey && strip.period.endDate <= week[6].dateKey;
              const compactEndLabel = strip.widthPercent >= 28;
              return (
                <button
                  key={`${strip.key}:${week[0].dateKey}`}
                  type="button"
                  aria-label={accessibleName}
                  title={accessibleName}
                  className={`pointer-events-auto absolute inset-y-0.5 z-10 flex min-h-6 min-w-6 cursor-pointer flex-nowrap content-center items-center gap-1 overflow-hidden rounded-sm border px-1.5 py-0.5 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
                    isPlanned
                      ? "border-transparent bg-muted font-semibold text-foreground hover:bg-muted/80"
                      : "border-border bg-transparent font-normal text-foreground hover:bg-muted/50"
                  } ${
                    strip.continuesBefore ? "rounded-l-none" : ""
                  } ${strip.continuesAfter ? "rounded-r-none" : ""} ${hideStripTextOnMobile ? "max-sm:px-[3px] max-sm:gap-0.5" : ""} ${stripClasses(strip.timingStatus)}`}
                  style={{ left: `${strip.leftPercent}%`, width: `${strip.widthPercent}%` }}
                  onClick={(event) => {
                    const dateKey = strip.period.startDate < week[0].dateKey ? week[0].dateKey : strip.period.startDate;
                    onSelectPeriod(dateKey, event.currentTarget, strip.period);
                  }}
                >
                  {strip.continuesBefore ? <span aria-hidden="true">←</span> : null}
                  <PlannerPlanMarks state={planMarks} />
                  {kindLabel ? (
                    <span className={`${kindLabelClasses} ${hideKindLabelOnMobile ? "max-sm:hidden" : ""}`}>
                      {kindLabel}
                    </span>
                  ) : null}
                  {visualTitle ? (
                    <span className="min-w-[2.5em] flex-[0_1_auto] truncate">
                      <ForeignText>{visualTitle}</ForeignText>
                    </span>
                  ) : null}
                  {strip.period.isApPlanned ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-sm bg-green-500/10 px-1 text-xs font-medium text-green-600 max-sm:bg-transparent max-sm:px-0">
                      <BoltIcon aria-hidden="true" className="size-2.5" />
                      <span className={hideStripTextOnMobile ? "max-sm:hidden" : ""}>AP</span>
                    </span>
                  ) : null}
                  {students.length > 0 ? <PlannerRecruitmentAvatars students={students} /> : null}
                  {strip.timingStatus !== "exact" ? (
                    <ExclamationTriangleIcon
                      className="size-3.5 shrink-0 text-amber-700 dark:text-amber-300"
                      aria-hidden="true"
                    />
                  ) : null}
                  {strip.continuesAfter ? (
                    <span className="ml-auto shrink-0" aria-hidden="true">
                      →
                    </span>
                  ) : null}
                  {endsThisWeek && !hideStripTextOnMobile ? (
                    <span className="ml-auto flex shrink-0 items-center gap-1 text-[10px] font-normal opacity-75">
                      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                      {compactEndLabel ? <span>{formatShortDate(strip.period.endDate)}</span> : null}
                    </span>
                  ) : null}
                </button>
              );
            })}
          {eventStartMarkers
            .filter(({ laneIndex }) => laneIndex === gridRow - 2)
            .map(({ marker }) => {
              const runType = plannerRunTypeLabel(marker.period, language);
              const label = `${runType ? `${runType} · ` : ""}${marker.period.name}`;
              const startsAt = marker.period.startAt ? formatPlannerPeriodPoint(marker.period.startAt, timeZone) : null;
              const planMarks = calendarEventPlanMarkState(marker.period, shopPlannedEventUids);
              const isPlanned = hasPlannerPlanMark(planMarks) || marker.period.isApPlanned === true;
              const planPrefix = plannerPlanMarkLabels(planMarks, language)
                .map((planLabel) => `${planLabel} · `)
                .join("");
              const accessibleName = `${planPrefix}${label}${startsAt ? `, ${t.startsAt(startsAt)}` : ""}`;
              return (
                <button
                  key={`${marker.key}:${week[0].dateKey}`}
                  type="button"
                  aria-label={accessibleName}
                  title={accessibleName}
                  className={`pointer-events-auto absolute inset-y-0.5 z-10 flex min-w-0 cursor-pointer items-center gap-1 overflow-hidden border-l-2 px-1 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
                    isPlanned
                      ? "border-foreground font-semibold text-foreground"
                      : "border-muted-foreground/50 font-normal text-foreground hover:bg-muted/50"
                  }`}
                  style={{
                    left: `calc(${marker.leftPercent}% + ${START_MARKER_GAP_PX}px)`,
                    width: `calc(${marker.widthPercent}% - ${START_MARKER_GAP_PX}px)`,
                  }}
                  onClick={(event) => onSelectPeriod(marker.period.startDate, event.currentTarget, marker.period)}
                >
                  <PlannerPlanMarks state={planMarks} />
                  {runType ? (
                    <span
                      className={
                        isPlanned
                          ? "min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-normal text-foreground/70"
                          : "min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-normal text-muted-foreground/80"
                      }
                    >
                      {runType} ·
                    </span>
                  ) : null}
                  <span className="min-w-0 truncate">
                    <ForeignText>{marker.period.name}</ForeignText>
                  </span>
                  {marker.period.isApPlanned ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-sm bg-green-500/10 px-1 text-xs font-medium text-green-600">
                      <BoltIcon aria-hidden="true" className="size-2.5" />
                      AP
                    </span>
                  ) : null}
                </button>
              );
            })}
        </div>
      ))}
      {week.map((day, index) =>
        day.dateKey < todayDateKey ? (
          <div
            key={`past-date-dimming:${day.dateKey}`}
            aria-hidden="true"
            className="pointer-events-none relative z-20 bg-background/50"
            style={{ gridColumn: index + 1, gridRow: "1 / -1" }}
          />
        ) : null,
      )}
    </section>
  );
}
