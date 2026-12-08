import { type HomeCampaign, type HomeJointFiringDrill, koreanJointFiringDrills } from "~/domain/home-content";
import {
  getHomeBirthdayMonthDays,
  getHomeRecruitmentKindLabel,
  HOME_NEWS_LIMIT,
  type HomeBirthday,
  type HomeBirthdayCandidate,
  selectHomeBirthdays,
  selectHomeEventSlot,
  selectHomeScheduleSlot,
  toBirthdayMonthDay,
} from "~/domain/home-portal";
import { recruitmentEntryKey } from "~/domain/recruitment-identity";
import type { Attack, Defense, RecruitmentTypeEnum } from "~/graphql/graphql";
import { cacheKey, fetchRouteCached } from "~/lib/cache";
import { formatInstantDateKey, isInstantAfter, nowUtcIso, toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { getLogger } from "~/lib/observability.server";
import type { Role } from "~/models/content.d";
import { getEventMinigameType } from "~/models/event-content";
import { getFavoritedCounts } from "~/models/favorite-students";
import { getHomeCampaigns, getHomeJointFiringDrills } from "~/models/home-overview";
import { getNewsPosts, type Post } from "~/models/post";
import { getRecruitmentGroupsOrThrow } from "~/models/recruitment";
import {
  readPageSimulationAvailability,
  readShownRecruitmentGroups,
  type ShownForecastPeriod,
  type ShownGroupWithPages,
} from "~/models/recruitment-pages.server";
import { getAllStudents, getStudentCharacterUids } from "~/models/student";
import type { TimelineContent } from "~/models/timeline-content";
import {
  findEventsForRecruitmentStudent,
  groupTimelineContentsByRecruitmentGroupUid,
} from "~/models/timeline-content.server";
import { getHomeMainStoryContent, getTimelineContentsByContentTypes } from "~/models/timeline-dates.server";
import { getUpcomingRaidContents, type TimelineRaidContent } from "./raid-content";

export type HomeSourceResult<T> = { status: "success"; data: T } | { status: "error" };

// One source fails alone: its failure is logged and reported as an error result, and the other sources keep their data.
async function loadHomeSource<T>(
  load: () => Promise<T>,
  onError: (error: unknown) => void,
): Promise<HomeSourceResult<T>> {
  try {
    return { status: "success", data: await load() };
  } catch (error) {
    onError(error);
    return { status: "error" };
  }
}

export type HomeOverviewSources = {
  campaigns: HomeSourceResult<HomeCampaign[]>;
  jointFiringDrills: HomeSourceResult<HomeJointFiringDrill[]>;
  mainStoryContent: HomeSourceResult<TimelineContent | null>;
};

export async function getHomeOverviewSources(env: Env, forceRefresh = false, ctx?: ExecutionContext) {
  const logger = getLogger(env, ctx, { route: "home.overview" });
  const now = nowUtcIso();
  const [campaigns, jointFiringDrills, mainStoryContent] = await Promise.all([
    loadHomeSource(
      () => getHomeCampaigns(env, forceRefresh),
      (error) => logger.error("Failed to load home campaigns", error),
    ),
    loadHomeSource(
      // A drill the Korean server has not announced is a MolluLog row naming the BAQL drill.
      async () => {
        const [drills, rows] = await Promise.all([
          getHomeJointFiringDrills(env, forceRefresh),
          getTimelineContentsByContentTypes(env, ["joint_firing_drill"], { endAtOrAfter: now }, { forceRefresh, ctx }),
        ]);
        const korean = koreanJointFiringDrills(drills, rows);
        // A row naming no BAQL drill fails only the tile that would show it; it is logged so it does not go unnoticed.
        for (const row of korean.unlinkedRows) {
          logger.warn("Home joint firing drill row names no BAQL drill", {
            rowUid: row.uid,
            contentUid: row.contentUid,
          });
        }
        return korean.drills;
      },
      (error) => logger.error("Failed to load home joint firing drills", error),
    ),
    loadHomeSource(
      () => getHomeMainStoryContent(env, now, { forceRefresh, ctx }),
      (error) => logger.error("Failed to load home main story contents", error),
    ),
  ]);

  return { campaigns, jointFiringDrills, mainStoryContent } satisfies HomeOverviewSources;
}

export type HomeEventsSource = {
  main: TimelineContent | null;
  together: TimelineContent[];
  upcoming: TimelineContent | null;
  // The minigame type of the hero event (ongoing, or the next one). Null when it has no minigame.
  minigameType: string | null;
  // Whether the hero event has a recruitment period the simulator runs on (`pageSimulationAvailable`).
  simulatorAvailable: boolean;
};

export type IndexRecruitment = {
  student: { uid: string; name: string; attackType: Attack; defenseType: Defense; role: Role } | null;
  // The student's uid a favorite takes; null for a featured student named only by name, which takes no favorite.
  favoriteKey: string | null;
  // The list key on screen (`recruitmentEntryKey`); never a favorite or record key.
  entryKey: string;
  // The content the favorite count belongs to: the student's event, or the group when no event is linked.
  contentUid: string;
  recruitmentType: RecruitmentTypeEnum;
  pickup: boolean;
  // Null for a student named only by name, whose 신규/복각 is not known.
  rerun: boolean | null;
  since: UtcIsoString;
  until: UtcIsoString | null;
  studentName: string;
};

export type HomeRecruitmentGroup = {
  groupUid: string;
  eventUid: string | null;
  eventName: string | null;
  eventImageUrl: string | null;
  eventImageBlurhash: string | null;
  kindLabel: string;
  since: UtcIsoString;
  until: UtcIsoString;
  recruitments: IndexRecruitment[];
};

export type HomeFavoritedCount = Awaited<ReturnType<typeof getFavoritedCounts>>[number];

export type HomeRaidSlot = { ongoing: TimelineRaidContent[]; upcoming: TimelineRaidContent | null };

export type HomeRaidSlots = {
  total: HomeRaidSlot;
  unlimit: HomeRaidSlot;
};

export type HomeIndexContents = {
  events: HomeSourceResult<HomeEventsSource>;
  recruitmentGroups: HomeSourceResult<HomeRecruitmentGroup[]>;
  upcomingRecruitmentGroups: HomeRecruitmentGroup[];
  raids: HomeSourceResult<HomeRaidSlots>;
  overview: HomeOverviewSources;
  news: HomeSourceResult<Post[]>;
};

const TOTAL_RAID_TYPES = new Set(["total_assault", "elimination"]);

// The content a student's favorite and count belong to: the event that lists the student, else the group's first event,
// else the group itself.
function recruitmentContentUid(groupEvents: TimelineContent[], studentUid: string | null, fallbackUid: string): string {
  return findEventsForRecruitmentStudent(groupEvents, studentUid)[0]?.uid ?? groupEvents[0]?.uid ?? fallbackUid;
}

// Recruitment groups on screen: archives are never shown.
// A BAQL group shows with its contents (its link rows, or a forecast period it confirms); a forecast part,
// which has no BAQL uid, shows with its own content and takes no record, keyed by its row id.
function buildRecruitmentGroups(
  shown: { groups: ShownGroupWithPages[]; forecasts: ShownForecastPeriod[] },
  timelineContents: TimelineContent[],
  now: UtcIsoString,
): HomeRecruitmentGroup[] {
  const eventsByGroupUid = groupTimelineContentsByRecruitmentGroupUid(timelineContents);
  const entries = [
    ...shown.groups.map(({ group, pageUids }) => ({
      uid: group.uid,
      favoriteContentUid: group.uid,
      recruitments: group.recruitments,
      events: [
        ...new Set([
          ...(eventsByGroupUid.get(group.uid) ?? []),
          ...timelineContents.filter((content) => pageUids.includes(content.uid)),
        ]),
      ],
    })),
    ...shown.forecasts.map((forecast) => ({
      uid: `forecast-period-${forecast.rowId}`,
      favoriteContentUid: forecast.timelineContentUid,
      recruitments: forecast.recruitments,
      events: timelineContents.filter((content) => content.uid === forecast.timelineContentUid),
    })),
  ];
  return entries.flatMap((group) => {
    const recruitments = group.recruitments.filter(
      (recruitment) =>
        recruitment.recruitmentType !== "archive" &&
        recruitment.until !== null &&
        isInstantAfter(toUtcIso(recruitment.until), now),
    );
    if (recruitments.length === 0) {
      return [];
    }
    const groupEvents = group.events;
    const firstStudentUid = recruitments.find((recruitment) => recruitment.student)?.student?.uid ?? null;
    const event = findEventsForRecruitmentStudent(groupEvents, firstStudentUid)[0] ?? groupEvents[0] ?? null;
    const sinces = recruitments.map((recruitment) => toUtcIso(recruitment.since)).sort();
    const untils = recruitments.map((recruitment) => toUtcIso(recruitment.until ?? now)).sort();
    return [
      {
        groupUid: group.uid,
        eventUid: event?.uid ?? null,
        eventName: event?.name ?? null,
        eventImageUrl: event?.imageUrl ?? null,
        eventImageBlurhash: event?.imageBlurhash ?? null,
        kindLabel: getHomeRecruitmentKindLabel(recruitments),
        since: sinces[0],
        until: untils[untils.length - 1],
        recruitments: recruitments.map(
          (recruitment): IndexRecruitment => ({
            student: recruitment.student
              ? {
                  uid: recruitment.student.uid,
                  name: recruitment.student.name ?? "",
                  attackType: recruitment.student.attackType,
                  defenseType: recruitment.student.defenseType,
                  role: recruitment.student.role,
                }
              : null,
            favoriteKey: recruitment.student?.uid ?? null,
            entryKey: recruitmentEntryKey(recruitment),
            contentUid: recruitmentContentUid(groupEvents, recruitment.student?.uid ?? null, group.favoriteContentUid),
            recruitmentType: recruitment.recruitmentType,
            pickup: recruitment.pickup,
            rerun: recruitment.rerun,
            since: toUtcIso(recruitment.since),
            until: recruitment.until ? toUtcIso(recruitment.until) : null,
            studentName: recruitment.studentName,
          }),
        ),
      },
    ];
  });
}

// Every ongoing group, or the next one when none is ongoing.
function selectShownRecruitmentGroups(groups: HomeRecruitmentGroup[], now: UtcIsoString): HomeRecruitmentGroup[] {
  const slot = selectHomeScheduleSlot(
    groups.map((group) => ({ startAt: group.since, endAt: group.until, group })),
    now,
  );
  if (slot.ongoing.length > 0) {
    return slot.ongoing.map((item) => item.group);
  }
  return slot.upcoming ? [slot.upcoming.group] : [];
}

async function loadHomeRaidSlots(
  env: Env,
  forceRefresh: boolean,
  now: UtcIsoString,
  ctx?: ExecutionContext,
): Promise<HomeRaidSlots> {
  const contents = await getUpcomingRaidContents(env, {
    forceRefresh,
    raidTypes: ["total_assault", "elimination", "unlimit"],
    ctx,
  });
  const scheduled = contents.filter((content) => content.raidSchedule !== undefined);
  const total = selectHomeScheduleSlot(
    scheduled.filter((content) => TOTAL_RAID_TYPES.has(content.raidSchedule?.raidType ?? "")),
    now,
  );
  const unlimit = selectHomeScheduleSlot(
    scheduled.filter((content) => content.raidSchedule?.raidType === "unlimit"),
    now,
  );
  return { total, unlimit };
}

// Public sources of the home. Each one succeeds or fails alone. Personal state, the feed, and YouTube load per request in the
// route, and birthdays load per request with the display timezone, so none of them is part of this payload.
async function loadHomeIndexContents(
  env: Env,
  forceRefresh: boolean,
  ctx?: ExecutionContext,
): Promise<HomeIndexContents> {
  const logger = getLogger(env, ctx, { route: "home.index" });
  const now = nowUtcIso();

  const [timeline, groups, raids, news, overview] = await Promise.all([
    loadHomeSource(
      () =>
        // A row without an end (the permanent run of event 811) is not an event tile, as before the rule.
        getTimelineContentsByContentTypes(env, ["event", "mini_event"], { endAtOrAfter: now }, { forceRefresh, ctx }).then(
          (contents) => contents.filter((content) => content.endAt !== null && isInstantAfter(content.endAt, now)),
        ),
      (error) => logger.error("Failed to load home event timeline", error),
    ),
    loadHomeSource(
      // A group's "픽업 외 모집 가능" students come from MolluLog's lists, merged over the contents that show it.
      // Forecast periods add their forecast parts; BAQL's `given` rows give way to the students the pages' runs hand out.
      () =>
        getRecruitmentGroupsOrThrow(env, forceRefresh).then((groups) =>
          readShownRecruitmentGroups(env, groups, { ctx, forceRefresh }),
        ),
      (error) => logger.error("Failed to load home recruitment groups", error),
    ),
    loadHomeSource(
      () => loadHomeRaidSlots(env, forceRefresh, now, ctx),
      (error) => logger.error("Failed to load home raids", error),
    ),
    loadHomeSource(
      () => getNewsPosts(env, 1, HOME_NEWS_LIMIT, { ctx }).then((page) => page.items),
      (error) => logger.error("Failed to load home news", error),
    ),
    getHomeOverviewSources(env, forceRefresh, ctx),
  ]);

  const events: HomeSourceResult<HomeEventsSource> =
    timeline.status === "error"
      ? { status: "error" }
      : await loadHomeSource(
          async () => {
            const slot = selectHomeEventSlot(timeline.data, now);
            const hero = slot.main ?? slot.upcoming;
            const [minigameType, simulatorAvailable] = hero
              ? await Promise.all([
                  getEventMinigameType(env, hero, forceRefresh),
                  readPageSimulationAvailability(env, hero, { ctx, forceRefresh }).then(
                    (availability) => availability === "available",
                  ),
                ])
              : [null, false];
            return {
              main: slot.main,
              together: slot.together,
              upcoming: slot.upcoming,
              minigameType,
              simulatorAvailable,
            };
          },
          (error) => logger.error("Failed to load home event minigame type and simulator availability", error),
        );

  const recruitmentCandidates =
    timeline.status === "success" && groups.status === "success"
      ? buildRecruitmentGroups(groups.data, timeline.data, now)
      : null;
  const recruitmentGroups: HomeSourceResult<HomeRecruitmentGroup[]> = recruitmentCandidates
    ? { status: "success", data: selectShownRecruitmentGroups(recruitmentCandidates, now) }
    : { status: "error" };
  const upcomingRecruitmentGroups =
    recruitmentCandidates &&
    recruitmentGroups.status === "success" &&
    recruitmentGroups.data.some((group) => !isInstantAfter(group.since, now))
      ? recruitmentCandidates
          .filter((group) => isInstantAfter(group.since, now))
          .sort((a, b) => a.since.localeCompare(b.since))
      : [];

  return {
    events,
    recruitmentGroups,
    upcomingRecruitmentGroups,
    raids,
    overview,
    news,
  };
}

// Favorite counts of the recruitment groups on screen. They are public but change between requests, so the route reads them per
// request beside the cached snapshot, never inside it. A failed read only hides the counts.
export async function getHomeFavoritedCounts(
  env: Env,
  recruitmentGroups: HomeSourceResult<HomeRecruitmentGroup[]>,
  ctx?: ExecutionContext,
): Promise<HomeSourceResult<HomeFavoritedCount[]>> {
  if (recruitmentGroups.status === "error") {
    return { status: "error" };
  }
  const logger = getLogger(env, ctx, { route: "home.favorited_counts" });
  return loadHomeSource(
    async () => {
      const recruitments = recruitmentGroups.data.flatMap((group) => group.recruitments);
      const counts = await getFavoritedCounts(
        env,
        recruitments.flatMap((recruitment) => (recruitment.favoriteKey === null ? [] : [recruitment.favoriteKey])),
        { ctx },
      );
      return counts.filter((count) =>
        recruitments.some(
          (recruitment) => recruitment.favoriteKey === count.studentId && recruitment.contentUid === count.contentId,
        ),
      );
    },
    (error) => logger.error("Failed to load home favorited counts", error),
  );
}

function isCompleteHomeIndexContents(contents: HomeIndexContents): boolean {
  return (
    contents.events.status === "success" &&
    contents.recruitmentGroups.status === "success" &&
    contents.raids.status === "success" &&
    contents.news.status === "success" &&
    contents.overview.campaigns.status === "success" &&
    contents.overview.jointFiringDrills.status === "success" &&
    contents.overview.mainStoryContent.status === "success"
  );
}

// The route cache stores only a complete snapshot. An incomplete payload travels in this error, so every caller of the same read
// gets its contents, and a retry reads the failed source again instead of serving its failure for the whole cache window.
export class HomeIndexIncompleteError extends Error {
  readonly contents: HomeIndexContents;

  constructor(contents: HomeIndexContents) {
    super("home index contents are incomplete");
    this.name = "HomeIndexIncompleteError";
    this.contents = contents;
  }
}

function fetchIndexContents(env: Env, forceRefresh: boolean, ctx?: ExecutionContext): Promise<HomeIndexContents> {
  return fetchRouteCached<HomeIndexContents>(
    env,
    ctx,
    // Version 13: a recruitment may be a featured student named only by name (`entryKey`, null `favoriteKey`).
    cacheKey("route", "index", 13, "all"),
    async () => {
      const contents = await loadHomeIndexContents(env, forceRefresh, ctx);
      if (!isCompleteHomeIndexContents(contents)) {
        throw new HomeIndexIncompleteError(contents);
      }
      return contents;
    },
    forceRefresh,
  );
}

// For the cache refresh job: rejects with HomeIndexIncompleteError when a source failed, because the snapshot was not cached.
export function refreshIndexContents(env: Env, ctx?: ExecutionContext): Promise<HomeIndexContents> {
  return fetchIndexContents(env, true, ctx);
}

export async function getIndexContents(
  env: Env,
  forceRefresh = false,
  ctx?: ExecutionContext,
): Promise<HomeIndexContents> {
  try {
    return await fetchIndexContents(env, forceRefresh, ctx);
  } catch (error) {
    if (error instanceof HomeIndexIncompleteError) {
      return error.contents;
    }
    throw error;
  }
}

// The nearest birthdays within 30 calendar days of today in the display timezone, at most 5. Students come from the released list only, and
// skins merge through the BAQL character UID. Both reads are per request, not cached with the public snapshot.
export async function getHomeBirthdaySource(
  env: Env,
  { now, timeZone, ctx }: { now: UtcIsoString; timeZone: string; ctx?: ExecutionContext },
): Promise<HomeSourceResult<HomeBirthday[]>> {
  const logger = getLogger(env, ctx, { route: "home.birthdays" });
  return loadHomeSource(
    async () => {
      const todayKey = formatInstantDateKey(now, timeZone);
      const monthDays = new Set(getHomeBirthdayMonthDays(todayKey));
      const students = await getAllStudents(env);
      // A student without a birthday is left out of the window. A malformed birthday fails the source.
      const dated = students.flatMap((student) => {
        const monthDay = toBirthdayMonthDay(student.birthday);
        return monthDay !== null && monthDays.has(monthDay) ? [{ student, monthDay }] : [];
      });
      const characterUids = await getStudentCharacterUids(
        env,
        dated.map(({ student }) => student.uid),
      );
      const candidates: HomeBirthdayCandidate[] = dated.map(({ student, monthDay }) => ({
        uid: student.uid,
        name: student.name,
        birthday: monthDay,
        characterUid: characterUids.get(student.uid) ?? null,
      }));
      return selectHomeBirthdays(candidates, todayKey);
    },
    (error) => logger.error("Failed to load home birthdays", error),
  );
}
