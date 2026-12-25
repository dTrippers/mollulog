import { XCircleIcon } from "@heroicons/react/16/solid";
import { Link } from "react-router";
import BlurhashPlaceholder from "~/components/media/BlurhashPlaceholder";
import { getFutureMediaTypeLabel } from "~/components/v2/features/futures/labels";
import { RaidBossBackdrop } from "~/components/v2/features/raid-records/RaidRecordBits";
import { LiveDot } from "~/components/v2/primitives/LiveDot";
import { useHaloMode } from "~/contexts/HaloModeContext";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { getHomeOngoingChip, getHomeUpcomingChip, type HomeTimeChip } from "~/domain/home-portal";
import type { NavigationNowCard, NavigationNowEvent, NavigationNowRaid } from "~/domain/navigation-now-card";
import { raidTypeToParam } from "~/domain/raid";
import type { UtcIsoString } from "~/lib/date-time";
import { gameTextLang, gameTextValue } from "~/lib/game-text";
import { type NavNowCardClickTarget, trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { uploadedImageProps } from "~/models/assets";
import { formatHomeTimeChip } from "~/routes/_index._components/home-format";
import { v2FocusRing } from "../styles";

const messages = defineMessages({
  ko: { failed: "일정을 불러오지 못했어요", event: "이벤트", raid: "총력전·대결전" },
  en: { failed: "Couldn't load the schedule", event: "Event", raid: "Total Assault / Grand Assault" },
});

function track(target: NavNowCardClickTarget) {
  trackGoogleAnalyticsEvent("nav_now_card_click", { target });
}

function eventChip(event: NavigationNowEvent, now: UtcIsoString, timeZone: string): HomeTimeChip {
  return event.ongoing
    ? getHomeOngoingChip(event.endAt, now, timeZone)
    : getHomeUpcomingChip(event.startAt, now, timeZone);
}

function raidChip(raid: NavigationNowRaid, now: UtcIsoString, timeZone: string): HomeTimeChip {
  return raid.ongoing
    ? getHomeOngoingChip(raid.endAt, now, timeZone)
    : getHomeUpcomingChip(raid.startAt, now, timeZone);
}

// The names of some events hold a line break between the title and the subtitle.
function splitEventName(name: string): { title: string; subtitle: string | null } {
  const [title, ...rest] = name.split(/\s*\n\s*/);
  return { title, subtitle: rest.join(" ") || null };
}

/** A name without an English or Japanese one is Korean, so an English page marks it as Korean. */
function nameLang(name: string, language: SiteLanguage): "ko" | undefined {
  return language !== "ko" && /[가-힣]/.test(name) ? "ko" : undefined;
}

function raidSeasonLabel(raid: NavigationNowRaid, language: SiteLanguage): string {
  const { raidType } = gameTerms[language];
  return `${raidType[raid.raidType as keyof typeof raidType]} #${raid.seasonIndex}`;
}

function raidPath(raid: NavigationNowRaid): string {
  return `/raids/${raidTypeToParam(raid.raidType)}/${raid.seasonIndex}`;
}

function Chip({ chip, className }: { chip: HomeTimeChip; className?: string }) {
  const formatted = formatHomeTimeChip(chip, useSiteLanguage());
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded bg-v2-scrim px-1.5 py-px text-[11px] leading-4 whitespace-nowrap text-v2-on-media tabular-nums",
        className,
      )}
    >
      {formatted.live ? <LiveDot /> : null}
      {formatted.srPrefix ? <span className="sr-only">{formatted.srPrefix}</span> : null}
      {formatted.text}
    </span>
  );
}

function EventImage({ event, haloMode }: { event: NavigationNowEvent; haloMode: boolean }) {
  if (event.imageUrl && haloMode) {
    // The card is too small for the notice the home puts on its banner; the image is simply hidden, as the mode asks.
    return <BlurhashPlaceholder blurhash={event.imageBlurhash} />;
  }
  if (!event.imageUrl) return null;
  return (
    <img
      {...uploadedImageProps(event.imageUrl, "216px")}
      alt=""
      loading="lazy"
      decoding="async"
      className="size-full object-cover object-[50%_25%] saturate-80"
    />
  );
}

function FailureLine() {
  const t = messages[useSiteLanguage()];
  return (
    <p className="flex items-start gap-2 rounded-lg bg-v2-surface px-2.5 py-2 text-xs text-v2-fg">
      <XCircleIcon aria-hidden="true" className="mt-px size-4 shrink-0 text-v2-danger" />
      <span>{t.failed}</span>
    </p>
  );
}

function ExpandedEvent({ event, now, timeZone }: { event: NavigationNowEvent; now: UtcIsoString; timeZone: string }) {
  const language = useSiteLanguage();
  const { haloMode } = useHaloMode();
  const hasImage = Boolean(event.imageUrl);
  const english = language === "en" ? event.englishName : undefined;
  const { title, subtitle } = splitEventName(english ? gameTextValue(english) : event.name);
  const lineLang = (line: string) => (english ? gameTextLang(english) : nameLang(line, language));
  return (
    <article aria-label={messages[language].event} className="flex flex-col">
      <Link
        to={`/events/${event.uid}`}
        className={cn("relative block h-17 overflow-hidden rounded-lg bg-v2-inset", v2FocusRing)}
        onClick={() => track("event")}
      >
        <EventImage event={event} haloMode={haloMode} />
        {hasImage ? (
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-linear-to-t from-v2-scrim via-v2-scrim/80 via-45% to-v2-scrim/25"
          />
        ) : null}
        <Chip
          chip={eventChip(event, now, timeZone)}
          className={cn("absolute top-1.5 right-1.5", hasImage && "bg-v2-scrim/65")}
        />
        <span className="absolute inset-x-2.5 bottom-1.5 flex min-w-0 flex-col">
          <span
            className={cn(
              "truncate text-[11px] leading-[15px]",
              hasImage ? "text-v2-on-media/90" : "text-v2-fg-tertiary",
            )}
          >
            {getFutureMediaTypeLabel(event, language)}
          </span>
          <span
            lang={lineLang(title)}
            className={cn(
              "text-[13.5px] leading-[18px] font-bold",
              // A subtitle takes the second line; without one, a long title wraps onto it.
              subtitle ? "truncate" : "line-clamp-2 break-keep",
              hasImage ? "text-v2-on-media" : "text-v2-fg",
            )}
          >
            {title}
          </span>
          {subtitle ? (
            <span
              lang={lineLang(subtitle)}
              className={cn(
                "truncate text-[11px] leading-[15px]",
                hasImage ? "text-v2-on-media/90" : "text-v2-fg-secondary",
              )}
            >
              {subtitle}
            </span>
          ) : null}
        </span>
      </Link>
    </article>
  );
}

function ExpandedRaid({ raid, now, timeZone }: { raid: NavigationNowRaid; now: UtcIsoString; timeZone: string }) {
  const language = useSiteLanguage();
  const english = language === "en" ? raid.englishBossName : undefined;
  const bossName = english ? gameTextValue(english) : raid.bossName;
  return (
    <article aria-label={messages[language].raid} className="flex flex-col">
      <Link
        to={raidPath(raid)}
        className={cn("relative block min-h-10 overflow-hidden rounded-lg bg-v2-surface", v2FocusRing)}
        onClick={() => track("raid")}
      >
        <RaidBossBackdrop bossUid={raid.bossUid} className="opacity-35" />
        <Chip chip={raidChip(raid, now, timeZone)} className="absolute top-1.5 right-1.5" />
        <span className="relative flex min-w-0 flex-col px-2.5 pt-1 pb-1">
          <span className="truncate text-[11px] leading-[15px] text-v2-fg-secondary">
            {raidSeasonLabel(raid, language)}
          </span>
          {bossName === null ? null : (
            <span
              lang={english ? gameTextLang(english) : nameLang(bossName, language)}
              className="truncate text-[13.5px] leading-[18px] font-bold text-v2-fg"
            >
              {bossName}
            </span>
          )}
        </span>
      </Link>
    </article>
  );
}

// The "what is on now" card of the expanded desktop sidebar; the collapsed rail has none. It shows the
// home's main event and the current or next total / grand assault, and enters their screens. A part that failed to load
// says so; a part with nothing on is left out.
export function NavigationNowCardView({ card, timeZone }: { card: NavigationNowCard; timeZone: string }) {
  const event = card.event.status === "success" ? card.event.data : null;
  const raid = card.raid.status === "success" ? card.raid.data : null;
  const eventFailed = card.event.status === "error";
  const raidFailed = card.raid.status === "error";
  // Both parts share one source family; two identical lines would only repeat the message.
  const showEventFailure = eventFailed;
  const showRaidFailure = raidFailed && !eventFailed;
  if (!event && !raid && !eventFailed && !raidFailed) return null;

  return (
    <div className="mb-2 flex flex-col gap-1.5">
      {showEventFailure ? <FailureLine /> : null}
      {event ? <ExpandedEvent event={event} now={card.now} timeZone={timeZone} /> : null}
      {showRaidFailure ? <FailureLine /> : null}
      {raid ? <ExpandedRaid raid={raid} now={card.now} timeZone={timeZone} /> : null}
    </div>
  );
}
