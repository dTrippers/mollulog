import { useState } from "react";
import { Link, useFetcher } from "react-router";
import { ContentMedia } from "~/components/v2/features/futures/ContentMedia";
import { ContentName } from "~/components/v2/features/futures/ContentName";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { Dialog } from "~/components/v2/primitives/Dialog";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import type { ContentNameSegments } from "~/domain/english-content-name";
import type { EventImage } from "~/domain/event-image";
import { formatInstant, type UtcIsoString } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import PickupStudentList from "./PickupStudentList";
import { DELETE_FAILED, formatCount, formatRate, getPickupTypeLabel, type PickupStudent } from "./pickup-record";

const messages = defineMessages({
  ko: {
    tier3Students: "모집한 ★3 학생",
    pickup: "픽업",
    exchange: "교환",
    studentListMissing: "학생 목록 미입력",
    exchangedStudents: "모집 포인트 교환 학생",
    totalPulls: "총 모집 횟수",
    notEntered: "미입력",
    tier3Stat: "★3 학생",
    pickupStat: "픽업 학생",
    count: (value: string) => `${value}회`,
    deleteFailed: "모집 기록을 삭제하지 못했어요. 다시 시도해주세요.",
    edit: "편집",
    delete: "삭제",
    deleteTitle: "정말로 이 모집 기록을 삭제할까요?",
    deleteDescription: "남긴 의견도 함께 삭제돼요. 모집한 학생에 추가된 학생은 그대로 남아요.",
    cancel: "취소",
  },
  en: {
    tier3Students: "Recruited ★3 Students",
    pickup: "Pick-Up",
    exchange: "Exchange",
    studentListMissing: "Student list not entered.",
    exchangedStudents: "Recruitment Point Exchange",
    totalPulls: "Total Pulls",
    notEntered: "Not entered",
    tier3Stat: "★3 Students",
    pickupStat: "Pick-Up",
    // The labels name what is counted, so the figure stands alone.
    count: (value: string) => value,
    deleteFailed: "Couldn't delete the recruitment record. Please try again.",
    edit: "Edit",
    delete: "Delete",
    deleteTitle: "Delete this recruitment record?",
    deleteDescription: "Your comment will be deleted with it. Students added to Recruited Students will stay there.",
    cancel: "Cancel",
  },
});

export type PickupHistoryViewProps = {
  username: string;
  uid: string;
  event: {
    events: { uid: string; name: string; nameSegments?: ContentNameSegments }[];
    // The BAQL event image of the record's first timeline entry (`timelineContentEventImage`).
    eventImage: EventImage | null;
    type: string;
    since: UtcIsoString;
  };
  recruitedStudents: PickupStudent[];
  exchangedStudents: PickupStudent[];
  stats: {
    totalTrial: number | null;
    tier3Count: number;
    pickupCount: number;
  };
  comment?: { body: string } | null;
  editable?: boolean;
};

export default function PickupHistoryView({
  username,
  uid,
  event,
  recruitedStudents,
  exchangedStudents,
  stats,
  comment,
  editable,
}: PickupHistoryViewProps) {
  const language = useSiteLanguage();
  const text = messages[language];
  const tier3Students = recruitedStudents.filter(({ tier }) => tier === 3);
  const tier3ExchangedStudents = exchangedStudents.filter(({ tier }) => tier === 3);
  // The ★3 count is known but no student was recorded, so the list says it was not entered.
  const tier3StudentListMissing = stats.tier3Count > 0 && tier3Students.length === 0;
  const opinion = comment?.body.trim() ? comment.body : null;
  const typeLabel = getPickupTypeLabel(event.type, language);

  return (
    <article className="rounded-lg bg-v2-surface p-v2-block-p">
      <div className="grid gap-v2-block-gap md:grid-cols-[minmax(0,1fr)_15rem] md:gap-x-v2-column-gap">
        <PickupHeader event={event} typeLabel={typeLabel} />
        <div className="md:col-start-2 md:row-span-2 md:row-start-1">
          <PickupStatBlock stats={stats} />
        </div>
        <div className="flex min-w-0 flex-col gap-v2-group-gap md:col-start-1">
          {tier3Students.length > 0 || tier3StudentListMissing ? (
            <PickupStudentList
              title={text.tier3Students}
              students={tier3Students}
              labelFor={({ pickup }) => (pickup ? text.pickup : undefined)}
              emptyText={text.studentListMissing}
            />
          ) : null}
          {tier3ExchangedStudents.length > 0 ? (
            <PickupStudentList
              title={text.exchangedStudents}
              students={tier3ExchangedStudents}
              labelFor={() => text.exchange}
            />
          ) : null}
          {opinion ? (
            <p className="rounded-md bg-v2-inset px-3 py-2 text-sm whitespace-pre-line text-v2-fg-secondary">
              <ForeignText>{opinion}</ForeignText>
            </p>
          ) : null}
        </div>
      </div>
      {editable ? <PickupActions username={username} uid={uid} /> : null}
    </article>
  );
}

function PickupHeader({ event, typeLabel }: { event: PickupHistoryViewProps["event"]; typeLabel: string }) {
  const displayTimeZone = useDisplayTimeZone();
  const eventImage = event.eventImage;

  return (
    <div className="flex min-w-0 items-center gap-v2-media-gap md:col-start-1">
      <ContentMedia
        source={eventImage ? { kind: "logo", image: eventImage } : { kind: "type" }}
        contentType="pickup"
        typeLabel={typeLabel}
        size="timeline"
      />
      <div className="min-w-0">
        {/* Event names keep the line breaks of the game data, one event per line. */}
        <h3 className="text-base leading-snug font-semibold text-v2-fg">
          {event.events.map((eventItem) => (
            <Link
              key={eventItem.uid}
              to={`/events/${eventItem.uid}`}
              className="block whitespace-pre-line underline decoration-transparent hover:decoration-current v2-interaction-transition"
            >
              <ContentName name={eventItem.name} segments={eventItem.nameSegments} />
            </Link>
          ))}
        </h3>
        <p className="mt-0.5 text-xs text-v2-fg-tertiary tabular-nums">
          {typeLabel} · {formatInstant(event.since, { timeZone: displayTimeZone, format: "YYYY/MM/DD" })}
        </p>
      </div>
    </div>
  );
}

function StatCell({
  label,
  value,
  rate,
  className,
}: {
  label: string;
  value: string;
  rate?: string;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 px-3 py-2", className)}>
      <p className="text-xs text-v2-fg-tertiary">{label}</p>
      <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
        <span className="text-base font-bold text-v2-fg md:text-lg">{value}</span>
        {rate ? <span className="text-xs text-v2-fg-tertiary">{rate}</span> : null}
      </p>
    </div>
  );
}

// Desktop stacks the figures in a right column. Mobile puts them in one row. A record without a trial count shows
// that count as "미입력" and leaves the ★3 figures out, since they have nothing to be compared with.
function PickupStatBlock({ stats }: { stats: PickupHistoryViewProps["stats"] }) {
  const { totalTrial } = stats;
  const text = messages[useSiteLanguage()];
  if (totalTrial === null) {
    return (
      <div className="overflow-hidden rounded-md bg-v2-inset">
        <StatCell label={text.totalPulls} value={text.notEntered} />
      </div>
    );
  }
  // A trial count of 0 has no ratio to show.
  const hasRate = totalTrial > 0;
  return (
    <div className="grid grid-cols-3 divide-x divide-v2-divider overflow-hidden rounded-md bg-v2-inset md:grid-cols-1 md:divide-x-0 md:divide-y">
      <StatCell label={text.totalPulls} value={text.count(formatCount(totalTrial))} />
      <StatCell
        label={text.tier3Stat}
        value={text.count(formatCount(stats.tier3Count))}
        rate={hasRate ? formatRate(stats.tier3Count, totalTrial) : undefined}
      />
      <StatCell
        label={text.pickupStat}
        value={text.count(formatCount(stats.pickupCount))}
        rate={hasRate ? formatRate(stats.pickupCount, totalTrial) : undefined}
      />
    </div>
  );
}

function PickupActions({ username, uid }: { username: string; uid: string }) {
  const text = messages[useSiteLanguage()];
  const fetcher = useFetcher<{ error?: string }>();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const deleting = fetcher.state !== "idle";
  const deleteFailed = fetcher.state === "idle" && fetcher.data?.error === DELETE_FAILED;

  const handleDelete = () => {
    setConfirmOpen(false);
    fetcher.submit({ uid }, { method: "delete", action: "?index" });
  };

  return (
    <div className="mt-v2-group-gap flex flex-wrap items-center justify-end gap-2">
      {deleteFailed ? (
        <StatusNotice tone="danger" className="mr-auto">
          {text.deleteFailed}
        </StatusNotice>
      ) : null}
      <Link
        to={`/@${username}/pickups/edit/${uid}`}
        className={v2ButtonClassName({ variant: "secondary", size: "sm", className: "min-w-14" })}
      >
        {text.edit}
      </Link>
      <Button
        variant="danger-subtle"
        size="sm"
        className="min-w-14"
        disabled={deleting}
        onClick={() => setConfirmOpen(true)}
      >
        {text.delete}
      </Button>
      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} title={text.deleteTitle} size="sm">
        <p className="text-sm text-v2-fg-secondary">{text.deleteDescription}</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setConfirmOpen(false)}>{text.cancel}</Button>
          <Button variant="danger" onClick={handleDelete}>
            {text.delete}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
