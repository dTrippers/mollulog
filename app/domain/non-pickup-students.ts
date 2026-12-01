import { isPickupUnavailableRecruitment } from "~/domain/recruitment-notice";
import type {
  RecruitmentGroup,
  RecruitmentPoolStudent,
  ShownRecruitment,
  ShownRecruitmentGroup,
} from "~/models/recruitment";

// The students a recruitment period shows as "픽업 외 모집 가능" (pool students that are not featured) are MolluLog's
// choice, kept on the period's `timeline_content_recruitment_groups` row (`non_pickup_student_uids`). A BAQL group's
// recruitments are the students of its GL banners, featured students and select candidates alike, all read with
// `pickup` true (`~/models/recruitment`), so these lists are the only `pickup` false recruitments that are not `given`.

/** A listed uid that names no student BAQL returns. */
export class UnknownNonPickupStudentError extends Error {
  constructor(
    readonly recruitmentGroupUid: string,
    readonly studentUid: string,
  ) {
    super(`non-pickup student ${studentUid} of recruitment group ${recruitmentGroupUid} is not a BAQL student`);
    this.name = "UnknownNonPickupStudentError";
  }
}

/**
 * `group` with the students of `nonPickupStudentUids`, in that order, after its other recruitments. A listed student is
 * shown with the period's recruitment type, as a rerun, for the period's dates. Featured (`pickup` true) and handed-out
 * (`given`) recruitments stay as they are. Any other `pickup` false recruitment of `group` is dropped first: a BAQL
 * group has none, but a group that already holds a list (`ShownRecruitmentGroup`) gets `nonPickupStudentUids` in place
 * of that list rather than both. A listed uid missing from `students` throws.
 */
export function withNonPickupStudents(
  group: RecruitmentGroup | ShownRecruitmentGroup,
  nonPickupStudentUids: readonly string[] | null,
  students: ReadonlyMap<string, RecruitmentPoolStudent>,
): ShownRecruitmentGroup {
  const listed = (nonPickupStudentUids ?? []).map((uid): ShownRecruitment => {
    const student = students.get(uid);
    if (!student) throw new UnknownNonPickupStudentError(group.uid, uid);
    return {
      recruitmentType: group.recruitmentType,
      pickup: false,
      rerun: true,
      since: group.startAt,
      until: group.endAt,
      studentName: student.name,
      student: {
        uid: student.uid,
        name: student.name,
        attackType: student.attackType,
        defenseType: student.defenseType,
        role: student.role,
        initialTier: student.initialTier,
        releaseAt: student.releaseAt,
        archiveAt: student.archiveAt,
      },
    };
  });
  return {
    ...group,
    recruitments: [
      ...group.recruitments.filter((recruitment) => !isPickupUnavailableRecruitment(recruitment)),
      ...listed,
    ],
  };
}

/**
 * The list of a BAQL group across every timeline content that shows it, for a reader that works per group rather than
 * per page (a recruitment record, the home schedule): the rows' lists in row order, each student once.
 */
export function mergeNonPickupStudentLists(lists: readonly (readonly string[] | null)[]): string[] | null {
  const merged = [...new Set(lists.flatMap((list) => list ?? []))];
  return lists.every((list) => list === null) ? null : merged;
}
