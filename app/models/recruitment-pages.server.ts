import {
  type ContentRun,
  forecastPeriodJpBannerUids,
  forecastPeriodReleaseDates,
  type GlBannerRef,
  type HandedOutStudents,
  handedOutStudents,
  type KoreanRunState,
  koreanEventRunSchedules,
  koreanEventRunState,
  mergeNonPickupStudentUids,
  type RecruitmentGroupPage,
  type RecruitmentGroupRow,
  recruitmentGroupPages,
  type ResolvedForecastPeriod,
  resolveForecastPeriods,
  timelineContentRun,
} from "@dtrippers/mollulog-sdk";
import { getPostgresRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { withNonPickupStudents } from "~/domain/non-pickup-students";
import {
  filterRecruitmentsByStudentUids,
  hasUnresolvedFeaturedRecruitment,
  unresolvedFeaturedRecruitments,
} from "~/domain/recruitment-identity";
import { isPickupUnavailableRecruitment } from "~/domain/recruitment-notice";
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
  type ShownRecruitmentGroup,
  warmRecruitmentCache,
} from "~/models/recruitment";
import type { TimelineContent } from "~/models/timeline-content";
import {
  getAllEventScheduleRows,
  getEventScheduleRows,
  getMainStoryScheduleRows,
  getTimelineContentsByUids,
} from "~/models/timeline-content.server";

// The Korean server's recruitment as a timeline content's page shows it, by the rules of @dtrippers/mollulog-sdk:
//
// - The BAQL group of the page's confirmed `timeline_content_recruitment_groups` row, and the BAQL groups that GL
//   banners confirm from the page's forecast periods (a period's JP banner is confirmed once a GL banner in BAQL names
//   it; MolluLog stores no group for it). A group's students are those of its GL banners.
// - The forecast part of each forecast period: its JP banners' featured students and select candidates, with BAQL's
//   types and 신규/복각, and the featured students a banner names only by name (without a student, as 신규), for
//   the period's own dates, then its "픽업 외 모집 가능" list while no group confirms a banner.
// - The students the page's run hands out, read from BAQL's `contentRunStudents` by the run: `gl` once BAQL has the
//   run's Korean schedule, `jp` while it is a forecast.
//
// A forecast part has no BAQL group, so it takes no recruitment record or completion.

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

/**
 * A period's JP banner as the rule reads it, with BAQL's students and the official names of its featured students BAQL
 * has no student for yet.
 */
type ForecastJpBanner = {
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

type HandedOutRow = {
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

/** A forecast period names JP banners that BAQL does not return; the reader that would show it fails. */
export class UnresolvedForecastPeriodError extends Error {
  constructor(
    readonly rowId: number,
    readonly missingJpBannerUids: readonly string[],
  ) {
    super(
      `forecast recruitment period ${rowId} names JP banners BAQL does not have: ${missingJpBannerUids.join(", ")}`,
    );
    this.name = "UnresolvedForecastPeriodError";
  }
}

/** A GL banner names a Korean group that BAQL's group list does not have. */
export class MissingConfirmedRecruitmentGroupError extends Error {
  constructor(readonly recruitmentGroupUid: string) {
    super(`recruitment group of a GL banner not found: ${recruitmentGroupUid}`);
    this.name = "MissingConfirmedRecruitmentGroupError";
  }
}

function toRecruitmentType(value: string | null, label: string): RecruitmentTypeEnum {
  const type = Object.values(RecruitmentTypeEnum).find((candidate) => candidate === value);
  if (type === undefined) throw new Error(`${label} has no recruitment type web can show: ${String(value)}`);
  return type;
}

/** One recruitment period a page shows. */
export type PageRecruitmentPeriod =
  | {
      kind: "group";
      /** The BAQL group (its GL banners' students), with the page's "픽업 외 모집 가능" list. */
      group: ShownRecruitmentGroup;
    }
  | {
      kind: "forecast";
      /** The forecast period's `timeline_content_recruitment_groups.id`. */
      rowId: number;
      period: RecruitmentPeriod;
      /** Featured students and select candidates of its JP banners, then its "픽업 외 모집 가능" list. */
      recruitments: ShownRecruitment[];
    };

/** A timeline content's recruitment, as its page shows it. */
export type PageRecruitment = {
  timelineContentUid: string;
  /**
   * The BAQL group of the page's confirmed link row first; then, per forecast period by row id, the groups GL banners
   * confirm from it and its forecast part. Each BAQL group once.
   */
  periods: PageRecruitmentPeriod[];
  /** The students the page's run hands out, as `given` recruitments, with the page's first period's dates. */
  handedOut: ShownRecruitment[];
};

/** The recruitment rows, BAQL's banners and the run states the page readers share. */
export type RecruitmentPagesSource = {
  rows: RecruitmentGroupRow[];
  periods: ResolvedForecastPeriod<ForecastJpBanner, GlBannerRef>[];
  groups: ReadonlyMap<string, RecruitmentGroup>;
  poolStudents: ReadonlyMap<string, RecruitmentPoolStudent>;
};

/**
 * The pages of each BAQL group (C1 A): the link rows that name it and the forecast periods whose JP banners a GL banner
 * of it confirms (`recruitmentGroupPages`), with the rows and periods read for it. A reader that matches a group to its
 * pages, or a page to its groups, reads them here.
 */
export type RecruitmentGroupPageIndex = {
  rows: RecruitmentGroupRow[];
  periods: ResolvedForecastPeriod<ForecastJpBanner, GlBannerRef>[];
  /** By group uid; each group's pages by row id. */
  groupPages: Map<string, RecruitmentGroupPage[]>;
};

/** Reads the rows, the JP banners they name and every GL banner; a period whose JP banners BAQL lacks throws. */
export async function readRecruitmentGroupPageIndex(
  env: Env,
  options: ReadOptions = {},
): Promise<RecruitmentGroupPageIndex> {
  const rows = await getPostgresRecruitmentGroupRows(env, { ctx: options.ctx });
  const jpUids = forecastPeriodJpBannerUids(rows);
  const [jpBanners, glBanners] =
    jpUids.length === 0
      ? [[], []]
      : await Promise.all([
          getForecastJpBanners(env, jpUids, options.forceRefresh),
          getGlRecruitmentBanners(env, options.forceRefresh),
        ]);
  const periods = resolveForecastPeriods(rows, jpBanners, glBanners);
  const unresolved = periods.find((period) => period.kind === "unresolved");
  if (unresolved?.kind === "unresolved")
    throw new UnresolvedForecastPeriodError(unresolved.row.id, unresolved.missingJpBannerUids);
  return { rows, periods, groupPages: recruitmentGroupPages(rows, periods) };
}

/**
 * The BAQL groups a page shows, each once: the groups of its confirmed link rows first, then those of the forecast
 * periods GL banners confirm, each by row id.
 */
export function pageRecruitmentGroupUids(
  index: Pick<RecruitmentGroupPageIndex, "groupPages">,
  content: Pick<TimelineContent, "uid">,
): string[] {
  const byRow: { via: "link" | "period"; rowId: number; groupUid: string }[] = [];
  for (const [groupUid, pages] of index.groupPages) {
    for (const page of pages) {
      if (page.timelineContentUid === content.uid) byRow.push({ via: page.via, rowId: page.rowId, groupUid });
    }
  }
  byRow.sort((left, right) => (left.via === right.via ? 0 : left.via === "link" ? -1 : 1) || left.rowId - right.rowId);
  return [...new Set(byRow.map(({ groupUid }) => groupUid))];
}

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

/** A content's run with its Korean-server state and dates. */
type PageRun = { run: ContentRun; state: KoreanRunState; startAt: UtcIsoString; endAt: UtcIsoString | null };

/**
 * The runs of `contents` that have a Korean-server schedule (`timelineContentRun`, `koreanEventRunState`,
 * `koreanMainStoryRunState`), by timeline content uid. A content without a run, or a run without a schedule, is absent.
 */
async function readPageRuns(
  env: Env,
  contents: readonly RunContent[],
  options: ReadOptions,
): Promise<Map<string, PageRun>> {
  const runs = contents.flatMap((content) => {
    const run = timelineContentRun(content);
    return run === null ? [] : [{ content, run }];
  });
  const eventUids = [
    ...new Set(runs.flatMap(({ run }) => (run.contentType === "event_content" ? [run.contentUid] : []))),
  ];
  const needsMainStory = runs.some(({ run }) => run.contentType === "main_story_part");
  const [events, eventRows, mainStories] = await Promise.all([
    eventUids.length === 0 ? [] : getEventContentsList(env, options.forceRefresh),
    eventUids.length === 0 ? [] : getEventScheduleRows(env, eventUids, { ctx: options.ctx }),
    needsMainStory ? getKoreanMainStories(env, options) : [],
  ]);
  const eventsByUid = new Map(events.map((event) => [event.uid, event]));
  const releases = new Map(
    mainStories.flatMap((volume) =>
      volume.chapters.flatMap((chapter) => chapter.parts.map((part) => [part.uid, part.koreanRelease] as const)),
    ),
  );

  const pageRuns = new Map<string, PageRun>();
  for (const { content, run } of runs) {
    if (run.contentType === "event_content") {
      const schedules = koreanEventRunSchedules(
        run.contentUid,
        run.runType,
        eventsByUid.get(run.contentUid)?.schedules ?? [],
        eventRows,
      );
      const state = koreanEventRunState(schedules);
      if (state === null) continue;
      const confirmed = schedules.find((schedule) => schedule.kind === "confirmed");
      const own = schedules.find(
        (schedule) => schedule.kind === "forecast" && schedule.timelineContentUid === content.uid,
      );
      const dates = confirmed?.kind === "confirmed" ? confirmed.schedule : own?.kind === "forecast" ? own : null;
      pageRuns.set(content.uid, {
        run,
        state,
        startAt: toUtcIso(dates?.startAt ?? content.startAt),
        endAt: dates ? (dates.endAt ? toUtcIso(dates.endAt) : null) : content.endAt,
      });
    } else {
      const release = releases.get(run.contentUid) ?? null;
      if (release === null) continue;
      const state: KoreanRunState =
        release.kind === "confirmed" ? { kind: "confirmed" } : { kind: "forecast", startAt: release.releasedAt };
      pageRuns.set(content.uid, { run, state, startAt: release.releasedAt, endAt: null });
    }
  }
  return pageRuns;
}

/** What each run hands out, and the rows read for it. */
async function readHandedOut(
  env: Env,
  pageRuns: ReadonlyMap<string, PageRun>,
  options: ReadOptions,
): Promise<{ entries: Map<string, HandedOutStudents>; rows: HandedOutRow[] }> {
  const byRegion = { gl: [] as ContentRun[], jp: [] as ContentRun[] };
  for (const { run, state } of pageRuns.values()) byRegion[state.kind === "confirmed" ? "gl" : "jp"].push(run);
  const [gl, jp] = await Promise.all([
    getContentRunStudents(env, "gl", byRegion.gl, options.forceRefresh),
    getContentRunStudents(env, "jp", byRegion.jp, options.forceRefresh),
  ]);
  const rows = [...gl, ...jp];
  const entries = new Map<string, HandedOutStudents>();
  for (const [uid, { run, state }] of pageRuns) entries.set(uid, handedOutStudents(run, state, rows));
  return { entries, rows };
}

function forecastPeriodOf(
  period: Extract<ResolvedForecastPeriod<ForecastJpBanner, GlBannerRef>, { kind: "resolved" }>,
  poolStudents: ReadonlyMap<string, RecruitmentPoolStudent>,
): PageRecruitmentPeriod | null {
  const forecast = period.forecast;
  if (forecast === null) return null;
  const bannerStudents = new Map(
    period.banners.flatMap((banner) =>
      banner.jpBanner.students.map(
        (student) => [`${banner.jpBanner.uid} ${student.studentUid}`, student.student] as const,
      ),
    ),
  );
  const startAt = toUtcIso(forecast.startAt);
  const endAt = forecast.endAt ? toUtcIso(forecast.endAt) : null;
  const label = `forecast recruitment period ${period.row.id}`;
  const known = forecast.recruitments.map((recruitment): ShownRecruitment => {
    let student: ShownStudent | undefined;
    if (recruitment.jpBannerUid !== null) {
      student = bannerStudents.get(`${recruitment.jpBannerUid} ${recruitment.studentUid}`);
    } else {
      const pool = poolStudents.get(recruitment.studentUid);
      if (pool) {
        student = {
          uid: pool.uid,
          name: pool.name,
          attackType: pool.attackType,
          defenseType: pool.defenseType,
          role: pool.role,
          initialTier: pool.initialTier,
          releaseAt: pool.releaseAt,
          archiveAt: pool.archiveAt,
        };
      }
    }
    if (!student) throw new Error(`${label} names student ${recruitment.studentUid}, which BAQL does not have`);
    return {
      recruitmentType: toRecruitmentType(recruitment.recruitmentType, label),
      pickup: recruitment.pickup,
      rerun: recruitment.rerun,
      since: startAt,
      until: endAt,
      studentName: student.name,
      student,
    };
  });
  // Each forecast banner's students, then the featured students it names only by name, banner by banner in the
  // period's order; then the period's own "픽업 외 모집 가능" list.
  const knownByBanner = new Map<string, ShownRecruitment[]>();
  const nonPickup: ShownRecruitment[] = [];
  forecast.recruitments.forEach((recruitment, index) => {
    if (recruitment.jpBannerUid === null) nonPickup.push(known[index]);
    else knownByBanner.set(recruitment.jpBannerUid, [...(knownByBanner.get(recruitment.jpBannerUid) ?? []), known[index]]);
  });
  const shownBannerUids = new Set<string>();
  const recruitments = [
    ...period.banners.flatMap((banner): ShownRecruitment[] => {
      if (banner.state !== "forecast" || shownBannerUids.has(banner.jpBanner.uid)) return [];
      shownBannerUids.add(banner.jpBanner.uid);
      const named = banner.jpBanner.featuredStudentNames;
      return [
        ...(knownByBanner.get(banner.jpBanner.uid) ?? []),
        ...(named.length === 0
          ? []
          : unresolvedFeaturedRecruitments({
              uid: banner.jpBanner.uid,
              featuredStudentNames: named,
              recruitmentType: toRecruitmentType(banner.jpBanner.recruitmentType, label),
              since: startAt,
              until: endAt,
            })),
      ];
    }),
    ...nonPickup,
  ];
  return {
    kind: "forecast",
    rowId: period.row.id,
    period: {
      startAt,
      endAt,
      ...(forecast.recruitmentType === null
        ? {}
        : {
            recruitmentType: toRecruitmentType(
              forecast.recruitmentType,
              `forecast recruitment period ${period.row.id}`,
            ),
          }),
    },
    recruitments,
  };
}

/**
 * The recruitment of each of `contents`, as its page shows it, by timeline content uid. `confirmedGroups` are BAQL's
 * groups of the contents' confirmed link rows that the caller read (a content whose group is absent from them has no
 * group period for it; each caller keeps its own rule for a missing group).
 */
export async function readPageRecruitments(
  env: Env,
  contents: readonly TimelineContent[],
  confirmedGroups: ReadonlyMap<string, RecruitmentGroup>,
  options: ReadOptions & { source?: RecruitmentPagesSource } = {},
): Promise<Map<string, PageRecruitment>> {
  const source = options.source ?? (await readRecruitmentPagesSource(env, options));
  const pageRuns = await readPageRuns(env, contents, options);
  const { entries, rows: handedOutRows } = await readHandedOut(env, pageRuns, options);
  const handedOutStudentsByKey = new Map(
    handedOutRows.map((row) => [
      `${row.region} ${row.contentType} ${row.contentUid} ${row.runType ?? ""} ${row.studentUid}`,
      row.student,
    ]),
  );

  const pages = new Map<string, PageRecruitment>();
  for (const content of contents) {
    const periods: PageRecruitmentPeriod[] = [];
    const shownGroupUids = new Set<string>();
    for (const link of source.rows) {
      if (link.kind !== "confirmed" || link.timelineContentUid !== content.uid) continue;
      const group = confirmedGroups.get(link.recruitmentGroupUid);
      if (!group || shownGroupUids.has(group.uid)) continue;
      periods.push({
        kind: "group",
        group: withNonPickupStudents(group, link.nonPickupStudentUids, source.poolStudents),
      });
      shownGroupUids.add(group.uid);
    }
    for (const period of source.periods) {
      if (period.kind !== "resolved" || period.row.timelineContentUid !== content.uid) continue;
      for (const uid of period.confirmedGroupUids) {
        if (shownGroupUids.has(uid)) continue;
        const group = source.groups.get(uid);
        if (!group) throw new MissingConfirmedRecruitmentGroupError(uid);
        periods.push({
          kind: "group",
          group: withNonPickupStudents(group, period.nonPickupStudentUids, source.poolStudents),
        });
        shownGroupUids.add(uid);
      }
      const forecast = forecastPeriodOf(period, source.poolStudents);
      if (forecast) periods.push(forecast);
    }

    const run = pageRuns.get(content.uid);
    const entry = entries.get(content.uid);
    const first = periods[0];
    const dates = first
      ? first.kind === "group"
        ? { since: toUtcIso(first.group.startAt), until: first.group.endAt ? toUtcIso(first.group.endAt) : null }
        : { since: first.period.startAt, until: first.period.endAt }
      : run
        ? { since: run.startAt, until: run.endAt }
        : null;
    const handedOut: ShownRecruitment[] = [];
    if (entry && dates) {
      for (const studentUid of entry.studentUids) {
        const key = `${entry.region} ${entry.run.contentType} ${entry.run.contentUid} ${entry.run.runType ?? ""} ${studentUid}`;
        const student = handedOutStudentsByKey.get(key);
        if (!student) throw new Error(`content run student ${key} was read without its student`);
        handedOut.push({
          recruitmentType: RecruitmentTypeEnum.Given,
          pickup: true,
          // 신규 on a page of a first run; 복각 on a rerun or permanent page, for event and main story pages alike.
          rerun: content.runType !== "first",
          since: dates.since,
          until: dates.until,
          studentName: student.name,
          student,
        });
      }
    }
    pages.set(content.uid, { timelineContentUid: content.uid, periods, handedOut });
  }
  return pages;
}

/**
 * A recruitment a page shows, with the BAQL group a record of it belongs to: its group for a BAQL recruitment, the
 * page's first BAQL group for a handed-out student (as BAQL's `given` rows were), and null for a forecast part, which
 * takes no record.
 */
export type PageShownRecruitment = ShownRecruitment & { recruitmentGroupUid: string | null };

/**
 * A page's recruitments as one list, in the page's order: each period's (the page's student limit `studentUids` applies
 * to BAQL's featured recruitments; a "픽업 외 모집 가능" list and a forecast part are the page's own), then the
 * students its run hands out.
 */
export function pageRecruitmentList(
  page: PageRecruitment | undefined,
  studentUids: string[] | null,
): PageShownRecruitment[] {
  const { periods, handedOut } = pageRecruitmentListsByPeriod(page, studentUids);
  return [...periods.flat(), ...handedOut];
}

/**
 * The recruitments of `pageRecruitmentList`, kept apart: each period's in the page's period order, and the students
 * the page's run hands out (they take the first period's dates).
 */
export function pageRecruitmentListsByPeriod(
  page: PageRecruitment | undefined,
  studentUids: string[] | null,
): { periods: PageShownRecruitment[][]; handedOut: PageShownRecruitment[] } {
  if (!page) return { periods: [], handedOut: [] };
  const firstGroupUid = page.periods.find((period) => period.kind === "group")?.group.uid ?? null;
  return {
    periods: page.periods.map((period): PageShownRecruitment[] => {
      if (period.kind === "forecast")
        return period.recruitments.map((recruitment) => ({ ...recruitment, recruitmentGroupUid: null }));
      const recruitmentGroupUid = period.group.uid;
      return [
        ...filterRecruitmentsByStudentUids(
          period.group.recruitments.filter((recruitment) => !isPickupUnavailableRecruitment(recruitment)),
          studentUids,
        ),
        ...period.group.recruitments.filter(isPickupUnavailableRecruitment),
      ].map((recruitment) => ({ ...recruitment, recruitmentGroupUid }));
    }),
    handedOut: page.handedOut.map((recruitment) => ({ ...recruitment, recruitmentGroupUid: firstGroupUid })),
  };
}

/** The dates and type of a period a page shows, as screens show a recruitment period. */
export function pageRecruitmentPeriodOf(period: PageRecruitmentPeriod): RecruitmentPeriod {
  if (period.kind === "forecast") return period.period;
  return {
    startAt: toUtcIso(period.group.startAt),
    endAt: period.group.endAt ? toUtcIso(period.group.endAt) : null,
    recruitmentType: period.group.recruitmentType,
  };
}

/** The page's main recruitment period: its named BAQL group's, else its earliest period's. Null for none. */
export function pagePrimaryRecruitmentPeriod(page: PageRecruitment | undefined): RecruitmentPeriod | null {
  if (!page || page.periods.length === 0) return null;
  const [first, ...rest] = page.periods;
  if (first.kind === "group") return pageRecruitmentPeriodOf(first);
  return (
    [first, ...rest]
      .map(pageRecruitmentPeriodOf)
      .sort((left, right) => compareInstantAsc(left.startAt, right.startAt))[0] ?? null
  );
}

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
export type ShownGroupWithPages = {
  /** Its GL banners' students; with the merged lists of its pages, then the students their runs hand out. */
  group: ShownRecruitmentGroup;
  /** The timeline contents that show it: its link rows' and the forecast periods it confirms', by row id. */
  pageUids: string[];
};

/** A forecast part as a reader that works per period shows it, with its page. */
export type ShownForecastPeriod = {
  rowId: number;
  timelineContentUid: string;
  period: RecruitmentPeriod;
  /**
   * Its recruitments, then the students its page's run hands out when the page shows no BAQL group and this is the
   * page's earliest forecast period (once per page).
   */
  recruitments: ShownRecruitment[];
};

/**
 * `groups` and every forecast part, as readers that work per group show them (the home's schedule). A group's
 * "픽업 외 모집 가능" list merges the lists of all its pages (`mergeNonPickupStudentUids`), and its handed-out students
 * are those of its pages' runs, with the group's dates. A page's handed-out students are shown once: with the first of
 * `groups` it shows, else with its earliest forecast period.
 */
export async function readShownRecruitmentGroups(
  env: Env,
  groups: readonly RecruitmentGroup[],
  options: ReadOptions = {},
): Promise<{ groups: ShownGroupWithPages[]; forecasts: ShownForecastPeriod[] }> {
  const source = await readRecruitmentPagesSource(env, options);
  const groupPages = recruitmentGroupPages(source.rows, source.periods);
  const pageUids = [
    ...new Set([
      ...groups.flatMap((group) => (groupPages.get(group.uid) ?? []).map((page) => page.timelineContentUid)),
      ...source.periods.flatMap((period) =>
        period.kind === "resolved" && period.forecast !== null ? [period.row.timelineContentUid] : [],
      ),
    ]),
  ];
  const contents = pageUids.length === 0 ? [] : await getTimelineContentsByUids(env, pageUids, { ctx: options.ctx });
  const pages = await readPageRecruitments(env, contents, new Map(), { ...options, source });

  // A page that shows several of `groups` hands its students out once, with the first of them (by its row ids).
  const groupUidsRead = new Set(groups.map((group) => group.uid));
  const handingGroupByPage = new Map(
    contents.flatMap((content) => {
      const first = pageRecruitmentGroupUids({ groupPages }, content).find((uid) => groupUidsRead.has(uid));
      return first ? [[content.uid, first] as const] : [];
    }),
  );
  const shownGroups = groups.map((group): ShownGroupWithPages => {
    const groupPageUids = [...new Set((groupPages.get(group.uid) ?? []).map((page) => page.timelineContentUid))];
    const listed = withNonPickupStudents(
      group,
      mergeNonPickupStudentUids(groupPages.get(group.uid) ?? []),
      source.poolStudents,
    );
    const seen = new Set<string>();
    const since = toUtcIso(group.startAt);
    const until = group.endAt ? toUtcIso(group.endAt) : null;
    const handedOut = groupPageUids.flatMap((uid) =>
      (handingGroupByPage.get(uid) === group.uid ? (pages.get(uid)?.handedOut ?? []) : []).flatMap((recruitment) => {
        const studentUid = recruitment.student?.uid;
        if (!studentUid || seen.has(studentUid)) return [];
        seen.add(studentUid);
        return [{ ...recruitment, since, until }];
      }),
    );
    return { group: { ...listed, recruitments: [...listed.recruitments, ...handedOut] }, pageUids: groupPageUids };
  });

  // A page that shows a BAQL group (a link row, or a period a group confirms) hands its students out with that group.
  const pagesShowingGroup = new Set(
    [...groupPages.values()].flatMap((list) => list.map((page) => page.timelineContentUid)),
  );
  // A page that shows no group hands its students out once, with its earliest forecast period.
  const forecasts = [...pages.values()].flatMap((page) => {
    const showsGroup = pagesShowingGroup.has(page.timelineContentUid);
    const forecastPeriods = page.periods.flatMap((period) => (period.kind === "forecast" ? [period] : []));
    const earliest = [...forecastPeriods].sort(
      (left, right) => compareInstantAsc(left.period.startAt, right.period.startAt) || left.rowId - right.rowId,
    )[0];
    return forecastPeriods.map(
      (period): ShownForecastPeriod => ({
        rowId: period.rowId,
        timelineContentUid: page.timelineContentUid,
        period: period.period,
        recruitments: [
          ...period.recruitments,
          ...(showsGroup || period !== earliest
            ? []
            : page.handedOut.map((recruitment) => ({
                ...recruitment,
                since: period.period.startAt,
                until: period.period.endAt,
              }))),
        ],
      }),
    );
  });
  return { groups: shownGroups, forecasts: forecasts.sort((left, right) => left.rowId - right.rowId) };
}

/** Whether a forecast part's type is one web can show (`toRecruitmentType`). */
function isShownRecruitmentType(value: string | null): boolean {
  return Object.values(RecruitmentTypeEnum).some((candidate) => candidate === value);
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
 * `pageSimulationAvailable` of one content, reading the index, then whether the period the simulator would run on has a
 * featured student named only by name: a forecast part whose forecast JP banners name one, or a BAQL group that has one.
 * A group BAQL's list does not return here is left to the simulator's own read.
 */
export async function readPageSimulationAvailability(
  env: Env,
  content: Pick<TimelineContent, "uid">,
  options: ReadOptions = {},
): Promise<PageSimulationAvailability> {
  const index = await readRecruitmentGroupPageIndex(env, options);
  if (!pageSimulationAvailable(index, content)) return "none";
  const link = index.rows.find((row) => row.kind === "confirmed" && row.timelineContentUid === content.uid);
  let groupUid = link?.kind === "confirmed" ? link.recruitmentGroupUid : null;
  if (groupUid === null) {
    const period = index.periods.find(
      (candidate) => candidate.kind === "resolved" && candidate.row.timelineContentUid === content.uid,
    );
    if (period?.kind !== "resolved") return "available";
    groupUid = period.confirmedGroupUids[0] ?? null;
    if (groupUid === null) {
      const named = period.banners.some(
        (banner) => banner.state === "forecast" && banner.jpBanner.featuredStudentNames.length > 0,
      );
      return named ? "unresolved-students" : "available";
    }
  }
  const groups = await getAllHistoricalRecruitmentGroups(env, options.forceRefresh);
  const group = groups.find((candidate) => candidate.uid === groupUid);
  return group && hasUnresolvedFeaturedRecruitment(group.recruitments) ? "unresolved-students" : "available";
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
