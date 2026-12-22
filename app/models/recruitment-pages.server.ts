import {
  assemblePageRecruitments,
  type ContentRun,
  forecastPeriodJpBannerUids,
  forecastPeriodReleaseDates,
  type GlBannerRef,
  MissingConfirmedRecruitmentGroupError,
  type PageRun,
  pageHandedOutStudents,
  pageRecruitmentGroupUids,
  pageRuns,
  pageRunStudentReads,
  type RecruitmentGroupRow,
  recruitmentGroupPageIndex,
  recruitmentGroupPages,
  type PageRecruitment as SdkPageRecruitment,
  type PageRecruitmentPeriod as SdkPageRecruitmentPeriod,
  type PageShownRecruitment as SdkPageShownRecruitment,
  type RecruitmentGroupPageIndex as SdkRecruitmentGroupPageIndex,
  type RecruitmentPagesSource as SdkRecruitmentPagesSource,
  type ShownForecastPeriod as SdkShownForecastPeriod,
  type ShownGroupWithPages as SdkShownGroupWithPages,
  pagePrimaryRecruitmentPeriod as sdkPagePrimaryRecruitmentPeriod,
  pageRecruitmentList as sdkPageRecruitmentList,
  pageRecruitmentListsByPeriod as sdkPageRecruitmentListsByPeriod,
  pageRecruitmentPeriodOf as sdkPageRecruitmentPeriodOf,
  shownRecruitmentGroupPageUids,
  shownRecruitmentGroups,
  timelineContentRun as timelineContentRunOf,
  UnresolvedForecastPeriodError,
} from "@dtrippers/mollulog-sdk";
import { getPostgresRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { hasUnresolvedFeaturedRecruitment } from "~/domain/recruitment-identity";
import type { RecruitmentPeriod } from "~/domain/recruitment-period-notice";
import type { SimulationRecruitmentGroup } from "~/domain/recruitment-simulator";
import { graphql } from "~/graphql";
import {
  ContentTypeEnum,
  EventScheduleRunTypeEnum,
  type ForecastJpRecruitmentBannersQuery,
  type PageContentRunStudentsQuery,
  RecruitmentTypeEnum,
  Region,
} from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, cacheQuery, fetchLazySourceCached, fetchSourceCached, ROUTE_CACHE_FRESH_TTL } from "~/lib/cache";
import { compareInstantAsc, toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { getEventContentsList } from "~/models/event-content";
import { getKoreanMainStories } from "~/models/main-story.server";
import {
  getAllHistoricalRecruitmentGroups,
  getAllHistoricalRecruitmentGroupsOrThrow,
  getRecruitmentPoolStudents,
  type RecruitmentGroup,
  type RecruitmentPoolStudent,
  type ShownRecruitment,
  warmRecruitmentCache,
} from "~/models/recruitment";
import type { TimelineContent } from "~/models/timeline-content";
import {
  getAllEventScheduleRows,
  getEventScheduleRows,
  getMainStoryScheduleRows,
  getTimelineContentsByUids,
} from "~/models/timeline-content.server";

// The reads of the Korean server's recruitment as a timeline content's page shows it, and their caches. The pages are
// assembled by @dtrippers/mollulog-sdk (`assemblePageRecruitments`, `shownRecruitmentGroups`) from what is read here:
// the `timeline_content_recruitment_groups` rows, BAQL's JP and GL banners and groups, the students the lists name, the
// pages' runs and the students those runs hand out.

const glRecruitmentBannersQuery = graphql(`
  query GlRecruitmentBanners {
    recruitmentBanners(region: gl) {
      uid
      jpBanner { uid }
      recruitmentGroup { uid }
    }
  }
`);

const forecastJpRecruitmentBannersQuery = graphql(`
  query ForecastJpRecruitmentBanners($uids: [String!]!) {
    recruitmentBanners(region: jp, uids: $uids) {
      uid recruitmentType featuredStudentNames
      students {
        studentUid pickup rerun
        student { uid attackType defenseType role name schaleDbId initialTier releaseAt archiveAt }
      }
    }
  }
`);

const pageContentRunStudentsQuery = graphql(`
  query PageContentRunStudents($region: Region!, $runs: [ContentRunInput!]!) {
    contentRunStudents(region: $region, runs: $runs) {
      region contentType contentUid runType studentUid
      student { uid attackType defenseType role name schaleDbId initialTier releaseAt archiveAt }
    }
  }
`);

type JpBanner = ForecastJpRecruitmentBannersQuery["recruitmentBanners"][number];
type ContentRunStudent = PageContentRunStudentsQuery["contentRunStudents"][number];
type ShownStudent = NonNullable<ShownRecruitment["student"]>;

/** The types web's screens hold, for the page assembly of @dtrippers/mollulog-sdk. */
export type WebRecruitmentScreen = {
  recruitmentType: RecruitmentTypeEnum;
  student: ShownStudent;
  poolStudent: RecruitmentPoolStudent;
  group: RecruitmentGroup;
};

/** The recruitment types web's screens show. */
export const SHOWN_RECRUITMENT_TYPES: readonly RecruitmentTypeEnum[] = Object.values(RecruitmentTypeEnum);

/**
 * A period's JP banner as the rule reads it, with BAQL's students and the official names of its featured students BAQL
 * has no student for yet.
 */
export type ForecastJpBanner = {
  uid: string;
  recruitmentType: string | null;
  featuredStudentNames: string[];
  students: { studentUid: string; pickup: boolean; rerun: boolean; student: ShownStudent }[];
};

type ReadOptions = { ctx?: ExecutionContext; forceRefresh?: boolean };

/** A stable key for a list of values, short enough for a KV key. */
async function digest(values: readonly string[]): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(values)));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Every GL banner in BAQL, with the JP banner and the Korean group it names, source cached (read whole). */
export async function getGlRecruitmentBanners(env: Env, forceRefresh = false): Promise<GlBannerRef[]> {
  return fetchSourceCached(
    env,
    cacheKey("source", "recruitment-banner", 1, cacheQuery({ region: "gl" })),
    async () => {
      const { data, error } = await runQuery(glRecruitmentBannersQuery, {});
      if (error || !data) throw error ?? new Error("failed to fetch GL recruitment banners");
      return data.recruitmentBanners.map((banner) => ({
        uid: banner.uid,
        jpBanner: banner.jpBanner ? { uid: banner.jpBanner.uid } : null,
        recruitmentGroup: banner.recruitmentGroup ? { uid: banner.recruitmentGroup.uid } : null,
      }));
    },
    forceRefresh,
  );
}

function toShownStudent(student: JpBanner["students"][number]["student"] | ContentRunStudent["student"]): ShownStudent {
  return {
    uid: student.uid,
    name: student.name,
    attackType: student.attackType,
    defenseType: student.defenseType,
    role: student.role,
    schaleDbId: student.schaleDbId,
    initialTier: student.initialTier,
    releaseAt: student.releaseAt,
    archiveAt: student.archiveAt,
  };
}

/**
 * BAQL's JP banners of `uids` (none for an empty list), source cached by the list. No scheduled job warms a key made
 * from MolluLog's periods, so it is kept as fresh as a route cache: a banner BAQL links to a student shows within it.
 */
async function getForecastJpBanners(
  env: Env,
  uids: readonly string[],
  forceRefresh = false,
): Promise<ForecastJpBanner[]> {
  const sorted = [...new Set(uids)].sort();
  if (sorted.length === 0) return [];
  return fetchLazySourceCached(
    env,
    // Version 2: a banner holds the names of its featured students BAQL has no student for yet.
    cacheKey("source", "recruitment-banner", 2, cacheQuery({ region: "jp", uids: await digest(sorted) })),
    async () => {
      const { data, error } = await runQuery(forecastJpRecruitmentBannersQuery, { uids: sorted });
      if (error || !data) throw error ?? new Error("failed to fetch JP recruitment banners");
      return data.recruitmentBanners.map((banner) => ({
        uid: banner.uid,
        recruitmentType: banner.recruitmentType,
        featuredStudentNames: banner.featuredStudentNames,
        students: banner.students.map((student) => ({
          studentUid: student.studentUid,
          pickup: student.pickup,
          rerun: student.rerun,
          student: toShownStudent(student.student),
        })),
      }));
    },
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
}

export type HandedOutRow = {
  region: string;
  contentType: string;
  contentUid: string;
  runType: string | null;
  studentUid: string;
  student: ShownStudent;
};

function runInput(run: ContentRun) {
  return run.contentType === "event_content"
    ? { contentType: ContentTypeEnum.EventContent, contentUid: run.contentUid, runType: toEventRunType(run.runType) }
    : { contentType: ContentTypeEnum.MainStoryPart, contentUid: run.contentUid, runType: null };
}

function toEventRunType(runType: string): EventScheduleRunTypeEnum {
  const value = Object.values(EventScheduleRunTypeEnum).find((candidate) => candidate === runType);
  if (value === undefined) throw new Error(`unknown event run type: ${runType}`);
  return value;
}

function runKey(run: ContentRun): string {
  return `${run.contentType} ${run.contentUid} ${run.runType ?? ""}`;
}

/**
 * The students `runs` hand out in `region`, source cached by the region and the runs, as fresh as a route cache for the
 * same reason as `getForecastJpBanners`.
 */
async function getContentRunStudents(
  env: Env,
  region: "gl" | "jp",
  runs: readonly ContentRun[],
  forceRefresh = false,
): Promise<HandedOutRow[]> {
  const unique = [...new Map(runs.map((run) => [runKey(run), run])).values()].sort((left, right) =>
    runKey(left).localeCompare(runKey(right)),
  );
  if (unique.length === 0) return [];
  return fetchLazySourceCached(
    env,
    cacheKey("source", "content-run-student", 1, cacheQuery({ region, runs: await digest(unique.map(runKey)) })),
    async () => {
      const { data, error } = await runQuery(pageContentRunStudentsQuery, {
        region: region === "gl" ? Region.Gl : Region.Jp,
        runs: unique.map(runInput),
      });
      if (error || !data) throw error ?? new Error("failed to fetch content run students");
      return data.contentRunStudents.map((row) => ({
        region: row.region,
        contentType: row.contentType,
        contentUid: row.contentUid,
        runType: row.runType,
        studentUid: row.studentUid,
        student: toShownStudent(row.student),
      }));
    },
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
}

export { MissingConfirmedRecruitmentGroupError, UnresolvedForecastPeriodError };

/** One recruitment period a page shows (`PageRecruitmentPeriod` of @dtrippers/mollulog-sdk). */
export type PageRecruitmentPeriod = SdkPageRecruitmentPeriod<WebRecruitmentScreen>;

/** A timeline content's recruitment, as its page shows it (`PageRecruitment` of @dtrippers/mollulog-sdk). */
export type PageRecruitment = SdkPageRecruitment<WebRecruitmentScreen>;

/** The recruitment rows, BAQL's banners and the run states the page readers share. */
export type RecruitmentPagesSource = SdkRecruitmentPagesSource<WebRecruitmentScreen> & {
  rows: RecruitmentGroupRow[];
};

/** The pages of each BAQL group (C1 A), with the rows and periods read for it (`recruitmentGroupPageIndex`). */
export type RecruitmentGroupPageIndex = SdkRecruitmentGroupPageIndex<WebRecruitmentScreen>;

/**
 * Every `timeline_content_recruitment_groups` row, the JP banners the forecast periods name and, when a row is a
 * forecast period, every GL banner (none is needed otherwise).
 */
export async function readRecruitmentRowsAndBanners(
  env: Env,
  options: ReadOptions = {},
): Promise<{ rows: RecruitmentGroupRow[]; jpBanners: ForecastJpBanner[]; glBanners: GlBannerRef[] }> {
  const rows = await getPostgresRecruitmentGroupRows(env, { ctx: options.ctx });
  const jpUids = forecastPeriodJpBannerUids(rows);
  const [jpBanners, glBanners] =
    jpUids.length === 0
      ? [[], []]
      : await Promise.all([
          getForecastJpBanners(env, jpUids, options.forceRefresh),
          getGlRecruitmentBanners(env, options.forceRefresh),
        ]);
  return { rows, jpBanners, glBanners };
}

/** Reads the rows, the JP banners they name and every GL banner; a period whose JP banners BAQL lacks throws. */
export async function readRecruitmentGroupPageIndex(
  env: Env,
  options: ReadOptions = {},
): Promise<RecruitmentGroupPageIndex> {
  const { rows, jpBanners, glBanners } = await readRecruitmentRowsAndBanners(env, options);
  return recruitmentGroupPageIndex<WebRecruitmentScreen>(rows, jpBanners, glBanners);
}

/** BAQL's `contentRunStudents` of `runs` in each region (`pageRunStudentReads`), source cached by region and runs. */
export async function readContentRunStudents(
  env: Env,
  runs: { gl: readonly ContentRun[]; jp: readonly ContentRun[] },
  forceRefresh = false,
): Promise<HandedOutRow[]> {
  const [gl, jp] = await Promise.all([
    getContentRunStudents(env, "gl", runs.gl, forceRefresh),
    getContentRunStudents(env, "jp", runs.jp, forceRefresh),
  ]);
  return [...gl, ...jp];
}

export { pageRecruitmentGroupUids };

/**
 * The timeline contents that show each of `recruitmentGroupUids`, by group uid, each by start and uid: the pages of its
 * link rows and of the forecast periods it confirms. A group no content shows is absent.
 */
export async function getRecruitmentGroupTimelineContents(
  env: Env,
  recruitmentGroupUids: readonly string[],
  options: ReadOptions & { index?: RecruitmentGroupPageIndex } = {},
): Promise<Map<string, TimelineContent[]>> {
  const groupUids = [...new Set(recruitmentGroupUids)];
  if (groupUids.length === 0) return new Map();
  const index = options.index ?? (await readRecruitmentGroupPageIndex(env, options));
  const pageUids = [
    ...new Set(groupUids.flatMap((uid) => (index.groupPages.get(uid) ?? []).map((page) => page.timelineContentUid))),
  ];
  const pages = pageUids.length === 0 ? [] : await getTimelineContentsByUids(env, pageUids, { ctx: options.ctx });
  const byUid = new Map(pages.map((content) => [content.uid, content]));

  const contents = new Map<string, TimelineContent[]>();
  for (const groupUid of groupUids) {
    const uids = new Set((index.groupPages.get(groupUid) ?? []).map((page) => page.timelineContentUid));
    const shown = [...uids]
      .flatMap((uid) => {
        const content = byUid.get(uid);
        return content ? [content] : [];
      })
      .sort((left, right) => compareInstantAsc(left.startAt, right.startAt) || left.uid.localeCompare(right.uid));
    if (shown.length > 0) contents.set(groupUid, shown);
  }
  return contents;
}

/**
 * Reads the rows, the JP banners they name, every GL banner (or takes them from `index`, read once by the caller) and,
 * when a confirmed group exists, BAQL's groups.
 */
export async function readRecruitmentPagesSource(
  env: Env,
  options: ReadOptions & { index?: RecruitmentGroupPageIndex } = {},
): Promise<RecruitmentPagesSource> {
  const { rows, periods } = options.index ?? (await readRecruitmentGroupPageIndex(env, options));

  const confirmedUids = periods.flatMap((period) => (period.kind === "resolved" ? period.confirmedGroupUids : []));
  const listsAnyStudent = rows.some((row) => (row.nonPickupStudentUids ?? []).length > 0);
  const [groups, poolStudents] = await Promise.all([
    confirmedUids.length === 0 ? [] : getAllHistoricalRecruitmentGroupsOrThrow(env, options.forceRefresh),
    listsAnyStudent ? getRecruitmentPoolStudents(env, options.forceRefresh) : [],
  ]);
  return {
    recruitmentTypes: SHOWN_RECRUITMENT_TYPES,
    rows,
    periods,
    groups: new Map(groups.map((group) => [group.uid, group])),
    poolStudents: new Map(poolStudents.map((student) => [student.uid, student])),
  };
}

/** The fields of a timeline content its run is read from (`TimelineContent`, or a schedule row of every run). */
type RunContent = Pick<TimelineContent, "uid" | "contentUid" | "startAt" | "endAt"> & {
  contentType: string;
  runType: string;
};

/** Every `event` and `main_story` row with a `content_uid`: every page that can have a run. */
async function readAllRunContents(env: Env, options: ReadOptions): Promise<RunContent[]> {
  const [events, mainStories] = await Promise.all([
    getAllEventScheduleRows(env, { ctx: options.ctx }),
    getMainStoryScheduleRows(env, { ctx: options.ctx }),
  ]);
  return [
    ...events.filter((row) => row.contentType === "event"),
    // A main story part has no run type, and a page knows only its release.
    ...mainStories.map((row) => ({ ...row, runType: "", endAt: null })),
  ];
}

/**
 * Reads what gives the runs of `contents` their Korean-server schedule, and returns those runs (`pageRuns`), by
 * timeline content uid. A content without a run, or a run without a schedule, is absent.
 */
async function readPageRuns(
  env: Env,
  contents: readonly RunContent[],
  options: ReadOptions,
): Promise<Map<string, PageRun>> {
  const runs = contents.flatMap((content) => {
    const run = timelineContentRunOf(content);
    return run === null ? [] : [run];
  });
  const eventUids = [
    ...new Set(runs.flatMap((run) => (run.contentType === "event_content" ? [run.contentUid] : []))),
  ];
  const needsMainStory = runs.some((run) => run.contentType === "main_story_part");
  const [events, eventRows, mainStories] = await Promise.all([
    eventUids.length === 0 ? [] : getEventContentsList(env, options.forceRefresh),
    eventUids.length === 0 ? [] : getEventScheduleRows(env, eventUids, { ctx: options.ctx }),
    needsMainStory ? getKoreanMainStories(env, options) : [],
  ]);
  const mainStoryReleases = new Map(
    mainStories.flatMap((volume) =>
      volume.chapters.flatMap((chapter) =>
        chapter.parts.flatMap((part) => (part.koreanRelease ? [[part.uid, part.koreanRelease] as const] : [])),
      ),
    ),
  );
  return pageRuns(contents, { events, eventScheduleRows: eventRows, mainStoryReleases });
}

/** What each run hands out, and the rows read for it. */
async function readHandedOut(
  env: Env,
  pageRuns: ReadonlyMap<string, PageRun>,
  options: ReadOptions,
): Promise<{ entries: ReturnType<typeof pageHandedOutStudents>; rows: HandedOutRow[] }> {
  const rows = await readContentRunStudents(env, pageRunStudentReads(pageRuns), options.forceRefresh);
  return { entries: pageHandedOutStudents(pageRuns, rows), rows };
}

/**
 * The recruitment of each of `contents`, as its page shows it, by timeline content uid (`assemblePageRecruitments`).
 * `confirmedGroups` are BAQL's groups of the contents' confirmed link rows that the caller read (a content whose group
 * is absent from them has no group period for it; each caller keeps its own rule for a missing group).
 */
export async function readPageRecruitments(
  env: Env,
  contents: readonly TimelineContent[],
  confirmedGroups: ReadonlyMap<string, RecruitmentGroup>,
  options: ReadOptions & { source?: RecruitmentPagesSource } = {},
): Promise<Map<string, PageRecruitment>> {
  const source = options.source ?? (await readRecruitmentPagesSource(env, options));
  const runs = await readPageRuns(env, contents, options);
  const { rows } = await readHandedOut(env, runs, options);
  return assemblePageRecruitments(contents, confirmedGroups, source, runs, rows);
}

/**
 * A recruitment a page shows, with the BAQL group a record of it belongs to (`PageShownRecruitment` of
 * @dtrippers/mollulog-sdk).
 */
export type PageShownRecruitment = SdkPageShownRecruitment<WebRecruitmentScreen>;

/** `pageRecruitmentList` of @dtrippers/mollulog-sdk. */
export const pageRecruitmentList: (
  page: PageRecruitment | undefined,
  studentUids: readonly string[] | null,
) => PageShownRecruitment[] = sdkPageRecruitmentList;

/** `pageRecruitmentListsByPeriod` of @dtrippers/mollulog-sdk. */
export const pageRecruitmentListsByPeriod: (
  page: PageRecruitment | undefined,
  studentUids: readonly string[] | null,
) => { periods: PageShownRecruitment[][]; handedOut: PageShownRecruitment[] } = sdkPageRecruitmentListsByPeriod;

/** `pageRecruitmentPeriodOf` of @dtrippers/mollulog-sdk. */
export const pageRecruitmentPeriodOf: (period: PageRecruitmentPeriod) => RecruitmentPeriod =
  sdkPageRecruitmentPeriodOf;

/** `pagePrimaryRecruitmentPeriod` of @dtrippers/mollulog-sdk. */
export const pagePrimaryRecruitmentPeriod: (page: PageRecruitment | undefined) => RecruitmentPeriod | null =
  sdkPagePrimaryRecruitmentPeriod;

/**
 * The forecast release dates by student uid (`forecastPeriodReleaseDates`): the start of each forecast part that
 * features the student, and the Korean start of each run that is still a forecast and hands it out, over every page.
 */
export async function readForecastReleaseDates(
  env: Env,
  options: ReadOptions & { source?: RecruitmentPagesSource } = {},
): Promise<Map<string, UtcIsoString>> {
  const [source, contents] = await Promise.all([
    options.source ?? readRecruitmentPagesSource(env, options),
    readAllRunContents(env, options),
  ]);
  const pageRuns = await readPageRuns(env, contents, options);
  const forecastRuns = new Map([...pageRuns].filter(([, run]) => run.state.kind === "forecast"));
  const { entries } = await readHandedOut(env, forecastRuns, options);
  const dates = forecastPeriodReleaseDates(source.periods, [...entries.values()]);
  return new Map([...dates].map(([uid, date]) => [uid, toUtcIso(date)]));
}

/** A page that shows a student beyond its BAQL groups' link rows, and whether the student is a pickup there. */
export type StudentRecruitmentPage = {
  timelineContentUid: string;
  /**
   * True when the page features the student or offers it as a select-banner candidate, confirmed or forecast; false
   * when the page shows it only as "픽업 외 모집 가능" or because its run hands it out (배포).
   */
  pickup: boolean;
};

/**
 * The timeline contents that show `studentUid` beyond the pages of its BAQL groups' link rows: the pages
 * whose forecast periods a group of `recruitmentGroupUids` confirms, the pages whose forecast part features it or whose
 * forecast period lists it as "픽업 외 모집 가능" (confirmed or not), and the pages whose run hands it out (BAQL's `contentRunStudents`, in place of BAQL's `given` recruitments).
 * Each page is returned once; it is a pickup page when any of its roles is.
 */
export async function readStudentRecruitmentPages(
  env: Env,
  studentUid: string,
  recruitmentGroupUids: readonly string[],
  options: ReadOptions = {},
): Promise<StudentRecruitmentPage[]> {
  const [source, contents] = await Promise.all([
    readRecruitmentPagesSource(env, options),
    readAllRunContents(env, options),
  ]);
  const groupPages = recruitmentGroupPages(source.rows, source.periods);
  const pageRuns = await readPageRuns(env, contents, options);
  const { entries } = await readHandedOut(env, pageRuns, options);
  const pages: StudentRecruitmentPage[] = [
    // A group of `recruitmentGroupUids` has a GL banner that features the student or offers it as a select candidate.
    ...recruitmentGroupUids.flatMap((uid) =>
      (groupPages.get(uid) ?? []).flatMap((page) =>
        page.via === "period" ? [{ timelineContentUid: page.timelineContentUid, pickup: true }] : [],
      ),
    ),
    ...source.periods.flatMap((period) => {
      if (period.kind !== "resolved") return [];
      const forecastKinds = (period.forecast?.recruitments ?? []).flatMap((recruitment) =>
        recruitment.studentUid === studentUid ? [recruitment.kind] : [],
      );
      // Once a group confirms the period, its list goes with that group, and the page still lists the student.
      const listed = (period.nonPickupStudentUids ?? []).includes(studentUid);
      if (forecastKinds.length === 0 && !listed) return [];
      return [
        {
          timelineContentUid: period.row.timelineContentUid,
          pickup: forecastKinds.some((kind) => kind === "featured" || kind === "selectCandidate"),
        },
      ];
    }),
    ...[...entries].flatMap(([uid, entry]) =>
      entry.studentUids.includes(studentUid) ? [{ timelineContentUid: uid, pickup: false }] : [],
    ),
  ];
  const pickupByUid = new Map<string, boolean>();
  for (const page of pages) {
    pickupByUid.set(page.timelineContentUid, (pickupByUid.get(page.timelineContentUid) ?? false) || page.pickup);
  }
  return [...pickupByUid].map(([timelineContentUid, pickup]) => ({ timelineContentUid, pickup }));
}

/** A BAQL group as a reader that works per group shows it, with the pages that show it. */
export type ShownGroupWithPages = SdkShownGroupWithPages<WebRecruitmentScreen>;

/** A forecast part as a reader that works per period shows it, with its page. */
export type ShownForecastPeriod = SdkShownForecastPeriod<WebRecruitmentScreen>;

/**
 * Reads the pages of `groups` and of every forecast part with their runs, and returns them as readers that work per
 * group show them (`shownRecruitmentGroups`, the home's schedule).
 */
export async function readShownRecruitmentGroups(
  env: Env,
  groups: readonly RecruitmentGroup[],
  options: ReadOptions = {},
): Promise<{ groups: ShownGroupWithPages[]; forecasts: ShownForecastPeriod[] }> {
  const source = await readRecruitmentPagesSource(env, options);
  const pageUids = shownRecruitmentGroupPageUids(groups, source);
  const contents = pageUids.length === 0 ? [] : await getTimelineContentsByUids(env, pageUids, { ctx: options.ctx });
  const runs = await readPageRuns(env, contents, options);
  const { rows } = await readHandedOut(env, runs, options);
  return shownRecruitmentGroups(groups, source, contents, runs, rows);
}

/** Whether a forecast part's type is one web can show (`SHOWN_RECRUITMENT_TYPES`). */
function isShownRecruitmentType(value: string | null): boolean {
  return SHOWN_RECRUITMENT_TYPES.some((candidate) => candidate === value);
}

/**
 * The period the recruitment simulator runs on: the page's first period, when it is a BAQL group or a forecast part
 * with a recruitment type (`pageSimulationGroup`). Null otherwise.
 */
export function pageSimulationPeriod(page: PageRecruitment | undefined): PageRecruitmentPeriod | null {
  const first = page?.periods[0];
  if (!first) return null;
  return first.kind === "group" || first.period.recruitmentType ? first : null;
}

/**
 * Whether `content` has a period the recruitment simulator runs on (`pageSimulationPeriod`), from the index alone: the
 * group of its confirmed link row, else its first forecast period by row id, which shows a group GL banners confirm or
 * a forecast part with a type web can show.
 */
export function pageSimulationAvailable(
  index: Pick<RecruitmentGroupPageIndex, "rows" | "periods">,
  content: Pick<TimelineContent, "uid">,
): boolean {
  if (index.rows.some((row) => row.kind === "confirmed" && row.timelineContentUid === content.uid)) return true;
  for (const period of index.periods) {
    if (period.kind !== "resolved" || period.row.timelineContentUid !== content.uid) continue;
    if (period.confirmedGroupUids.length > 0) return true;
    if (period.forecast) return isShownRecruitmentType(period.forecast.recruitmentType);
  }
  return false;
}

/**
 * Whether the recruitment simulator runs on a content's page. `unresolved-students` is a period it would run on but for a
 * featured student named only by name (`hasUnresolvedFeaturedRecruitment`).
 */
export type PageSimulationAvailability = "available" | "none" | "unresolved-students";

/**
 * What `pageSimulationAvailable` leaves open for one content: `available` and `none` are decided by the index alone;
 * `check-group` needs the BAQL group `groupUid` to be read for a featured student named only by name.
 */
type SimulationAvailabilityStep =
  | { kind: "decided"; availability: PageSimulationAvailability }
  | { kind: "check-group"; groupUid: string };

function simulationAvailabilityStep(
  index: Pick<RecruitmentGroupPageIndex, "rows" | "periods">,
  content: Pick<TimelineContent, "uid">,
): SimulationAvailabilityStep {
  if (!pageSimulationAvailable(index, content)) return { kind: "decided", availability: "none" };
  const link = index.rows.find((row) => row.kind === "confirmed" && row.timelineContentUid === content.uid);
  let groupUid = link?.kind === "confirmed" ? link.recruitmentGroupUid : null;
  if (groupUid === null) {
    const period = index.periods.find(
      (candidate) => candidate.kind === "resolved" && candidate.row.timelineContentUid === content.uid,
    );
    if (period?.kind !== "resolved") return { kind: "decided", availability: "available" };
    groupUid = period.confirmedGroupUids[0] ?? null;
    if (groupUid === null) {
      const named = period.banners.some(
        (banner) => banner.state === "forecast" && banner.jpBanner.featuredStudentNames.length > 0,
      );
      return { kind: "decided", availability: named ? "unresolved-students" : "available" };
    }
  }
  return { kind: "check-group", groupUid };
}

/**
 * `pageSimulationAvailable` of each content, reading the index once, then whether the period the simulator would run on
 * has a featured student named only by name: a forecast part whose forecast JP banners name one, or a BAQL group that has
 * one. A group BAQL's list does not return here is left to the simulator's own read. The cost does not grow with the
 * contents: one cached index read, plus one cached read of BAQL's groups, and only when a content needs it.
 */
export async function readPageSimulationAvailabilities(
  env: Env,
  contents: readonly Pick<TimelineContent, "uid">[],
  options: ReadOptions = {},
): Promise<Map<string, PageSimulationAvailability>> {
  const index = await readRecruitmentGroupPageIndex(env, options);
  const steps = contents.map((content) => [content.uid, simulationAvailabilityStep(index, content)] as const);
  const needsGroups = steps.some(([, step]) => step.kind === "check-group");
  const groups = needsGroups ? await getAllHistoricalRecruitmentGroups(env, options.forceRefresh) : [];
  const groupByUid = new Map(groups.map((group) => [group.uid, group]));
  return new Map(
    steps.map(([uid, step]): [string, PageSimulationAvailability] => {
      if (step.kind === "decided") return [uid, step.availability];
      const group = groupByUid.get(step.groupUid);
      return [uid, group && hasUnresolvedFeaturedRecruitment(group.recruitments) ? "unresolved-students" : "available"];
    }),
  );
}

/** `readPageSimulationAvailabilities` of one content. */
export async function readPageSimulationAvailability(
  env: Env,
  content: Pick<TimelineContent, "uid">,
  options: ReadOptions = {},
): Promise<PageSimulationAvailability> {
  const availabilities = await readPageSimulationAvailabilities(env, [content], options);
  return availabilities.get(content.uid) ?? "none";
}

/**
 * `period` in the shape of a BAQL group, for the recruitment simulator. A forecast period's uid is
 * `forecast-period-{row id}`; a forecast period without a type (banners of different non-standard types) fails, as the
 * simulator's rates depend on it.
 */
export function pageSimulationGroup(period: PageRecruitmentPeriod): SimulationRecruitmentGroup {
  if (period.kind === "group") return period.group;
  const recruitmentType = period.period.recruitmentType;
  if (!recruitmentType) throw new Error(`forecast recruitment period ${period.rowId} has no recruitment type`);
  return {
    uid: `forecast-period-${period.rowId}`,
    recruitmentType,
    startAt: period.period.startAt,
    recruitments: period.recruitments,
  };
}

/** `warmRecruitmentCache` plus the GL banners that confirm forecast periods (C5: read whole and cached). */
export async function warmRecruitmentPagesCache(env: Env, forceRefresh = true): Promise<void> {
  await Promise.all([warmRecruitmentCache(env, forceRefresh), getGlRecruitmentBanners(env, forceRefresh)]);
}
