import {
  UnknownNonPickupStudentError,
  withNonPickupStudents as sdkWithNonPickupStudents,
} from "@dtrippers/mollulog-sdk";
import type {
  RecruitmentGroup,
  RecruitmentPoolStudent,
  ShownRecruitmentGroup,
} from "~/models/recruitment";

// The students a recruitment period shows as "픽업 외 모집 가능" (pool students that are not featured) are MolluLog's
// choice, kept on the period's `timeline_content_recruitment_groups` row (`non_pickup_student_uids`). The rule is
// `withNonPickupStudents` of @dtrippers/mollulog-sdk; this module gives it web's types.

export { UnknownNonPickupStudentError };

/** `withNonPickupStudents` of @dtrippers/mollulog-sdk, with web's types. */
export const withNonPickupStudents: (
  group: RecruitmentGroup | ShownRecruitmentGroup,
  nonPickupStudentUids: readonly string[] | null,
  students: ReadonlyMap<string, RecruitmentPoolStudent>,
) => ShownRecruitmentGroup = sdkWithNonPickupStudents;
