import type { RecruitmentTypeEnum } from "~/graphql/graphql";

/**
 * Restricts a recruitment group's recruitments to the students an event's page is allowed
 * to show. `studentUids: null` means "no restriction" (show every recruitment in the group),
 * which is the default for events that don't share their recruitment group with another event.
 */
export function filterRecruitmentsByStudentUids<T extends { student: { uid: string } | null }>(
  recruitments: T[],
  studentUids: string[] | null,
): T[] {
  if (studentUids === null) {
    return recruitments;
  }

  const allowedUids = new Set(studentUids);
  return recruitments.filter((recruitment) => recruitment.student !== null && allowedUids.has(recruitment.student.uid));
}

/**
 * The list key of a banner's featured student named only by name: the banner uid, its position among the banner's names
 * and the name. Local to a screen; it names no student.
 */
export function unresolvedFeaturedNameKey(bannerUid: string, position: number, name: string): string {
  return `featured-name ${bannerUid} ${position} ${name}`;
}

/**
 * The key a screen tells a recruitment apart by in a list: its student's uid, or `nameKey` for a student named only by
 * name. It is a list key only; a favorite or record takes the student's uid.
 */
export function recruitmentEntryKey(recruitment: { student: { uid: string } | null; nameKey?: string }): string {
  const key = recruitment.student?.uid ?? recruitment.nameKey;
  if (key === undefined) throw new Error("a recruitment without a student has no name key");
  return key;
}

/**
 * Whether `recruitments` have a featured student named only by name. A calculation over a period's pickups and pool,
 * such as the recruitment simulator, would leave it out, so it does not run on such a period.
 */
export function hasUnresolvedFeaturedRecruitment(recruitments: readonly { student: unknown }[]): boolean {
  return recruitments.some((recruitment) => recruitment.student === null);
}

/**
 * The order of 신규, then a student whose 신규/복각 is not known (named only by name), then 복각, for a list that puts
 * new students first.
 */
export function rerunOrder(rerun: boolean | null): number {
  return rerun === null ? 1 : rerun ? 2 : 0;
}

/**
 * The recruitments of a banner's featured students named only by name (`featuredStudentNames`), in BAQL's order: featured
 * (`pickup` true), of the banner's type and dates, without a student or 신규/복각.
 */
export function unresolvedFeaturedRecruitments<Since, Until>(banner: {
  uid: string;
  featuredStudentNames: readonly string[];
  recruitmentType: RecruitmentTypeEnum;
  since: Since;
  until: Until;
}): {
  recruitmentType: RecruitmentTypeEnum;
  pickup: true;
  rerun: null;
  since: Since;
  until: Until;
  studentName: string;
  student: null;
  nameKey: string;
}[] {
  return banner.featuredStudentNames.map((name, position) => ({
    recruitmentType: banner.recruitmentType,
    pickup: true,
    rerun: null,
    since: banner.since,
    until: banner.until,
    studentName: name,
    student: null,
    nameKey: unresolvedFeaturedNameKey(banner.uid, position, name),
  }));
}
