import { ChevronRightIcon, StarIcon } from "@heroicons/react/16/solid";
import { ClockIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { FutureContentGroup } from "~/domain/futures/content-timeline-grouping";
import {
  type FutureSpecialCase,
  formatContentPeriod,
  getCautionText,
  getDayDividerParts,
  getFaceStack,
  getFutureSpecialCases,
  getRemainingTime,
  isOngoingFutureContent,
  selectFutureMediaSource,
} from "~/domain/futures/futures-view-model";
import { formatInstantDateKey, type UtcIsoString } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import { messages as futuresMessages } from "~/messages/futures/futures";
import { getV2LinkTransitionProps } from "../../layout/screen-transition";
import { v2FocusRing } from "../../layout/styles";
import { Button } from "../../primitives/Button";
import { ContentMedia } from "./ContentMedia";
import { ContentName } from "./ContentName";
import { ContentHighlightOverlay } from "./FeaturedContentBanner";
import { getFutureMediaTypeLabel } from "./labels";
import StudentPortrait from "../students/StudentPortrait";
import { RemainingLabel } from "./RemainingLabel";
import type { FutureViewContent } from "./types";

export type FutureListProps = {
  groups: FutureContentGroup<FutureViewContent>[];
  now: UtcIsoString;
  timeZone: string;
  revealedSpoilers: ReadonlySet<string>;
  onRevealSpoiler: (contentUid: string) => void;
  onOpenContent: (contentUid: string) => void;
  highlightedContentUid?: string | null;
  highlightAnimationKey?: number;
};

// Date blocks of fixed-column rows. Desktop rows align every element on one x line, and each row is one line: the name
// truncates first, and the remaining time and notes sit after it. Mobile stacks the name, the notes, and the type with the
// period. The list has no opinions and no quick panel.
export function FutureList({
  groups,
  now,
  timeZone,
  revealedSpoilers,
  onRevealSpoiler,
  onOpenContent,
  highlightedContentUid,
  highlightAnimationKey = 0,
}: FutureListProps) {
  const t = futuresMessages[useSiteLanguage()];
  return (
    <div className="space-y-5">
      {groups.map((group) => {
        const key = group.groupDate ? formatInstantDateKey(group.groupDate, timeZone) : "live";
        const headingId = `future-list-${key}`;
        return (
          <section key={key} aria-labelledby={headingId} className="overflow-hidden rounded-lg bg-v2-surface">
            <header className="flex min-h-v2-row-min items-center justify-between gap-3 border-b border-v2-inset px-v2-block-p py-2">
              {group.groupDate === null ? (
                <h2 id={headingId} className="text-sm font-semibold text-v2-live">
                  {t.ongoingMark}
                </h2>
              ) : (
                <h2 id={headingId} className="text-sm text-v2-fg">
                  <DateHeading since={group.groupDate} now={now} timeZone={timeZone} />
                </h2>
              )}
              <span className="text-xs text-v2-fg-tertiary tabular-nums">
                {t.contentCount({ count: group.contents.length })}
              </span>
            </header>
            <ul className="divide-y divide-v2-inset">
              {group.contents.map((content) => (
                <li
                  key={content.uid}
                  data-futures-content-uid={content.uid}
                  tabIndex={-1}
                  className="v2-featured-target relative"
                >
                  <ListRow
                    content={content}
                    now={now}
                    timeZone={timeZone}
                    revealed={revealedSpoilers.has(content.uid)}
                    onRevealSpoiler={onRevealSpoiler}
                    onOpenContent={onOpenContent}
                  />
                  {highlightedContentUid === content.uid && highlightAnimationKey > 0 ? (
                    <ContentHighlightOverlay animationKey={highlightAnimationKey} />
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function DateHeading({ since, now, timeZone }: { since: UtcIsoString; now: UtcIsoString; timeZone: string }) {
  const parts = getDayDividerParts(since, now, timeZone, useSiteLanguage());
  return (
    <>
      <span className="font-semibold tabular-nums">{parts.dateText}</span>{" "}
      <span className="text-xs text-v2-fg-tertiary tabular-nums">{parts.relativeText}</span>
    </>
  );
}

function ListRow({
  content,
  now,
  timeZone,
  revealed,
  onRevealSpoiler,
  onOpenContent,
}: {
  content: FutureViewContent;
  now: UtcIsoString;
  timeZone: string;
  revealed: boolean;
  onRevealSpoiler: (contentUid: string) => void;
  onOpenContent: (contentUid: string) => void;
}) {
  const language = useSiteLanguage();
  const t = futuresMessages[language];
  const hidden = content.isSpoiler && !revealed;
  const linkable = content.linkable && !hidden;
  const typeLabel = getFutureMediaTypeLabel(content, language);
  const ongoing = isOngoingFutureContent(content.since, content.until, now);
  const remaining =
    ongoing && content.until && !content.endless ? getRemainingTime(content.until, now, timeZone) : null;
  const specialCases = getFutureSpecialCases({
    contentType: content.contentType,
    tags: content.tags,
    recruitments: content.students,
    recruitmentPeriod: content.recruitmentPeriod,
    since: content.since,
    until: content.until,
    endless: content.endless,
    now,
    timeZone,
    language,
  });
  const hasLongNotes = specialCases.some((specialCase) => specialCase.kind === "caution-period");
  // A hidden spoiler row shows the same period as any other row.
  const period = formatContentPeriod({
    since: content.since,
    until: content.until,
    endless: content.endless,
    contentType: content.contentType,
    timeZone,
    language,
  });
  const name = content.name.replaceAll("\n", " ");
  const media = (
    <ContentMedia
      source={selectFutureMediaSource({
        hidden,
        isRaid: content.raid !== null,
        boss: content.raid?.boss ?? null,
        eventImage: content.eventImage,
      })}
      contentType={content.contentType}
      typeLabel={typeLabel}
      size="row"
    />
  );

  const notes = hidden ? null : (
    <span
      className={cn(
        "flex shrink-0 items-center gap-2 text-xs whitespace-nowrap",
        (hasLongNotes || language === "en") && "lg:min-w-0 lg:flex-initial lg:overflow-hidden",
        // The English name goes first. A note that does not fit whole wraps out of the line; the period column still has the dates.
        language === "en" && !hasLongNotes && "lg:h-4 lg:flex-wrap lg:before:h-4 lg:before:w-px",
      )}
    >
      {remaining ? (
        <span
          className={
            hasLongNotes
              ? cn(
                  specialCases.length > 0 ? "lg:shrink-0" : "lg:min-w-0 lg:flex-1",
                  "lg:[&>span]:block lg:[&>span]:truncate",
                )
              : undefined
          }
        >
          <RemainingLabel remaining={remaining} />
        </span>
      ) : null}
      {specialCases.map((specialCase, index) => (
        <SpecialNote
          key={specialCase.kind}
          specialCase={specialCase}
          constrained={hasLongNotes}
          flexible={hasLongNotes && index === specialCases.length - 1}
        />
      ))}
    </span>
  );

  const faces = hidden ? { shown: [], extra: 0 } : getFaceStack(content.students);
  const row = (
    <div
      className={cn(
        "flex items-center gap-3 px-v2-block-p py-2 lg:grid lg:min-h-v2-row-min lg:grid-cols-[2rem_7rem_minmax(0,1fr)_6.25rem_6.5rem_1rem] lg:gap-x-3 lg:py-1",
      )}
    >
      {media}
      <span className="hidden truncate text-xs text-v2-fg-tertiary lg:block">{typeLabel}</span>
      <div className="min-w-0 flex-1 lg:flex lg:items-center lg:gap-3">
        {hidden ? (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-v2-fg">{t.spoilerNotice}</span>
            <Button variant="secondary" size="sm" onClick={() => onRevealSpoiler(content.uid)}>
              {t.showContent}
            </Button>
          </div>
        ) : (
          <p
            className={cn(
              "min-w-0 truncate text-sm font-semibold text-v2-fg",
              language === "en" ? "max-lg:whitespace-normal max-lg:line-clamp-2 lg:max-w-full lg:shrink-0" : hasLongNotes && "lg:flex-none lg:max-w-[40%]",
            )}
            title={name}
          >
            <ContentName name={content.name} segments={content.nameSegments} singleLine />
          </p>
        )}
        {notes}
        <p className="mt-0.5 text-xs text-v2-fg-tertiary tabular-nums lg:hidden">
          {typeLabel} · {period}
        </p>
      </div>
      <div className="hidden items-center lg:flex" aria-hidden="true">
        {faces.shown.map((entry, index) => (
          <FaceImage key={entry.entryKey} studentUid={entry.studentUid} overlapped={index > 0} />
        ))}
        {faces.extra > 0 ? <span className="ml-1 text-xs text-v2-fg-tertiary tabular-nums">+{faces.extra}</span> : null}
      </div>
      <span className="hidden text-right text-sm text-v2-fg-secondary tabular-nums lg:block">{period}</span>
      {linkable ? (
        <ChevronRightIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
      ) : (
        <span aria-hidden="true" className="size-4 shrink-0" />
      )}
    </div>
  );

  if (linkable) {
    return (
      <Link
        to={content.link}
        state={content.navigationState}
        prefetch="intent"
        aria-label={name}
        className={cn("block hover:bg-v2-hover v2-interaction-transition", v2FocusRing)}
        {...getV2LinkTransitionProps("forward", () => onOpenContent(content.uid))}
      >
        {row}
      </Link>
    );
  }
  return <div>{row}</div>;
}

function FaceImage({ studentUid, overlapped }: { studentUid: string | null; overlapped: boolean }) {
  return (
    <StudentPortrait
      uid={studentUid}
      className={cn(
        "size-6 overflow-hidden rounded-full border border-v2-surface object-cover",
        overlapped && "-ml-1.5",
      )}
    />
  );
}

function SpecialNote({
  specialCase,
  constrained = false,
  flexible = false,
}: {
  specialCase: FutureSpecialCase;
  constrained?: boolean;
  flexible?: boolean;
}) {
  const language = useSiteLanguage();
  const noteClassName = flexible ? "lg:min-w-0 lg:flex-1" : constrained ? "lg:shrink-0" : undefined;
  const textClassName = flexible ? "lg:min-w-0 lg:truncate" : undefined;
  if (specialCase.kind === "perk-free") {
    return (
      <span className={cn("inline-flex items-center gap-1 font-semibold text-v2-perk", noteClassName)}>
        <StarIcon className="size-3.5 lg:shrink-0" aria-hidden="true" />
        <span className={textClassName}>{futuresMessages[language].freePulls({ count: specialCase.freePulls })}</span>
      </span>
    );
  }
  const cautionText = getCautionText(specialCase, language);
  if (cautionText !== null) {
    return (
      <span className={cn("inline-flex items-center gap-1 font-semibold text-v2-warning tabular-nums", noteClassName)}>
        <ClockIcon className="size-3.5 lg:shrink-0" aria-hidden="true" />
        <span className={textClassName}>{cautionText}</span>
      </span>
    );
  }
  return null;
}
