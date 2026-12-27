import { isRecordedRecruitmentResult } from "~/domain/recruitment-result";
import { cacheKey, fetchRouteCached } from "~/lib/cache";
import { getRecruitedStudents } from "~/models/recruited-student";
import { getRecruitmentResults } from "~/models/recruitment-result.server";

// The counts beside the screen names of a profile. Every screen of a profile reads them, and each count reads the whole
// list, so a visitor who opens the screens one after another shares one read. The owner reads the lists directly and
// sees an edit at once; a visitor sees it within this time.
const VISITOR_COUNT_TTL = 10 * 60;

type CountOptions = { ctx?: ExecutionContext; isOwner: boolean };

function readCount(
  env: Env,
  { ctx, isOwner }: CountOptions,
  domain: string,
  userId: number,
  read: () => Promise<number>,
): Promise<number> {
  if (isOwner) return read();
  return fetchRouteCached(env, ctx, cacheKey("route", domain, 1, String(userId)), read, false, {
    freshTtl: VISITOR_COUNT_TTL,
    maxStaleTtl: VISITOR_COUNT_TTL,
    expirationTtl: VISITOR_COUNT_TTL,
  });
}

export function getRecruitedStudentCount(env: Env, userId: number, options: CountOptions): Promise<number> {
  return readCount(
    env,
    options,
    "user-recruited-student-count",
    userId,
    async () => (await getRecruitedStudents(env, userId)).length,
  );
}

export function getPickupRecordCount(env: Env, userId: number, options: CountOptions): Promise<number> {
  return readCount(
    env,
    options,
    "user-pickup-record-count",
    userId,
    async () => (await getRecruitmentResults(env, userId)).filter(isRecordedRecruitmentResult).length,
  );
}
