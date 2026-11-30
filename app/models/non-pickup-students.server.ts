import { mergeNonPickupStudentUids, type RecruitmentGroupPage } from "@dtrippers/mollulog-sdk";
import { getPostgresConfirmedRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { withNonPickupStudents } from "~/domain/non-pickup-students";
import {
  getRecruitmentPoolStudents,
  type RecruitmentGroup,
  type RecruitmentPoolStudent,
  type ShownRecruitmentGroup,
} from "~/models/recruitment";
import { readRecruitmentGroupPageIndex } from "~/models/recruitment-pages.server";

type ReadOptions = { ctx?: ExecutionContext; forceRefresh?: boolean };

/**
 * The "픽업 외 모집 가능" lists of some BAQL groups, read from the `timeline_content_recruitment_groups` rows of their
 * pages: their link rows, and the forecast periods GL banners confirm for them (C1 A).
 */
export type NonPickupStudentLists = {
  /**
   * The list of the row of `timelineContentUid` for `recruitmentGroupUid` (its link row, or the period the group
   * confirms). A timeline content that names a group without such a row breaks the link between the two tables, and
   * throws.
   */
  ofTimelineContent(timelineContentUid: string, recruitmentGroupUid: string): string[] | null;
  /** The lists of every page of the group, merged (`mergeNonPickupStudentUids`); null when no row lists any. */
  ofRecruitmentGroup(recruitmentGroupUid: string): string[] | null;
  /** BAQL's students, read only when some row lists a student. */
  students: ReadonlyMap<string, RecruitmentPoolStudent>;
};

/**
 * Reads the link rows of `recruitmentGroupUids` in one statement, the forecast periods GL banners confirm for them
 * (`readRecruitmentGroupPageIndex`), and BAQL's students when some of those rows lists any.
 */
export async function readNonPickupStudentLists(
  env: Env,
  recruitmentGroupUids: readonly string[],
  options: ReadOptions = {},
): Promise<NonPickupStudentLists> {
  const [links, index] = await Promise.all([
    getPostgresConfirmedRecruitmentGroupRows(env, recruitmentGroupUids, { ctx: options.ctx }),
    readRecruitmentGroupPageIndex(env, options),
  ]);
  const pagesByGroup = new Map<string, RecruitmentGroupPage[]>();
  for (const uid of new Set(recruitmentGroupUids)) {
    const pages: RecruitmentGroupPage[] = [
      ...links
        .filter((row) => row.recruitmentGroupUid === uid)
        .map(
          (row): RecruitmentGroupPage => ({
            timelineContentUid: row.timelineContentUid,
            rowId: row.id,
            via: "link",
            nonPickupStudentUids: row.nonPickupStudentUids,
          }),
        ),
      ...(index.groupPages.get(uid) ?? []).filter((page) => page.via === "period"),
    ].sort((left, right) => left.rowId - right.rowId);
    pagesByGroup.set(uid, pages);
  }
  const pagesOf = (recruitmentGroupUid: string) => pagesByGroup.get(recruitmentGroupUid) ?? [];
  const listsAnyStudent = [...pagesByGroup.values()].some((pages) =>
    pages.some((page) => (page.nonPickupStudentUids ?? []).length > 0),
  );
  const students = listsAnyStudent
    ? new Map((await getRecruitmentPoolStudents(env, options.forceRefresh)).map((student) => [student.uid, student]))
    : new Map<string, RecruitmentPoolStudent>();

  return {
    ofTimelineContent(timelineContentUid, recruitmentGroupUid) {
      const page = pagesOf(recruitmentGroupUid).find(
        (candidate) => candidate.timelineContentUid === timelineContentUid,
      );
      if (!page) {
        throw new Error(
          `timeline content ${timelineContentUid} names recruitment group ${recruitmentGroupUid} without a timeline_content_recruitment_groups row`,
        );
      }
      return page.nonPickupStudentUids;
    },
    ofRecruitmentGroup(recruitmentGroupUid) {
      return mergeNonPickupStudentUids(pagesOf(recruitmentGroupUid));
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
