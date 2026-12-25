import { BoltIcon } from "@heroicons/react/16/solid";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { BottomSheet, Button, Callout, Input, SectionCard } from "~/components/primitives";
import type { ApPlannerCalculation, ApPlannerEvent, ApPlannerEventPlan, ApRefillSuggestion } from "~/domain/ap-planner";
import { formatApDate, formatApShortDate } from "~/domain/ap-planner";
import type { PyroxenePlannerOptions } from "~/domain/pyroxene-planner";
import type { EventImage } from "~/domain/event-image";
import type { RunType } from "~/domain/timeline-content";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import dayjs from "~/lib/dayjs";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { eventIconImageUrls } from "~/models/assets";
import PlannerEventThumbnail from "~/components/features/planner/PlannerEventThumbnail";
import { AP_CHARGE_EXCEPTION_OVERLAP_MESSAGES } from "./ap-charge-overlap";
import ApComparisonBar from "./ApComparisonBar";
import ApDisclosureButton from "./ApDisclosureButton";
import ApRefillTile from "./ApRefillTile";
import ApResultSummary from "./ApResultSummary";
import ApStockpileSteps from "./ApStockpileSteps";

const KST = "Asia/Seoul";

const messages = defineMessages({
  ko: {
    first: "최초",
    rerun: "복각",
    basis: "계산 근거",
    firstClear: "스토리 초회",
    questSweep: "퀘스트 소탕",
    extraSweep: "추가 소탕",
    stockpile: "시작 전 모은 AP",
    natural: "자연 회복",
    cafe: "카페",
    dailyTasks: (days: number) => `일일 미션 (${days}일)`,
    apPackage: "2주 AP 패키지",
    apCharge: "AP 충전",
    tactical: "전술 대회 AP 구매",
    needed: "필요",
    available: "확보 가능",
    exchangeUntil: (date: string) => `교환 ~${date}`,
    stockpilePlan: "AP 모으기 계산",
    rewardPending: "보상 데이터 준비 중",
    cannotCalculateShort: "계산할 수 없음",
    inputNeeded: "플레이 조건 입력 필요",
    planNeeded: "AP 모으기 계산 필요",
    accessTimeNeeded: "접속할 시각 입력 필요",
    short: (ap: string) => `${ap} AP 부족`,
    spare: (ap: string) => `${ap} AP 여유`,
    unknownAp: "확인할 수 없음",
    requiredAp: (ap: string) => `필요 AP ${ap}`,
    eventPrefix: "이벤트",
    noShopTarget: "상점 목표 없음",
    planRegistered: "AP 모으기 계산 등록됨",
    cancelPlan: "모으기 계산 취소",
    addShopTarget: "상점 목표 등록",
    cannotCalculate: "계산할 수 없어요",
    loadFailed: "불러오지 못했어요",
    editShopTarget: "상점 목표 수정",
    inputNeededCaption: "계정 레벨과 카페 랭크를 입력하면 확보 가능한 AP를 계산해요.",
    notPlannedCaption: "접속할 시간을 등록하고 AP 모으기 계산을 시작해보세요.",
    accessTimeCaption: "접속할 시각을 입력하면 확보 가능한 AP와 AP 모으기 순서를 계산해요.",
    refillHeading: "AP 충전으로 채우기",
    refillHelp: "적용하면 청휘석 플래너 설정에 반영돼요",
    overlapTitle: "기간별 AP 충전 예외가 겹쳐 적용할 수 없어요.",
    overlapLink: "청휘석 플래너에서 기존 예외를 수정해주세요.",
    noRefill: "적용할 추가 AP 충전 제안이 없어요.",
    untilEnd: "종료까지",
    resultUnavailable: "결과를 계산할 수 없어요.",
    ongoingWithToday:
      "현재 보유 AP와 오늘 일일 미션은 빼고, 오늘 AP 충전과 전술 대회 AP 구매는 아직 하지 않은 것으로 계산했어요.",
    ongoingWithoutToday:
      "현재 보유 AP와 오늘 일일 미션은 빼고, 오늘 AP 충전과 전술 대회 AP 구매는 앞 이벤트 몫으로 계산했어요.",
    shopCalculator: "상점 계산기",
    enterSettings: "플레이 조건 입력",
    enterAccessTime: "접속할 시각 입력",
    accessTime: "접속할 시각",
    add: "추가",
    save: "저장",
    addPlanHelp: "이벤트가 열린 뒤 처음 접속할 시간이에요. 이 시간 24시간 전부터 AP를 모아요.",
    accessHelp: "이벤트가 열린 뒤 처음 접속할 시간이에요.",
    date: "날짜",
    time: "시간",
    withinEvent: "이벤트 시작 이후 종료 전 시각을 입력해주세요.",
  },
  en: {
    first: "First",
    rerun: "Rerun",
    basis: "Breakdown",
    firstClear: "Story first clears",
    questSweep: "Quest sweeps",
    extraSweep: "Extra sweeps",
    stockpile: "AP saved before the start",
    natural: "Natural recovery",
    cafe: "Cafe",
    dailyTasks: (days: number) => `Daily Tasks (${days} ${days === 1 ? "day" : "days"})`,
    apPackage: "2-Week AP Pack",
    apCharge: "AP refills",
    tactical: "Tactical Challenge AP",
    needed: "Needed",
    available: "Available",
    exchangeUntil: (date: string) => `Exchange until ${date}`,
    stockpilePlan: "AP Stockpile Plan",
    rewardPending: "Reward data not ready",
    cannotCalculateShort: "Can't calculate",
    inputNeeded: "Play settings needed",
    planNeeded: "AP stockpile plan needed",
    accessTimeNeeded: "Login time needed",
    short: (ap: string) => `${ap} AP short`,
    spare: (ap: string) => `${ap} AP to spare`,
    unknownAp: "unknown",
    requiredAp: (ap: string) => `AP needed: ${ap}`,
    eventPrefix: "Event",
    noShopTarget: "No shop targets",
    planRegistered: "AP stockpile plan added",
    cancelPlan: "Remove stockpile plan",
    addShopTarget: "Set shop targets",
    cannotCalculate: "can't calculate",
    loadFailed: "couldn't load",
    editShopTarget: "Edit shop targets",
    inputNeededCaption: "Enter your Account Level and Cafe Rank to calculate the AP you can get.",
    notPlannedCaption: "Add your login time to start an AP stockpile plan.",
    accessTimeCaption: "Enter your login time to calculate the AP you can get and the stockpile steps.",
    refillHeading: "Make Up With AP Refills",
    refillHelp: "Applying one updates your Pyroxene Planner settings",
    overlapTitle: "Can't apply a refill because it overlaps an AP refill exception.",
    overlapLink: "Edit the existing exception in the Pyroxene Planner.",
    noRefill: "There are no further AP refills to suggest.",
    untilEnd: "By event end:",
    resultUnavailable: "Couldn't calculate the result.",
    ongoingWithToday:
      "Excludes the AP you hold now and today's Daily Tasks, and assumes you have not yet done today's AP refills or Tactical Challenge AP purchases.",
    ongoingWithoutToday:
      "Excludes the AP you hold now and today's Daily Tasks, and counts today's AP refills and Tactical Challenge AP purchases toward the previous event.",
    shopCalculator: "Shop Calculator",
    enterSettings: "Enter play settings",
    enterAccessTime: "Enter login time",
    accessTime: "Login Time",
    add: "Add",
    save: "Save",
    addPlanHelp: "The first time you will log in after the event opens. AP is saved up from 24 hours before it.",
    accessHelp: "The first time you will log in after the event opens.",
    date: "Date",
    time: "Time",
    withinEvent: "Enter a time after the event starts and before it ends.",
  },
});

function eventRunTypeLabel(runType: RunType | null | undefined, language: SiteLanguage) {
  if (runType === "first") return messages[language].first;
  if (runType === "rerun") return messages[language].rerun;
  return null;
}

type Props = {
  event: Pick<ApPlannerEvent, "timelineUid" | "name" | "startAt" | "exchangeUntil"> & {
    runType?: RunType | null;
    endAt: string | null;
    eventImage: EventImage | null;
  };
  calculation: ApPlannerCalculation | null;
  calculationError?: string | null;
  rewardDataPending?: boolean;
  shopTargetExists: boolean;
  plan: ApPlannerEventPlan | null;
  options: PyroxenePlannerOptions;
  actionError?: string | null;
  disabled?: boolean;
  deepLink?: boolean;
  onAddPlanWithAccessAt: (accessAt: string) => Promise<boolean>;
  onRemovePlan: () => void;
  onSaveAccessAt: (accessAt: string) => Promise<boolean>;
  onApplyException: (suggestion: ApRefillSuggestion) => void;
  onRemoveException: (uid: string) => void;
  onOpenConditions: () => void;
};

function BasisLine({ label, value }: { label: string; value: number }) {
  const language = useSiteLanguage();
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-4 text-sm">
      <span className="min-w-0 text-muted-foreground break-keep">{label}</span>
      <span className="shrink-0 text-right tabular-nums">{value.toLocaleString(NUMBER_LOCALES[language])}</span>
    </div>
  );
}

function ResultBasisControls({
  expanded,
  controls,
  onToggle,
}: {
  expanded: boolean;
  controls: string;
  onToggle: () => void;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <div className="flex shrink-0 items-center gap-4">
      <ApDisclosureButton expanded={expanded} controls={controls} onClick={onToggle}>
        {t.basis}
      </ApDisclosureButton>
    </div>
  );
}

function CalculationBasisRows({
  calculation,
  expanded,
  controls,
  showStockpile,
}: {
  calculation: ApPlannerCalculation;
  expanded: boolean;
  controls: string;
  showStockpile: boolean;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const numberLocale = NUMBER_LOCALES[language];
  const requiredRows = [
    { label: t.firstClear, value: calculation.requiredBreakdown.firstClearAp },
    { label: t.questSweep, value: calculation.requiredBreakdown.questSweepAp },
    { label: t.extraSweep, value: calculation.requiredBreakdown.extraSweepAp },
  ].filter((row) => row.value !== 0);
  const supply = calculation.supplyBreakdown;
  const supplyRows = supply
    ? [
        ...(showStockpile ? [{ label: t.stockpile, value: supply.stockpile }] : []),
        { label: t.natural, value: supply.natural },
        { label: t.cafe, value: supply.cafe },
        { label: t.dailyTasks(supply.dailyTaskDays), value: supply.dailyTasks },
        ...(supply.apPackage > 0 ? [{ label: t.apPackage, value: supply.apPackage }] : []),
        { label: t.apCharge, value: supply.apCharges },
        ...(supply.tacticalApShopCount > 0 ? [{ label: t.tactical, value: supply.tacticalApShop }] : []),
      ]
    : [];
  const availableAp = calculation.availableAp;

  return (
    <div
      id={controls}
      className={expanded ? "grid w-full min-w-0 grid-cols-1 gap-4 break-keep md:grid-cols-2 md:gap-6" : "hidden"}
    >
      <section className="min-w-0 space-y-2">
        <div className="flex justify-between gap-3 text-sm font-semibold">
          <h4>{t.needed}</h4>
          <span className="shrink-0 text-right tabular-nums">
            {calculation.requiredAp.toLocaleString(numberLocale)}
          </span>
        </div>
        <div className="space-y-1">
          {requiredRows.map((row) => (
            <BasisLine key={row.label} {...row} />
          ))}
        </div>
      </section>
      {supply && availableAp !== null ? (
        <section className="min-w-0 space-y-2">
          <div className="flex justify-between gap-3 text-sm font-semibold">
            <h4>{t.available}</h4>
            <span className="shrink-0 text-right tabular-nums">{availableAp.toLocaleString(numberLocale)}</span>
          </div>
          <div className="space-y-1">
            {supplyRows.map((row) => (
              <BasisLine key={row.label} {...row} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function EventIdentity({ event, planned }: { event: Props["event"]; planned: boolean }) {
  const { imageUrl, fallbackImageUrl } = eventIconImageUrls(event.eventImage);
  const language = useSiteLanguage();
  const t = messages[language];
  const runTypeLabel = eventRunTypeLabel(event.runType, language);
  return (
    <div className="flex min-w-0 items-start gap-3">
      <PlannerEventThumbnail
        imageUrl={imageUrl}
        fallbackImageUrl={fallbackImageUrl}
        recoverPreloadedFailure
        showSurfaceUntilLoaded
        className="md:size-12"
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
          <span className="whitespace-nowrap">
            {runTypeLabel ? `${runTypeLabel} · ` : ""}
            {formatApShortDate(event.startAt, language)} ~ {event.endAt ? formatApShortDate(event.endAt, language) : ""}
          </span>
          {event.exchangeUntil ? (
            <span className="whitespace-nowrap">· {t.exchangeUntil(formatApDate(event.exchangeUntil, language))}</span>
          ) : null}
          {planned ? (
            <span className="hidden items-center gap-1 font-medium text-green-700 dark:text-green-400 md:inline-flex">
              <BoltIcon aria-hidden="true" className="size-3" /> {t.stockpilePlan}
            </span>
          ) : null}
        </div>
        <h3 className="mt-1 text-base font-semibold break-keep">
          <ForeignText>{event.name}</ForeignText>
        </h3>
        {planned ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 dark:text-green-400 md:hidden">
            <BoltIcon aria-hidden="true" className="size-3" /> {t.stockpilePlan}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export default function ApTimelineEvent({
  event,
  calculation,
  calculationError,
  rewardDataPending = false,
  shopTargetExists,
  plan,
  options,
  actionError,
  disabled = false,
  deepLink = false,
  onAddPlanWithAccessAt,
  onRemovePlan,
  onSaveAccessAt,
  onApplyException,
  onRemoveException,
  onOpenConditions,
}: Props) {
  const language = useSiteLanguage();
  const t = messages[language];
  const formatNumber = (value: number) => value.toLocaleString(NUMBER_LOCALES[language]);
  const articleRef = useRef<HTMLElement>(null);
  const [accessSheetMode, setAccessSheetMode] = useState<"add-plan" | "add-access-time" | "edit-access-time" | null>(
    null,
  );
  const [showBasis, setShowBasis] = useState(false);
  const basisId = useId();
  const [accessDate, setAccessDate] = useState("");
  const [accessTime, setAccessTime] = useState("");
  const [accessSaving, setAccessSaving] = useState(false);

  useEffect(() => {
    if (!deepLink) return;
    articleRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    articleRef.current?.focus({ preventScroll: true });
  }, [deepLink]);

  const planned = plan !== null;
  const exceptions = options.consumption.apChargeExceptions;
  const accessAt = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(accessDate) || !/^\d{2}:\d{2}$/.test(accessTime)) return null;
    const value = dayjs.tz(`${accessDate}T${accessTime}:00`, KST);
    return value.isValid() ? value.toISOString() : null;
  }, [accessDate, accessTime]);
  const canSaveAccess = Boolean(
    accessAt &&
      event.endAt &&
      Date.parse(accessAt) >= Date.parse(event.startAt) &&
      Date.parse(accessAt) < Date.parse(event.endAt),
  );

  const openAccessSheet = (mode: "add-plan" | "add-access-time" | "edit-access-time") => {
    const initial = mode === "edit-access-time" && plan?.accessAt ? plan.accessAt : event.startAt;
    setAccessDate(dayjs(initial).tz(KST).format("YYYY-MM-DD"));
    setAccessTime(dayjs(initial).tz(KST).format("HH:mm"));
    setAccessSheetMode(mode);
  };

  const isReady = calculation?.status === "ready" || calculation?.status === "ongoing";
  const hasVerdict = Boolean(
    isReady &&
      calculation?.resultAp !== null &&
      calculation?.resultAp !== undefined &&
      calculation.availableAp !== null,
  );
  const displayResult = hasVerdict ? calculation?.resultAp : null;
  const accessibleResult =
    displayResult === null || displayResult === undefined
      ? rewardDataPending
        ? t.rewardPending
        : calculationError
          ? t.cannotCalculateShort
          : calculation?.status === "input-needed"
            ? t.inputNeeded
            : calculation?.status === "not-planned"
              ? t.planNeeded
              : t.accessTimeNeeded
      : (displayResult < 0 ? t.short : t.spare)(formatNumber(Math.abs(displayResult)));
  const eventName = `${t.eventPrefix} ${event.name}`;
  const accessibleName = `${eventName}, ${t.requiredAp(calculation ? formatNumber(calculation.requiredAp) : t.unknownAp)}, ${accessibleResult}`;

  const removePlan = () => onRemovePlan();
  const cardHeader = <EventIdentity event={event} planned={planned} />;
  const runTypeLabel = eventRunTypeLabel(event.runType, language);

  if (!shopTargetExists && !calculationError) {
    return (
      <article
        ref={articleRef}
        tabIndex={-1}
        aria-label={`${eventName}, ${t.noShopTarget}${planned ? `, ${t.planRegistered}` : ""}`}
        className="scroll-m-24"
        data-ap-event-uid={event.timelineUid}
      >
        <SectionCard className="p-3 md:p-4">
          <div className="flex min-w-0 items-start gap-3">
            <PlannerEventThumbnail
              {...eventIconImageUrls(event.eventImage)}
              recoverPreloadedFailure
              showSurfaceUntilLoaded
              className="md:size-12"
            />
            {/* The English button is too wide to share a phone's line with the name. */}
            <div
              className={cn(
                "flex min-w-0 flex-1 items-start justify-between gap-2 sm:items-center",
                language === "en" && "max-sm:flex-col",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap gap-x-1.5 text-xs text-muted-foreground">
                  <span className="whitespace-nowrap">
                    {runTypeLabel ? `${runTypeLabel} · ` : ""}
                    {formatApShortDate(event.startAt, language)} ~
                  </span>
                  {event.endAt ? (
                    <span className="-ml-1.5 whitespace-nowrap">
                      {"\u00a0"}
                      {formatApShortDate(event.endAt, language)}
                    </span>
                  ) : null}
                  {event.exchangeUntil ? (
                    <span className="whitespace-nowrap">
                      · {t.exchangeUntil(formatApDate(event.exchangeUntil, language))}
                    </span>
                  ) : null}
                </p>
                <h3 className="mt-1 text-sm font-semibold break-keep">
                  <ForeignText>{event.name}</ForeignText>
                </h3>
                <p className="text-xs text-muted-foreground">{t.noShopTarget}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {planned ? (
                  <Button text={t.cancelPlan} size="xs" variant="default" disabled={disabled} onClick={removePlan} />
                ) : null}
                <Button
                  text={t.addShopTarget}
                  size="xs"
                  variant="default"
                  to={`/events/${encodeURIComponent(event.timelineUid)}/shop`}
                />
              </div>
            </div>
          </div>
        </SectionCard>
      </article>
    );
  }

  if (calculationError) {
    const invalidTarget = shopTargetExists;
    const errorName = rewardDataPending
      ? `${eventName}, ${calculationError}`
      : `${eventName}, ${invalidTarget ? t.cannotCalculate : t.loadFailed}, ${calculationError}`;
    return (
      <article
        ref={articleRef}
        tabIndex={-1}
        aria-label={errorName}
        className="scroll-m-24"
        data-ap-event-uid={event.timelineUid}
      >
        <SectionCard className="space-y-4 p-5 md:p-6">
          {cardHeader}
          <ApResultSummary
            kind={rewardDataPending ? "pending" : invalidTarget ? "error" : "loading-error"}
            message={calculationError}
          />
          {actionError ? <Callout tone="destructive" title={actionError} /> : null}
          <div className="flex flex-wrap justify-end gap-2">
            {plan ? (
              <Button text={t.cancelPlan} size="sm" variant="secondary" disabled={disabled} onClick={removePlan} />
            ) : null}
            {invalidTarget ? (
              <Button
                text={t.editShopTarget}
                size="sm"
                variant="primary"
                disabled={disabled}
                to={`/events/${encodeURIComponent(event.timelineUid)}/shop`}
              />
            ) : null}
          </div>
        </SectionCard>
      </article>
    );
  }

  const requiredOnly =
    calculation?.status === "input-needed" ||
    calculation?.status === "not-planned" ||
    calculation?.status === "access-time-needed";
  const pendingCaption =
    calculation?.status === "input-needed"
      ? t.inputNeededCaption
      : calculation?.status === "not-planned"
        ? t.notPlannedCaption
        : calculation?.status === "access-time-needed"
          ? t.accessTimeCaption
          : null;
  const resultIsOngoing = calculation?.status === "ongoing";
  const refillApplied = (suggestion: ApRefillSuggestion) =>
    exceptions.find(
      (exception) =>
        exception.startDate === suggestion.startDate &&
        exception.endDate === suggestion.endDate &&
        exception.count === suggestion.toCount,
    ) ?? null;
  const orderedRefillSuggestions = (calculation?.refillSuggestions ?? [])
    .filter((suggestion) => !(calculation?.accessTimePassed && suggestion.kind === "stockpile-day"))
    .sort((left, right) => {
      const kindOrder = { "event-period": 0, "stockpile-day": 1 };
      return (
        kindOrder[left.kind] - kindOrder[right.kind] ||
        left.startDate.localeCompare(right.startDate) ||
        left.endDate.localeCompare(right.endDate)
      );
    });
  const firstUnappliedIndex = orderedRefillSuggestions.findIndex((suggestion) => !refillApplied(suggestion));
  const showRefills = Boolean(
    calculation &&
      (calculation.refillSuggestions.length > 0 ||
        calculation.refillOverlapConflict ||
        (calculation.resultAp !== null && calculation.resultAp < 0)),
  );
  const refillSection =
    showRefills && calculation ? (
      <section className="space-y-3">
        <div className="space-y-0.5">
          <h4 className="text-sm font-semibold">{t.refillHeading}</h4>
          <p className="text-xs text-muted-foreground">{t.refillHelp}</p>
        </div>
        {calculation.refillOverlapConflict && actionError !== AP_CHARGE_EXCEPTION_OVERLAP_MESSAGES[language] ? (
          <Callout tone="info" title={t.overlapTitle}>
            <Link className="underline" to="/utils/pyroxene">
              {t.overlapLink}
            </Link>
          </Callout>
        ) : null}
        {orderedRefillSuggestions.length > 0 ? (
          <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
            {orderedRefillSuggestions.map((suggestion, index) => {
              const applied = refillApplied(suggestion);
              return (
                <ApRefillTile
                  key={`${suggestion.kind}:${suggestion.startDate}:${suggestion.endDate}`}
                  suggestion={suggestion}
                  requiredAp={calculation.requiredAp}
                  applied={applied !== null}
                  disabled={disabled}
                  applyVariant={index === firstUnappliedIndex ? "primary" : "secondary"}
                  onApply={() => onApplyException(suggestion)}
                  onUndo={() => applied && onRemoveException(applied.uid)}
                />
              );
            })}
          </div>
        ) : calculation.refillOverlapConflict ? null : (
          <p className="text-sm text-muted-foreground">{t.noRefill}</p>
        )}
      </section>
    ) : null;
  const stockpileSteps =
    (calculation?.status === "ready" || calculation?.status === "ongoing") &&
    plan?.accessAt &&
    calculation.accessTimePassed === false ? (
      <ApStockpileSteps
        calculation={calculation}
        eventStartAt={event.startAt}
        accessAt={plan.accessAt}
        disabled={disabled}
        initialExpanded={deepLink}
        onChangeAccessAt={() => openAccessSheet("edit-access-time")}
      />
    ) : null;

  return (
    <article
      ref={articleRef}
      tabIndex={-1}
      aria-label={accessibleName}
      className="scroll-m-24"
      data-ap-event-uid={event.timelineUid}
    >
      <SectionCard className="space-y-4 p-5 md:space-y-5 md:p-6">
        {cardHeader}

        {calculation ? (
          <section className={requiredOnly ? "space-y-0" : "space-y-3"}>
            {requiredOnly ? (
              <ApResultSummary kind="required" requiredAp={calculation.requiredAp} />
            ) : calculation.resultAp !== null ? (
              <ApResultSummary
                kind="result"
                resultAp={calculation.resultAp}
                message={resultIsOngoing ? t.untilEnd : undefined}
              />
            ) : (
              <ApResultSummary kind="error" message={t.resultUnavailable} />
            )}
            {calculation.availableAp !== null && calculation.resultAp !== null ? (
              <>
                <ApComparisonBar requiredAp={calculation.requiredAp} availableAp={calculation.availableAp} />
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <p className="text-sm text-muted-foreground">
                    {t.available}{" "}
                    <span className="font-semibold text-foreground">{formatNumber(calculation.availableAp)}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="sr-only">, </span>
                    {t.needed}{" "}
                    <span className="font-semibold text-foreground">{formatNumber(calculation.requiredAp)}</span>
                  </p>
                  {!requiredOnly ? (
                    <ResultBasisControls
                      expanded={showBasis}
                      controls={basisId}
                      onToggle={() => setShowBasis((value) => !value)}
                    />
                  ) : null}
                </div>
                {!requiredOnly ? (
                  <CalculationBasisRows
                    calculation={calculation}
                    expanded={showBasis}
                    controls={basisId}
                    showStockpile={Boolean(stockpileSteps)}
                  />
                ) : null}
                {resultIsOngoing ? (
                  <p className="text-xs text-muted-foreground">
                    {calculation?.todayPurchasesIncluded ? t.ongoingWithToday : t.ongoingWithoutToday}
                  </p>
                ) : null}
              </>
            ) : null}
            {requiredOnly && pendingCaption ? <p className="text-sm text-muted-foreground">{pendingCaption}</p> : null}
          </section>
        ) : null}

        {stockpileSteps && refillSection ? (
          <div className="space-y-6 md:space-y-1">
            {stockpileSteps}
            {refillSection}
          </div>
        ) : (
          stockpileSteps
        )}
        {!stockpileSteps ? refillSection : null}

        {actionError && !accessSheetMode ? <Callout tone="destructive" title={actionError} /> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            text={t.shopCalculator}
            size="sm"
            variant="secondary"
            to={`/events/${encodeURIComponent(event.timelineUid)}/shop`}
          />
          {calculation?.status === "input-needed" ? (
            <Button text={t.enterSettings} size="sm" variant="primary" disabled={disabled} onClick={onOpenConditions} />
          ) : null}
          {calculation?.status === "not-planned" ? (
            <Button
              text={t.stockpilePlan}
              size="sm"
              variant="primary"
              disabled={disabled}
              onClick={() => openAccessSheet("add-plan")}
            />
          ) : null}
          {calculation?.status === "access-time-needed" || (resultIsOngoing && planned && !plan?.accessAt) ? (
            <Button
              text={t.enterAccessTime}
              size="sm"
              variant="primary"
              disabled={disabled}
              onClick={() => openAccessSheet("add-access-time")}
            />
          ) : null}
        </div>
      </SectionCard>

      {accessSheetMode ? (
        <BottomSheet
          Icon={undefined}
          title={accessSheetMode === "add-plan" ? t.stockpilePlan : t.accessTime}
          description={<ForeignText>{event.name}</ForeignText>}
          fitContent
          onClose={() => setAccessSheetMode(null)}
          footer={
            <Button
              text={accessSheetMode === "add-plan" ? t.add : t.save}
              size="sm"
              variant="primary"
              fullWidth
              disabled={disabled || accessSaving || !canSaveAccess || accessAt === null}
              onClick={async () => {
                if (!accessAt || !canSaveAccess || accessSaving) return;
                setAccessSaving(true);
                const saved =
                  accessSheetMode === "add-plan"
                    ? await onAddPlanWithAccessAt(accessAt)
                    : await onSaveAccessAt(accessAt);
                setAccessSaving(false);
                if (saved) setAccessSheetMode(null);
              }}
            />
          }
        >
          <div className="min-w-0 space-y-4 pb-8 break-keep">
            {actionError ? (
              <p role="alert" className="text-sm text-destructive">
                {actionError}
              </p>
            ) : null}
            <p className="text-sm text-muted-foreground">
              {accessSheetMode === "add-plan" ? t.addPlanHelp : t.accessHelp}
            </p>
            <div className="min-w-0 space-y-4">
              <Input
                label={t.date}
                type="date"
                value={accessDate}
                containerClassName="min-w-0 w-full"
                className="block min-w-0 w-full max-w-full"
                onChange={setAccessDate}
              />
              <Input
                label={t.time}
                type="time"
                value={accessTime}
                containerClassName="min-w-0 w-full"
                className="block min-w-0 w-full max-w-full"
                onChange={setAccessTime}
              />
            </div>
            {!canSaveAccess && accessAt ? (
              <p role="alert" className="text-sm text-destructive">
                {t.withinEvent}
              </p>
            ) : null}
            {accessSheetMode !== "add-plan" ? (
              <button
                type="button"
                className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                disabled={disabled || accessSaving}
                onClick={() => {
                  onRemovePlan();
                  setAccessSheetMode(null);
                }}
              >
                {t.cancelPlan}
              </button>
            ) : null}
          </div>
        </BottomSheet>
      ) : null}
    </article>
  );
}
