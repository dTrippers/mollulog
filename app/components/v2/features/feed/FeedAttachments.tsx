import { CalendarDaysIcon, PlayCircleIcon, PlayIcon, TvIcon } from "@heroicons/react/16/solid";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { ContentNameSegments } from "~/domain/english-content-name";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { defenseTypeColor } from "~/locales/ko";
import { messages as feedMessages } from "~/messages/feed/feed";
import { bossImageUrl } from "~/models/assets";
import type { WalkthroughTimelineCommunityPostBlock } from "~/models/community";
import { ContentName } from "../futures/ContentName";
import { RoundStudentImage } from "../students/RoundStudentImage";
import { getFeedPickupSummary, getPickupAvatarSummary } from "./feed-model";

// "profile" is the compact post of a person's profile. "feed" is the community feed's post: pickup students are linked,
// a video shows its thumbnail, and a walkthrough shows its boss.
export type FeedPostVariant = "profile" | "feed";

// A name the game has only in another language than the page carries that language.
export type FeedStudentName = { uid: string; name: string; nameLanguage?: "ko" | "en" | "ja" };

const attachmentClassName =
  "mt-2 flex w-fit max-w-full min-w-0 items-center gap-2 rounded-lg border border-v2-divider py-1.5 pr-2.5 pl-1.5";

// The pickup students by avatar only. The name is the tooltip and the accessible name. In the feed each one links to the
// student.
function PickupAvatars({
  students,
  remainingCount,
  linked = false,
}: {
  students: FeedStudentName[];
  remainingCount: number;
  linked?: boolean;
}) {
  const t = feedMessages[useSiteLanguage()];
  return (
    <span className="flex items-center gap-1">
      <span className="mr-0.5">{t.pickupTargets}</span>
      {students.map((student) =>
        linked ? (
          <Link
            key={student.uid}
            to={`/students/${student.uid}`}
            title={student.name}
            aria-label={student.name}
            lang={student.nameLanguage}
            className="inline-flex rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
          >
            <RoundStudentImage studentUid={student.uid} size="sm" className="size-[1.375rem]" />
          </Link>
        ) : (
          <span key={student.uid} title={student.name} lang={student.nameLanguage} className="inline-flex">
            <RoundStudentImage studentUid={student.uid} alt={student.name} size={6} />
          </span>
        ),
      )}
      {remainingCount > 0 ? <span className="ml-0.5">{t.morePickups({ count: remainingCount })}</span> : null}
    </span>
  );
}

const subjectLinkClassName =
  "inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-md hover:text-v2-fg underline decoration-transparent hover:decoration-current v2-interaction-transition";

const feedSubjectRowClassName =
  "mt-1 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.78125rem] leading-6 text-v2-fg-tertiary";

// The content an event opinion or a recruitment result is about, as a muted line above the text: the event name (one
// line, the whole name in the tooltip), then the pickup students. It stays secondary to the post text. In the feed the
// line wraps, shows "이벤트 보기" when the content has no name, and ends with the marks of a post that follows another
// one by the same person.
export function EventAttachment({
  contentUid,
  contentType,
  name,
  nameSegments,
  pickupStudents,
  variant = "profile",
  trailing,
}: {
  contentUid: string;
  contentType: string | null;
  name: string | null;
  nameSegments?: ContentNameSegments;
  pickupStudents: FeedStudentName[];
  variant?: FeedPostVariant;
  trailing?: ReactNode;
}) {
  const feed = variant === "feed";
  const { visible, remainingCount } = feed
    ? getFeedPickupSummary(pickupStudents)
    : getPickupAvatarSummary(pickupStudents);
  const live = contentType === "live";
  const Icon = live ? TvIcon : CalendarDaysIcon;
  const t = feedMessages[useSiteLanguage()];
  const shownName = name ?? t.viewEvent;
  const link = (
    <Link
      to={live ? `/lives/${contentUid}` : `/events/${contentUid}`}
      title={shownName}
      className={subjectLinkClassName}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 truncate">
        {name && nameSegments ? <ContentName name={name} segments={nameSegments} singleLine /> : shownName}
      </span>
    </Link>
  );
  if (feed) {
    return (
      <div className={feedSubjectRowClassName}>
        {link}
        {visible.length > 0 ? <PickupAvatars students={visible} remainingCount={remainingCount} linked /> : null}
        {trailing}
      </div>
    );
  }
  return (
    <div className="mt-1 flex min-w-0 flex-col gap-1 text-xs text-v2-fg-tertiary">
      {link}
      {visible.length > 0 ? <PickupAvatars students={visible} remainingCount={remainingCount} /> : null}
    </div>
  );
}

// The student a review is about, as a muted line above the text.
export function StudentAttachment({
  uid,
  name,
  nameLanguage,
  variant = "profile",
  trailing,
}: {
  uid: string;
  name: string;
  nameLanguage?: FeedStudentName["nameLanguage"];
  variant?: FeedPostVariant;
  trailing?: ReactNode;
}) {
  if (variant === "feed") {
    return (
      <div className={feedSubjectRowClassName}>
        <Link to={`/students/${uid}`} title={name} className={subjectLinkClassName}>
          <RoundStudentImage studentUid={uid} size="sm" className="size-[1.375rem]" />
          <span className="min-w-0 truncate" lang={nameLanguage}>
            {name}
          </span>
        </Link>
        {trailing}
      </div>
    );
  }
  return (
    <div className="mt-1 flex min-w-0 text-xs text-v2-fg-tertiary">
      <Link to={`/students/${uid}`} title={name} className={subjectLinkClassName}>
        <RoundStudentImage studentUid={uid} size={6} />
        <span className="min-w-0 truncate" lang={nameLanguage}>
          {name}
        </span>
      </Link>
    </div>
  );
}

const defenseBorderClassName = {
  red: "border-v2-attr-red",
  yellow: "border-v2-attr-yellow",
  blue: "border-v2-attr-blue",
  purple: "border-v2-attr-purple",
  green: "border-v2-attr-green",
  grey: "border-v2-attr-grey",
} as const;

function WalkthroughBadge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-h-[1.375rem] items-center rounded-[0.3125rem] bg-v2-surface px-[0.4375rem] text-[0.71875rem] text-v2-fg-secondary",
        className,
      )}
    >
      {children}
    </span>
  );
}

// A walkthrough timeline: terrain, defense and difficulty, the students it uses, and the link to the timeline. The feed's
// card adds the boss behind the badges and colors the defense type.
export function WalkthroughAttachment({
  block,
  variant = "profile",
}: {
  block: WalkthroughTimelineCommunityPostBlock;
  variant?: FeedPostVariant;
}) {
  const students = block.usedStudentUids.slice(0, block.partySize ?? 6);
  const language = useSiteLanguage();
  const t = feedMessages[language];
  const terms = gameTerms[language];
  if (variant === "feed") {
    return (
      <Link
        to={`/timelines/${block.timelineUid}`}
        className="relative mt-3 grid min-w-0 gap-3 overflow-hidden rounded-lg bg-v2-inset px-4 py-3.5 hover:bg-v2-filled-hover v2-interaction-transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
      >
        <img
          src={bossImageUrl(block.bossUid)}
          alt=""
          loading="lazy"
          aria-hidden="true"
          className="pointer-events-none absolute top-0 -right-5 h-full w-[70%] [mask-image:linear-gradient(to_right,transparent,black_70%)] object-cover object-right opacity-45"
        />
        <span className="relative flex flex-wrap items-center gap-1.5">
          <WalkthroughBadge>{terms.terrain[block.terrain]}</WalkthroughBadge>
          <WalkthroughBadge
            className={cn(
              "border-l-[3px] pl-1.5 text-v2-fg",
              defenseBorderClassName[defenseTypeColor[block.defenseType]],
            )}
          >
            {terms.defenseType[block.defenseType]}
          </WalkthroughBadge>
          <WalkthroughBadge>{terms.difficulty[block.maxDifficulty]}</WalkthroughBadge>
        </span>
        {students.length > 0 ? (
          <span className="relative block">
            <span className="mb-1.5 block text-xs text-v2-fg-tertiary">{t.studentsUsed}</span>
            <span className="flex flex-wrap items-center gap-1.5">
              {students.map((uid) => (
                <RoundStudentImage key={uid} studentUid={uid} size={8} className="bg-v2-surface" />
              ))}
              {block.partyCount > 1 ? (
                <span className="ml-0.5 text-xs text-v2-fg-tertiary">
                  {t.moreParties({ count: block.partyCount - 1 })}
                </span>
              ) : null}
            </span>
          </span>
        ) : null}
        <span className="relative text-[0.78125rem] font-semibold text-v2-link">{t.openTimeline}</span>
      </Link>
    );
  }
  return (
    <Link
      to={`/timelines/${block.timelineUid}`}
      className="mt-2 flex min-w-0 flex-col gap-1.5 rounded-lg border border-v2-divider px-2.5 py-2 hover:bg-v2-hover v2-interaction-transition"
    >
      <span className="flex flex-wrap items-center gap-1.5">
        {[
          terms.terrain[block.terrain],
          terms.defenseType[block.defenseType],
          terms.difficulty[block.maxDifficulty],
        ].map((text) => (
          <span
            key={text}
            className="inline-flex min-h-5 items-center rounded-md bg-v2-inset px-1.5 text-[0.6875rem] text-v2-fg-secondary"
          >
            {text}
          </span>
        ))}
      </span>
      <span className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex items-center gap-1.5">
          {students.length > 0 ? (
            <span className="flex -space-x-1.5">
              {students.map((uid) => (
                <span key={uid} className="rounded-full ring-2 ring-v2-surface">
                  <RoundStudentImage studentUid={uid} size={6} />
                </span>
              ))}
            </span>
          ) : null}
          {block.partyCount > 1 ? (
            <span className="text-xs text-v2-fg-tertiary">{t.moreParties({ count: block.partyCount - 1 })}</span>
          ) : null}
        </span>
        <span className="ml-auto text-xs font-medium text-v2-link">{t.openTimeline}</span>
      </span>
    </Link>
  );
}

// An external video. The profile shows the title as the link. The feed shows the 16:9 thumbnail with a play mark; the
// title is the post's own heading there.
export function VideoAttachment({
  href,
  title,
  thumbnailUrl = null,
  variant = "profile",
}: {
  href: string;
  title: string;
  thumbnailUrl?: string | null;
  variant?: FeedPostVariant;
}) {
  const t = feedMessages[useSiteLanguage()];
  if (variant === "feed") {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={t.watchVideoOnYoutube({ title })}
        className="relative mt-3 block aspect-video overflow-hidden rounded-lg bg-v2-inset focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
      >
        {thumbnailUrl ? <img src={thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" /> : null}
        <span className="absolute inset-0 m-auto flex size-11 items-center justify-center rounded-full bg-v2-scrim text-v2-on-media">
          <PlayIcon className="ml-0.5 size-5" aria-hidden="true" />
        </span>
      </a>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`${attachmentClassName} hover:bg-v2-hover v2-interaction-transition`}
    >
      <PlayCircleIcon className="size-5 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
      <span className="line-clamp-2 min-w-0 text-[0.8125rem] font-semibold text-v2-fg">{title}</span>
    </a>
  );
}
