// Asking for the extraction of a YouTube video.
import { parseYouTubeVideoId } from "~/domain/guide-body";
import type { TimelineExtractionVideo } from "~/domain/timeline-extraction";
import { fetchWithTimeout } from "~/lib/fetch-timeout";
import { getLogger } from "~/lib/observability.server";

const OEMBED_TIMEOUT_MS = 5_000;
// What YouTube answers for a video that does not exist, is private or was removed. It is not 401: a public video whose
// owner turned embedding off answers that.
const UNAVAILABLE_STATUSES = new Set([400, 403, 404]);

// The `?video=` of a link, which is a video's id or its address.
export function parseVideoParameter(value: string): string | null {
  return /^[\w-]+$/.test(value) ? parseYouTubeVideoId(`https://youtu.be/${value}`) : parseYouTubeVideoId(value);
}

export function youtubeVideoUrl(youtubeId: string): string {
  return `https://youtu.be/${youtubeId}`;
}

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

// The video with its title and channel, or null when YouTube says it cannot be read. Any other failure of this lookup
// keeps the video and leaves the two unknown.
export async function lookUpYouTubeVideo(
  youtubeId: string,
  env: Env,
  ctx: ExecutionContext,
): Promise<TimelineExtractionVideo | null> {
  const watchUrl = `https://www.youtube.com/watch?v=${youtubeId}`;
  const unknown = { youtubeId, title: null, channelTitle: null };
  const logger = getLogger(env, ctx, { route: "timeline-extractor.oembed" });
  try {
    const response = await fetchWithTimeout(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`,
      {},
      OEMBED_TIMEOUT_MS,
      "youtube.oembed",
    );
    if (UNAVAILABLE_STATUSES.has(response.status)) return null;
    if (!response.ok) {
      logger.warn("YouTube oEmbed lookup failed", { status: response.status, youtubeId });
      return unknown;
    }
    const body = (await response.json()) as { title?: unknown; author_name?: unknown };
    return { youtubeId, title: text(body.title), channelTitle: text(body.author_name) };
  } catch (error) {
    logger.warn("YouTube oEmbed lookup failed", {
      error: error instanceof Error ? error.message : String(error),
      youtubeId,
    });
    return unknown;
  }
}
