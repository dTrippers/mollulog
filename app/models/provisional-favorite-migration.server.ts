import {
  getPostgresProvisionalFavoriteGroups,
  movePostgresProvisionalFavorites,
  type ProvisionalFavoriteGroup,
} from "~/db/postgres/favorite-students";
import { getProvisionalRecruitmentStudentKey } from "~/domain/recruitment-identity";
import { getLogger } from "~/lib/observability.server";
import { getAllHistoricalRecruitmentGroupsOrThrow } from "~/models/recruitment";
import { pageRecruitmentList, readPageRecruitments } from "~/models/recruitment-pages.server";
import { getTimelineContentsByUids } from "~/models/timeline-content.server";

// A featured student BAQL names only by name takes favorites under `provisional:<hash of the name>`
// (`getRecruitmentFavoriteKey`). Once BAQL links the banner to a student, the screens key the recruitment by the
// student's uid, so the cron moves those favorites to it, by the rule Yuuka's 「즐겨찾기 이전」 shows.

/** A recruitment as the decision reads it: the student BAQL links, or none for a name only, and the shown name. */
type NamedRecruitment = { student: { uid: string } | null; studentName: string };

export type ProvisionalFavoriteDecision =
  /** The content still shows the name without a student: the favorites stay where they are. */
  | { kind: "pending" }
  /** Exactly one student of the content's recruitments has the name: the favorites move to it. */
  | { kind: "move"; targetUid: string }
  /** No recruitment shows the name, or several students have it: an operator decides where they go. */
  | { kind: "stranded"; reason: "no_page" | "no_student_match" | "ambiguous_student_match" };

export function decideProvisionalFavorite(
  provisionalKey: string,
  recruitments: readonly NamedRecruitment[] | undefined,
): ProvisionalFavoriteDecision {
  if (recruitments === undefined) return { kind: "stranded", reason: "no_page" };
  const named = recruitments.filter(
    (recruitment) => getProvisionalRecruitmentStudentKey(recruitment.studentName) === provisionalKey,
  );
  if (named.some((recruitment) => recruitment.student === null)) return { kind: "pending" };
  const targetUids = new Set(named.flatMap((recruitment) => (recruitment.student ? [recruitment.student.uid] : [])));
  if (targetUids.size === 0) return { kind: "stranded", reason: "no_student_match" };
  if (targetUids.size > 1) return { kind: "stranded", reason: "ambiguous_student_match" };
  return { kind: "move", targetUid: [...targetUids][0] };
}

/**
 * The recruitments each content shows, by content uid: a timeline content's page (`readPageRecruitments`), or for a
 * favorite taken on a BAQL group no content shows (home keys it by the group uid), the group's recruitments. A content
 * uid neither names is absent.
 */
async function readContentRecruitments(
  env: Env,
  contentIds: readonly string[],
  ctx?: ExecutionContext,
): Promise<Map<string, NamedRecruitment[]>> {
  const [contents, groups] = await Promise.all([
    getTimelineContentsByUids(env, [...contentIds], { ctx }),
    getAllHistoricalRecruitmentGroupsOrThrow(env),
  ]);
  const groupsByUid = new Map(groups.map((group) => [group.uid, group]));
  const recruitments = new Map<string, NamedRecruitment[]>();
  for (const contentId of contentIds) {
    const group = groupsByUid.get(contentId);
    if (group) recruitments.set(contentId, group.recruitments);
  }
  if (contents.length > 0) {
    const pages = await readPageRecruitments(env, contents, groupsByUid, { ctx });
    for (const content of contents) recruitments.set(content.uid, pageRecruitmentList(pages.get(content.uid), null));
  }
  return recruitments;
}

export class StrandedProvisionalFavoritesError extends Error {
  constructor(readonly stranded: (ProvisionalFavoriteGroup & { reason: string })[]) {
    super(
      `Provisional favorites no single student takes over, for an operator to move: ${stranded
        .map((group) => `${group.contentId} ${group.provisionalKey} (${group.favoriteRows}, ${group.reason})`)
        .join(", ")}`,
    );
    this.name = "StrandedProvisionalFavoritesError";
  }
}

/**
 * Moves every content's provisional favorites whose name BAQL now links to exactly one student. Favorites no student
 * takes over are left in place and the run fails with them, so the cron failure alert reaches an operator.
 */
export async function migrateProvisionalFavorites(env: Env, ctx?: ExecutionContext): Promise<void> {
  const groups = await getPostgresProvisionalFavoriteGroups(env, { ctx });
  if (groups.length === 0) return;

  const logger = getLogger(env, ctx, { job: "migrateProvisionalFavorites" });
  const recruitments = await readContentRecruitments(env, [...new Set(groups.map((group) => group.contentId))], ctx);
  const stranded: (ProvisionalFavoriteGroup & { reason: string })[] = [];
  for (const group of groups) {
    const decision = decideProvisionalFavorite(group.provisionalKey, recruitments.get(group.contentId));
    if (decision.kind === "pending") continue;
    if (decision.kind === "stranded") {
      stranded.push({ ...group, reason: decision.reason });
      continue;
    }
    const result = await movePostgresProvisionalFavorites(
      env,
      { contentId: group.contentId, provisionalKey: group.provisionalKey, targetUid: decision.targetUid },
      { ctx },
    );
    logger.info("Moved provisional favorites", {
      contentId: group.contentId,
      provisionalKey: group.provisionalKey,
      targetUid: decision.targetUid,
      ...result,
    });
  }
  if (stranded.length > 0) throw new StrandedProvisionalFavoritesError(stranded);
}
