import { ArrowLeftIcon, ArrowPathIcon, QuestionMarkCircleIcon } from "@heroicons/react/24/outline";
import { useEffect, useMemo, useRef, useState } from "react";
import { PyroxeneCalculationMethodContent } from "~/components/features/futures";
import { BottomSheet, Button } from "~/components/primitives";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { EventShopState } from "~/domain/event-shop-state";
import { isDefaultEventShopState } from "~/domain/guest-event-shop-planner";
import type {
  PlannerDayResources,
  PlannerMonthLayout,
  PlannerPeriod,
  PlannerRaidScheduleFact,
} from "~/domain/integrated-planner";
import {
  attributePlannerDateResources,
  buildPlannerMonthLayout,
  buildPlannerRecruitmentCandidatesForDate,
  getPlannerDateScheduleForDate,
  getPlannerReadOnlyBuySources,
  getPlannerUnmatchedEventRewardLabel,
  shiftPlannerMonth,
} from "~/domain/integrated-planner";
import type { PyroxeneCalculationAssumptions as PyroxeneCalculationAssumptionsData } from "~/domain/pyroxene-assumptions";
import { pyroxeneDescriptionText } from "~/domain/pyroxene-text";
import type { SiteLanguage } from "~/lib/site-language";
import { messages as calendarViewMessages } from "~/messages/planner/calendar-view";
import { messages as plannerCalendarMessages } from "~/messages/planner/planner-calendar";
import PlannerCalendarWeek, { DailyResourceChanges, type PlannerForecastStatus } from "./PlannerCalendarWeek";
import PlannerDateScheduleRow from "./PlannerDateScheduleRow";
import PlannerMonthHeader from "./PlannerMonthHeader";
import PlannerQuickEdit, { type PlannerQuickEditEntry, type PlannerQuickEditKind } from "./PlannerQuickEdit";
import PlannerRecruitmentEditor, {
  type PlannerRecruitmentSavedState,
  type PlannerRecruitmentSaveInput,
  type PlannerRecruitmentSaveResult,
} from "./PlannerRecruitmentEditor";

export type PlannerCalendarShopPlan = {
  timelineUid: string;
  shopStateUid: string | null;
  name: string;
  startAt: string | null;
  endAt: string | null;
  startDate: string | null;
  endDate: string | null;
  state: EventShopState | null;
  defaultState: EventShopState | null;
};

type PlannerCalendarProps = {
  month: string;
  onMonthChange: (month: string) => void;
  todayDateKey: string;
  periods: PlannerPeriod[];
  scheduleAvailability: { dateFacts: boolean; ongoing: boolean };
  calendarResources: Record<string, PlannerDayResources>;
  raidScheduleFacts: readonly PlannerRaidScheduleFact[];
  pyroxeneAssumptions: PyroxeneCalculationAssumptionsData | null;
  forecastStatus: PlannerForecastStatus;
  statusMessages: string[];
  legacyConflictNotice: { to?: string } | null;
  progressMessages: string[];
  isSignedIn: boolean;
  timeZone: string;
  oneOffEntries: PlannerQuickEditEntry[];
  guestStorageStatus: "ready" | "memory" | "conflict" | "corrupt" | "unavailable" | "loading";
  recruitmentSavedStates: PlannerRecruitmentSavedState[];
  recruitmentIsSaving: boolean;
  recruitmentSaveResult: PlannerRecruitmentSaveResult | null;
  onSaveRecruitment: (input: PlannerRecruitmentSaveInput) => void;
  shopPlans: PlannerCalendarShopPlan[];
  hasPreviousCalendarResources: boolean;
};

type PlannerCalendarDialogView = "summary" | "actions" | "quick-edit" | "recruitment-edit" | "calculation-method";
const WEEKDAYS_SUNDAY_FIRST: Record<SiteLanguage, string[]> = {
  ko: ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  ja: ["日曜日", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日"],
};
const ENGLISH_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function getPlannerParentFocusTargetKey(targetKey: string): string {
  return targetKey.startsWith("planner-action-") ? "planner-add-plan" : targetKey;
}

function parseDateKey(dateKey: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function formatDateKey(dateKey: string, language: SiteLanguage): string {
  const date = parseDateKey(dateKey);
  if (!date) return dateKey;
  if (language === "en") return `${ENGLISH_MONTHS[date.month - 1]} ${date.day}, ${date.year}`;
  if (language === "ja") return `${date.year}年${date.month}月${date.day}日`;
  return `${date.year}년 ${date.month}월 ${date.day}일`;
}

function formatDetailHeadingDateKey(dateKey: string, language: SiteLanguage): string {
  const date = parseDateKey(dateKey);
  if (!date) return dateKey;
  const weekday = WEEKDAYS_SUNDAY_FIRST[language][new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay()];
  if (language === "en") return `${weekday}, ${ENGLISH_MONTHS[date.month - 1]} ${date.day}`;
  if (language === "ja") return `${date.month}月${date.day}日 ${weekday}`;
  return `${date.month}월 ${date.day}일 ${weekday}`;
}

export default function PlannerCalendar({
  month,
  onMonthChange,
  todayDateKey,
  periods,
  scheduleAvailability,
  calendarResources,
  raidScheduleFacts,
  pyroxeneAssumptions,
  forecastStatus,
  statusMessages,
  legacyConflictNotice,
  progressMessages,
  isSignedIn,
  timeZone,
  oneOffEntries,
  guestStorageStatus,
  recruitmentSavedStates,
  recruitmentIsSaving,
  recruitmentSaveResult,
  onSaveRecruitment,
  shopPlans,
  hasPreviousCalendarResources,
}: PlannerCalendarProps) {
  const language = useSiteLanguage();
  const t = calendarViewMessages[language];
  const words = plannerCalendarMessages[language];
  const [selectedDate, setSelectedDate] = useState(todayDateKey);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedEventUid, setSelectedEventUid] = useState<string | null>(null);
  const [highlightedScheduleItemKey, setHighlightedScheduleItemKey] = useState<string | null>(null);
  const [focusScheduleItemKey, setFocusScheduleItemKey] = useState<string | null>(null);
  const [dialogView, setDialogView] = useState<PlannerCalendarDialogView>("summary");
  const [quickEditKind, setQuickEditKind] = useState<PlannerQuickEditKind>("buy");
  const [editingEntry, setEditingEntry] = useState<PlannerQuickEditEntry | null>(null);
  const [preferredRecruitmentEventUid, setPreferredRecruitmentEventUid] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const calendarRootRef = useRef<HTMLDivElement>(null);
  const sidePanelRef = useRef<HTMLElement>(null);
  const todayCellRef = useRef<HTMLButtonElement | null>(null);
  const parentFocusTargetKeyRef = useRef("planner-add-plan");
  const restoreParentFocusRef = useRef(false);
  const previousMonthRef = useRef(month);
  const previousDialogViewRef = useRef(dialogView);
  const previousSheetOpenRef = useRef(sheetOpen);
  const previousFocusMonthRef = useRef(month);
  const suppressDetailFocusRef = useRef(false);

  const monthLayout = useMemo(() => buildPlannerMonthLayout(month, periods, timeZone), [month, periods, timeZone]);
  // Same non-default gate as the shop forecast; kept separate from `isPlanned` (decision A5).
  const shopPlannedEventUids = useMemo(
    () =>
      new Set(
        shopPlans
          .filter(({ state, defaultState }) =>
            Boolean(state && defaultState && !isDefaultEventShopState(state, defaultState)),
          )
          .map(({ timelineUid }) => timelineUid),
      ),
    [shopPlans],
  );

  useEffect(() => {
    const monthChanged = previousMonthRef.current !== month;
    previousMonthRef.current = month;
    if (!monthChanged) return;
    const root = calendarRootRef.current;
    const scrollContainer = document.querySelector<HTMLElement>(".mllg-content-area");
    if (!root || !scrollContainer) return;
    const rootRect = root.getBoundingClientRect();
    const containerRect = scrollContainer.getBoundingClientRect();
    if (rootRect.top >= containerRect.top) return;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollContainer.scrollTo({
      top: scrollContainer.scrollTop + rootRect.top - containerRect.top,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }, [month]);

  useEffect(() => {
    const root = calendarRootRef.current;
    const sidePanel = sidePanelRef.current;
    if (!root || !sidePanel || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (getComputedStyle(sidePanel).display !== "none") setSheetOpen(false);
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const viewChanged = previousDialogViewRef.current !== dialogView;
    const sheetOpened = !previousSheetOpenRef.current && sheetOpen;
    const monthChanged = previousFocusMonthRef.current !== month;
    previousDialogViewRef.current = dialogView;
    previousSheetOpenRef.current = sheetOpen;
    previousFocusMonthRef.current = month;
    const suppressDetailFocus = suppressDetailFocusRef.current;
    suppressDetailFocusRef.current = false;
    if (!viewChanged && !sheetOpened) return;
    if (monthChanged || suppressDetailFocus || (sheetOpened && focusScheduleItemKey)) return;

    const frame = requestAnimationFrame(() => {
      const activeContainer = sheetOpen ? document.getElementById("planner-date-sheet") : sidePanelRef.current;
      if (!activeContainer) return;
      if (restoreParentFocusRef.current) {
        restoreParentFocusRef.current = false;
        const targets = activeContainer.querySelectorAll<HTMLElement>("[data-planner-focus-key]");
        const wrapper = Array.from(targets).find(
          (target) => target.dataset.plannerFocusKey === parentFocusTargetKeyRef.current,
        );
        const trigger = wrapper?.matches("button, a[href]")
          ? wrapper
          : wrapper?.querySelector<HTMLElement>("button, a[href]");
        if (trigger?.isConnected) {
          trigger.focus();
          return;
        }
      }
      activeContainer.querySelector<HTMLElement>("h2")?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [dialogView, focusScheduleItemKey, month, sheetOpen]);

  const dateSchedule = useMemo(
    () =>
      selectedDate
        ? getPlannerDateScheduleForDate(periods, selectedDate, timeZone, raidScheduleFacts)
        : { onDate: [], ongoing: [], items: [] },
    [periods, raidScheduleFacts, selectedDate, timeZone],
  );
  const dateRecruitmentCandidates = useMemo(
    () => (selectedDate ? buildPlannerRecruitmentCandidatesForDate(periods, selectedDate) : []),
    [periods, selectedDate],
  );
  const eventRecruitmentCandidates = useMemo(
    () =>
      selectedEventUid
        ? buildPlannerRecruitmentCandidatesForDate(periods).filter(
            (candidate) => candidate.eventUid === selectedEventUid,
          )
        : [],
    [periods, selectedEventUid],
  );
  const recruitmentCandidates = selectedEventUid ? eventRecruitmentCandidates : dateRecruitmentCandidates;
  const selectedOneOffEntries = selectedDate ? oneOffEntries.filter((entry) => entry.date === selectedDate) : [];
  const dateResourceAttribution = useMemo(
    () =>
      selectedDate ? attributePlannerDateResources(calendarResources[selectedDate], periods, dateSchedule.items) : null,
    [calendarResources, dateSchedule.items, periods, selectedDate],
  );
  const readOnlyBuySources = getPlannerReadOnlyBuySources(
    dateResourceAttribution?.directSources ?? [],
    new Set(selectedOneOffEntries.map(({ id }) => id)),
  );
  function hasSideDetail(): boolean {
    const sidePanel = sidePanelRef.current;
    return Boolean(sidePanel && getComputedStyle(sidePanel).display !== "none");
  }

  function openDate(dateKey: string) {
    parentFocusTargetKeyRef.current = "planner-add-plan";
    restoreParentFocusRef.current = false;
    setSelectedDate(dateKey);
    setSelectedEventUid(null);
    setHighlightedScheduleItemKey(null);
    setFocusScheduleItemKey(null);
    setDialogView("summary");
    setSavedNotice(null);
    setSheetOpen(!hasSideDetail());
  }

  function openPeriod(dateKey: string, period: PlannerPeriod) {
    openDate(dateKey);
    const schedule = getPlannerDateScheduleForDate(periods, dateKey, timeZone, raidScheduleFacts);
    const items = schedule.items;
    const item =
      items.find((candidate) => candidate.period === period) ??
      (period.eventUid ? items.find((candidate) => candidate.period.eventUid === period.eventUid) : undefined) ??
      (period.raidUid ? items.find((candidate) => candidate.period.raidUid === period.raidUid) : undefined);
    setHighlightedScheduleItemKey(item?.key ?? null);
    setFocusScheduleItemKey(item?.key ?? null);
  }

  function closeDialog() {
    parentFocusTargetKeyRef.current = "planner-add-plan";
    restoreParentFocusRef.current = false;
    setSheetOpen(false);
    setSelectedEventUid(null);
    setHighlightedScheduleItemKey(null);
    setFocusScheduleItemKey(null);
    setPreferredRecruitmentEventUid(null);
    setDialogView("summary");
    setEditingEntry(null);
    setSavedNotice(null);
  }

  function returnToParentView() {
    parentFocusTargetKeyRef.current = getPlannerParentFocusTargetKey(parentFocusTargetKeyRef.current);
    restoreParentFocusRef.current = true;
    setDialogView("summary");
    setSelectedEventUid(null);
    setPreferredRecruitmentEventUid(null);
    setEditingEntry(null);
  }

  function rememberParentFocusTarget(targetKey: string) {
    parentFocusTargetKeyRef.current = targetKey;
  }

  function beginActionChoice() {
    rememberParentFocusTarget("planner-add-plan");
    setDialogView("actions");
  }

  function beginCalculationMethod() {
    rememberParentFocusTarget("planner-calculation-method");
    setSavedNotice(null);
    setDialogView("calculation-method");
  }

  function beginQuickEdit(kind: PlannerQuickEditKind, entry?: PlannerQuickEditEntry, focusTargetKey?: string) {
    rememberParentFocusTarget(focusTargetKey ?? "planner-add-plan");
    setQuickEditKind(kind);
    setEditingEntry(entry ?? null);
    setSavedNotice(null);
    setDialogView("quick-edit");
  }

  function beginRecruitmentEdit(period?: PlannerPeriod, focusTargetKey?: string) {
    rememberParentFocusTarget(focusTargetKey ?? "planner-add-plan");
    const eventUid = period?.eventUid ?? selectedEventUid;
    setPreferredRecruitmentEventUid(eventUid ?? null);
    if (eventUid) setSelectedEventUid(eventUid);
    setSavedNotice(null);
    setDialogView("recruitment-edit");
  }

  function beginRecruitmentEditForEvent(eventUid: string, focusTargetKey: string) {
    const eventPeriod = periods.find((period) => period.eventUid === eventUid);
    if (eventPeriod) beginRecruitmentEdit(eventPeriod, focusTargetKey);
  }

  function finishSavedEdit(message: string) {
    setSavedNotice(message);
    returnToParentView();
  }

  function changeMonth(offset: number) {
    const nextMonth = shiftPlannerMonth(month, offset);
    setSelectedDate(todayDateKey.startsWith(`${nextMonth}-`) ? todayDateKey : `${nextMonth}-01`);
    setSelectedEventUid(null);
    setHighlightedScheduleItemKey(null);
    setFocusScheduleItemKey(null);
    setPreferredRecruitmentEventUid(null);
    setEditingEntry(null);
    setDialogView("summary");
    setSavedNotice(null);
    setSheetOpen(false);
    onMonthChange(nextMonth);
  }

  function selectToday() {
    suppressDetailFocusRef.current = true;
    onMonthChange(todayDateKey.slice(0, 7));
    setSelectedDate(todayDateKey);
    setSelectedEventUid(null);
    setHighlightedScheduleItemKey(null);
    setFocusScheduleItemKey(null);
    setPreferredRecruitmentEventUid(null);
    setEditingEntry(null);
    setDialogView("summary");
    setSavedNotice(null);
    setSheetOpen(false);
    requestAnimationFrame(() => {
      todayCellRef.current?.focus();
      suppressDetailFocusRef.current = false;
    });
  }

  function renderWeek(
    week: PlannerMonthLayout["weeks"][number],
    weekLayout: PlannerMonthLayout["weekLayouts"][number],
    index: number,
  ) {
    return (
      <PlannerCalendarWeek
        key={week[0].dateKey}
        week={week}
        periods={periods}
        calendarResources={calendarResources}
        forecastStatus={forecastStatus}
        hasPreviousCalendarResources={hasPreviousCalendarResources}
        weekLayout={weekLayout}
        raidScheduleFacts={raidScheduleFacts}
        timeZone={timeZone}
        todayDateKey={todayDateKey}
        selectedDate={selectedDate}
        isFirstWeek={index === 0}
        isLastWeek={index === monthLayout.weeks.length - 1}
        onSelectDate={(dateKey) => openDate(dateKey)}
        onSelectPeriod={(dateKey, _trigger, period) => openPeriod(dateKey, period)}
        onTodayCellRef={(element) => {
          todayCellRef.current = element;
        }}
        shopPlannedEventUids={shopPlannedEventUids}
      />
    );
  }

  const showResourceChanges =
    forecastStatus === "ready" || (forecastStatus === "pending" && hasPreviousCalendarResources);
  const resourceChangesStale = forecastStatus === "pending" && hasPreviousCalendarResources;

  function renderForecastChanges(changes: PlannerDayResources["changes"]) {
    return showResourceChanges && changes.length > 0 ? (
      <div className={resourceChangesStale ? "opacity-40" : undefined} aria-busy={resourceChangesStale || undefined}>
        <DailyResourceChanges changes={changes} />
      </div>
    ) : null;
  }

  function renderDetailBody() {
    return (
      <>
        {dialogView === "calculation-method" ? (
          pyroxeneAssumptions ? (
            <PyroxeneCalculationMethodContent
              assumptions={pyroxeneAssumptions}
              showRange={false}
              changePickupChanceTo="/utils/pyroxene"
            />
          ) : null
        ) : (
          <div className="space-y-5">
            {savedNotice ? (
              <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                {savedNotice}
              </p>
            ) : null}

            {dialogView === "summary" ? (
              <ul className="space-y-4 p-2">
                {dateSchedule.items.map((item) => (
                  <li key={item.key}>
                    <PlannerDateScheduleRow
                      item={item}
                      allPeriods={periods}
                      timeZone={timeZone}
                      shopPlans={shopPlans}
                      shopPlannedEventUids={shopPlannedEventUids}
                      showResourceChanges={showResourceChanges}
                      resourceChangesStale={resourceChangesStale}
                      resourceChanges={
                        item.period.kind === "raid"
                          ? (dateResourceAttribution?.raidChanges[item.period.raidUid ?? ""] ?? [])
                          : (dateResourceAttribution?.eventChanges[
                              item.period.eventUid ?? item.eventPeriod?.eventUid ?? ""
                            ] ?? [])
                      }
                      highlighted={item.key === highlightedScheduleItemKey}
                      focusOnMount={item.key === focusScheduleItemKey}
                      onHighlightedFocusComplete={() => setFocusScheduleItemKey(null)}
                      onAddRecruitment={beginRecruitmentEditForEvent}
                      onEditRecruitment={beginRecruitmentEditForEvent}
                    />
                  </li>
                ))}
                {dateResourceAttribution?.unmatchedRaidSources.map((source) => (
                  <li key={source.key} className="flex min-h-14 items-center justify-between gap-3">
                    <span className="break-keep text-sm font-medium text-foreground">{t.raidRewards}</span>
                    {renderForecastChanges(source.changes)}
                  </li>
                ))}
                {selectedOneOffEntries.map((entry) => {
                  const focusTargetKey = `planner-quick-edit-${entry.id}`;
                  const description = entry.description?.trim();
                  const entryName = description
                    ? pyroxeneDescriptionText(entry.kind === "buy" ? "buy" : "other", description, language)
                    : entry.kind === "buy"
                      ? t.buy
                      : t.customResources;
                  const changes =
                    dateResourceAttribution?.directSources.find((source) => source.key === entry.id)?.changes ?? [];
                  return (
                    <li key={entry.id} className="flex min-h-14 items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="break-keep text-sm font-medium text-foreground">
                          <ForeignText>{entryName}</ForeignText>
                        </h3>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {renderForecastChanges(changes)}
                        <span className="inline-flex shrink-0" data-planner-focus-key={focusTargetKey}>
                          <Button
                            text={t.edit}
                            size="xs"
                            variant="default"
                            onClick={() => beginQuickEdit(entry.kind, entry, focusTargetKey)}
                          />
                        </span>
                      </div>
                    </li>
                  );
                })}
                {readOnlyBuySources.map((source) => (
                  <li key={source.key} className="flex min-h-14 items-center justify-between gap-3">
                    <h3 className="whitespace-pre-line break-keep text-sm font-medium text-foreground">
                      <ForeignText>{source.label ?? ""}</ForeignText>
                    </h3>
                    {renderForecastChanges(source.changes)}
                  </li>
                ))}
                {dateResourceAttribution?.unmatchedEventRewardSources.map((source) => (
                  <li key={source.key} className="flex min-h-14 items-center justify-between gap-3">
                    <h3 className="whitespace-pre-line break-keep text-sm font-medium text-foreground">
                      <ForeignText>{getPlannerUnmatchedEventRewardLabel(source, language) ?? ""}</ForeignText>
                    </h3>
                    {renderForecastChanges(source.changes)}
                  </li>
                ))}
                {dateResourceAttribution?.unmatchedEventSources.map((source) => (
                  <li key={source.key} className="flex min-h-14 items-center justify-between gap-3">
                    <h3 className="whitespace-pre-line break-keep text-sm font-medium text-foreground">
                      <ForeignText>{source.label ?? ""}</ForeignText>
                    </h3>
                    {renderForecastChanges(source.changes)}
                  </li>
                ))}
                {!scheduleAvailability.dateFacts || !scheduleAvailability.ongoing ? (
                  <li role="status" className="py-3 text-sm text-muted-foreground">
                    {t.scheduleUnavailable}
                  </li>
                ) : dateSchedule.items.length === 0 &&
                  (dateResourceAttribution?.unmatchedRaidSources.length ?? 0) === 0 &&
                  selectedOneOffEntries.length === 0 &&
                  readOnlyBuySources.length === 0 &&
                  (dateResourceAttribution?.unmatchedEventRewardSources.length ?? 0) === 0 &&
                  (dateResourceAttribution?.unmatchedEventSources.length ?? 0) === 0 ? (
                  <li className="py-3 text-sm text-muted-foreground">{t.nothingOnDate}</li>
                ) : null}
              </ul>
            ) : null}

            {dialogView === "actions" ? (
              <section aria-labelledby="planner-add-actions" className="space-y-3">
                <h3 id="planner-add-actions" className="text-sm font-semibold">
                  {t.chooseKind}
                </h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:[&:lang(en)_button]:h-full sm:[&:lang(en)_button]:px-1 sm:[&:lang(en)_button]:text-xs sm:[&:lang(en)_button]:whitespace-normal">
                  <span data-planner-focus-key="planner-action-recruitment">
                    <Button
                      text={words.recruitment}
                      variant="default"
                      fullWidth
                      onClick={() => beginRecruitmentEdit(undefined, "planner-action-recruitment")}
                    />
                  </span>
                  <span data-planner-focus-key="planner-action-buy">
                    <Button
                      text={t.buy}
                      variant="default"
                      fullWidth
                      onClick={() => beginQuickEdit("buy", undefined, "planner-action-buy")}
                    />
                  </span>
                  <span data-planner-focus-key="planner-action-package">
                    <Button
                      text={t.package}
                      variant="default"
                      fullWidth
                      onClick={() => beginQuickEdit("package", undefined, "planner-action-package")}
                    />
                  </span>
                  <span data-planner-focus-key="planner-action-other">
                    <Button
                      text={t.customResources}
                      variant="default"
                      fullWidth
                      onClick={() => beginQuickEdit("other", undefined, "planner-action-other")}
                    />
                  </span>
                </div>
              </section>
            ) : null}

            {dialogView === "quick-edit" && selectedDate ? (
              <PlannerQuickEdit
                key={`${selectedDate}:${editingEntry?.id ?? quickEditKind}`}
                date={selectedDate}
                timeZone={timeZone}
                entries={selectedOneOffEntries}
                isSignedIn={isSignedIn}
                guestStorageStatus={guestStorageStatus}
                initialKind={quickEditKind}
                initialEntry={editingEntry ?? undefined}
                onSaved={() => finishSavedEdit(t.planSaved)}
                onCancel={returnToParentView}
              />
            ) : null}

            {dialogView === "recruitment-edit" && selectedDate ? (
              recruitmentCandidates.length > 0 ? (
                <PlannerRecruitmentEditor
                  key={`${selectedDate}:${selectedEventUid ?? "date"}`}
                  selectedDate={selectedDate}
                  candidates={recruitmentCandidates}
                  timeZone={timeZone}
                  savedStates={recruitmentSavedStates}
                  preferredEventUid={preferredRecruitmentEventUid ?? undefined}
                  isSaving={recruitmentIsSaving}
                  saveResult={recruitmentSaveResult}
                  onSave={onSaveRecruitment}
                  onSaved={() => finishSavedEdit(t.recruitmentPlanSaved)}
                  onCancel={returnToParentView}
                />
              ) : (
                <section role="status" className="space-y-3 rounded-md bg-muted/50 p-4">
                  <p className="text-sm text-muted-foreground">
                    {!scheduleAvailability.ongoing ? t.scheduleUnavailable : t.noRecruitmentOnDate}
                  </p>
                </section>
              )
            ) : null}
          </div>
        )}
      </>
    );
  }

  const detailTitle =
    dialogView === "summary"
      ? formatDetailHeadingDateKey(selectedDate, language)
      : dialogView === "actions"
        ? t.addPlanTitle
        : dialogView === "quick-edit"
          ? quickEditKind === "buy"
            ? t.buy
            : quickEditKind === "package"
              ? t.packagePlan
              : t.addCustomResources
          : dialogView === "calculation-method"
            ? t.calculationMethod
            : t.favoriteStudents;
  const detailDescription =
    dialogView === "summary"
      ? selectedDate === todayDateKey
        ? t.todayItems({ total: dateSchedule.items.length })
        : dateSchedule.items.length === 0
          ? t.noItems
          : t.items({ total: dateSchedule.items.length })
      : dialogView === "calculation-method"
        ? t.calculationDescription
        : formatDateKey(selectedDate, language);
  const detailHeaderAction =
    dialogView === "summary" ? null : (
      <button
        type="button"
        aria-label={t.back}
        title={t.back}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-foreground shadow-xs transition-colors hover:bg-muted focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
        onClick={returnToParentView}
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
      </button>
    );
  const calculationMethodAction =
    dialogView === "summary" &&
    forecastStatus === "ready" &&
    pyroxeneAssumptions &&
    (calendarResources[selectedDate]?.changes.length ?? 0) > 0 ? (
      <span className="inline-flex" data-planner-focus-key="planner-calculation-method">
        <Button
          text={t.calculationMethodAction}
          icon={QuestionMarkCircleIcon}
          size="xs"
          variant="default"
          onClick={beginCalculationMethod}
        />
      </span>
    ) : null;
  const detailFooter =
    dialogView === "summary" ? (
      <div
        className={`flex items-center gap-2 px-4 pt-3 pb-4 ${calculationMethodAction ? "justify-between" : "justify-end"}`}
      >
        {calculationMethodAction}
        <span className="inline-flex" data-planner-focus-key="planner-add-plan">
          <Button text={t.addPlan} variant="primary" size="sm" onClick={beginActionChoice} />
        </span>
      </div>
    ) : null;

  return (
    <div className="space-y-4">
      <div role="status" aria-live="polite" className="contents">
        {progressMessages.length > 0 ? (
          <div className="fixed right-4 bottom-[var(--mobile-bottom-offset)] z-layer-toast flex max-w-[calc(100vw-2rem)] items-start gap-2 rounded-lg bg-neutral-900 px-4 py-2 text-white shadow-lg dark:bg-neutral-100 dark:text-neutral-900 md:right-8 lg:bottom-4">
            <ArrowPathIcon
              className="mt-0.5 size-4 shrink-0 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            <div className="space-y-0.5 text-sm font-medium">
              {progressMessages.map((message) => (
                <p key={message}>{message}</p>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      {/* 64rem 컨테이너 쿼리는 날짜 칸 너비를 확보하고, 패널 폭은 큰 화면에서도 28rem으로 제한합니다. */}
      <div
        ref={calendarRootRef}
        className="grid grid-cols-1 gap-4 @min-[64rem]/page-available:grid-cols-[minmax(0,1fr)_clamp(20rem,28%,28rem)]"
      >
        <div className="min-w-0">
          <PlannerMonthHeader
            month={month}
            forecastStatus={forecastStatus}
            onPreviousMonth={() => changeMonth(-1)}
            onNextMonth={() => changeMonth(1)}
            onToday={selectToday}
            statusMessages={statusMessages}
            legacyConflictNotice={legacyConflictNotice}
          />
          <div className="space-y-0 max-sm:-mx-4">
            {monthLayout.weeks.map((week, index) => renderWeek(week, monthLayout.weekLayouts[index], index))}
          </div>
        </div>

        <aside
          ref={sidePanelRef}
          aria-label={t.detailLabel({ date: formatDateKey(selectedDate, language) })}
          className="hidden min-h-0 self-start rounded-lg border border-border bg-card [--planner-detail-bg:var(--color-card)] @min-[64rem]/page-available:sticky @min-[64rem]/page-available:top-4 @min-[64rem]/page-available:flex @min-[64rem]/page-available:max-h-[calc(100dvh-2rem)] @min-[64rem]/page-available:flex-col"
        >
          {!sheetOpen ? (
            <>
              <header className="shrink-0 space-y-1 p-4">
                <div className="flex min-w-0 items-center gap-2">
                  {detailHeaderAction}
                  <div className="flex min-w-0 items-center gap-2">
                    <h2
                      id="planner-date-aside-title"
                      tabIndex={-1}
                      className="min-w-0 text-lg font-semibold focus:outline-none"
                    >
                      {detailTitle}
                    </h2>
                    {selectedDate === todayDateKey && dialogView === "summary" ? (
                      <span className="shrink-0 rounded-full bg-primary/12 px-2 py-0.5 text-xs font-medium text-primary">
                        {words.today}
                      </span>
                    ) : null}
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">{detailDescription}</p>
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{renderDetailBody()}</div>
              {detailFooter}
            </>
          ) : null}
        </aside>
      </div>

      {sheetOpen ? (
        <BottomSheet
          id="planner-date-sheet"
          title={detailTitle}
          description={detailDescription}
          headerLeadingAction={detailHeaderAction}
          footer={detailFooter}
          onClose={closeDialog}
        >
          <div className="[--planner-detail-bg:var(--color-popover)]">{renderDetailBody()}</div>
        </BottomSheet>
      ) : null}
    </div>
  );
}
