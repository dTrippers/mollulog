import { getPostgresConfirmedRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { mergeNonPickupStudentLists, withNonPickupStudents } from "~/domain/non-pickup-students";
import {
  getRecruitmentPoolStudents,
  type RecruitmentGroup,
  type RecruitmentPoolStudent,
  type ShownRecruitmentGroup,
} from "~/models/recruitment";

type ReadOptions = { ctx?: ExecutionContext; forceRefresh?: boolean };

/** The "픽업 외 모집 가능" lists of some BAQL groups, read from their `timeline_content_recruitment_groups` rows. */
export type NonPickupStudentLists = {
  /**
   * The list of the row of `timelineContentUid` for `recruitmentGroupUid`. A timeline content that names a group
   * without such a row breaks the link between the two tables, and throws.
   */
  ofTimelineContent(timelineContentUid: string, recruitmentGroupUid: string): string[] | null;
  /** The lists of every row of the group, merged (`mergeNonPickupStudentLists`); null when no row lists any. */
  ofRecruitmentGroup(recruitmentGroupUid: string): string[] | null;
  /** BAQL's students, read only when some row lists a student. */
  students: ReadonlyMap<string, RecruitmentPoolStudent>;
};

/** Reads the rows of `recruitmentGroupUids` in one statement, and BAQL's students when some row lists any. */
export async function readNonPickupStudentLists(
  env: Env,
  recruitmentGroupUids: readonly string[],
  options: ReadOptions = {},
): Promise<NonPickupStudentLists> {
  const rows = await getPostgresConfirmedRecruitmentGroupRows(env, recruitmentGroupUids, { ctx: options.ctx });
  const listsAnyStudent = rows.some((row) => (row.nonPickupStudentUids ?? []).length > 0);
  const students = listsAnyStudent
    ? new Map((await getRecruitmentPoolStudents(env, options.forceRefresh)).map((student) => [student.uid, student]))
    : new Map<string, RecruitmentPoolStudent>();

  return {
    ofTimelineContent(timelineContentUid, recruitmentGroupUid) {
      const row = rows.find(
        (candidate) =>
          candidate.timelineContentUid === timelineContentUid && candidate.recruitmentGroupUid === recruitmentGroupUid,
      );
      if (!row) {
        throw new Error(
          `timeline content ${timelineContentUid} names recruitment group ${recruitmentGroupUid} without a timeline_content_recruitment_groups row`,
        );
      }
      return row.nonPickupStudentUids;
    },
    ofRecruitmentGroup(recruitmentGroupUid) {
      return mergeNonPickupStudentLists(
        rows.filter((row) => row.recruitmentGroupUid === recruitmentGroupUid).map((row) => row.nonPickupStudentUids),
      );
    },
    students,
  };
}

/** `group` as `timelineContentUid` shows it. */
export function showGroupOfTimelineContent(
  lists: NonPickupStudentLists,
  group: RecruitmentGroup,
  timelineContentUid: string,
): ShownRecruitmentGroup {
  return withNonPickupStudents(group, lists.ofTimelineContent(timelineContentUid, group.uid), lists.students);
}

/** Each group with the merged list of all its rows, for readers that work per group. */
export async function showRecruitmentGroups(
  env: Env,
  groups: readonly RecruitmentGroup[],
  options: ReadOptions = {},
): Promise<ShownRecruitmentGroup[]> {
  if (groups.length === 0) return [];
  const lists = await readNonPickupStudentLists(
    env,
    groups.map((group) => group.uid),
    options,
  );
  return groups.map((group) => withNonPickupStudents(group, lists.ofRecruitmentGroup(group.uid), lists.students));
}
