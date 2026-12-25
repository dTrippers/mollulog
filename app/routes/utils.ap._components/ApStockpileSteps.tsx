import { useEffect, useId, useState } from "react";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { Button } from "~/components/primitives";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { ApPlannerCalculation } from "~/domain/ap-planner";
import { formatApDate, formatApShortDate } from "~/domain/ap-planner";
import dayjs from "~/lib/dayjs";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES } from "~/lib/site-language";
import ApDisclosureButton from "./ApDisclosureButton";

const KST = "Asia/Seoul";

const messages = defineMessages({
  ko: {
    mailboxAp: (ap: string) => `우편함 ${ap} AP`,
    cafeAp: (ap: string) => `카페 ${ap} AP`,
    dayBefore: "하루 전",
    openingDay: "개최일",
    loginDay: "접속일",
    daysBefore: (days: number) => `${days}일 전`,
    cannotStockpile: "모을 수 없어요",
    heading: "AP 모으기",
    start: "모으기 시작",
    accessTime: "접속할 시각",
    change: "변경",
    atLogin: "접속 시",
    holding: (ap: string) => `약 ${ap} AP 보유`,
    included: (note: string) => ` (${note} 포함)`,
    afterPrevious: "앞 이벤트",
    startsAfter: "가 끝난 뒤부터 모아요.",
    endsAfter: "가 접속할 시각 뒤에 끝나서 미리 모을 AP가 없어요.",
    startPassed: "모으기 시작 시각이 지났어요. 그 뒤 AP를 쓰지 않았다고 가정해요.",
    showSteps: "모으기 순서 보기",
    usable: (ap: string) => `사용 가능 약 ${ap} AP`,
    mailbox: (ap: string) => `우편함 ${ap}`,
    held: (ap: string) => `보유 ${ap}`,
  },
  en: {
    mailboxAp: (ap: string) => `${ap} AP in the mailbox`,
    cafeAp: (ap: string) => `${ap} AP in the cafe`,
    dayBefore: "1 day before",
    openingDay: "Opening day",
    loginDay: "Login day",
    daysBefore: (days: number) => `${days} ${days === 1 ? "day" : "days"} before`,
    cannotStockpile: "Nothing to stockpile",
    heading: "Stockpiling AP",
    start: "Start",
    accessTime: "Login time",
    change: "Change",
    atLogin: "At login",
    holding: (ap: string) => `About ${ap} AP held`,
    included: (note: string) => ` (including ${note})`,
    afterPrevious: "Previous event",
    startsAfter: " ends first, so stockpiling starts after it.",
    endsAfter: " ends after your login time, so there is no AP to stockpile in advance.",
    startPassed: "The start time has passed. This assumes you have spent no AP since then.",
    showSteps: "Show stockpile steps",
    usable: (ap: string) => `About ${ap} AP usable`,
    mailbox: (ap: string) => `Mailbox ${ap}`,
    held: (ap: string) => `Held ${ap}`,
  },
});

function dayDifference(fromDate: string, toDate: string) {
  return dayjs.tz(`${fromDate}T12:00:00`, KST).diff(dayjs.tz(`${toDate}T12:00:00`, KST), "day");
}

export default function ApStockpileSteps({
  calculation,
  eventStartAt,
  accessAt,
  disabled = false,
  initialExpanded = false,
  onChangeAccessAt,
}: {
  calculation: ApPlannerCalculation;
  eventStartAt: string;
  accessAt: string;
  disabled?: boolean;
  initialExpanded?: boolean;
  onChangeAccessAt: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const formatNumber = (value: number) => value.toLocaleString(NUMBER_LOCALES[language]);
  const formatDay = (date: dayjs.Dayjs) => formatApDate(date.toISOString(), language);
  const [expanded, setExpanded] = useState(initialExpanded);
  const listId = useId();
  useEffect(() => setExpanded(initialExpanded), [initialExpanded]);

  const accessStep = calculation.stockpileSteps.find((step) => step.kind === "access");
  const pendingNote = accessStep
    ? [
        accessStep.mailboxAp ? t.mailboxAp(formatNumber(accessStep.mailboxAp)) : null,
        accessStep.unclaimedCafeAp ? t.cafeAp(formatNumber(accessStep.unclaimedCafeAp)) : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const accessDateKey = dayjs(accessAt).tz(KST).format("YYYY-MM-DD");
  const eventDateKey = dayjs(eventStartAt).tz(KST).format("YYYY-MM-DD");
  const groupedSteps = new Map<string, typeof calculation.stockpileSteps>();
  for (const step of calculation.stockpileSteps) {
    const dateKey = dayjs(step.at).tz(KST).format("YYYY-MM-DD");
    groupedSteps.set(dateKey, [...(groupedSteps.get(dateKey) ?? []), step]);
  }

  const stockpileStart = calculation.stockpileStartsAt;
  const startDateKey = stockpileStart ? dayjs(stockpileStart).tz(KST).format("YYYY-MM-DD") : null;
  const startDaysBeforeAccess = startDateKey ? dayDifference(accessDateKey, startDateKey) : null;
  const startLabel =
    startDaysBeforeAccess === null
      ? null
      : startDaysBeforeAccess === 1
        ? t.dayBefore
        : startDaysBeforeAccess === 0
          ? accessDateKey === eventDateKey
            ? t.openingDay
            : t.loginDay
          : t.daysBefore(startDaysBeforeAccess);
  const startValue =
    stockpileStart && startLabel
      ? `${startLabel}${language === "en" ? "," : ""} ${formatApDate(stockpileStart, language)} ${dayjs(stockpileStart).tz(KST).format("HH:mm")}`
      : t.cannotStockpile;

  return (
    <section className="space-y-3 break-keep">
      <h4 className="text-sm font-semibold">{t.heading}</h4>
      <dl className="space-y-2 text-sm sm:max-w-xl">
        <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] gap-3">
          <dt className="text-muted-foreground">{t.start}</dt>
          <dd className="font-medium tabular-nums">{startValue}</dd>
        </div>
        <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-3">
          <dt className="text-muted-foreground">{t.accessTime}</dt>
          <dd className="flex min-w-0 flex-wrap items-center gap-2 font-medium tabular-nums">
            <span>{formatApShortDate(accessAt, language)}</span>
            <Button text={t.change} size="xs" variant="default" disabled={disabled} onClick={onChangeAccessAt} />
          </dd>
        </div>
        {accessStep ? (
          <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] gap-3">
            <dt className="text-muted-foreground">{t.atLogin}</dt>
            <dd className="tabular-nums">
              <span className="font-semibold">{t.holding(formatNumber(accessStep.ap))}</span>
              {pendingNote ? <span className="text-muted-foreground">{t.included(pendingNote)}</span> : null}
            </dd>
          </div>
        ) : null}
      </dl>

      {calculation.overlapEventName ? (
        <p className="text-xs text-muted-foreground">
          {t.afterPrevious}
          {language === "en" ? " " : ""}(<ForeignText>{calculation.overlapEventName}</ForeignText>)
          {calculation.stockpileStartsAt ? t.startsAfter : t.endsAfter}
        </p>
      ) : null}
      {calculation.stockpileStartPassed && calculation.stockpileStartsAt ? (
        <p className="text-xs text-muted-foreground">{t.startPassed}</p>
      ) : null}

      {calculation.stockpileSteps.length > 0 ? (
        <>
          <ApDisclosureButton expanded={expanded} controls={listId} onClick={() => setExpanded((value) => !value)}>
            {t.showSteps}
          </ApDisclosureButton>
          <div id={listId} hidden={!expanded} className="space-y-4">
            <ol className="space-y-4">
              {[...groupedSteps.entries()].map(([dateKey, steps]) => {
                const date = dayjs.tz(`${dateKey}T12:00:00`, KST);
                const daysBeforeAccess = dayDifference(accessDateKey, dateKey);
                const dayLabel =
                  dateKey === accessDateKey
                    ? accessDateKey === eventDateKey
                      ? t.openingDay
                      : t.loginDay
                    : daysBeforeAccess === 1
                      ? t.dayBefore
                      : t.daysBefore(Math.max(1, daysBeforeAccess));
                return (
                  <li key={dateKey} className="grid min-w-0 gap-1 md:grid-cols-[4.25rem_minmax(0,1fr)] md:gap-4">
                    <div className="md:pt-1">
                      <p className="whitespace-nowrap text-sm font-semibold text-foreground md:hidden">
                        {dayLabel} · {formatDay(date)}
                      </p>
                      <p className="hidden text-sm font-semibold text-foreground md:block">{dayLabel}</p>
                      <p className="hidden text-xs text-muted-foreground md:block">{formatDay(date)}</p>
                    </div>
                    <ul className="min-w-0 space-y-1">
                      {steps.map((step) => (
                        <li
                          key={`${step.at}:${step.kind}`}
                          className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-2 gap-y-1 py-1 text-sm md:grid-cols-[3.5rem_minmax(0,1fr)_auto]"
                        >
                          <span className="font-medium tabular-nums">{dayjs(step.at).tz(KST).format("HH:mm")}</span>
                          <span className="min-w-0 text-muted-foreground">{step.label}</span>
                          <span
                            className={
                              step.kind === "access"
                                ? "whitespace-nowrap font-semibold tabular-nums"
                                : "whitespace-nowrap text-xs tabular-nums text-muted-foreground"
                            }
                          >
                            {step.kind === "access"
                              ? t.usable(formatNumber(step.ap))
                              : step.kind === "after-access"
                                ? `+${formatNumber(step.receivedAp ?? 0)} AP`
                                : step.kind === "mailbox"
                                  ? t.mailbox(formatNumber(step.mailboxAp ?? 0))
                                  : step.mailboxAp
                                    ? `${t.held(formatNumber(step.ap))} · ${t.mailbox(formatNumber(step.mailboxAp))}`
                                    : t.held(formatNumber(step.ap))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ol>
          </div>
        </>
      ) : null}
    </section>
  );
}
