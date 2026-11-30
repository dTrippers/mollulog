import {
  createTimelineDateResolver,
  hasRaidRowNotEnded,
  isInTimelinePeriod,
  type ResolvedTimelineDates,
  type TimelineBaqlLists,
  type TimelineDateRow,
  type TimelinePeriod,
} from "@dtrippers/mollulog-sdk";
import {
  getPostgresAllTimelineContentsMeta,
  getPostgresTimelineContent,
  getPostgresTimelineContentsByContentTypes,
  getPostgresTimelineContentsByContentUids,
} from "~/db/postgres/timeline-contents";
import type { TimelineContent, TimelineContentType } from "~/domain/timeline-content";
import { graphql } from "~/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchLazySourceCached, ROUTE_CACHE_FRESH_TTL } from "~/lib/cache";
import { compareInstantAsc, compareInstantDesc, toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { getLogger } from "~/lib/observability.server";
import { getEventContentsList } from "~/models/event-content";
import { getHomeJointFiringDrills } from "~/models/home-overview";
import { getMainStories } from "~/models/main-story";
import { loadKoreanRaidSeasons } from "~/models/raid-season.server";
import { getAllHistoricalRecruitmentGroupsOrThrow } from "~/models/recruitment";
import {
  getRecruitmentGroupTimelineContents,
  type RecruitmentGroupPageIndex,
  readRecruitmentGroupPageIndex,
} from "~/models/recruitment-pages.server";
import { getAllRaidRows, type TimelineRaidRow } from "~/models/timeline-content.server";

// The Korean-server dates of timeline rows, by the reading rule of `@dtrippers/mollulog-sdk` (implementation direction
// §1.2): BAQL's GL record of the content a row points at, otherwise the row's own dates as a forecast. A reader of a
// period reads every row of the content types it shows, gives them their dates by the rule, and then applies its period
// (the selection step). The rows it returns carry those dates in `startAt` and `endAt`, and in `confirmed` whether they
// are BAQL's (decision record 1.1.19 as amended); a row that points at no BAQL content keeps its own.

const MINI_STORIES_CACHE_KEY = cacheKey("source", "timeline-date-mini-story", 1, "all");
const MINI_EVENTS_CACHE_KEY = cacheKey("source", "timeline-date-mini-event", 1, "all");
const GL_CAMPAIGNS_CACHE_KEY = cacheKey("source", "timeline-date-campaign", 1, "region=gl");

export type TimelineDateReadOptions = {
  forceRefresh?: boolean;
  ctx?: ExecutionContext;
  /** Every raid row, when the caller read them, so that the raid rule does not read them again. */
  raidRows?: readonly TimelineRaidRow[];
};

const timelineDateMiniStoriesQuery = graphql(`
  query TimelineDateMiniStories {
    miniStories {
      uid
      schedules {
        region
        releasedAt
      }
    }
  }
`);

const timelineDateMiniEventsQuery = graphql(`
  query TimelineDateMiniEvents {
    miniEventContents {
      uid
      schedules {
        region
        occurrence
        startAt
        endAt
      }
    }
  }
`);

const timelineDateCampaignsQuery = graphql(`
  query TimelineDateCampaigns($region: String!) {
    campaigns(region: $region) {
      uid
      region
      startAt
      endAt
    }
  }
`);

type Lists = Required<TimelineBaqlLists>;

function getMiniStoryLists(env: Env, forceRefresh: boolean): Promise<Lists["miniStories"]> {
  return fetchLazySourceCached(
    env,
    MINI_STORIES_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(timelineDateMiniStoriesQuery, {});
      if (error || !data) throw error ?? new Error("failed to fetch mini stories");
      return data.miniStories.map((story) => ({
        uid: story.uid,
        schedules: story.schedules.map((schedule) => ({
          region: schedule.region,
          releasedAt: toUtcIso(schedule.releasedAt),
        })),
      }));
    },
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
}

function getMiniEventLists(env: Env, forceRefresh: boolean): Promise<Lists["miniEvents"]> {
  return fetchLazySourceCached(
    env,
    MINI_EVENTS_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(timelineDateMiniEventsQuery, {});
      if (error || !data) throw error ?? new Error("failed to fetch mini events");
      return data.miniEventContents.map((miniEvent) => ({
        uid: miniEvent.uid,
        schedules: miniEvent.schedules.map((schedule) => ({
          region: schedule.region,
          occurrence: schedule.occurrence,
          startAt: toUtcIso(schedule.startAt),
          endAt: schedule.endAt ? toUtcIso(schedule.endAt) : null,
        })),
      }));
    },
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
}

/** Every `gl` campaign, whole: a campaign row of any period resolves against it. */
function getGlCampaignLists(env: Env, forceRefresh: boolean): Promise<Lists["campaigns"]> {
  return fetchLazySourceCached(
    env,
    GL_CAMPAIGNS_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(timelineDateCampaignsQuery, { region: "gl" });
      if (error || !data) throw error ?? new Error("failed to fetch campaigns");
      return data.campaigns.map((campaign) => ({
        uid: campaign.uid,
        region: campaign.region,
        startAt: toUtcIso(campaign.startAt),
        endAt: campaign.endAt ? toUtcIso(campaign.endAt) : null,
      }));
    },
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
}

function toInstant(value: Date | string): UtcIsoString {
  return toUtcIso(value);
}

/**
 * Every `timeline_content_recruitment_groups` row, by timeline content uid, and the forecast periods read with BAQL's
 * banners by the stage 2 rule (`readRecruitmentGroupPageIndex`), which confirm a period once a GL banner names it.
 */
async function readRecruitmentRows(env: Env, options: TimelineDateReadOptions) {
  const { rows, periods } = await readRecruitmentGroupPageIndex(env, options);
  const byContent = new Map<string, (typeof rows)[number][]>();
  for (const row of rows) byContent.set(row.timelineContentUid, [...(byContent.get(row.timelineContentUid) ?? []), row]);
  return { byContent, periods };
}

/**
 * Reads BAQL's lists for the content types among `contents`, and returns the rule for those rows. A list that fails to
 * read fails the read: a row is never shown as a forecast for want of its list.
 */
export async function loadTimelineDateRule(
  env: Env,
  contents: readonly Pick<TimelineContent, "contentType">[],
  { forceRefresh = false, ctx, raidRows }: TimelineDateReadOptions = {},
): Promise<(content: TimelineContent) => ResolvedTimelineDates> {
  const types = new Set<string>(contents.map((content) => content.contentType));
  const has = (type: TimelineContentType) => types.has(type);

  const [events, mainStories, miniStories, miniEvents, campaigns, recruitment, drills, raid] = await Promise.all([
    has("event") ? getEventContentsList(env, forceRefresh) : undefined,
    has("main_story") ? getMainStories(env, forceRefresh) : undefined,
    has("mini_story") ? getMiniStoryLists(env, forceRefresh) : undefined,
    has("mini_event") ? getMiniEventLists(env, forceRefresh) : undefined,
    has("campaign") ? getGlCampaignLists(env, forceRefresh) : undefined,
    has("pickup")
      ? Promise.all([getAllHistoricalRecruitmentGroupsOrThrow(env, forceRefresh), readRecruitmentRows(env, { forceRefresh, ctx })])
      : undefined,
    has("joint_firing_drill") ? getHomeJointFiringDrills(env, forceRefresh) : undefined,
    has("raid") ? loadRaidDateSource(env, { forceRefresh, ctx, raidRows }) : undefined,
  ]);

  const resolveRow = createTimelineDateResolver({
    events: events?.map((event) => ({
      uid: event.uid,
      schedules: event.schedules.map((schedule) => ({
        region: schedule.region,
        runType: schedule.runType,
        startAt: toInstant(schedule.startAt),
        endAt: schedule.endAt ? toInstant(schedule.endAt) : null,
      })),
    })),
    mainStoryParts: mainStories?.flatMap((volume) =>
      volume.chapters.flatMap((chapter) =>
        chapter.parts.map((part) => ({
          uid: part.uid,
          schedules: part.schedules.map((schedule) => ({
            region: schedule.region,
            releasedAt: toInstant(schedule.releasedAt),
          })),
        })),
      ),
    ),
    miniStories,
    miniEvents,
    campaigns,
    recruitmentGroups: recruitment?.[0].map((group) => ({
      uid: group.uid,
      startAt: toInstant(group.startAt),
      endAt: group.endAt ? toInstant(group.endAt) : null,
    })),
    recruitmentPeriods: recruitment?.[1].periods,
    jointFiringDrills: drills,
    raids: raid ? { resolve: raid.resolve, key: raid.key } : undefined,
  });

  const recruitmentRows = recruitment?.[1].byContent;
  return (content) => {
    const row: TimelineDateRow = {
      uid: content.uid,
      contentType: content.contentType,
      contentUid: content.contentUid,
      runType: content.runType,
      occurrence: content.occurrence,
      startAt: content.startAt,
      endAt: content.endAt,
      endless: content.endless,
      confirmed: content.confirmed,
      ...(content.contentType === "raid" && raid ? raid.raidColumns(content.uid) : {}),
      ...(content.contentType === "pickup" ? { recruitmentGroups: recruitmentRows?.get(content.uid) ?? [] } : {}),
    };
    return resolveRow(row);
  };
}

/**
 * The raid rule's input: the Korean-server seasons (`loadKoreanRaidSeasons` over the raid rows that have not ended, as
 * `toKoreanRaidSeasons` reads them), which name a row's JP season by its `content_uid`, and every raid row's raid
 * columns, which the general row shape leaves out (only their Korean-server season number is read).
 */
async function loadRaidDateSource(env: Env, { forceRefresh = false, ctx, raidRows }: TimelineDateReadOptions) {
  const rows = raidRows ?? (await getAllRaidRows(env, { ctx }));
  const now = new Date();
  const seasons = await loadKoreanRaidSeasons(env, {
    forceRefresh,
    ctx,
    rows: rows.filter((row) => hasRaidRowNotEnded(row, now)),
  });
  const columns = new Map(rows.map((row) => [row.uid, row.raidSeason]));
  return {
    resolve: seasons.resolve,
    key: seasons.key,
    raidColumns: (uid: string) => {
      const raidSeason = columns.get(uid);
      return raidSeason ? { raidSeason } : {};
    },
  };
}

/**
 * `contents` with their dates and confirmation by the rule. A row the rule cannot resolve (`unresolved`: BAQL lacks
 * the content it points at, or several GL records claim it) keeps its stored dates, unconfirmed, and is logged.
 */
export async function applyTimelineDateRule<T extends TimelineContent>(
  env: Env,
  contents: readonly T[],
  options: TimelineDateReadOptions = {},
): Promise<T[]> {
  if (contents.length === 0) return [];
  const resolve = await loadTimelineDateRule(env, contents, options);
  const unresolved: string[] = [];
  const dated = contents.map((content) => {
    const dates = resolve(content);
    if (dates.source === "unresolved") unresolved.push(content.uid);
    return {
      ...content,
      startAt: toUtcIso(dates.startAt),
      endAt: dates.endAt === null ? null : toUtcIso(dates.endAt),
      confirmed: dates.confirmed,
    };
  });
  if (unresolved.length > 0) {
    getLogger(env, options.ctx, { module: "timeline-dates" }).warn("Timeline rows point at BAQL content the rule cannot resolve", {
      rowUids: unresolved,
    });
  }
  return dated;
}

/** `contents` in `period` by their dates, in start order. */
export function selectTimelinePeriod<T extends TimelineContent>(contents: readonly T[], period: TimelinePeriod): T[] {
  return contents
    .filter((content) => isInTimelinePeriod(content, period))
    .sort((a, b) => compareInstantAsc(a.startAt, b.startAt) || a.uid.localeCompare(b.uid));
}

/** One row with its dates by the rule. */
export async function getTimelineContent(
  env: Env,
  uid: string,
  options: TimelineDateReadOptions = {},
): Promise<TimelineContent | null> {
  const content = await getPostgresTimelineContent(env, uid, { ctx: options.ctx });
  if (!content) return null;
  const [dated] = await applyTimelineDateRule(env, [content], options);
  return dated ?? null;
}

/** Every row that has not ended at `now`, by its dates by the rule, in start order. */
export async function getTimelineContents(
  env: Env,
  now: UtcIsoString,
  options: TimelineDateReadOptions = {},
): Promise<TimelineContent[]> {
  const contents = await getPostgresAllTimelineContentsMeta(env, { ctx: options.ctx });
  return selectTimelinePeriod(await applyTimelineDateRule(env, contents, options), { endAtOrAfter: now });
}

/** The rows of `contentTypes` in `period` by their dates by the rule, in start order. */
export async function getTimelineContentsByContentTypes(
  env: Env,
  contentTypes: TimelineContentType[],
  period: TimelinePeriod,
  options: TimelineDateReadOptions = {},
): Promise<TimelineContent[]> {
  const contents = await getPostgresTimelineContentsByContentTypes(env, contentTypes, { ctx: options.ctx });
  return selectTimelinePeriod(await applyTimelineDateRule(env, contents, options), period);
}

/** The main story row that started last at `now` by its date by the rule (the home tile), or null. */
export async function getHomeMainStoryContent(
  env: Env,
  now: UtcIsoString,
  options: TimelineDateReadOptions = {},
): Promise<TimelineContent | null> {
  const started = await getTimelineContentsByContentTypes(env, ["main_story"], { startAtOrBefore: now }, options);
  return (
    [...started].sort((a, b) => compareInstantDesc(a.startAt, b.startAt) || b.uid.localeCompare(a.uid))[0] ?? null
  );
}

/**
 * The period of the rows of a `content_uid` by their dates by the rule: the earliest start and the latest end, with no
 * end when one of them has none. Null when no row has that `content_uid`.
 */
export async function getTimelineContentDatesByContentUid(
  env: Env,
  contentUid: string,
  options: TimelineDateReadOptions = {},
): Promise<{ startAt: UtcIsoString; endAt: UtcIsoString | null } | null> {
  const contents = await getPostgresTimelineContentsByContentUids(env, [contentUid], { ctx: options.ctx });
  const dated = await applyTimelineDateRule(env, contents, options);
  const [first] = dated;
  if (!first) return null;
  return dated.reduce<{ startAt: UtcIsoString; endAt: UtcIsoString | null }>(
    (period, content) => ({
      startAt: compareInstantAsc(content.startAt, period.startAt) < 0 ? content.startAt : period.startAt,
      endAt:
        period.endAt === null || content.endAt === null
          ? null
          : compareInstantAsc(content.endAt, period.endAt) > 0
            ? content.endAt
            : period.endAt,
    }),
    { startAt: first.startAt, endAt: first.endAt },
  );
}

/** Every raid row, with its raid columns and its dates by the rule. */
export async function getRaidRows(env: Env, options: TimelineDateReadOptions = {}): Promise<TimelineRaidRow[]> {
  const rows = await getAllRaidRows(env, { ctx: options.ctx });
  return applyTimelineDateRule(env, rows, { ...options, raidRows: rows });
}

/** The raid rows that have not ended at `now` by their dates by the rule, in start order. */
export async function getFutureRaidRows(
  env: Env,
  now: UtcIsoString,
  options: TimelineDateReadOptions = {},
): Promise<TimelineRaidRow[]> {
  return selectTimelinePeriod(await getRaidRows(env, options), { endAtOrAfter: now });
}

/**
 * The timeline contents that show each of `recruitmentGroupUids` (`getRecruitmentGroupTimelineContents`), with their
 * dates by the rule, each group's in start order by those dates. A group no content shows is absent.
 */
export async function getDatedRecruitmentGroupTimelineContents(
  env: Env,
  recruitmentGroupUids: readonly string[],
  options: TimelineDateReadOptions & { index?: RecruitmentGroupPageIndex } = {},
): Promise<Map<string, TimelineContent[]>> {
  const { index, ...dateOptions } = options;
  const byGroup = await getRecruitmentGroupTimelineContents(env, recruitmentGroupUids, {
    ctx: options.ctx,
    forceRefresh: options.forceRefresh,
    index,
  });
  const contents = [...new Map([...byGroup.values()].flat().map((content) => [content.uid, content])).values()];
  const dated = new Map(
    (await applyTimelineDateRule(env, contents, dateOptions)).map((content) => [content.uid, content]),
  );
  return new Map(
    [...byGroup].map(([groupUid, groupContents]) => [
      groupUid,
      selectTimelinePeriod(
        groupContents.flatMap((content) => {
          const datedContent = dated.get(content.uid);
          return datedContent ? [datedContent] : [];
        }),
        {},
      ),
    ]),
  );
}
