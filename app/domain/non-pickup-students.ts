import { isPickupUnavailableRecruitment } from "~/domain/recruitment-notice";
import type {
  RecruitmentGroup,
  RecruitmentPoolStudent,
  ShownRecruitment,
  ShownRecruitmentGroup,
} from "~/models/recruitment";

// The students a recruitment period shows as "픽업 외 모집 가능" (pool students that are not featured) are MolluLog's
// choice, kept on the period's `timeline_content_recruitment_groups` row (`non_pickup_student_uids`). BAQL also lists
// such students as recruitments with `pickup` false until they are deleted there; a screen never reads those, so a
// student never shows twice and nothing depends on BAQL keeping them.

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
 * `group` with BAQL's pool-only recruitments (`pickup` false, not `given`) replaced by the students of
 * `nonPickupStudentUids`, in that order, after BAQL's other recruitments. A listed student is shown as BAQL's pool-only
 * rows were: with the period's recruitment type, as a rerun, for the period's dates. Featured (`pickup` true) and
 * handed-out (`given`) recruitments stay as BAQL lists them. A listed uid missing from `students` throws.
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
