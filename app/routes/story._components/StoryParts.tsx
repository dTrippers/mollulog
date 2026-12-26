import type { ReactNode } from "react";
import { LoadFailureState } from "~/components/v2/features/students/LoadFailureState";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { isUpcomingRelease, type StoryTitle } from "~/domain/story";
import { formatInstant, type UtcIsoString } from "~/lib/date-time";
import { type GameText, gameTextLang, gameTextValue } from "~/lib/game-text";
import { cn } from "~/lib/utils";
import { messages as storyMessages } from "~/messages/story/story";

// Parts the three story screens share: the rows' date cell, the list block, and the loading, failure and empty states.
// The screens lay their rows out against the content width: `@min-[32rem]` is the wide row, narrower is the stacked
// (390) row of the approved design.

/** A title of MolluLog's words and a game name; a name in another language than the page's is marked. */
export function StoryTitleText({ title }: { title: StoryTitle }) {
  if (typeof title === "string") return title;
  return (
    <>
      {title.prefix} <span lang={title.name.language}>{title.name.value}</span>
    </>
  );
}

/** A game name on its own. */
export function StoryGameName({ name, className }: { name: GameText | null; className: string }) {
  const unavailable = storyMessages[useSiteLanguage()].titleUnavailable;
  return (
    <span lang={gameTextLang(name)} className={className}>
      {name === null ? unavailable : gameTextValue(name)}
    </span>
  );
}

/** The status label of a story not yet released. */
export function UpcomingLabel() {
  const t = storyMessages[useSiteLanguage()];
  return (
    <span className="inline-flex h-5 shrink-0 items-center rounded-sm bg-v2-accent-subtle px-1.5 text-xs font-semibold whitespace-nowrap text-v2-accent">
      {t.upcoming}
    </span>
  );
}

/**
 * The date at the right end of a row, `YYYY/MM/DD`, with 예정 to its left while the date is to come. A story without a
 * date shows 예정 alone.
 */
export function StoryDateCell({
  releasedAt,
  now,
  className,
}: {
  releasedAt: UtcIsoString | null;
  now: UtcIsoString;
  className?: string;
}) {
  const timeZone = useDisplayTimeZone();
  return (
    <div
      className={cn(
        "flex items-center justify-end gap-1.5 text-sm whitespace-nowrap text-v2-fg-secondary tabular-nums",
        className,
      )}
    >
      {releasedAt === null || isUpcomingRelease(releasedAt, now) ? <UpcomingLabel /> : null}
      {releasedAt === null ? null : (
        <time dateTime={releasedAt}>{formatInstant(releasedAt, { timeZone, format: "YYYY/MM/DD" })}</time>
      )}
    </div>
  );
}

/** A story's name with its episodes right after it. */
export function StoryName({
  name,
  episodes,
  className,
}: {
  name: ReactNode;
  episodes: string | null;
  className?: string;
}) {
  return (
    <span className={cn("min-w-0", className)}>
      {name}
      {episodes ? (
        <>
          {" "}
          <span className="text-[0.8125rem] whitespace-nowrap text-v2-fg-tertiary tabular-nums">{episodes}</span>
        </>
      ) : null}
    </span>
  );
}

/** A row of a story list: the name on the left and the date cell flush right. */
export const storyRowClassName =
  "grid min-h-v2-row-min grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 rounded-md px-v2-row-x py-v2-row-y text-sm @min-[32rem]:items-center";

/** A surface block that holds rows. */
export function StoryListBlock({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-v2-list-gap rounded-lg bg-v2-surface p-2", className)}>{children}</div>;
}

/**
 * The list that replaces the skeleton. When it arrives after a client navigation (`animate`), it fades in, the
 * crossfade of the approved design; a server render shows it at once.
 */
export function StoryListReveal({ animate, children }: { animate: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        animate && "motion-safe:animate-[v2-fade-in_var(--transition-duration-v2-base)_var(--ease-v2-enter)_both]",
      )}
    >
      {children}
    </div>
  );
}

export function StoryLoadFailure({ title, onRetry }: { title: string; onRetry: () => void }) {
  return <LoadFailureState title={title} onRetry={onRetry} />;
}

export function StoryEmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-v2-surface p-v2-block-p text-sm text-v2-fg-secondary">{children}</p>;
}

/** A skeleton row of a list with a right-hand date. */
export function StoryRowSkeleton({ width }: { width: string }) {
  return (
    <div className="grid min-h-v2-row-min grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-v2-row-x py-v2-row-y">
      <div style={{ width }}>
        <Skeleton className="h-3.5" />
      </div>
      <Skeleton className="h-3.5 w-22 justify-self-end" />
    </div>
  );
}
