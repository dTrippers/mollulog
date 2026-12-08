import { unresolvedFeaturedRecruitments } from "~/domain/recruitment-identity";
import type { RecruitmentPeriod } from "~/domain/recruitment-period-notice";
import { graphql } from "~/graphql";
import type { RecruitmentGroupsListQuery, RecruitmentPoolStudentsQuery, RecruitmentTypeEnum } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchSourceCached } from "~/lib/cache";
import { toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { sanitizeErrorForLogging } from "~/lib/privacy-scrub";

// Version 3: a group's recruitments also hold the featured students its GL banners name only by name.
const RECRUITMENT_GROUPS_CACHE_KEY = cacheKey("source", "recruitment-group", 3, "endAfterDays=7");
const HISTORICAL_RECRUITMENT_GROUPS_CACHE_KEY = cacheKey("source", "recruitment-group", 3, "all");
// Version 2: a student's recruitment types are read from GL banners, with its GL acquisition type.
const RECRUITMENT_POOL_STUDENTS_CACHE_KEY = cacheKey("source", "recruitment-pool-student", 2, "all");
const BAQL_HISTORY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// A Korean recruitment period and its GL banners, in start and id order, each with its students by student uid and the
// official names of its featured students BAQL has no student for yet.
const recruitmentGroupsQuery = graphql(`
  query RecruitmentGroupsList($endAfter: ISO8601DateTime, $uids: [String!]) {
    recruitmentGroups(endAfter: $endAfter, uids: $uids) {
      uid startAt endAt recruitmentType
      recruitmentBanners {
        uid recruitmentType startAt endAt featuredStudentNames
        students {
          studentUid rerun
          student { uid attackType defenseType role name schaleDbId initialTier releaseAt archiveAt }
        }
      }
    }
  }
`);

// Every student, with its GL acquisition type, and the students of every GL banner of a Korean recruitment period.
const recruitmentPoolStudentsQuery = graphql(`
  query RecruitmentPoolStudents {
    students {
      uid name initialTier attackType defenseType role releaseAt archiveAt
      acquisitionType(region: gl)
    }
    recruitmentBanners(region: gl) {
      recruitmentType
      recruitmentGroup { uid }
      students { studentUid }
    }
  }
`);

type BaqlRecruitmentGroup = RecruitmentGroupsListQuery["recruitmentGroups"][number];
type BaqlRecruitmentBanner = BaqlRecruitmentGroup["recruitmentBanners"][number];
type BaqlPoolStudent = RecruitmentPoolStudentsQuery["students"][number];

/**
 * A Korean recruitment of one student: a student of one of the group's GL banners, featured or a select candidate, as
 * BAQL's computed `RecruitmentGroup.recruitments` gave it (BAQL's `KoreanRecruitmentRows`): the banner's recruitment
 * type and period, `pickup` true, and the student's derived 신규/복각.
 *
 * A featured student the banner names only by its official name (`RecruitmentBanner.featuredStudentNames`, before BAQL
 * links a student) is a recruitment without a student (`unresolvedFeaturedRecruitments`): `studentName` is the official
 * name as BAQL gives it, `student` and `rerun` are null, and `nameKey` tells it apart on a screen.
 */
export type GroupRecruitment = {
  recruitmentType: RecruitmentTypeEnum;
  pickup: boolean;
  /** Null only for a student named only by name: its 신규/복각 is not known. */
  rerun: boolean | null;
  since: BaqlRecruitmentBanner["startAt"];
  until: BaqlRecruitmentBanner["endAt"];
  studentName: string;
  student: BaqlRecruitmentBanner["students"][number]["student"] | null;
  /**
   * For a student named only by name, a key unique among a screen's recruitments (`unresolvedFeaturedNameKey`). It is
   * a screen's list key only: never stored, sent, or used as a student, favorite or record key.
   */
  nameKey?: string;
};

/** A Korean recruitment period with its GL banners' students as recruitments, in banner and student order. */
export type RecruitmentGroup = Omit<BaqlRecruitmentGroup, "recruitmentBanners"> & { recruitments: GroupRecruitment[] };

/**
 * A student as the recruitment simulator's "픽업 외" pool reads it: its GL acquisition type, and the recruitment type of
 * each GL banner of a Korean recruitment period that has it.
 */
export type RecruitmentPoolStudent = BaqlPoolStudent & { recruitments: { recruitmentType: RecruitmentTypeEnum }[] };

type BaqlGroupRecruitment = GroupRecruitment;

/** A GL banner's type as a recruitment's; BAQL gives none for a category it does not map, and the read fails. */
function bannerRecruitmentType(banner: {
  uid?: string;
  recruitmentType: RecruitmentTypeEnum | null;
}): RecruitmentTypeEnum {
  if (banner.recruitmentType === null) {
    throw new Error(`GL recruitment banner ${banner.uid ?? "(unnamed)"} has no recruitment type`);
  }
  return banner.recruitmentType;
}

function toRecruitmentGroup(group: BaqlRecruitmentGroup): RecruitmentGroup {
  const { recruitmentBanners, ...rest } = group;
  return {
    ...rest,
    recruitments: recruitmentBanners.flatMap((banner): GroupRecruitment[] => [
      ...banner.students.map(
        (student): GroupRecruitment => ({
          recruitmentType: bannerRecruitmentType(banner),
          pickup: true,
          rerun: student.rerun,
          since: banner.startAt,
          until: banner.endAt,
          studentName: student.student.name,
          student: student.student,
        }),
      ),
      ...unresolvedFeaturedRecruitments({
        uid: banner.uid,
        featuredStudentNames: banner.featuredStudentNames,
        recruitmentType: bannerRecruitmentType(banner),
        since: banner.startAt,
        until: banner.endAt,
      }),
    ]),
  };
}

function toRecruitmentPoolStudents(data: RecruitmentPoolStudentsQuery): RecruitmentPoolStudent[] {
  const types = new Map<string, { recruitmentType: RecruitmentTypeEnum }[]>();
  for (const banner of data.recruitmentBanners) {
    if (banner.recruitmentGroup === null) continue;
    const recruitmentType = bannerRecruitmentType(banner);
    for (const { studentUid } of banner.students) {
      types.set(studentUid, [...(types.get(studentUid) ?? []), { recruitmentType }]);
    }
  }
  return data.students.map((student) => ({ ...student, recruitments: types.get(student.uid) ?? [] }));
}

/**
 * A recruitment a screen shows for a group: one of BAQL's, or a student of MolluLog's "픽업 외 모집 가능" list
 * (`non_pickup_student_uids`), which is read from BAQL's student list and so has no `schaleDbId`.
 */
export type ShownRecruitment = Omit<BaqlGroupRecruitment, "student" | "since" | "until"> & {
  /** BAQL's instant as it arrives (a string on the wire, typed `Date` by codegen), or a forecast's UTC instant. */
  since: BaqlGroupRecruitment["since"] | UtcIsoString;
  until: BaqlGroupRecruitment["until"] | UtcIsoString;
  student: (Omit<NonNullable<BaqlGroupRecruitment["student"]>, "schaleDbId"> & { schaleDbId?: string | null }) | null;
};

/** A BAQL group whose recruitments are what a screen shows (`withNonPickupStudents`). */
export type ShownRecruitmentGroup = Omit<RecruitmentGroup, "recruitments"> & { recruitments: ShownRecruitment[] };

async function fetchAllRecruitmentGroups(env: Env, forceRefresh = false): Promise<RecruitmentGroup[]> {
  return fetchSourceCached(
    env,
    RECRUITMENT_GROUPS_CACHE_KEY,
    async () => {
      // urql fetchExchange + Date.prototype.toJSON serializes this as an ISO 8601 string.
      const endAfter = new Date(Date.now() - BAQL_HISTORY_WINDOW_MS);
      const { data, error } = await runQuery(recruitmentGroupsQuery, {
        endAfter,
        uids: null,
      });

      if (error || !data) {
        throw error ?? new Error("failed to fetch recruitment groups");
      }

      return data.recruitmentGroups.map(toRecruitmentGroup);
    },
    forceRefresh,
  );
}

async function fetchAllHistoricalRecruitmentGroups(env: Env, forceRefresh = false): Promise<RecruitmentGroup[]> {
  return fetchSourceCached(
    env,
    HISTORICAL_RECRUITMENT_GROUPS_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(recruitmentGroupsQuery, {
        endAfter: null,
        uids: null,
      });

      if (error || !data) {
        throw error ?? new Error("failed to fetch historical recruitment groups");
      }

      return data.recruitmentGroups.map(toRecruitmentGroup);
    },
    forceRefresh,
  );
}

// Unlike getAllRecruitmentGroups, a read failure rejects. The home reads it as its own source and shows the failure.
export function getRecruitmentGroupsOrThrow(env: Env, forceRefresh = false): Promise<RecruitmentGroup[]> {
  return fetchAllRecruitmentGroups(env, forceRefresh);
}

export async function getAllRecruitmentGroups(env: Env, forceRefresh = false): Promise<RecruitmentGroup[]> {
  try {
    return await fetchAllRecruitmentGroups(env, forceRefresh);
  } catch (error) {
    console.error("[getAllRecruitmentGroups] Failed", sanitizeErrorForLogging(error));
    return [];
  }
}

// Unlike getAllHistoricalRecruitmentGroups, a read failure rejects.
export function getAllHistoricalRecruitmentGroupsOrThrow(env: Env, forceRefresh = false): Promise<RecruitmentGroup[]> {
  return fetchAllHistoricalRecruitmentGroups(env, forceRefresh);
}

export async function getAllHistoricalRecruitmentGroups(env: Env, forceRefresh = false): Promise<RecruitmentGroup[]> {
  try {
    return await fetchAllHistoricalRecruitmentGroups(env, forceRefresh);
  } catch (error) {
    console.error("[getAllHistoricalRecruitmentGroups] Failed", sanitizeErrorForLogging(error));
    return [];
  }
}

export async function getRecruitmentGroupByUid(
  env: Env,
  uid: string,
  forceRefresh = false,
): Promise<RecruitmentGroup | null> {
  const groups = await getAllHistoricalRecruitmentGroups(env, forceRefresh);
  return groups.find((group) => group.uid === uid) ?? null;
}

export async function getRecruitmentGroupByUidStrict(
  env: Env,
  uid: string,
  forceRefresh = false,
): Promise<RecruitmentGroup> {
  const group = (await fetchAllHistoricalRecruitmentGroups(env, forceRefresh)).find((item) => item.uid === uid);
  if (!group) {
    throw new Error(`recruitment group not found: ${uid}`);
  }

  return group;
}

/**
 * The groups of the GL banners that have `studentUid`, featured or a select candidate: a group once per such banner, by
 * the banner's start (as BAQL's `Student.recruitments` listed them). A read failure rejects.
 */
export async function getStudentRecruitmentGroupUids(
  env: Env,
  studentUid: string,
  forceRefresh = false,
): Promise<string[]> {
  const groups = await fetchAllHistoricalRecruitmentGroups(env, forceRefresh);
  return groups
    .flatMap((group) =>
      group.recruitments.flatMap((recruitment) =>
        recruitment.student?.uid === studentUid
          ? [{ groupUid: group.uid, since: new Date(recruitment.since).getTime() }]
          : [],
      ),
    )
    .map((entry, index) => ({ ...entry, index }))
    .sort((left, right) => left.since - right.since || left.index - right.index)
    .map(({ groupUid }) => groupUid);
}

export async function getActiveRecruitmentGroups(
  env: Env,
  now: Date,
  forceRefresh = false,
): Promise<RecruitmentGroup[]> {
  const nowTime = now.getTime();
  const groups = await getAllRecruitmentGroups(env, forceRefresh);
  return groups.filter((group) => {
    const startAt = new Date(group.startAt).getTime();
    const endAt = group.endAt ? new Date(group.endAt).getTime() : null;
    return startAt <= nowTime && (endAt === null || endAt >= nowTime);
  });
}

export async function getRecruitmentGroupsByUids(
  env: Env,
  uids: string[],
  forceRefresh = false,
): Promise<RecruitmentGroup[]> {
  if (uids.length === 0) {
    return [];
  }

  const uidSet = new Set(uids);
  const groups = await getAllHistoricalRecruitmentGroups(env, forceRefresh);
  return groups.filter((group) => uidSet.has(group.uid));
}

export async function getRecruitmentGroupsByUidsStrict(
  env: Env,
  uids: string[],
  forceRefresh = false,
): Promise<RecruitmentGroup[]> {
  const uniqueUids = [...new Set(uids)];
  if (uniqueUids.length === 0) {
    return [];
  }

  const groups = await fetchAllHistoricalRecruitmentGroups(env, forceRefresh);
  const groupsByUid = new Map(groups.map((group) => [group.uid, group]));
  const missingUids = uniqueUids.filter((uid) => !groupsByUid.has(uid));
  if (missingUids.length > 0) {
    throw new Error(`recruitment groups not found: ${missingUids.join(", ")}`);
  }

  return uniqueUids.map((uid) => {
    const group = groupsByUid.get(uid);
    if (!group) {
      throw new Error(`recruitment group not found: ${uid}`);
    }
    return group;
  });
}

export function normalizeRecruitmentGroupPeriod(
  group: Pick<RecruitmentGroup, "startAt" | "endAt" | "recruitmentType">,
): RecruitmentPeriod {
  return {
    startAt: toUtcIso(group.startAt),
    endAt: group.endAt ? toUtcIso(group.endAt) : null,
    recruitmentType: group.recruitmentType,
  };
}

export async function getRecruitmentPoolStudents(env: Env, forceRefresh = false): Promise<RecruitmentPoolStudent[]> {
  return fetchSourceCached(
    env,
    RECRUITMENT_POOL_STUDENTS_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(recruitmentPoolStudentsQuery, {});

      if (error || !data) {
        throw error ?? new Error("failed to fetch recruitment pool students");
      }

      return toRecruitmentPoolStudents(data);
    },
    forceRefresh,
  );
}

export async function warmRecruitmentCache(env: Env, forceRefresh = true): Promise<RecruitmentGroup[]> {
  // Use the throwing fetch paths instead of the []-swallowing public wrappers so warming
  // failures surface to cron / admin cache refresh reporting, matching RecruitmentRepository.refresh().
  const [groups] = await Promise.all([
    fetchAllRecruitmentGroups(env, forceRefresh),
    fetchAllHistoricalRecruitmentGroups(env, forceRefresh),
    getRecruitmentPoolStudents(env, forceRefresh),
  ]);
  return groups;
}
