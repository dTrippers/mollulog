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
  type RecruitmentGroupRow,
  recruitmentGroupPages,
  type ResolvedForecastPeriod,
  resolveForecastPeriods,
  timelineContentRun,
} from "@dtrippers/mollulog-sdk";
import { getPostgresRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { withNonPickupStudents } from "~/domain/non-pickup-students";
import { filterRecruitmentsByStudentUids } from "~/domain/recruitment-identity";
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
import { cacheKey, cacheQuery, fetchSourceCached } from "~/lib/cache";
import { compareInstantAsc, toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { getEventContentsList } from "~/models/event-content";
import { getKoreanMainStories } from "~/models/main-story.server";
import {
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
// - The BAQL group the page names (`timeline_contents.recruitment_group_uid`, read as before through stage 2), and the
//   BAQL groups that GL banners confirm from the page's forecast periods (a period's JP banner is confirmed once a GL
//   banner in BAQL names it; MolluLog stores no group for it).
// - The forecast part of each forecast period: its JP banners' featured students and select candidates, with BAQL's
//   types and 신규/복각, for the period's own dates, then its "픽업 외 모집 가능" list while no group confirms a banner.
// - The students the page's run hands out, read from BAQL's `contentRunStudents` by the run: `gl` once BAQL has the
//   run's Korean schedule, `jp` while it is a forecast. BAQL's `given` recruitments are not read.
//
// A forecast part has no BAQL group, so it takes no recruitment record or completion. The older forecast groups
// (`timeline_content_forecast_students`) were never shown by web and are not read.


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
      uid recruitmentType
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

/** A period's JP banner as the rule reads it, with BAQL's students. */
type ForecastJpBanner = {
  uid: string;
  recruitmentType: string | null;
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

/** BAQL's JP banners of `uids` (none for an empty list), source cached by the list. */
async function getForecastJpBanners(env: Env, uids: readonly string[], forceRefresh = false): Promise<ForecastJpBanner[]> {
  const sorted = [...new Set(uids)].sort();
  if (sorted.length === 0) return [];
  return fetchSourceCached(
    env,
    cacheKey("source", "recruitment-banner", 1, cacheQuery({ region: "jp", uids: await digest(sorted) })),
    async () => {
      const { data, error } = await runQuery(forecastJpRecruitmentBannersQuery, { uids: sorted });
      if (error || !data) throw error ?? new Error("failed to fetch JP recruitment banners");
      return data.recruitmentBanners.map((banner) => ({
        uid: banner.uid,
        recruitmentType: banner.recruitmentType,
        students: banner.students.map((student) => ({
          studentUid: student.studentUid,
          pickup: student.pickup,
          rerun: student.rerun,
          student: toShownStudent(student.student),
        })),
      }));
    },
    forceRefresh,
  );
}

type HandedOutRow = { region: string; contentType: string; contentUid: string; runType: string | null; studentUid: string; student: ShownStudent };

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

/** The students `runs` hand out in `region`, source cached by the region and the runs. */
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
  return fetchSourceCached(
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
    forceRefresh,
  );
}

/** A forecast period names JP banners that BAQL does not return; the reader that would show it fails. */
export class UnresolvedForecastPeriodError extends Error {
  constructor(
    readonly rowId: number,
    readonly missingJpBannerUids: readonly string[],
  ) {
    super(`forecast recruitment period ${rowId} names JP banners BAQL does not have: ${missingJpBannerUids.join(", ")}`);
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
      /** The BAQL group, without BAQL's `given` and pool-only rows, with the page's "픽업 외 모집 가능" list. */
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
   * The BAQL group of `recruitment_group_uid` first; then, per forecast period by row id, the groups GL banners confirm
   * from it and its forecast part. Each BAQL group once.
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

/** Reads the rows, the JP banners they name, every GL banner and, when a confirmed group exists, BAQL's groups. */
export async function readRecruitmentPagesSource(env: Env, options: ReadOptions = {}): Promise<RecruitmentPagesSource> {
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
  if (unresolved?.kind === "unresolved") throw new UnresolvedForecastPeriodError(unresolved.row.id, unresolved.missingJpBannerUids);

  const confirmedUids = periods.flatMap((period) => (period.kind === "resolved" ? period.confirmedGroupUids : []));
  const listsAnyStudent = rows.some((row) => row.kind !== "forecast" && (row.nonPickupStudentUids ?? []).length > 0);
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
type RunContent = Pick<TimelineContent, "uid" | "contentUid" | "startAt" | "endAt"> & { contentType: string; runType: string };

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
async function readPageRuns(env: Env, contents: readonly RunContent[], options: ReadOptions): Promise<Map<string, PageRun>> {
  const runs = contents.flatMap((content) => {
    const run = timelineContentRun(content);
    return run === null ? [] : [{ content, run }];
  });
  const eventUids = [...new Set(runs.flatMap(({ run }) => (run.contentType === "event_content" ? [run.contentUid] : [])))];
  const needsMainStory = runs.some(({ run }) => run.contentType === "main_story_part");
  const [events, eventRows, mainStories] = await Promise.all([
    eventUids.length === 0 ? [] : getEventContentsList(env, options.forceRefresh),
    eventUids.length === 0 ? [] : getEventScheduleRows(env, eventUids, { ctx: options.ctx }),
    needsMainStory ? getKoreanMainStories(env, options) : [],
  ]);
  const eventsByUid = new Map(events.map((event) => [event.uid, event]));
  const releases = new Map(
    mainStories.flatMap((volume) => volume.chapters.flatMap((chapter) => chapter.parts.map((part) => [part.uid, part.koreanRelease] as const))),
  );

  const pageRuns = new Map<string, PageRun>();
  for (const { content, run } of runs) {
    if (run.contentType === "event_content") {
      const schedules = koreanEventRunSchedules(run.contentUid, run.runType, eventsByUid.get(run.contentUid)?.schedules ?? [], eventRows);
      const state = koreanEventRunState(schedules);
      if (state === null) continue;
      const confirmed = schedules.find((schedule) => schedule.kind === "confirmed");
      const own = schedules.find((schedule) => schedule.kind === "forecast" && schedule.timelineContentUid === content.uid);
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
      const state: KoreanRunState = release.kind === "confirmed" ? { kind: "confirmed" } : { kind: "forecast", startAt: release.releasedAt };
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

function withoutGiven(group: RecruitmentGroup): RecruitmentGroup {
  return { ...group, recruitments: group.recruitments.filter((recruitment) => recruitment.recruitmentType !== "given") };
}

function forecastPeriodOf(
  period: Extract<ResolvedForecastPeriod<ForecastJpBanner, GlBannerRef>, { kind: "resolved" }>,
  poolStudents: ReadonlyMap<string, RecruitmentPoolStudent>,
): PageRecruitmentPeriod | null {
  const forecast = period.forecast;
  if (forecast === null) return null;
  const bannerStudents = new Map(
    period.banners.flatMap((banner) => banner.jpBanner.students.map((student) => [`${banner.jpBanner.uid} ${student.studentUid}`, student.student] as const)),
  );
  const startAt = toUtcIso(forecast.startAt);
  const endAt = forecast.endAt ? toUtcIso(forecast.endAt) : null;
  const recruitments = forecast.recruitments.map((recruitment): ShownRecruitment => {
    const label = `forecast recruitment period ${period.row.id}`;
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
  return {
    kind: "forecast",
    rowId: period.row.id,
    period: {
      startAt,
      endAt,
      ...(forecast.recruitmentType === null ? {} : { recruitmentType: toRecruitmentType(forecast.recruitmentType, `forecast recruitment period ${period.row.id}`) }),
    },
    recruitments,
  };
}

/**
 * The recruitment of each of `contents`, as its page shows it, by timeline content uid. `legacyGroups` are BAQL's
 * groups of the contents' `recruitment_group_uid`s that the caller read (a content whose group is absent from them has
 * no group period; each caller keeps its own rule for a missing group).
 */
export async function readPageRecruitments(
  env: Env,
  contents: readonly TimelineContent[],
  legacyGroups: ReadonlyMap<string, RecruitmentGroup>,
  options: ReadOptions & { source?: RecruitmentPagesSource } = {},
): Promise<Map<string, PageRecruitment>> {
  const source = options.source ?? (await readRecruitmentPagesSource(env, options));
  const pageRuns = await readPageRuns(env, contents, options);
  const { entries, rows: handedOutRows } = await readHandedOut(env, pageRuns, options);
  const handedOutStudentsByKey = new Map(
    handedOutRows.map((row) => [`${row.region} ${row.contentType} ${row.contentUid} ${row.runType ?? ""} ${row.studentUid}`, row.student]),
  );

  const pages = new Map<string, PageRecruitment>();
  for (const content of contents) {
    const periods: PageRecruitmentPeriod[] = [];
    const shownGroupUids = new Set<string>();
    const legacy = content.recruitmentGroupUid ? legacyGroups.get(content.recruitmentGroupUid) : undefined;
    if (legacy) {
      const link = source.rows.find(
        (row) => row.kind === "confirmed" && row.timelineContentUid === content.uid && row.recruitmentGroupUid === legacy.uid,
      );
      if (link?.kind !== "confirmed") {
        throw new Error(`timeline content ${content.uid} names recruitment group ${legacy.uid} without a timeline_content_recruitment_groups row`);
      }
      periods.push({ kind: "group", group: withNonPickupStudents(withoutGiven(legacy), link.nonPickupStudentUids, source.poolStudents) });
      shownGroupUids.add(legacy.uid);
    }
    for (const period of source.periods) {
      if (period.kind !== "resolved" || period.row.timelineContentUid !== content.uid) continue;
      for (const uid of period.confirmedGroupUids) {
        if (shownGroupUids.has(uid)) continue;
        const group = source.groups.get(uid);
        if (!group) throw new MissingConfirmedRecruitmentGroupError(uid);
        periods.push({ kind: "group", group: withNonPickupStudents(withoutGiven(group), period.nonPickupStudentUids, source.poolStudents) });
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
          rerun: false,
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
export function pageRecruitmentList(page: PageRecruitment | undefined, studentUids: string[] | null): PageShownRecruitment[] {
  if (!page) return [];
  const firstGroupUid = page.periods.find((period) => period.kind === "group")?.group.uid ?? null;
  return [
    ...page.periods.flatMap((period): PageShownRecruitment[] => {
      if (period.kind === "forecast") return period.recruitments.map((recruitment) => ({ ...recruitment, recruitmentGroupUid: null }));
      const recruitmentGroupUid = period.group.uid;
      return [
        ...filterRecruitmentsByStudentUids(
          period.group.recruitments.filter((recruitment) => !isPickupUnavailableRecruitment(recruitment)),
          studentUids,
        ),
        ...period.group.recruitments.filter(isPickupUnavailableRecruitment),
      ].map((recruitment) => ({ ...recruitment, recruitmentGroupUid }));
    }),
    ...page.handedOut.map((recruitment) => ({ ...recruitment, recruitmentGroupUid: firstGroupUid })),
  ];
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
  return [first, ...rest].map(pageRecruitmentPeriodOf).sort((left, right) => compareInstantAsc(left.startAt, right.startAt))[0] ?? null;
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

/**
 * The timeline contents that show `studentUid` beyond the pages of its BAQL groups' `recruitment_group_uid`: the pages
 * whose forecast periods a group of `recruitmentGroupUids` confirms, the pages whose forecast part features or lists
 * it, and the pages whose run hands it out (BAQL's `contentRunStudents`, in place of BAQL's `given` recruitments).
 */
export async function readStudentRecruitmentPageUids(
  env: Env,
  studentUid: string,
  recruitmentGroupUids: readonly string[],
  options: ReadOptions = {},
): Promise<string[]> {
  const [source, contents] = await Promise.all([readRecruitmentPagesSource(env, options), readAllRunContents(env, options)]);
  const groupPages = recruitmentGroupPages(source.rows, source.periods);
  const pageRuns = await readPageRuns(env, contents, options);
  const { entries } = await readHandedOut(env, pageRuns, options);
  return [
    ...new Set([
      ...recruitmentGroupUids.flatMap((uid) =>
        (groupPages.get(uid) ?? []).flatMap((page) => (page.via === "period" ? [page.timelineContentUid] : [])),
      ),
      ...source.periods.flatMap((period) =>
        period.kind === "resolved" && period.forecast?.recruitments.some((recruitment) => recruitment.studentUid === studentUid)
          ? [period.row.timelineContentUid]
          : [],
      ),
      ...[...entries].flatMap(([uid, entry]) => (entry.studentUids.includes(studentUid) ? [uid] : [])),
    ]),
  ];
}

/** A BAQL group as a reader that works per group shows it, with the pages that show it. */
export type ShownGroupWithPages = {
  /** Without BAQL's `given` and pool-only rows; with the merged lists of its pages, then the students their runs hand out. */
  group: ShownRecruitmentGroup;
  /** The timeline contents that show it: its link rows' and the forecast periods it confirms', by row id. */
  pageUids: string[];
};

/** A forecast part as a reader that works per period shows it, with its page. */
export type ShownForecastPeriod = {
  rowId: number;
  timelineContentUid: string;
  period: RecruitmentPeriod;
  /** Its recruitments, then the students its page's run hands out when the page shows no BAQL group. */
  recruitments: ShownRecruitment[];
};

/**
 * `groups` and every forecast part, as readers that work per group show them (the home's schedule). A group's
 * "픽업 외 모집 가능" list merges the lists of all its pages (`mergeNonPickupStudentUids`), and its handed-out students
 * are those of its pages' runs, with the group's dates.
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
      ...source.periods.flatMap((period) => (period.kind === "resolved" && period.forecast !== null ? [period.row.timelineContentUid] : [])),
    ]),
  ];
  const contents = pageUids.length === 0 ? [] : await getTimelineContentsByUids(env, pageUids, { ctx: options.ctx });
  const pages = await readPageRecruitments(env, contents, new Map(), { ...options, source });

  const shownGroups = groups.map((group): ShownGroupWithPages => {
    const groupPageUids = [...new Set((groupPages.get(group.uid) ?? []).map((page) => page.timelineContentUid))];
    const listed = withNonPickupStudents(
      withoutGiven(group),
      mergeNonPickupStudentUids(groupPages.get(group.uid) ?? []),
      source.poolStudents,
    );
    const seen = new Set<string>();
    const since = toUtcIso(group.startAt);
    const until = group.endAt ? toUtcIso(group.endAt) : null;
    const handedOut = groupPageUids.flatMap((uid) =>
      (pages.get(uid)?.handedOut ?? []).flatMap((recruitment) => {
        const studentUid = recruitment.student?.uid;
        if (!studentUid || seen.has(studentUid)) return [];
        seen.add(studentUid);
        return [{ ...recruitment, since, until }];
      }),
    );
    return { group: { ...listed, recruitments: [...listed.recruitments, ...handedOut] }, pageUids: groupPageUids };
  });

  // A page that shows a BAQL group (a link row, or a period a group confirms) hands its students out with that group.
  const pagesShowingGroup = new Set([...groupPages.values()].flatMap((list) => list.map((page) => page.timelineContentUid)));
  const forecasts = [...pages.values()].flatMap((page) => {
    const showsGroup = pagesShowingGroup.has(page.timelineContentUid);
    return page.periods.flatMap((period): ShownForecastPeriod[] =>
      period.kind !== "forecast"
        ? []
        : [
            {
              rowId: period.rowId,
              timelineContentUid: page.timelineContentUid,
              period: period.period,
              recruitments: [
                ...period.recruitments,
                ...(showsGroup ? [] : page.handedOut.map((recruitment) => ({ ...recruitment, since: period.period.startAt, until: period.period.endAt }))),
              ],
            },
          ],
    );
  });
  return { groups: shownGroups, forecasts: forecasts.sort((left, right) => left.rowId - right.rowId) };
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
  return { uid: `forecast-period-${period.rowId}`, recruitmentType, startAt: period.period.startAt, recruitments: period.recruitments };
}

/** `warmRecruitmentCache` plus the GL banners that confirm forecast periods (C5: read whole and cached). */
export async function warmRecruitmentPagesCache(env: Env, forceRefresh = true): Promise<void> {
  await Promise.all([warmRecruitmentCache(env, forceRefresh), getGlRecruitmentBanners(env, forceRefresh)]);
}
