import { Link } from "react-router";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { LiveDot } from "~/components/v2/primitives/LiveDot";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import type { RunType } from "~/models/timeline-content";
import type { EventListItem, EventListSchedule } from "~/views/events";
import { EventBanner } from "./EventBanner";
import { formatSchedulePeriod, getScheduleBadge, runTypeLabels, scheduleOrder } from "./event-schedule";

const messages = defineMessages({
  ko: { current: "진행 중", upcoming: "예정", noSchedule: "GL 서버 일정 정보가 없어요" },
  en: { current: "Ongoing", upcoming: "Upcoming", noSchedule: "No Global server schedule yet" },
});

// One line high, so a run the event does not have keeps the same height as a row. The English run names are wider.
const scheduleRowClassName = {
  ko: "grid h-5 grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-2 text-xs",
  en: "grid h-5 grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-2 text-xs",
};

function ScheduleBadge({ schedule }: { schedule: EventListSchedule }) {
  const t = messages[useSiteLanguage()];
  const badge = getScheduleBadge(schedule);
  if (badge === null) {
    return null;
  }
  return badge === "current" ? (
    <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-v2-fg">
      <LiveDot />
      {t.current}
    </span>
  ) : (
    <span className="whitespace-nowrap font-medium text-v2-fg-secondary">{t.upcoming}</span>
  );
}

function ScheduleRow({ schedule }: { schedule: EventListSchedule }) {
  const language = useSiteLanguage();
  return (
    <div className={scheduleRowClassName[language]}>
      <span className="text-v2-fg-tertiary">{runTypeLabels[language][schedule.runType]}</span>
      <span className="whitespace-nowrap tabular-nums text-v2-fg-secondary">{formatSchedulePeriod(schedule)}</span>
      <ScheduleBadge schedule={schedule} />
    </div>
  );
}

function SchedulePlaceholder() {
  return <div aria-hidden="true" className="h-5" />;
}

function EventSchedules({ schedules }: { schedules: Partial<Record<RunType, EventListSchedule>> }) {
  const t = messages[useSiteLanguage()];
  if (!scheduleOrder.some((runType) => schedules[runType])) {
    return <p className="text-sm text-v2-fg-tertiary">{t.noSchedule}</p>;
  }
  return (
    <div className="space-y-1">
      {scheduleOrder.map((runType) => {
        const schedule = schedules[runType];
        return schedule ? <ScheduleRow key={runType} schedule={schedule} /> : <SchedulePlaceholder key={runType} />;
      })}
    </div>
  );
}

// The whole card is the link. Hover tints the card with the translucent hover token over its own surface, so nothing
// moves or resizes, and the schedule strip keeps its own surface step.
export function EventCard({ event }: { event: EventListItem }) {
  return (
    <Link
      to={`/events/${event.latestTimelineUid}`}
      className={cn(
        "group relative grid h-full grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-lg bg-v2-surface",
        v2FocusRing,
      )}
    >
      <div className="flex min-w-0 justify-center px-3 pt-3 pb-2 md:px-4">
        <EventBanner event={event} />
      </div>
      <div className="flex min-w-0 items-center px-3 pb-3 text-center md:px-4">
        <h2
          lang={event.nameLanguage}
          className="w-full min-w-0 text-sm leading-snug font-medium break-keep whitespace-pre-line text-v2-fg"
        >
          {event.name}
        </h2>
      </div>
      <div className="min-w-0 bg-v2-inset px-3 py-2.5 md:px-4">
        <EventSchedules schedules={event.schedules} />
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 group-hover:bg-v2-hover v2-interaction-transition"
      />
    </Link>
  );
}
