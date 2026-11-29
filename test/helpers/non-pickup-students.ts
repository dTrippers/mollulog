import type { ConfirmedRecruitmentGroupRow } from "~/db/postgres/timeline-content-recruitment-groups";

/**
 * An implementation of `getPostgresConfirmedRecruitmentGroupRows` that gives every requested group one confirmed row per
 * timeline content in `timelineContentUids`, with `nonPickupStudentUids` from `lists` (by `content:group`, else null).
 */
export function confirmedRowsFor(
  timelineContentUids: readonly string[],
  lists: Record<string, string[] | null> = {},
): (env: unknown, recruitmentGroupUids: readonly string[]) => Promise<ConfirmedRecruitmentGroupRow[]> {
  return async (_env, recruitmentGroupUids) =>
    [...new Set(recruitmentGroupUids)].flatMap((recruitmentGroupUid, groupIndex) =>
      timelineContentUids.map((timelineContentUid, contentIndex) => ({
        id: groupIndex * 1000 + contentIndex + 1,
        timelineContentUid,
        recruitmentGroupUid,
        nonPickupStudentUids: lists[`${timelineContentUid}:${recruitmentGroupUid}`] ?? null,
      })),
    );
}

/** A BAQL student as `getRecruitmentPoolStudents` returns it. */
export function poolStudent(uid: string) {
  return {
    uid,
    name: `name-${uid}`,
    attackType: "explosive",
    defenseType: "light",
    role: "striker",
    initialTier: 3,
    releaseAt: "2020-01-01T00:00:00.000Z",
    archiveAt: null,
    // A fes-only student: never in the usual pool, so only a list puts it in a fes period's pool.
    recruitments: [{ recruitmentType: "fes" }],
  } as never;
}

/** BAQL's pool-only row (`pickup` false, not `given`) for `studentUid`, as BAQL still lists them. */
export function baqlPoolOnlyRecruitment(studentUid: string, since: string, until: string) {
  return {
    recruitmentType: "fes",
    pickup: false,
    rerun: true,
    since,
    until,
    studentName: `name-${studentUid}`,
    student: {
      uid: studentUid,
      name: `name-${studentUid}`,
      attackType: "explosive",
      defenseType: "light",
      role: "striker",
    },
  };
}
