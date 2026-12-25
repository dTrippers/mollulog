import { Cog6ToothIcon, EyeIcon, EyeSlashIcon, PlusIcon, TrashIcon } from "@heroicons/react/16/solid";
import { type ElementType, type Ref, useEffect, useId, useMemo, useRef, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { formatPlannerPeriodRangeParts, plannerPeriodRangeLabel } from "~/domain/integrated-planner";
import type { PyroxenePlannerOptions, TimelineSourceType } from "~/domain/pyroxene-planner";
import type { ActivePyroxenePackage } from "~/domain/pyroxene-planner-view";
import {
  calculateDailyApChargePyroxene,
  calculatePackageStartDateFromRemainingDays,
  DEFAULT_BUY_PYROXENE_QUANTITY,
  PYROXENE_AP_CHARGE_MAX_COUNT,
  PYROXENE_AP_PACKAGE_CONFIG,
  PYROXENE_BUY_PRESET_GROUPS,
  PYROXENE_MONTHLY_PACKAGE_CONFIG,
  type PyroxeneMonthlyPackageType,
} from "~/domain/pyroxene-sources";
import { pyroxeneBuyPriceText } from "~/domain/pyroxene-text";
import type { PickupResources } from "~/domain/pyroxene-timeline";
import dayjs from "~/lib/dayjs";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import type { PyroxeneTimelineRepeatType } from "~/models/pyroxene-planner";
import { v2FocusRing } from "../../layout/styles";
import { Button } from "../../primitives/Button";
import { Checkbox } from "../../primitives/Checkbox";
import { IconButton } from "../../primitives/IconButton";
import { NumberInput } from "../../primitives/NumberInput";
import { Popover } from "../../primitives/Popover";
import { Switch } from "../../primitives/Switch";
import { SegmentedChoice } from "./PickupBasis";
import {
  FieldLabel,
  PlannerDialog,
  type PyroxeneResourceKey,
  ResourceIcon,
  usePyroxeneResourceLabels,
  v2TextInputClassName,
} from "./pyroxene-ui";

const KST = "Asia/Seoul";

const count = (value: number) => value.toLocaleString("en-US");

const messages = defineMessages({
  ko: {
    raidTiers: { platinum: "플래티넘", gold: "골드", silver: "실버", bronze: "브론즈" },
    tacticalLevels: { in10: "10위 내", in100: "100위 내", in200: "200위 내", over200: "200위 밖" },
    exceptionUnreadable: "기간별 AP 충전 예외를 확인할 수 없어요.",
    showInSchedule: "일정에 표시",
    showSourceInSchedule: (label: string) => `${label} 일정에 표시`,
    shown: "표시",
    hidden: "숨김",
    activePackages: "적용 중인 패키지",
    days: (days: number) => `${days}일`,
    delete: (name: string) => `${name} 삭제`,
    monthlyPackage: "청휘석 패키지",
    activeCount: (total: number) => `${total}개 적용 중`,
    addMonthlyPackage: "청휘석 패키지 추가",
    monthlyPackageSettings: "청휘석 패키지 설정",
    firstPayout: "초회 지급",
    dailyPayout: "일간 지급",
    active: "적용 중",
    noActivePackage: "적용 중인 패키지가 없어요.",
    income: "수급",
    eventRewards: "이벤트/스토리 보상",
    raid: "총력전·대결전",
    raidSettings: "총력전·대결전 설정",
    raidRewards: "총력전·대결전 보상",
    raidTier: "총력전·대결전 등급",
    missions: "임무",
    dailyMission: "일일 임무",
    daily: "일일",
    weeklyMission: "주간 임무",
    weekly: "주간",
    tactical: "전술대회",
    tacticalSettings: "전술대회 설정",
    tacticalRewards: "전술대회 보상",
    tacticalRank: "전술대회 순위",
    attendance: "출석",
    attendanceSettings: "출석 설정",
    notSet: "설정 안 함",
    buy: "청휘석 구매",
    addBuy: "청휘석 구매 추가",
    otherGain: "기타 획득",
    addOtherGain: "기타 획득 추가",
    spending: "소비",
    apCharge: "AP 충전",
    apChargeSettings: "AP 충전 설정",
    apChargeSummary: (times: number, exceptions: number) =>
      `하루 ${times}회${exceptions > 0 ? ` · 예외 ${exceptions}` : ""}`,
    off: "안 함",
    packages: "기간 패키지",
    apPackage: "AP 패키지",
    addApPackage: "AP 패키지 추가",
    hiddenStillCounted: "일정에서 숨긴 항목도 계산에는 들어가요.",
    cancel: "취소",
    save: "저장",
    add: "추가",
    addTitle: (name: string) => `${name} 추가`,
    chargesPerDay: "하루 충전 횟수",
    dailySpend: (pyroxene: number) => `매일 청휘석 ${pyroxene.toLocaleString()}개 소비`,
    exceptions: "기간별 예외",
    everyDay: (times: number) => `매일 ${times}회`,
    deleteException: (period: string) => `${period} 예외 삭제`,
    exceptionHint: "기간별 예외는 AP 플래너에서 추가할 수 있어요.",
    attendanceRewards: "5일차에 청휘석 50개, 10일차에 100개를 받아요. 저장하면 기존 출석 계획을 덮어써요.",
    attendanceStart: "출석 1일차",
    purchaseDate: "구매 날짜",
    repeatMonthly: "매월 반복 구매",
    monthlyCount: "월 구매 횟수",
    monthlyEffect: (pyroxene: number) =>
      `입력한 날짜에 ${pyroxene.toLocaleString()}개를 반영하고, 다음 달부터 매월 1일에 같은 수량을 반영해요.`,
    packageType: "패키지 종류",
    fullPackage: (pyroxene: number) => `월간 (+${pyroxene})`,
    halfPackage: (pyroxene: number) => `하프 (+${pyroxene})`,
    autoRepurchase: "만료 후 자동으로 다시 구매",
    apPackageReward: (pyroxene: number) => `구매 즉시 청휘석 ${pyroxene}개를 받아요.`,
    gainDate: "획득 날짜",
    reason: "획득 사유",
    reasonPlaceholder: "20자 이하 (예: 점검 보상)",
    reasonTooLong: "획득 사유는 20자 이하로 입력해주세요",
    products: "구매 상품",
    quantity: (pyroxene: number) => `${pyroxene.toLocaleString()}개`,
    limited: " · 한정",
    moreProducts: "다른 상품 더 보기",
    startMode: "시작 날짜 입력 방식",
    startDate: "시작 날짜",
    daysLeft: "남은 일수",
    packageStartDate: "패키지 시작 날짜",
    effectDaysLeft: "적용 효과 남은 일수",
    countedFrom: (date: string) => `${date}에 시작한 것으로 계산해요`,
  },
  en: {
    raidTiers: { platinum: "Platinum", gold: "Gold", silver: "Silver", bronze: "Bronze" },
    tacticalLevels: { in10: "Top 10", in100: "Top 100", in200: "Top 200", over200: "201+" },
    exceptionUnreadable: "We couldn't read the AP refill exception.",
    showInSchedule: "Show in Schedule",
    showSourceInSchedule: (label: string) => `Show ${label} in the schedule`,
    shown: "Shown",
    hidden: "Hidden",
    activePackages: "Active packages",
    days: (days: number) => (days === 1 ? "1 day" : `${days} days`),
    delete: (name: string) => `Delete ${name}`,
    monthlyPackage: "Pyroxene Packs",
    activeCount: (total: number) => `${total} active`,
    addMonthlyPackage: "Add Pyroxene Pack",
    monthlyPackageSettings: "Pyroxene Pack settings",
    firstPayout: "First Payout",
    dailyPayout: "Daily Payout",
    active: "Active",
    noActivePackage: "There are no active packages.",
    income: "Income",
    eventRewards: "Event/Story Rewards",
    raid: "Total/Grand Assault",
    raidSettings: "Total/Grand Assault settings",
    raidRewards: "Total/Grand Assault Rewards",
    raidTier: "Total/Grand Assault tier",
    missions: "Tasks",
    dailyMission: "Daily Tasks",
    daily: "Daily",
    weeklyMission: "Weekly Tasks",
    weekly: "Weekly",
    tactical: "Tactical Challenge",
    tacticalSettings: "Tactical Challenge settings",
    tacticalRewards: "Tactical Challenge Rewards",
    tacticalRank: "Tactical Challenge rank",
    attendance: "Attendance",
    attendanceSettings: "Attendance settings",
    notSet: "Not set",
    buy: "Pyroxene Purchase",
    addBuy: "Add Pyroxene Purchase",
    otherGain: "Other Gains",
    addOtherGain: "Add Other Gains",
    spending: "Spending",
    apCharge: "AP Refill",
    apChargeSettings: "AP Refill settings",
    apChargeSummary: (times: number, exceptions: number) =>
      `${times} a day${exceptions > 0 ? ` · ${exceptions} ${exceptions === 1 ? "exception" : "exceptions"}` : ""}`,
    off: "Off",
    packages: "Packages",
    apPackage: "2-Week AP Pack",
    addApPackage: "Add 2-Week AP Pack",
    hiddenStillCounted: "Items hidden from the schedule still count in the calculation.",
    cancel: "Cancel",
    save: "Save",
    add: "Add",
    addTitle: (name: string) => `Add ${name}`,
    chargesPerDay: "Refills per day",
    dailySpend: (pyroxene: number) => `Spends ${count(pyroxene)} Pyroxenes every day`,
    exceptions: "Period Exceptions",
    everyDay: (times: number) => `${times} a day`,
    deleteException: (period: string) => `Delete the exception for ${period}`,
    exceptionHint: "You can add period exceptions in the AP Planner.",
    attendanceRewards:
      "You get 50 Pyroxenes on day 5 and 100 on day 10. Saving replaces your current attendance plan.",
    attendanceStart: "Attendance day 1",
    purchaseDate: "Purchase date",
    repeatMonthly: "Repeat every month",
    monthlyCount: "Purchases per month",
    monthlyEffect: (pyroxene: number) =>
      `Adds ${count(pyroxene)} Pyroxenes on the date you enter, then the same amount on the 1st of each month after that.`,
    packageType: "Package type",
    fullPackage: (pyroxene: number) => `Monthly (+${pyroxene})`,
    halfPackage: (pyroxene: number) => `Half Monthly (+${pyroxene})`,
    autoRepurchase: "Buy again automatically when it expires",
    apPackageReward: (pyroxene: number) => `You get ${count(pyroxene)} Pyroxenes as soon as you buy it.`,
    gainDate: "Date received",
    reason: "Reason",
    reasonPlaceholder: "Up to 20 characters (e.g. maintenance)",
    reasonTooLong: "Enter a reason of 20 characters or fewer",
    products: "Pyroxene amount",
    quantity: (pyroxene: number) => count(pyroxene),
    limited: " · Limited",
    moreProducts: "Show more products",
    startMode: "How to enter the start date",
    startDate: "Start date",
    daysLeft: "Days left",
    packageStartDate: "Package start date",
    effectDaysLeft: "Days remaining",
    countedFrom: (date: string) => `Counted as started on ${date}`,
  },
});

const RAID_TIERS = ["platinum", "gold", "silver", "bronze"] as const;
const TACTICAL_LEVELS = ["in10", "in100", "in200", "over200"] as const;

// The tier choices show the in-game reward badges above their names.
function getRaidTierChoices(language: SiteLanguage) {
  return RAID_TIERS.map((tier) => ({
    value: tier,
    className: "py-2",
    label: (
      <span className="flex flex-col items-center gap-1">
        <img src={`/icons/raid-tier-${tier}.png`} alt="" width={96} height={73} className="h-6 w-auto" />
        {messages[language].raidTiers[tier]}
      </span>
    ),
  }));
}

export function formatApChargeExceptionPeriod(
  startDate: string,
  endDate: string,
  language: SiteLanguage = "ko",
): string {
  const startAt = dayjs.tz(`${startDate}T04:00:00`, KST).toISOString();
  const endAt = dayjs.tz(`${endDate}T04:00:00`, KST).add(1, "day").toISOString();
  const parts = formatPlannerPeriodRangeParts(startAt, endAt, KST);
  if (!parts) throw new Error(messages[language].exceptionUnreadable);
  return plannerPeriodRangeLabel(parts);
}

export type IncomePlanHandlers = {
  onOptionsChange: (options: PyroxenePlannerOptions) => void;
  onRemoveApChargeException: (uid: string) => void;
  onDeleteItem: (itemUid: string) => void;
  onSaveBuy: (
    quantity: number,
    date: Date,
    options?: { repeatType?: PyroxeneTimelineRepeatType; monthlyCount?: number },
  ) => void;
  onSaveMonthlyPackage: (startDate: Date, packageType: PyroxeneMonthlyPackageType, autoRepurchase: boolean) => void;
  onSaveApPackage: (startDate: Date, autoRepurchase: boolean) => void;
  onSaveAttendance: (startDate: Date) => void;
  onSaveOther: (resources: PickupResources, description: string, date: Date) => void;
};

type IncomeDialog = "ap" | "attendance" | "raid" | "tactical" | null;

const ROW_ACTION_CLASS_NAME =
  "inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-md text-xs font-semibold";

/** A filled square that opens a row's settings (gear) or adds an entry (plus). */
function RowAction({
  icon: Icon,
  label,
  onClick,
  buttonRef,
  expanded,
}: {
  icon: ElementType;
  label: string;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
  // For a button that opens a popover.
  expanded?: boolean;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      aria-haspopup={expanded === undefined ? undefined : "dialog"}
      title={label}
      onClick={onClick}
      className={cn(
        ROW_ACTION_CLASS_NAME,
        "w-8 bg-v2-inset text-v2-fg-secondary hover:bg-v2-filled-hover hover:text-v2-fg v2-interaction-transition",
        v2FocusRing,
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}

/** Shows or hides a source in the schedule. Hidden sources still count in the calculation. */
function VisibilityToggle({
  label,
  part,
  visible,
  onToggle,
}: {
  label: string;
  // A part of a row's source, such as 일일 for 임무.
  part?: string;
  visible: boolean;
  onToggle: () => void;
}) {
  const t = messages[useSiteLanguage()];
  const Icon = visible ? EyeIcon : EyeSlashIcon;
  return (
    <button
      type="button"
      aria-label={t.showSourceInSchedule(label)}
      title={t.showSourceInSchedule(label)}
      aria-pressed={visible}
      onClick={onToggle}
      className={cn(
        ROW_ACTION_CLASS_NAME,
        "px-2",
        visible
          ? "bg-v2-accent-subtle text-v2-accent hover:bg-v2-accent-subtle/80 v2-interaction-transition"
          : "bg-v2-inset text-v2-fg-secondary hover:bg-v2-filled-hover hover:text-v2-fg v2-interaction-transition",
        v2FocusRing,
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
      {part ? `${part} ` : ""}
      {visible ? t.shown : t.hidden}
    </button>
  );
}

function SourceRow({
  label,
  detail,
  actions,
  children,
}: {
  label: string;
  detail?: React.ReactNode;
  actions: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col py-1.5">
      {/* Actions that do not fit beside the label move to their own line, aligned to the end. */}
      <div className="flex min-h-8 flex-wrap items-center justify-end gap-x-2 gap-y-1">
        <span className="mr-auto min-w-0 flex-1 basis-auto">
          <span className="block text-sm text-v2-fg">{label}</span>
          {detail ? <span className="block text-xs text-v2-fg-tertiary tabular-nums">{detail}</span> : null}
        </span>
        <span className="flex shrink-0 items-center gap-1">{actions}</span>
      </div>
      {children}
    </div>
  );
}

function PlanGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col">
      <h3 className="pb-0.5 text-xs font-medium text-v2-fg-tertiary">{label}</h3>
      {children}
    </section>
  );
}

/** Packages bought within their active window, under the row that adds them. */
function ActivePackageList({
  packages,
  onDelete,
}: {
  packages: ActivePyroxenePackage[];
  onDelete: (uid: string) => void;
}) {
  const t = messages[useSiteLanguage()];
  if (packages.length === 0) return null;
  return (
    <ul className="mt-1 flex flex-col gap-1 border-l-2 border-v2-divider pl-3" aria-label={t.activePackages}>
      {packages.map((item) => (
        <li key={item.uid} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 text-xs">
            <span className="text-v2-fg-secondary">{item.name}</span>
            <span className="ml-1.5 text-v2-fg-tertiary tabular-nums">
              {dayjs(item.date).tz(KST).format("MM/DD")}~ · {t.days(item.activeDays)}
            </span>
          </span>
          <IconButton icon={TrashIcon} label={t.delete(item.name)} onClick={() => onDelete(item.uid)} />
        </li>
      ))}
    </ul>
  );
}

/**
 * The 청휘석 패키지 row. Its two schedule toggles and the packages in their active window open from one settings
 * button, so the row stays on one line in the narrow panel.
 */
function MonthlyPackageRow({
  packages,
  onetimeVisible,
  dailyVisible,
  onToggle,
  onAdd,
  onDelete,
}: {
  packages: ActivePyroxenePackage[];
  onetimeVisible: boolean;
  dailyVisible: boolean;
  onToggle: (type: "package_onetime" | "package_daily") => void;
  onAdd: () => void;
  onDelete: (uid: string) => void;
}) {
  const t = messages[useSiteLanguage()];
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const switchId = useId();
  return (
    <SourceRow
      label={t.monthlyPackage}
      detail={packages.length > 0 ? t.activeCount(packages.length) : undefined}
      actions={
        <>
          <RowAction icon={PlusIcon} label={t.addMonthlyPackage} onClick={onAdd} />
          <RowAction
            icon={Cog6ToothIcon}
            label={t.monthlyPackageSettings}
            buttonRef={triggerRef}
            expanded={open}
            onClick={() => setOpen((current) => !current)}
          />
          <Popover
            open={open}
            label={t.monthlyPackageSettings}
            onClose={() => setOpen(false)}
            returnFocusRef={triggerRef}
            className="flex w-[min(18rem,calc(100vw-2rem))] flex-col gap-3"
          >
            <section aria-labelledby={`${switchId}-display`} className="flex flex-col">
              <h4 id={`${switchId}-display`} className="text-xs font-medium text-v2-fg-tertiary">
                {t.showInSchedule}
              </h4>
              <Switch
                id={`${switchId}-onetime`}
                size="sm"
                label={t.firstPayout}
                checked={onetimeVisible}
                onCheckedChange={() => onToggle("package_onetime")}
              />
              <Switch
                id={`${switchId}-daily`}
                size="sm"
                label={t.dailyPayout}
                checked={dailyVisible}
                onCheckedChange={() => onToggle("package_daily")}
              />
            </section>
            <section aria-labelledby={`${switchId}-active`} className="flex flex-col gap-1">
              <h4 id={`${switchId}-active`} className="text-xs font-medium text-v2-fg-tertiary">
                {t.active}
              </h4>
              {packages.length > 0 ? (
                <ul className="flex flex-col">
                  {packages.map((item) => (
                    <li key={item.uid} className="flex min-h-8 items-center gap-2">
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="text-v2-fg">{item.name}</span>
                        <span className="ml-1.5 text-xs text-v2-fg-tertiary tabular-nums">
                          {dayjs(item.date).tz(KST).format("MM/DD")}~ · {t.days(item.activeDays)}
                        </span>
                      </span>
                      <IconButton icon={TrashIcon} label={t.delete(item.name)} onClick={() => onDelete(item.uid)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-v2-fg-secondary">{t.noActivePackage}</p>
              )}
            </section>
          </Popover>
        </>
      }
    />
  );
}

export function IncomePlanPanel({
  options,
  activePackages,
  attendanceStart,
  saving,
  handlers,
  onAdd,
}: {
  options: PyroxenePlannerOptions;
  activePackages: ActivePyroxenePackage[];
  attendanceStart: Date | null;
  saving: boolean;
  handlers: IncomePlanHandlers;
  onAdd: (tab: AddTab) => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const [dialog, setDialog] = useState<IncomeDialog>(null);
  const exceptionCount = options.consumption.apChargeExceptions.length;
  const display = options.timeline.display;
  const toggleDisplay = (type: TimelineSourceType) =>
    handlers.onOptionsChange({
      ...options,
      timeline: {
        ...options.timeline,
        display: display.includes(type) ? display.filter((item) => item !== type) : [...display, type],
      },
    });
  const visibility = (type: TimelineSourceType, label: string, part?: string) => (
    <VisibilityToggle label={label} part={part} visible={display.includes(type)} onToggle={() => toggleDisplay(type)} />
  );
  const raidLabel = t.raidTiers[options.raid.tier];
  const tacticalLevelOptions = TACTICAL_LEVELS.map((value) => ({ value, label: t.tacticalLevels[value] }));
  const tacticalLabel = t.tacticalLevels[options.tactical.level];
  const monthlyPackages = activePackages.filter((item) => item.source === "package_onetime");
  const apPackages = activePackages.filter((item) => item.source === "package_ap");

  return (
    <div className="flex flex-col gap-3">
      <PlanGroup label={t.income}>
        <SourceRow label={t.eventRewards} actions={visibility("event_reward", t.eventRewards)} />
        <SourceRow
          label={t.raid}
          detail={raidLabel}
          actions={
            <>
              <RowAction icon={Cog6ToothIcon} label={t.raidSettings} onClick={() => setDialog("raid")} />
              {visibility("raid", t.raidRewards)}
            </>
          }
        />
        <SourceRow
          label={t.missions}
          actions={
            <>
              {visibility("daily_mission", t.dailyMission, t.daily)}
              {visibility("weekly_mission", t.weeklyMission, t.weekly)}
            </>
          }
        />
        <SourceRow
          label={t.tactical}
          detail={tacticalLabel}
          actions={
            <>
              <RowAction icon={Cog6ToothIcon} label={t.tacticalSettings} onClick={() => setDialog("tactical")} />
              {visibility("tactical", t.tacticalRewards)}
            </>
          }
        />
        <SourceRow
          label={t.attendance}
          detail={attendanceStart ? `${dayjs(attendanceStart).tz(KST).format("MM/DD")}~` : t.notSet}
          actions={
            <>
              <RowAction icon={Cog6ToothIcon} label={t.attendanceSettings} onClick={() => setDialog("attendance")} />
              {visibility("attendance", t.attendance)}
            </>
          }
        />
        <SourceRow
          label={t.buy}
          actions={
            <>
              <RowAction icon={PlusIcon} label={t.addBuy} onClick={() => onAdd("buy")} />
              {visibility("buy", t.buy)}
            </>
          }
        />
        <SourceRow
          label={t.otherGain}
          actions={
            <>
              <RowAction icon={PlusIcon} label={t.addOtherGain} onClick={() => onAdd("other")} />
              {visibility("other", t.otherGain)}
            </>
          }
        />
      </PlanGroup>
      <PlanGroup label={t.spending}>
        <SourceRow
          label={t.apCharge}
          detail={
            options.consumption.apChargeCount > 0
              ? t.apChargeSummary(options.consumption.apChargeCount, exceptionCount)
              : t.off
          }
          actions={
            <>
              <RowAction icon={Cog6ToothIcon} label={t.apChargeSettings} onClick={() => setDialog("ap")} />
              {visibility("ap_charge", t.apCharge)}
            </>
          }
        />
      </PlanGroup>
      <PlanGroup label={t.packages}>
        <MonthlyPackageRow
          packages={monthlyPackages}
          onetimeVisible={display.includes("package_onetime")}
          dailyVisible={display.includes("package_daily")}
          onToggle={toggleDisplay}
          onAdd={() => onAdd("monthly")}
          onDelete={handlers.onDeleteItem}
        />
        <SourceRow
          label={t.apPackage}
          actions={
            <>
              <RowAction icon={PlusIcon} label={t.addApPackage} onClick={() => onAdd("ap")} />
              {visibility("package_ap", t.apPackage)}
            </>
          }
        >
          <ActivePackageList packages={apPackages} onDelete={handlers.onDeleteItem} />
        </SourceRow>
      </PlanGroup>
      <p className="text-xs text-v2-fg-tertiary">{t.hiddenStillCounted}</p>
      <ChoiceDialog
        open={dialog === "raid"}
        title={t.raid}
        label={t.raidTier}
        options={getRaidTierChoices(language)}
        value={options.raid.tier}
        onClose={() => setDialog(null)}
        onChange={(tier) => {
          handlers.onOptionsChange({ ...options, raid: { tier } });
          setDialog(null);
        }}
      />
      <ChoiceDialog
        open={dialog === "tactical"}
        title={t.tactical}
        label={t.tacticalRank}
        options={tacticalLevelOptions}
        value={options.tactical.level}
        onClose={() => setDialog(null)}
        onChange={(level) => {
          handlers.onOptionsChange({ ...options, tactical: { level } });
          setDialog(null);
        }}
      />
      <ApChargeDialog
        open={dialog === "ap"}
        options={options}
        onClose={() => setDialog(null)}
        onSave={(count) => {
          const display =
            count > 0 && !options.timeline.display.includes("ap_charge")
              ? [...options.timeline.display, "ap_charge" as const]
              : options.timeline.display;
          handlers.onOptionsChange({
            ...options,
            consumption: { ...options.consumption, apChargeCount: count },
            timeline: { ...options.timeline, display },
          });
          setDialog(null);
        }}
        onRemoveException={handlers.onRemoveApChargeException}
      />
      <AttendanceDialog
        open={dialog === "attendance"}
        onClose={() => setDialog(null)}
        onSave={(date) => {
          handlers.onSaveAttendance(date);
          setDialog(null);
        }}
        saving={saving}
      />
    </div>
  );
}

/** One choice that applies as soon as it is picked. */
function ChoiceDialog<T extends string>({
  open,
  title,
  label,
  options,
  value,
  onClose,
  onChange,
}: {
  open: boolean;
  title: string;
  label: string;
  options: readonly { value: T; label: React.ReactNode; className?: string }[];
  value: T;
  onClose: () => void;
  onChange: (value: T) => void;
}) {
  return (
    <PlannerDialog open={open} title={title} onClose={onClose}>
      <SegmentedChoice label={label} variant="tiles" options={[...options]} value={value} onChange={onChange} />
    </PlannerDialog>
  );
}

function ApChargeDialog({
  open,
  options,
  onClose,
  onSave,
  onRemoveException,
}: {
  open: boolean;
  options: PyroxenePlannerOptions;
  onClose: () => void;
  onSave: (count: number) => void;
  onRemoveException: (uid: string) => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const [count, setCount] = useState(options.consumption.apChargeCount);
  const inputId = useId();
  useEffect(() => {
    if (open) setCount(options.consumption.apChargeCount);
  }, [open, options.consumption.apChargeCount]);

  return (
    <PlannerDialog
      open={open}
      title={t.apCharge}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" onClick={() => onSave(count)}>
            {t.save}
          </Button>
        </>
      }
    >
      <div className="flex items-center gap-3">
        <FieldLabel htmlFor={inputId}>{t.chargesPerDay}</FieldLabel>
        <div className="ml-auto w-40">
          <NumberInput
            id={inputId}
            grouped
            showMax
            min={0}
            max={PYROXENE_AP_CHARGE_MAX_COUNT}
            value={count}
            aria-label={t.chargesPerDay}
            onValueChange={setCount}
          />
        </div>
      </div>
      <p className="text-xs text-v2-fg-secondary tabular-nums">
        {t.dailySpend(calculateDailyApChargePyroxene(count))}
      </p>
      {options.consumption.apChargeExceptions.length > 0 ? (
        <section className="flex flex-col gap-1.5">
          <h3 className="text-xs font-medium text-v2-fg-secondary">{t.exceptions}</h3>
          <ul className="flex flex-col gap-1">
            {options.consumption.apChargeExceptions.map((exception) => {
              const period = formatApChargeExceptionPeriod(exception.startDate, exception.endDate, language);
              return (
                <li
                  key={exception.uid}
                  className="flex items-center gap-2 rounded-md bg-v2-inset py-1 pr-1 pl-3 text-sm"
                >
                  <span className="min-w-0 flex-1 tabular-nums">
                    {period} · {t.everyDay(exception.count)}
                  </span>
                  <IconButton
                    icon={TrashIcon}
                    label={t.deleteException(period)}
                    onClick={() => onRemoveException(exception.uid)}
                  />
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-v2-fg-tertiary">{t.exceptionHint}</p>
        </section>
      ) : null}
    </PlannerDialog>
  );
}

function DateField({ label, value, onChange }: { label: string; value: Date; onChange: (date: Date) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <input
        id={id}
        type="date"
        className={cn(v2TextInputClassName, v2FocusRing)}
        value={dayjs(value).tz(KST).format("YYYY-MM-DD")}
        onChange={(event) => {
          if (event.currentTarget.value) onChange(dayjs.tz(`${event.currentTarget.value}T00:00:00`, KST).toDate());
        }}
      />
    </div>
  );
}

function AttendanceDialog({
  open,
  onClose,
  onSave,
  saving,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (date: Date) => void;
  saving: boolean;
}) {
  const t = messages[useSiteLanguage()];
  const [date, setDate] = useState(() => new Date());
  return (
    <PlannerDialog
      open={open}
      title={t.attendance}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" disabled={saving} onClick={() => onSave(date)}>
            {t.save}
          </Button>
        </>
      }
    >
      <p className="text-sm text-v2-fg-secondary">{t.attendanceRewards}</p>
      <DateField label={t.attendanceStart} value={date} onChange={setDate} />
    </PlannerDialog>
  );
}

export type AddTab = "buy" | "monthly" | "ap" | "other";

/** Rendered by the route so a closing panel sheet cannot remount and reopen it. */
export function AddIncomeDialog({
  tab,
  onClose,
  saving,
  handlers,
}: {
  // The kind to add, chosen by the panel row that opened the dialog; null while closed.
  tab: AddTab | null;
  onClose: () => void;
  saving: boolean;
  handlers: IncomePlanHandlers;
}) {
  const t = messages[useSiteLanguage()];
  const resourceLabels = usePyroxeneResourceLabels();
  const tabNames: Record<AddTab, string> = { buy: t.buy, monthly: t.monthlyPackage, ap: t.apPackage, other: t.otherGain };
  const open = tab !== null;
  const [buy, setBuy] = useState({
    quantity: DEFAULT_BUY_PYROXENE_QUANTITY,
    date: new Date(),
    monthly: false,
    monthlyCount: 1,
  });
  const [monthly, setMonthly] = useState<{
    type: PyroxeneMonthlyPackageType;
    startDate: Date;
    autoRepurchase: boolean;
  }>({ type: "full", startDate: new Date(), autoRepurchase: false });
  const [ap, setAp] = useState({ startDate: new Date(), autoRepurchase: false });
  const [other, setOther] = useState({
    resources: { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 } as PickupResources,
    description: "",
    date: new Date(),
  });
  const idPrefix = useId();
  const otherDescriptionError = other.description.length > 20 ? t.reasonTooLong : null;
  const otherEmpty =
    other.resources.pyroxene === 0 && other.resources.oneTimeTicket === 0 && other.resources.tenTimeTicket === 0;

  const submit = () => {
    if (tab === "buy") {
      handlers.onSaveBuy(
        buy.quantity,
        buy.date,
        buy.monthly ? { repeatType: "monthly_first", monthlyCount: buy.monthlyCount } : undefined,
      );
    } else if (tab === "monthly") {
      handlers.onSaveMonthlyPackage(monthly.startDate, monthly.type, monthly.autoRepurchase);
    } else if (tab === "ap") {
      handlers.onSaveApPackage(ap.startDate, ap.autoRepurchase);
    } else {
      handlers.onSaveOther(other.resources, other.description, other.date);
    }
    onClose();
  };

  return (
    <PlannerDialog
      open={open}
      title={t.addTitle(tab ? tabNames[tab] : "")}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button
            variant="primary"
            disabled={saving || (tab === "other" && (!!otherDescriptionError || otherEmpty))}
            onClick={submit}
          >
            {t.add}
          </Button>
        </>
      }
    >
      {tab === "buy" ? (
        <>
          <DateField label={t.purchaseDate} value={buy.date} onChange={(date) => setBuy((v) => ({ ...v, date }))} />
          <BuyPresetPicker value={buy.quantity} onChange={(quantity) => setBuy((v) => ({ ...v, quantity }))} />
          <Switch
            id={`${idPrefix}-monthly`}
            checked={buy.monthly}
            onCheckedChange={(monthlyRepeat) => setBuy((v) => ({ ...v, monthly: monthlyRepeat }))}
            label={t.repeatMonthly}
          />
          {buy.monthly ? (
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-3">
                <FieldLabel htmlFor={`${idPrefix}-count`}>{t.monthlyCount}</FieldLabel>
                <div className="ml-auto w-36">
                  <NumberInput
                    id={`${idPrefix}-count`}
                    grouped
                    min={1}
                    value={buy.monthlyCount}
                    aria-label={t.monthlyCount}
                    onValueChange={(value) => setBuy((v) => ({ ...v, monthlyCount: Math.max(1, Math.floor(value)) }))}
                  />
                </div>
              </div>
              <p className="text-xs text-v2-fg-tertiary tabular-nums">
                {t.monthlyEffect(buy.quantity * buy.monthlyCount)}
              </p>
            </div>
          ) : null}
        </>
      ) : null}
      {tab === "monthly" ? (
        <>
          <SegmentedChoice
            label={t.packageType}
            options={[
              { value: "full" as const, label: t.fullPackage(PYROXENE_MONTHLY_PACKAGE_CONFIG.full.oneTime) },
              { value: "half" as const, label: t.halfPackage(PYROXENE_MONTHLY_PACKAGE_CONFIG.half.oneTime) },
            ]}
            value={monthly.type}
            onChange={(type) => setMonthly((v) => ({ ...v, type }))}
          />
          <PackageStartInput
            key={monthly.type}
            durationDays={PYROXENE_MONTHLY_PACKAGE_CONFIG[monthly.type].repurchaseIntervalDays}
            value={monthly.startDate}
            onChange={(startDate) => setMonthly((v) => ({ ...v, startDate }))}
          />
          <Checkbox
            id={`${idPrefix}-monthly-repurchase`}
            checked={monthly.autoRepurchase}
            onCheckedChange={(autoRepurchase) => setMonthly((v) => ({ ...v, autoRepurchase }))}
          >
            {t.autoRepurchase}
          </Checkbox>
        </>
      ) : null}
      {tab === "ap" ? (
        <>
          <p className="text-sm text-v2-fg-secondary">{t.apPackageReward(PYROXENE_AP_PACKAGE_CONFIG.oneTime)}</p>
          <PackageStartInput
            durationDays={PYROXENE_AP_PACKAGE_CONFIG.repurchaseIntervalDays}
            value={ap.startDate}
            onChange={(startDate) => setAp((v) => ({ ...v, startDate }))}
          />
          <Checkbox
            id={`${idPrefix}-ap-repurchase`}
            checked={ap.autoRepurchase}
            onCheckedChange={(autoRepurchase) => setAp((v) => ({ ...v, autoRepurchase }))}
          >
            {t.autoRepurchase}
          </Checkbox>
        </>
      ) : null}
      {tab === "other" ? (
        <>
          <DateField label={t.gainDate} value={other.date} onChange={(date) => setOther((v) => ({ ...v, date }))} />
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor={`${idPrefix}-description`}>{t.reason}</FieldLabel>
            <input
              id={`${idPrefix}-description`}
              type="text"
              placeholder={t.reasonPlaceholder}
              value={other.description}
              aria-invalid={otherDescriptionError ? true : undefined}
              aria-describedby={otherDescriptionError ? `${idPrefix}-description-error` : undefined}
              onChange={(event) => {
                // Read the value now: the updater runs after the event, when currentTarget is already null.
                const description = event.currentTarget.value;
                setOther((v) => ({ ...v, description }));
              }}
              className={cn(v2TextInputClassName, v2FocusRing, "aria-invalid:border-v2-danger")}
            />
            {otherDescriptionError ? (
              <p id={`${idPrefix}-description-error`} role="alert" className="text-xs text-v2-danger">
                {otherDescriptionError}
              </p>
            ) : null}
          </div>
          {(["pyroxene", "tenTimeTicket", "oneTimeTicket"] as PyroxeneResourceKey[]).map((key) => (
            <div key={key} className="flex items-center gap-3">
              <ResourceIcon resource={key} className="size-6" />
              <label htmlFor={`${idPrefix}-${key}`} className="min-w-0 flex-1 text-sm text-v2-fg">
                {resourceLabels[key]}
              </label>
              <div className="w-40">
                <NumberInput
                  id={`${idPrefix}-${key}`}
                  grouped
                  formatThousands
                  min={0}
                  value={other.resources[key]}
                  aria-label={resourceLabels[key]}
                  onValueChange={(value) => setOther((v) => ({ ...v, resources: { ...v.resources, [key]: value } }))}
                />
              </div>
            </div>
          ))}
        </>
      ) : null}
    </PlannerDialog>
  );
}

function BuyPresetPicker({ value, onChange }: { value: number; onChange: (quantity: number) => void }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const [showAll, setShowAll] = useState(false);
  const presets = useMemo(
    () =>
      PYROXENE_BUY_PRESET_GROUPS.flatMap((group) =>
        group.presets.map((preset) => ({ ...preset, limited: group.id === "limited" })),
      ),
    [],
  );
  const visible = showAll ? presets : presets.slice(0, 3);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-v2-fg-secondary">{t.products}</span>
      <div className="grid grid-cols-3 gap-1.5">
        {visible.map((preset) => {
          const selected = value === preset.quantity;
          return (
            <button
              key={`${preset.limited ? "limited" : "regular"}-${preset.quantity}`}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(preset.quantity)}
              className={cn(
                "flex cursor-pointer flex-col items-start rounded-md px-2.5 py-1.5 text-left",
                selected ? "bg-v2-selected text-v2-on-selected" : "bg-v2-inset text-v2-fg hover:bg-v2-filled-hover v2-interaction-transition",
                v2FocusRing,
              )}
            >
              <span className="text-sm font-semibold tabular-nums">{t.quantity(preset.quantity)}</span>
              <span className="text-xs opacity-80 tabular-nums">
                {pyroxeneBuyPriceText(preset.price, language)}
                {preset.limited ? t.limited : ""}
              </span>
            </button>
          );
        })}
      </div>
      {!showAll ? (
        <Button variant="text" size="sm" onClick={() => setShowAll(true)}>
          {t.moreProducts}
        </Button>
      ) : null}
    </div>
  );
}

function PackageStartInput({
  durationDays,
  value,
  onChange,
}: {
  durationDays: number;
  value: Date;
  onChange: (date: Date) => void;
}) {
  const t = messages[useSiteLanguage()];
  const [mode, setMode] = useState<"date" | "remaining">("date");
  const [remaining, setRemaining] = useState(durationDays - 1);
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <SegmentedChoice
        label={t.startMode}
        options={[
          { value: "date" as const, label: t.startDate },
          { value: "remaining" as const, label: t.daysLeft },
        ]}
        value={mode}
        onChange={(next) => {
          setMode(next);
          if (next === "remaining") onChange(calculatePackageStartDateFromRemainingDays(remaining, durationDays));
        }}
      />
      {mode === "date" ? (
        <DateField label={t.packageStartDate} value={value} onChange={onChange} />
      ) : (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <FieldLabel htmlFor={id}>{t.effectDaysLeft}</FieldLabel>
            <div className="ml-auto w-36">
              <NumberInput
                id={id}
                grouped
                showMax
                min={0}
                max={durationDays - 1}
                value={remaining}
                aria-label={t.effectDaysLeft}
                onValueChange={(days) => {
                  setRemaining(days);
                  onChange(calculatePackageStartDateFromRemainingDays(days, durationDays));
                }}
              />
            </div>
          </div>
          <p className="text-xs text-v2-fg-tertiary tabular-nums">
            {t.countedFrom(dayjs(value).tz(KST).format("MM/DD"))}
          </p>
        </div>
      )}
    </div>
  );
}
