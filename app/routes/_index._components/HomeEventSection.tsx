import { ChevronRightIcon } from "@heroicons/react/16/solid";
import {
  CalendarDaysIcon,
  MapIcon,
  RectangleStackIcon,
  ShoppingCartIcon,
  SparklesIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import { Link } from "react-router";
import BlurhashPlaceholder from "~/components/media/BlurhashPlaceholder";
import HaloModeNotice from "~/components/media/HaloModeNotice";
import { ContentNameWithIcon } from "~/components/v2/features/futures/ContentName";
import { getFutureMediaTypeLabel } from "~/components/v2/features/futures/labels";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { useHaloMode } from "~/contexts/HaloModeContext";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { getHomeEntryPoints, getHomeOngoingChip, getHomeUpcomingChip, type HomeEntryPoint } from "~/domain/home-portal";
import type { UtcIsoString } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { messages as entryPointShortLabels } from "~/messages/home/entry-point-short-labels";
import { messages } from "~/messages/home/home-event-section";
import { uploadedImageProps } from "~/models/assets";
import type { HomeEventsSource, HomeSourceResult, HomeTimelineContent } from "~/views/home";
import {
  HomeEmpty,
  HomeFailureBlock,
  HomeSection,
  HomeTileLabelRow,
  HomeTimeChip,
  homeCompactTileName,
} from "./HomePrimitives";

const entryIcon = {
  shop: ShoppingCartIcon,
  simulator: SparklesIcon,
  "card-flip": RectangleStackIcon,
  "card-game": RectangleStackIcon,
  "event-location": RectangleStackIcon,
  janken: RectangleStackIcon,
  "treasure-hunt": Squares2X2Icon,
  "road-puzzle": MapIcon,
} as const;

// The time chip of one event: ongoing shows the remaining time, upcoming the wait.
function eventChip(content: HomeTimelineContent, now: UtcIsoString, timeZone: string, ongoing: boolean) {
  if (ongoing && content.endAt) {
    return getHomeOngoingChip(content.endAt, now, timeZone);
  }
  return getHomeUpcomingChip(content.startAt, now, timeZone);
}

// The kind line: the event type, then the minigame with its icon, as in the reference.
function EventKindLine({ content, minigameType }: { content: HomeTimelineContent; minigameType: string | null }) {
  const language = useSiteLanguage();
  const kind = getFutureMediaTypeLabel(content, language);
  const minigame = minigameType ? gameTerms[language].minigameType[minigameType] : null;
  const MinigameIcon =
    minigameType === "treasure_hunt" ? Squares2X2Icon : minigameType === "road_puzzle" ? MapIcon : RectangleStackIcon;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <span>{kind}</span>
      {minigame ? (
        <>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <MinigameIcon aria-hidden="true" className="size-3.5 shrink-0" />
            {minigame}
          </span>
        </>
      ) : null}
    </span>
  );
}

const entryColumns: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3" };

// From md up the entry buttons are v2 secondary buttons at the banner's bottom right, at their content width.
// They carry the short names, so the event name keeps its room.
function EntryPoints({ points }: { points: HomeEntryPoint[] }) {
  const shortLabels = entryPointShortLabels[useSiteLanguage()];
  return (
    <ul className="flex gap-1.5">
      {points.map((point) => {
        const Icon = entryIcon[point.key];
        return (
          <li key={point.key} className="flex min-w-0">
            <Link to={point.href} aria-label={point.label} className={v2ButtonClassName({ className: "min-w-0" })}>
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              <span className="max-w-40 truncate @max-[36rem]/home-main:[&:lang(en)]:text-xs">{shortLabels[point.key]}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// On mobile the entry points stand below the banner as equal tiles, the icon above the name, so a long name such as
// 모집 시뮬레이션 wraps instead of being cut.
function EntryTiles({ points }: { points: HomeEntryPoint[] }) {
  return (
    <ul className={cn("grid gap-2", entryColumns[points.length] ?? "grid-cols-3")}>
      {points.map((point) => {
        const Icon = entryIcon[point.key];
        return (
          <li key={point.key} className="flex min-w-0">
            <Link
              to={point.href}
              className="flex w-full min-w-0 flex-col items-center gap-1 rounded-lg bg-v2-surface px-1 py-2.5 text-center text-[0.8125rem] leading-[1.125rem] font-medium break-keep text-v2-fg hover:bg-v2-inset focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
            >
              <Icon aria-hidden="true" className="size-5 shrink-0" />
              <span>{point.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function EventHero({
  content,
  ongoing,
  minigameType,
  simulatorAvailable,
  now,
  timeZone,
}: {
  content: HomeTimelineContent;
  ongoing: boolean;
  minigameType: string | null;
  simulatorAvailable: boolean;
  now: UtcIsoString;
  timeZone: string;
}) {
  const { haloMode } = useHaloMode();
  const chip = eventChip(content, now, timeZone, ongoing);
  const points = getHomeEntryPoints(content, minigameType, simulatorAvailable, useSiteLanguage());
  const hasImage = Boolean(content.imageUrl);
  const text = (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <p className={cn("text-xs md:text-sm", hasImage ? "text-v2-on-media/85" : "text-v2-fg-tertiary")}>
        <EventKindLine content={content} minigameType={minigameType} />
      </p>
      <h3
        className={cn(
          "text-lg leading-[1.625rem] font-bold break-keep md:text-2xl md:leading-8",
          "md:@max-[45rem]/home-main:text-xl md:@max-[45rem]/home-main:leading-7",
          hasImage ? "text-v2-on-media" : "text-v2-fg",
        )}
      >
        <Link
          to={`/events/${content.uid}`}
          className="rounded-sm whitespace-pre-line underline decoration-transparent underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
        >
          <ContentNameWithIcon name={content.name} segments={content.nameSegments}>
            <ChevronRightIcon
              aria-hidden="true"
              className={cn("ml-0.5 inline-block size-4 align-middle", !hasImage && "text-v2-fg-tertiary")}
            />
          </ContentNameWithIcon>
        </Link>
      </h3>
    </div>
  );
  // The banner stands alone. On mobile the entry tiles sit below it; from md up the name and the buttons share its
  // bottom band.
  return (
    <article className="flex flex-col gap-2">
      <div className="relative aspect-[2/1] overflow-hidden rounded-lg bg-v2-inset">
        {content.imageUrl && haloMode ? (
          <BlurhashPlaceholder blurhash={content.imageBlurhash} />
        ) : content.imageUrl ? (
          // The banner is the home page's largest paint, so it goes ahead of the images below it on a slow connection.
          <img
            {...uploadedImageProps(content.imageUrl, "(min-width: 1024px) 900px, 100vw")}
            alt=""
            fetchPriority="high"
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center">
            <CalendarDaysIcon aria-hidden="true" className="size-10 text-v2-fg-disabled" />
          </div>
        )}
        {hasImage ? (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-linear-to-t from-v2-scrim via-v2-scrim/[43%] via-38% to-transparent to-62%"
          />
        ) : null}
        {content.imageUrl && haloMode ? <HaloModeNotice placement="top-start" /> : null}
        <div className="absolute top-2.5 right-2.5 flex md:top-3 md:right-3">
          <HomeTimeChip chip={chip} onMedia={hasImage} />
        </div>
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-3.5 py-3 md:p-4 md:pl-5">
          {text}
          {points.length > 0 ? (
            <div className="hidden shrink-0 md:block">
              <EntryPoints points={points} />
            </div>
          ) : null}
        </div>
      </div>
      {points.length > 0 ? (
        <div className="md:hidden">
          <EntryTiles points={points} />
        </div>
      ) : null}
    </article>
  );
}

function TogetherTile({
  content,
  now,
  timeZone,
}: {
  content: HomeTimelineContent;
  now: UtcIsoString;
  timeZone: string;
}) {
  const { haloMode } = useHaloMode();
  const chip = eventChip(content, now, timeZone, true);
  return (
    <Link
      to={`/events/${content.uid}`}
      className="flex min-w-0 gap-3 rounded-lg bg-v2-surface p-2.5 hover:bg-v2-inset focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
    >
      <div className="relative aspect-[3/2] w-20 shrink-0 self-start overflow-hidden rounded-md bg-v2-inset md:w-24">
        {content.imageUrl && haloMode ? (
          <>
            <BlurhashPlaceholder blurhash={content.imageBlurhash} />
            <HaloModeNotice />
          </>
        ) : content.imageUrl ? (
          <img
            {...uploadedImageProps(content.imageUrl, "(min-width: 768px) 96px, 80px")}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center">
            <CalendarDaysIcon aria-hidden="true" className="size-6 text-v2-fg-disabled" />
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <HomeTileLabelRow label={getFutureMediaTypeLabel(content, useSiteLanguage())} chip={chip} />
        <p
          className={cn(
            "text-base leading-6 font-semibold break-keep whitespace-pre-line text-v2-fg",
            homeCompactTileName,
          )}
        >
          <ContentNameWithIcon name={content.name} segments={content.nameSegments}>
            <ChevronRightIcon
              aria-hidden="true"
              className="ml-0.5 inline-block size-4 align-middle text-v2-fg-tertiary"
            />
          </ContentNameWithIcon>
        </p>
      </div>
    </Link>
  );
}

export function HomeEventSection({
  events,
  now,
  timeZone,
  onRetry,
}: {
  events: HomeSourceResult<HomeEventsSource>;
  now: UtcIsoString;
  timeZone: string;
  onRetry: () => void;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <HomeSection id="home-events" title={t.events}>
      {events.status === "error" ? (
        <HomeFailureBlock message={t.failed} onRetry={onRetry} />
      ) : events.data.main ? (
        <>
          <EventHero
            content={events.data.main}
            ongoing
            minigameType={events.data.minigameType}
            simulatorAvailable={events.data.simulatorAvailable}
            now={now}
            timeZone={timeZone}
          />
          {events.data.together.length > 0 ? (
            <div className="grid gap-2 md:grid-cols-2">
              {events.data.together.map((content) => (
                <TogetherTile key={content.uid} content={content} now={now} timeZone={timeZone} />
              ))}
            </div>
          ) : null}
        </>
      ) : events.data.upcoming ? (
        <EventHero
          content={events.data.upcoming}
          ongoing={false}
          minigameType={events.data.minigameType}
          simulatorAvailable={events.data.simulatorAvailable}
          now={now}
          timeZone={timeZone}
        />
      ) : (
        <HomeEmpty>{t.none}</HomeEmpty>
      )}
    </HomeSection>
  );
}
