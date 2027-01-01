// Whether a screen that lists videos offers "타임라인 만들기" to this request. The pages' HTML is not cached, so one
// account's answer never reaches another.
import { TIMELINE_EXTRACTOR_ENTRIES_OPEN } from "~/domain/timeline-extractor-entries";
import { getLogger } from "~/lib/observability.server";
import { parseSiteAddress } from "~/lib/site-language";
import { getSenseiTimelineExtractorAccess } from "~/models/sensei";

export async function offersTimelineExtraction(
  env: Env,
  ctx: ExecutionContext,
  request: Request,
  sensei: { id: number } | null,
): Promise<boolean> {
  if (!TIMELINE_EXTRACTOR_ENTRIES_OPEN) return false;
  // The extractor is in Korean only.
  if (!sensei || parseSiteAddress(new URL(request.url).pathname).language !== "ko") return false;
  try {
    return await getSenseiTimelineExtractorAccess(env, sensei.id, { ctx });
  } catch (error) {
    getLogger(env, ctx, { route: "timeline-extractor.entry" }).error("Failed to read timeline extractor access", error);
    return false;
  }
}
