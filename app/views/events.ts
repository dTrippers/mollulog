import { type KoreanEventSchedule, toKoreanEventSchedules } from "@dtrippers/mollulog-sdk";
import { NAME_UNAVAILABLE } from "~/domain/content-name";
import { eventImage } from "~/domain/event-image";
import { cacheKey, fetchRouteCached } from "~/lib/cache";
import { mapWithConcurrencyLimit } from "~/lib/concurrency";
import {
  compareInstantAsc,
  compareInstantDesc,
  getInstantTime,
  nowUtcIso,
  toUtcIso,
  type UtcIsoString,
} from "~/lib/date-time";
import { type GameTextLanguage, gameTextLang, gameTextValue } from "~/lib/game-text";
import { isTranslatedLanguage, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";
import { eventLogoImageUrls } from "~/models/assets";
import { getEventContentGlSchedules, getEventContentsList, getEventShopContent } from "~/models/event-content";
import type { RunType } from "~/models/timeline-content";
import { getAllTimelineContentsMeta } from "~/models/timeline-content.server";
import { getTranslatedTimelineContentNames } from "~/models/timeline-content-names";
import { applyTimelineDateRule } from "~/models/timeline-dates.server";

const EVENT_CONTENT_WARM_CONCURRENCY = 6;

type EventContentListSource = Awaited<ReturnType<typeof getEventContentsList>>[number];
type KoreanEventListSchedule = KoreanEventSchedule<EventContentListSource["schedules"][number]>;
export type EventListScheduleStatus = "past" | "current" | "upcoming";
export type EventListSchedule = {
  runType: RunType;
  since: UtcIsoString;
  until: UtcIsoString | null;
  status: EventListScheduleStatus;
};
export type CachedEventListSchedule = Omit<EventListSchedule, "status">;
export type CachedEventListItem = Omit<
  EventListItem,
  "nameLanguage" | "searchNames" | "schedules" | "imageUrl" | "fallbackImageUrl"
> & {
  schedules: Partial<Record<RunType, CachedEventListSchedule>>;
};
export type EventListItem = {
  uid: string;
  name: string;
  // Set on the English site for a name that is not in English.
  nameLanguage?: GameTextLanguage;
  // Set on the English site: the titles a search matches, the English and the Japanese one, whichever is shown.
  searchNames?: string[];
  imageUrl: string | null;
  fallbackImageUrl: string | null;
  timelineImageUrl: string | null;
  timelineImageBlurhash: string | null;
  latestTimelineUid: string;
  schedules: Partial<Record<RunType, EventListSchedule>>;
};

function parseEventListRunType(runType: string): RunType | null {
  if (runType === "first" || runType === "rerun" || runType === "permanent") {
    return runType;
  }
  return null;
}

function getScheduleStatus(
  schedule: Pick<EventListSchedule, "since" | "until">,
  now: UtcIsoString,
): EventListScheduleStatus {
  const nowTime = getInstantTime(now);
  if (getInstantTime(schedule.since) > nowTime) {
    return "upcoming";
  }

  if (schedule.until === null || getInstantTime(schedule.until) > nowTime) {
    return "current";
  }

  return "past";
}

function groupEventListSchedules(schedules: KoreanEventListSchedule[]): CachedEventListItem["schedules"] {
  const grouped: CachedEventListItem["schedules"] = {};
  for (const schedule of schedules) {
    const runType = parseEventListRunType(schedule.runType);
    if (!runType) continue;

    const { startAt, endAt } = schedule.kind === "confirmed" ? schedule.schedule : schedule;
    const nextSchedule = {
      runType,
      since: toUtcIso(startAt),
      until: endAt ? toUtcIso(endAt) : null,
    };
    const existing = grouped[runType];
    if (existing && compareInstantDesc(existing.since, nextSchedule.since) <= 0) {
      continue;
    }

    grouped[runType] = {
      ...nextSchedule,
    };
  }

  return grouped;
}

function compareEventContentUidAsc(a: string, b: string): number {
  const numericA = Number(a);
  const numericB = Number(b);
  if (Number.isFinite(numericA) && Number.isFinite(numericB)) {
    return numericA - numericB;
  }
  return a.localeCompare(b);
}

function addEventListScheduleStatuses(
  event: CachedEventListItem,
  now: UtcIsoString,
  language: SiteLanguage,
): EventListItem {
  const schedules = Object.fromEntries(
    Object.entries(event.schedules).map(([runType, schedule]) => [
      runType,
      {
        ...schedule,
        status: getScheduleStatus(schedule, now),
      },
    ]),
  ) as EventListItem["schedules"];
  // The Korean logo is published once a Korean run has started; an event whose every run is still upcoming has the
  // Japanese one only. The logo is the title as an image, so the English site, with no English logo, takes the Japanese one.
  const koreanRunStarted = Object.values(schedules).some((schedule) => schedule.status !== "upcoming");

  return {
    ...event,
    ...eventLogoImageUrls(eventImage(event.uid, language === "ko" && koreanRunStarted)),
    schedules,
  };
}

async function getEventListCachedItems(
  env: Env,
  forceRefresh: boolean,
  ctx?: ExecutionContext,
): Promise<CachedEventListItem[]> {
  return fetchRouteCached<CachedEventListItem[]>(
    env,
    ctx,
    cacheKey("route", "events", 7, "list"),
    async () => {
      const [eventContents, timelineContents] = await Promise.all([
        getEventContentsList(env, forceRefresh),
        getAllTimelineContentsMeta(env, { ctx }),
      ]);
      // An entry's first name, latest row and image follow the rows' dates by the rule. The schedules below read the
      // stored rows, as `toKoreanEventSchedules` takes them.
      const eventRows = await applyTimelineDateRule(
        env,
        timelineContents.filter((content) => content.contentType === "event"),
        { forceRefresh, ctx },
      );

      const timelineContentByContentUid = new Map<
        string,
        {
          first: { name: string; startAt: UtcIsoString };
          latest: { uid: string; startAt: UtcIsoString };
          timelineImage: { imageUrl: string; imageBlurhash: string | null; startAt: UtcIsoString } | null;
        }
      >();
      for (const content of eventRows) {
        // A row without its own `content_uid` belongs to the entry of the event whose shop it carries (the two phase
        // rows of event 854), as its logo does.
        const eventUid = content.contentType === "event" ? (content.contentUid ?? content.shopContentUid) : null;
        if (!eventUid) continue;

        const existing = timelineContentByContentUid.get(eventUid);
        if (!existing) {
          timelineContentByContentUid.set(eventUid, {
            first: { name: content.name, startAt: content.startAt },
            latest: { uid: content.uid, startAt: content.startAt },
            timelineImage: content.imageUrl
              ? { imageUrl: content.imageUrl, imageBlurhash: content.imageBlurhash, startAt: content.startAt }
              : null,
          });
          continue;
        }

        if (compareInstantAsc(content.startAt, existing.first.startAt) < 0) {
          existing.first = { name: content.name, startAt: content.startAt };
        }

        if (compareInstantDesc(content.startAt, existing.latest.startAt) < 0) {
          existing.latest = { uid: content.uid, startAt: content.startAt };
        }

        if (
          content.imageUrl &&
          (!existing.timelineImage || compareInstantDesc(content.startAt, existing.timelineImage.startAt) < 0)
        ) {
          existing.timelineImage = {
            imageUrl: content.imageUrl,
            imageBlurhash: content.imageBlurhash,
            startAt: content.startAt,
          };
        }
      }

      // The Korean-server schedules: BAQL's `gl` schedules, and forecasts from the timeline rows for runs BAQL has not
      // confirmed (`@dtrippers/mollulog-sdk`).
      return toKoreanEventSchedules(eventContents, timelineContents)
        .events.flatMap(({ event: eventContent, schedules }) => {
          const timelineContent = timelineContentByContentUid.get(eventContent.uid) ?? null;
          if (!timelineContent) {
            return [];
          }

          return {
            uid: eventContent.uid,
            name: timelineContent.first.name || eventContent.name,
            timelineImageUrl: timelineContent.timelineImage?.imageUrl ?? null,
            timelineImageBlurhash: timelineContent.timelineImage?.imageBlurhash ?? null,
            latestTimelineUid: timelineContent.latest.uid,
            schedules: groupEventListSchedules(schedules),
          };
        })
        .sort((a, b) => compareEventContentUidAsc(a.uid, b.uid));
    },
    forceRefresh,
  );
}

export async function getEventList(
  env: Env,
  now: UtcIsoString = nowUtcIso(),
  forceRefresh = false,
  ctx?: ExecutionContext,
  language: SiteLanguage = "ko",
): Promise<EventListItem[]> {
  // The names are read beside the list, so a cold cache does not wait for one after the other.
  const [cachedEvents, names] = await Promise.all([
    getEventListCachedItems(env, forceRefresh, ctx),
    isTranslatedLanguage(language) ? getTranslatedTimelineContentNames(env, language) : null,
  ]);
  const events = cachedEvents.map((event) => addEventListScheduleStatuses(event, now, language));
  return names && isTranslatedLanguage(language) ? withTranslatedNames(events, names.events, language) : events;
}

// The game data's name of each event in the language of the page, else its Japanese one.
function withTranslatedNames(
  events: EventListItem[],
  names: Awaited<ReturnType<typeof getTranslatedTimelineContentNames>>["events"],
  language: TranslatedLanguage,
): EventListItem[] {
  const byUid = new Map(names.map((event) => [event.uid, event]));
  return events.map((event) => {
    const { name: gameName, japaneseName } = byUid.get(event.uid) ?? { name: null, japaneseName: null };
    const name = gameName ?? NAME_UNAVAILABLE[language];
    const nameLanguage = gameTextLang(name);
    const searchNames = [...new Set([gameTextValue(gameName), japaneseName].filter((value) => value !== null))];
    return { ...event, name: gameTextValue(name), ...(nameLanguage ? { nameLanguage } : {}), searchNames };
  });
}

/** The page of each event that runs now or is next, whose shop content is read before a visitor asks for it. */
function activeUpcomingEvents(events: Awaited<ReturnType<typeof getEventList>>) {
  return events.filter((event) =>
    Object.values(event.schedules).some(
      (schedule): schedule is EventListSchedule => schedule.status === "current" || schedule.status === "upcoming",
    ),
  );
}

/** The translated shop content of the events that run now or are next, for the hourly refresh of its sources. */
export async function refreshTranslatedEventShopContent(env: Env, language: TranslatedLanguage, ctx?: ExecutionContext): Promise<void> {
  const events = await getEventList(env, nowUtcIso(), false, ctx);
  await mapWithConcurrencyLimit(activeUpcomingEvents(events), EVENT_CONTENT_WARM_CONCURRENCY, (event) =>
    getEventShopContent(env, event.latestTimelineUid, true, ctx, language),
  );
}

export async function warmActiveUpcomingEventContent(
  env: Env,
  forceRefresh = false,
  ctx?: ExecutionContext,
): Promise<void> {
  const now = nowUtcIso();
  const [events, timelineContents] = await Promise.all([
    getEventList(env, now, forceRefresh, ctx),
    getAllTimelineContentsMeta(env, { ctx }).then((contents) =>
      applyTimelineDateRule(
        env,
        contents.filter((content) => content.shopContentUid !== null),
        { forceRefresh, ctx },
      ),
    ),
  ]);
  const warmTasks: Array<() => Promise<unknown>> = [];
  const scheduleEventUids = new Set<string>();
  const shopTimelineUids = new Set<string>();

  for (const event of activeUpcomingEvents(events)) {
    shopTimelineUids.add(event.latestTimelineUid);
    scheduleEventUids.add(event.uid);
  }

  // The shop period of a row reads its shop event's `gl` schedule. An event named only by the `shop_content_uid` of a
  // row of another type (event 863, the shop of the main story part 2-ex-3-1) has no entry in the event list, so the
  // shop events of the rows that have not ended are warmed too.
  for (const content of timelineContents) {
    if (!content.shopContentUid || (content.endAt && compareInstantAsc(content.endAt, now) < 0)) {
      continue;
    }
    scheduleEventUids.add(content.shopContentUid);
  }

  for (const eventUid of scheduleEventUids) {
    warmTasks.push(() => getEventContentGlSchedules(env, eventUid, forceRefresh));
  }

  for (const timelineUid of shopTimelineUids) {
    warmTasks.push(() => getEventShopContent(env, timelineUid, forceRefresh, ctx));
  }

  await mapWithConcurrencyLimit(warmTasks, EVENT_CONTENT_WARM_CONCURRENCY, (task) => task());
}
