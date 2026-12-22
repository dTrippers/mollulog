export { unresolvedFeaturedNameKey, unresolvedFeaturedRecruitments } from "@dtrippers/mollulog-sdk";

/**
 * The key a screen tells a recruitment apart by in a list: its student's uid, or `nameKey` for a student named only by
 * name. It is a list key only; a record takes the student's uid, and a favorite `getRecruitmentFavoriteKey`.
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

const PROVISIONAL_STUDENT_KEY_PREFIX = "provisional:";

export function normalizeRecruitmentStudentName(name: string): string {
  return name.normalize("NFKC").trim().toLocaleLowerCase("ko-KR").replace(/\s+/g, " ");
}

function hashName(name: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < name.length; index += 1) {
    hash ^= name.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * The `student_uid` a favorite of a student named only by name is stored under until the student has a uid. The cron
 * (`migrateProvisionalFavorites`) moves such favorites to the uid once BAQL links the student, and Yuuka's 「즐겨찾기
 * 이전」 computes the same key for an operator, so the two must stay identical.
 */
export function getProvisionalRecruitmentStudentKey(studentName: string): string {
  return `${PROVISIONAL_STUDENT_KEY_PREFIX}${hashName(normalizeRecruitmentStudentName(studentName))}`;
}

export function isProvisionalRecruitmentStudentKey(key: string): boolean {
  return key.startsWith(PROVISIONAL_STUDENT_KEY_PREFIX);
}

/** The key a recruitment's favorite is stored and counted under: its student's uid, or the provisional key of the name. */
export function getRecruitmentFavoriteKey({
  student,
  studentName,
}: {
  student: { uid: string } | null;
  studentName: string;
}): string {
  return student?.uid ?? getProvisionalRecruitmentStudentKey(studentName);
}
