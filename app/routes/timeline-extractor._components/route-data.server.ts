import { getActiveSensei } from "~/auth/authenticator.server";
import type { TimelineExtraction, TimelineExtractionBoss } from "~/domain/timeline-extraction";
import { routeError } from "~/lib/http-errors";
import { getSenseiTimelineExtractorAccess } from "~/models/sensei";
import { getAllStudentsMap } from "~/models/student";
import { listExtractions, readExtraction, TIMELINE_EXTRACTION_KEPT_DAYS } from "~/models/timeline-extraction.server";
import { loadTimelineBosses, toWalkthroughRouteStudent } from "../timelines._components/timeline-route-data.server";
import type { ExtractionView } from "./extraction-view";

export function extractionNotFound() {
  return routeError(404, "timeline_extraction.not_found");
}

// The extractor is not shown to others: signed out and without access are the same as a page that is not there.
export async function requireExtractorSensei(env: Env, request: Request, ctx: ExecutionContext) {
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei || !(await getSenseiTimelineExtractorAccess(env, sensei.id, { ctx }))) throw extractionNotFound();
  return sensei;
}

export async function loadExtractionBosses(env: Env): Promise<TimelineExtractionBoss[]> {
  // The unlimit raid's parties of ten cannot be read.
  return (await loadTimelineBosses(env))
    .filter(({ partySize }) => partySize === 6)
    .map(({ uid, name, terrains, defenseTypes }) => ({ uid, name, terrains, defenseTypes }));
}

// A boss no timeline can be written for is not a known fact of the video, so the Sensei is asked for one.
export function extractionWithOfferedBoss(
  extraction: TimelineExtraction,
  bosses: readonly Pick<TimelineExtractionBoss, "uid">[],
): TimelineExtraction {
  const { raid } = extraction;
  if (raid.bossUid === null || bosses.some((boss) => boss.uid === raid.bossUid)) return extraction;
  return { ...extraction, raid: { ...raid, bossUid: null } };
}

function referencedStudentUids({ progress, result }: TimelineExtraction): Set<string> {
  const uids = new Set<string>();
  const source = result ?? progress;
  for (const cast of source?.casts ?? []) {
    if (cast.studentUid) uids.add(cast.studentUid);
    if (cast.targetStudentUid) uids.add(cast.targetStudentUid);
  }
  for (const party of source?.parties ?? []) {
    for (const unit of party.units) if (unit.studentUid) uids.add(unit.studentUid);
    for (const uid of party.startingSkillStudentUids) uids.add(uid);
  }
  return uids;
}

export async function loadRecentExtractions(env: Env, senseiId: number, now: Date, ctx: ExecutionContext) {
  const since = new Date(now.getTime() - TIMELINE_EXTRACTION_KEPT_DAYS * 24 * 60 * 60 * 1000).toISOString();
  return listExtractions(env, { senseiId, since }, { ctx });
}

// Null for an extraction the account did not ask for.
export async function loadExtractionView(
  env: Env,
  senseiId: number,
  uid: string,
  ctx: ExecutionContext,
): Promise<ExtractionView | null> {
  const stored = await readExtraction(env, { senseiId, uid }, { ctx });
  if (!stored) return null;
  const now = new Date();
  const [bosses, studentsMap, recent] = await Promise.all([
    loadExtractionBosses(env),
    getAllStudentsMap(env, true),
    stored.status === "failed" ? loadRecentExtractions(env, senseiId, now, ctx) : [],
  ]);
  const students = [...referencedStudentUids(stored)].flatMap((studentUid) => {
    const student = studentsMap[studentUid];
    return student ? [toWalkthroughRouteStudent(student)] : [];
  });
  return {
    extraction: extractionWithOfferedBoss(stored, bosses),
    students,
    bosses,
    recent,
    now: now.toISOString(),
  };
}
