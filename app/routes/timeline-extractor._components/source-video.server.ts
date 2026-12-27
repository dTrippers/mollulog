// The source video of a timeline on the timeline's own pages and writes. None of these may break them: a failure is
// logged and the page or the write goes on without the video.
import { getLogger } from "~/lib/observability.server";
import {
  attachSourceVideo,
  copySourceVideo,
  readSourceVideo,
  removeSourceVideo,
} from "~/models/timeline-extraction.server";

async function attempt<T>(
  env: Env,
  ctx: ExecutionContext,
  message: string,
  details: Record<string, unknown>,
  operation: () => Promise<T>,
): Promise<T | null> {
  try {
    return await operation();
  } catch (error) {
    getLogger(env, ctx, { route: "timelines.source_video" }).error(message, error, details);
    return null;
  }
}

export function readTimelineVideo(env: Env, ctx: ExecutionContext, timelineUid: string) {
  return attempt(env, ctx, "Failed to read the timeline's source video", { timelineUid }, () =>
    readSourceVideo(env, timelineUid, { ctx }),
  );
}

export async function attachExtractionVideo(
  env: Env,
  ctx: ExecutionContext,
  input: { senseiId: number; timelineUid: string; extractionUid: string },
) {
  const details = { timelineUid: input.timelineUid, extractionUid: input.extractionUid };
  await attempt(env, ctx, "Failed to attach the timeline's source video", details, async () => {
    if (!(await attachSourceVideo(env, input, { ctx }))) {
      throw new Error("The account has no such extraction.");
    }
  });
}

export async function copyTimelineVideo(
  env: Env,
  ctx: ExecutionContext,
  input: { fromTimelineUid: string; toTimelineUid: string },
) {
  await attempt(env, ctx, "Failed to copy the timeline's source video", input, () =>
    copySourceVideo(env, input, { ctx }),
  );
}

export async function removeTimelineVideo(env: Env, ctx: ExecutionContext, timelineUid: string) {
  await attempt(env, ctx, "Failed to remove the timeline's source video", { timelineUid }, () =>
    removeSourceVideo(env, timelineUid, { ctx }),
  );
}
