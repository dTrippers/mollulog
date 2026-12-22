import {
  homeRecruitmentPageContents,
  type RecruitmentScreenData,
  screenContentRunReads,
} from "@dtrippers/mollulog-sdk";
import type { UtcIsoString } from "~/lib/date-time";
import { getAllHistoricalRecruitmentGroupsOrThrow, getRecruitmentPoolStudents } from "~/models/recruitment";
import {
  readContentRunStudents,
  readRecruitmentRowsAndBanners,
  SHOWN_RECRUITMENT_TYPES,
  type WebRecruitmentScreen,
} from "~/models/recruitment-pages.server";
import type { TimelineContent } from "~/models/timeline-content";
import { getAllTimelineContentRows } from "~/models/timeline-content.server";
import { readTimelineDateLists } from "~/models/timeline-dates.server";

// The input of the recruitment screens of @dtrippers/mollulog-sdk (`futureScreen`, `homeRecruitmentScreen`),
// `RecruitmentScreenData`, composed from the models' reads: every timeline row, every recruitment row, and the BAQL
// lists those screens read, each through its source cache.

export type WebRecruitmentScreenData = RecruitmentScreenData<WebRecruitmentScreen, TimelineContent>;

type ReadOptions = { ctx?: ExecutionContext; forceRefresh?: boolean };

/** Reads every input but the timeline date lists and the handed-out students, which depend on the screen. */
async function readScreenBase(env: Env, options: ReadOptions): Promise<WebRecruitmentScreenData> {
  const [timelineContents, { rows, jpBanners, glBanners }, recruitmentGroups] = await Promise.all([
    getAllTimelineContentRows(env, { ctx: options.ctx }),
    readRecruitmentRowsAndBanners(env, options),
    getAllHistoricalRecruitmentGroupsOrThrow(env, options.forceRefresh),
  ]);
  const listsAnyStudent = rows.some((row) => (row.nonPickupStudentUids ?? []).length > 0);
  const poolStudents = listsAnyStudent ? await getRecruitmentPoolStudents(env, options.forceRefresh) : [];
  return {
    recruitmentTypes: SHOWN_RECRUITMENT_TYPES,
    timelineContents,
    recruitmentRows: rows,
    recruitmentGroups,
    glBanners,
    forecastJpBanners: jpBanners,
    poolStudents,
    contentRunStudents: [],
    timelineLists: {},
  };
}

/** Adds BAQL's `contentRunStudents` of the runs the screen shows (`screenContentRunReads`). */
async function withContentRunStudents(
  env: Env,
  data: WebRecruitmentScreenData,
  screen: Parameters<typeof screenContentRunReads>[1],
  options: ReadOptions,
): Promise<WebRecruitmentScreenData> {
  const reads = screenContentRunReads(data, screen);
  return { ...data, contentRunStudents: await readContentRunStudents(env, reads, options.forceRefresh) };
}

/** The input of `futureScreen` at `now`: the date lists of every content type the timeline holds. */
export async function readFutureScreenData(
  env: Env,
  now: UtcIsoString,
  options: ReadOptions = {},
): Promise<WebRecruitmentScreenData> {
  const base = await readScreenBase(env, options);
  const timelineLists = await readTimelineDateLists(
    env,
    base.timelineContents.map((content) => content.contentType),
    options,
  );
  return withContentRunStudents(env, { ...base, timelineLists }, { kind: "futures", now }, options);
}

/**
 * The input of `homeRecruitmentScreen` at `now`: the date lists of event and mini event contents, and the lists that
 * give the home's pages their runs.
 */
export async function readHomeRecruitmentScreenData(
  env: Env,
  now: UtcIsoString,
  options: ReadOptions = {},
): Promise<WebRecruitmentScreenData> {
  const base = await readScreenBase(env, options);
  const pages = homeRecruitmentPageContents(base, now);
  const runTypes = pages.flatMap((content) =>
    content.contentUid !== null && (content.contentType === "event" || content.contentType === "main_story")
      ? [content.contentType]
      : [],
  );
  const timelineLists = await readTimelineDateLists(env, ["event", "mini_event", ...runTypes], options);
  return withContentRunStudents(env, { ...base, timelineLists }, { kind: "home", now }, options);
}
