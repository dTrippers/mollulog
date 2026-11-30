import { type RecruitmentRecordSummary, summarizeRecruitmentRecords } from "~/domain/recruitment-record-summary";
import { isRecordedRecruitmentResult } from "~/domain/recruitment-result";
import { showRecruitmentGroups } from "~/models/non-pickup-students.server";
import { getRecruitmentGroupsByUids } from "~/models/recruitment";
import { getKoreanRecruitmentPoolStudents } from "~/models/forecast-release-dates.server";
import { getRecruitmentResults } from "~/models/recruitment-result.server";
import { getAllStudentsMap } from "~/models/student";

// The profile's recruitment record totals. Unlike the record list, a record whose event or student cannot be resolved
// is still counted from what the record stored, so the profile never fails on one broken row. A failure to load the
// records themselves throws and the caller shows a failure state, and so does a "픽업 외 모집 가능" list that names a
// student BAQL does not have (`UnknownNonPickupStudentError`): the list decides which records count as pickups.
export async function getRecruitmentRecordSummary(env: Env, userId: number): Promise<RecruitmentRecordSummary> {
  const results = (await getRecruitmentResults(env, userId)).filter(isRecordedRecruitmentResult);
  if (results.length === 0) {
    return summarizeRecruitmentRecords([], () => ({}));
  }

  const [groups, poolStudents, allStudentsMap] = await Promise.all([
    // A record's pickup count reads the group's "픽업 외 모집 가능" students from MolluLog's lists, not BAQL's.
    getRecruitmentGroupsByUids(
      env,
      results.map((result) => result.recruitmentGroupUid),
    ).then((groups) => showRecruitmentGroups(env, groups)),
    getKoreanRecruitmentPoolStudents(env),
    getAllStudentsMap(env, true),
  ]);
  const groupMap = new Map(groups.map((group) => [group.uid, group] as const));
  const poolStudentsMap = new Map(poolStudents.map((student) => [student.uid, student] as const));

  return summarizeRecruitmentRecords(results, (result) => ({
    allStudentsMap,
    poolStudentsMap,
    group: groupMap.get(result.recruitmentGroupUid),
  }));
}
