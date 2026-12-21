import {
  getPostgresAllTimelineContentsMeta,
  getPostgresAllEventScheduleRows,
  getPostgresEventScheduleRows,
  getPostgresMainStoryScheduleRows,
  getPostgresRaidRows,
  getPostgresTimelineContent,
  getPostgresTimelineContentsByContentUids,
  getPostgresTimelineContentsByRecruitmentGroupUids,
  getPostgresTimelineContentsByUids,
} from "~/db/postgres/timeline-contents";
import { cacheKey, fetchSourceCached } from "~/lib/cache";

export type { TimelineRaidRow } from "~/db/postgres/timeline-contents";
export type { RunType, TimelineContent, TimelineContentType, TimelineContentVideo } from "~/domain/timeline-content";
export { findEventsForRecruitmentStudent, groupTimelineContentsByRecruitmentGroupUid } from "~/models/timeline-content";

// Version 5: a content carries its link row's `recruitmentGroupStudentUids` and no `syncedAt`.
const ALL_TIMELINE_CONTENTS_META_CACHE_KEY = cacheKey("source", "timeline-content", 5, "all");

export type TimelineContentReadOptions = {
  ctx?: ExecutionContext;
};

/**
 * One row with its stored dates, for a reader that shows none of them. A reader of the row's dates reads
 * `getTimelineContent` of `~/models/timeline-dates.server`, which gives them by the rule.
 */
export function getTimelineContentRow(env: Env, uid: string, options: TimelineContentReadOptions = {}) {
  return getPostgresTimelineContent(env, uid, { ctx: options.ctx });
}

/** Every row with its stored dates, not cached. A reader of the rows' dates gives them by the rule. */
export function getAllTimelineContentRows(env: Env, options: TimelineContentReadOptions = {}) {
  return getPostgresAllTimelineContentsMeta(env, { ctx: options.ctx });
}

export function getTimelineContentsByUids(env: Env, uids: string[], options: TimelineContentReadOptions = {}) {
  return getPostgresTimelineContentsByUids(env, uids, { ctx: options.ctx });
}

/** Every raid row, with its raid columns and stored dates. */
export function getAllRaidRows(env: Env, options: TimelineContentReadOptions = {}) {
  return getPostgresRaidRows(env, { ctx: options.ctx });
}

export function getTimelineContentsByContentUids(
  env: Env,
  contentUids: string[],
  options: TimelineContentReadOptions = {},
) {
  return getPostgresTimelineContentsByContentUids(env, contentUids, { ctx: options.ctx });
}

export function getTimelineContentsByRecruitmentGroupUids(
  env: Env,
  recruitmentGroupUids: string[],
  options: TimelineContentReadOptions = {},
) {
  return getPostgresTimelineContentsByRecruitmentGroupUids(env, recruitmentGroupUids, { ctx: options.ctx });
}

/** The rows that can give an event run of `eventUids` a forecast Korean-server schedule. Not cached. */
export function getEventScheduleRows(env: Env, eventUids: readonly string[], options: TimelineContentReadOptions = {}) {
  return getPostgresEventScheduleRows(env, eventUids, { ctx: options.ctx });
}

/** Every row that names an event, as the Korean-server event schedule rule reads them. Not cached. */
export function getAllEventScheduleRows(env: Env, options: TimelineContentReadOptions = {}) {
  return getPostgresAllEventScheduleRows(env, { ctx: options.ctx });
}

/** The `main_story` rows that can give a main story part a forecast Korean-server release date. Not cached. */
export function getMainStoryScheduleRows(env: Env, options: TimelineContentReadOptions = {}) {
  return getPostgresMainStoryScheduleRows(env, { ctx: options.ctx });
}

export function syncAllTimelineContentsMeta(env: Env, forceRefresh = true, options: TimelineContentReadOptions = {}) {
  return fetchSourceCached(
    env,
    ALL_TIMELINE_CONTENTS_META_CACHE_KEY,
    () => getPostgresAllTimelineContentsMeta(env, { ctx: options.ctx }),
    forceRefresh,
  );
}

export function getAllTimelineContentsMeta(env: Env, options: TimelineContentReadOptions = {}) {
  return syncAllTimelineContentsMeta(env, false, options);
}
