import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { ChatBubbleOvalLeftEllipsisIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { ContentNameWithIcon } from "~/components/v2/features/futures/ContentName";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { AttributeStripes } from "~/components/v2/features/students/AttributeStripes";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { LiveDot } from "~/components/v2/primitives/LiveDot";
import { TrailingIconText } from "~/components/v2/primitives/TrailingIconText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { formatOpenEndedStart } from "~/domain/futures/futures-view-model";
import type { UtcIsoString } from "~/lib/date-time";
import { formatInstant } from "~/lib/date-time";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { messages as favoriteMessages } from "~/messages/profile/favorite";
import { equipmentCategoryImageUrl } from "~/models/assets";
import {
  countDaysUntilStart,
  type FavoriteEvent,
  type FavoriteEventOpinion,
  type FavoriteEventStudent,
} from "./favorite-events";

const NO_FAVORITE_LABEL = { visible: false, icon: "unfavorited", countText: null, accessibleName: "" } as const;
const OPINION_PREVIEW_LENGTH = 50;

// One event with the favorite students the profile owner registered for it: each student's attributes and the
// equipment and artifact items they need, then the event's opinion summary.
export function FavoriteEventCard({ event, now }: { event: FavoriteEvent; now: UtcIsoString }) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const start = formatInstant(event.since, { timeZone, format: "YYYY/MM/DD" });
  const daysUntilStart = countDaysUntilStart(event.since, now, timeZone);
  const titleId = `favorite-event-${event.uid}`;

  return (
    <article aria-labelledby={titleId} className="rounded-lg bg-v2-surface p-v2-block-p">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 id={titleId} className="text-base font-semibold text-v2-fg">
            <Link
              to={`/events/${event.uid}`}
              prefetch="intent"
              className={cn(
                "whitespace-pre-line underline decoration-transparent hover:decoration-current v2-interaction-transition",
                v2FocusRing,
              )}
              {...getV2LinkTransitionProps("forward")}
            >
              {event.nameSegments ? (
                <ContentNameWithIcon name={event.name} segments={event.nameSegments}>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="ml-1 inline-block size-4 align-middle text-v2-fg-tertiary"
                  />
                </ContentNameWithIcon>
              ) : (
                <TrailingIconText text={event.name}>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="ml-1 inline-block size-4 align-middle text-v2-fg-tertiary"
                  />
                </TrailingIconText>
              )}
            </Link>
          </h3>
          <p className="mt-1 text-xs tabular-nums text-v2-fg-secondary">
            {event.until === null
              ? formatOpenEndedStart(start, event.contentType, language)
              : `${start} ~ ${formatInstant(event.until, { timeZone, format: "YYYY/MM/DD" })}`}
          </p>
        </div>
        {daysUntilStart > 0 ? (
          <span className="shrink-0 rounded-md border border-v2-divider px-2 py-1 text-sm font-bold tabular-nums text-v2-fg">
            D-{daysUntilStart}
          </span>
        ) : null}
      </header>

      <ul className="mt-v2-block-gap flex flex-col gap-4">
        {event.students.map((student) => (
          <FavoriteStudentRow key={student.key} student={student} />
        ))}
      </ul>

      <OpinionSummary opinion={event.opinion} />
    </article>
  );
}

function FavoriteStudentRow({ student }: { student: FavoriteEventStudent }) {
  const language = useSiteLanguage();
  const t = favoriteMessages[language];
  const equipmentNames: Partial<Record<string, string>> = gameTerms[language].equipmentType;
  const meta = [student.recruitmentLabel, student.school].filter((text): text is string => Boolean(text));
  const hasResources = student.equipments.length > 0 || student.artifactItems.length > 0;

  return (
    <li className="flex items-start gap-3">
      <span className="w-14 shrink-0 sm:w-16">
        <StudentThumb
          studentUid={student.uid}
          name={student.name}
          nameLanguage={student.nameLanguage}
          variant={null}
          recruitmentLabel=""
          isNew={false}
          favorite={NO_FAVORITE_LABEL}
          showCaption={false}
          fluid
        />
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        {student.uid ? (
          <Link
            to={`/students/${student.uid}`}
            prefetch="intent"
            className={cn(
              "inline-flex items-center gap-1 text-sm font-semibold text-v2-fg underline decoration-transparent hover:decoration-current v2-interaction-transition",
              v2FocusRing,
            )}
            {...getV2LinkTransitionProps("forward")}
          >
            <span lang={student.nameLanguage}>{student.name}</span>
            <ChevronRightIcon aria-hidden="true" className="size-4 text-v2-fg-tertiary" />
          </Link>
        ) : (
          <p className="text-sm font-semibold text-v2-fg" lang={student.nameLanguage}>
            {student.name}
          </p>
        )}
        {meta.length > 0 ? <p className="text-xs text-v2-fg-secondary">{meta.join(" · ")}</p> : null}
        <AttributeStripes attackType={student.attackType} defenseType={student.defenseType} role={student.role} />
        {hasResources ? (
          <ul aria-label={t.materials({ name: student.name })} className="flex flex-wrap gap-1.5 pt-0.5">
            {student.equipments.map((equipment) => (
              <li key={`equipment-${equipment}`}>
                <ResourceThumb
                  itemUid={equipment}
                  name={equipmentNames[equipment] ?? equipment}
                  imageUrl={equipmentCategoryImageUrl(equipment)}
                  size="drop"
                  nameTooltip
                />
              </li>
            ))}
            {student.artifactItems.map((item) => (
              <li key={`artifact-${item.uid}`}>
                <ResourceThumb itemUid={item.uid} rarity={item.rarity} size="drop" />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

function OpinionSummary({ opinion }: { opinion: FavoriteEventOpinion }) {
  const language = useSiteLanguage();
  const t = favoriteMessages[language];
  if (opinion === null) {
    return (
      <p className="mt-v2-block-gap flex items-center gap-2 rounded-md bg-v2-inset px-3 py-2 text-sm text-v2-fg-disabled">
        <ChatBubbleOvalLeftEllipsisIcon className="size-4 shrink-0" aria-hidden="true" />
        {t.opinionsFailed}
      </p>
    );
  }

  const preview = opinion.pinnedBody
    ? opinion.pinnedBody.length > OPINION_PREVIEW_LENGTH
      ? `${opinion.pinnedBody.slice(0, OPINION_PREVIEW_LENGTH)}…`
      : opinion.pinnedBody
    : null;

  return (
    <p className="mt-v2-block-gap flex items-center gap-2 rounded-md bg-v2-inset px-3 py-2 text-sm text-v2-fg">
      <ChatBubbleOvalLeftEllipsisIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
      <span className="flex shrink-0 items-center gap-2">
        <span className="text-v2-fg-tertiary tabular-nums" aria-hidden="true">
          {opinion.count.toLocaleString(NUMBER_LOCALES[language])}
        </span>
        <span className="sr-only">
          {t.opinionCount({ count: opinion.count.toLocaleString(NUMBER_LOCALES[language]), value: opinion.count })}
        </span>
        {opinion.hasRecentOpinion ? (
          <>
            <LiveDot />
            <span className="sr-only">{t.recentOpinion}</span>
          </>
        ) : null}
      </span>
      <span className={cn("min-w-0 flex-1 truncate", preview ? "text-v2-fg" : "text-v2-fg-tertiary")}>
        {preview ? <ForeignText>{preview}</ForeignText> : t.noOpinion}
      </span>
    </p>
  );
}
