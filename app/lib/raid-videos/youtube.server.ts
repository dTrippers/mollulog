import type { RaidVideoSearchCandidate } from "~/domain/raid-video";
import { fetchWithTimeout, readBodyWithTimeout } from "~/lib/fetch-timeout";

// YouTube Data API v3 calls for raid video collection. search.list costs 100 units a page; channels.list,
// playlistItems.list and videos.list cost 1 unit a page.
const YOUTUBE_API_BASE_URL = "https://www.googleapis.com/youtube/v3";
const YOUTUBE_FETCH_TIMEOUT_MS = 10_000;
const YOUTUBE_BODY_TIMEOUT_MS = 5_000;
export const YOUTUBE_SEARCH_PAGE_UNITS = 100;
export const YOUTUBE_PAGE_SIZE = 50;

export class RaidVideoYoutubeError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export function requireYoutubeApiKey(env: Pick<Env, "YOUTUBE_API_KEY">): string {
  const key = env.YOUTUBE_API_KEY?.trim();
  if (!key) {
    throw new RaidVideoYoutubeError("YOUTUBE_API_KEY is required for raid video collection");
  }
  return key;
}

type Thumbnails = Partial<Record<"high" | "medium" | "default", { url?: string } | undefined>>;

function thumbnailUrl(youtubeId: string, thumbnails: Thumbnails | undefined): string {
  return (
    thumbnails?.high?.url ||
    thumbnails?.medium?.url ||
    thumbnails?.default?.url ||
    `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`
  );
}

// search.list returns HTML-escaped titles; videos.list does not.
export function decodeYoutubeHtmlEntities(value: string): string {
  return value.replace(/&(#\d+|#x[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (entity, code: string) => {
    const lower = code.toLowerCase();
    if (lower === "amp") return "&";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    const codePoint = lower.startsWith("#x") ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
    return Number.isFinite(codePoint) && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
  });
}

async function youtubeGet(
  apiKey: string,
  resource: string,
  params: Record<string, string>,
): Promise<Record<string, unknown>> {
  const url = new URL(`${YOUTUBE_API_BASE_URL}/${resource}`);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  url.searchParams.set("key", apiKey);
  const label = `youtube.${resource}`;
  // The URL carries the key, so it is never logged or put in an error.
  const response = await fetchWithTimeout(url, {}, YOUTUBE_FETCH_TIMEOUT_MS, label, { resource }).catch(
    (error: unknown) => {
      throw new RaidVideoYoutubeError(`YouTube ${resource} request failed: ${error instanceof Error ? error.name : "error"}`);
    },
  );
  if (!response.ok) {
    await response.body?.cancel();
    throw new RaidVideoYoutubeError(`YouTube ${resource} returned HTTP ${response.status}`, response.status);
  }
  const body = (await readBodyWithTimeout(() => response.json(), YOUTUBE_BODY_TIMEOUT_MS, `${label}.body`, {
    resource,
  })) as unknown;
  if (typeof body !== "object" || body === null) {
    throw new RaidVideoYoutubeError(`YouTube ${resource} returned an unexpected body`);
  }
  return body as Record<string, unknown>;
}

type SearchListResponse = {
  nextPageToken?: string;
  items?: Array<{
    id?: { videoId?: string };
    snippet?: {
      title?: string;
      channelId?: string;
      channelTitle?: string;
      publishedAt?: string;
      thumbnails?: Thumbnails;
    };
  }>;
};

/** One search.list page (100 units), newest first. */
export async function searchYoutubeVideos(
  apiKey: string,
  { query, publishedAfter, pageToken }: { query: string; publishedAfter: string; pageToken?: string },
): Promise<{ candidates: RaidVideoSearchCandidate[]; nextPageToken: string | null }> {
  const body = (await youtubeGet(
    apiKey,
    "search",
    {
      part: "snippet",
      type: "video",
      maxResults: String(YOUTUBE_PAGE_SIZE),
      order: "date",
      q: query,
      publishedAfter,
      ...(pageToken ? { pageToken } : {}),
    },
  )) as SearchListResponse;
  const candidates: RaidVideoSearchCandidate[] = [];
  for (const item of body.items ?? []) {
    const youtubeId = item.id?.videoId;
    const snippet = item.snippet;
    if (!youtubeId || !snippet?.publishedAt || !snippet.channelId) continue;
    candidates.push({
      youtubeId,
      title: decodeYoutubeHtmlEntities(snippet.title ?? ""),
      channelId: snippet.channelId,
      channelTitle: decodeYoutubeHtmlEntities(snippet.channelTitle ?? ""),
      thumbnailUrl: thumbnailUrl(youtubeId, snippet.thumbnails),
      publishedAt: snippet.publishedAt,
    });
  }
  return { candidates, nextPageToken: body.nextPageToken || null };
}

/** The uploads playlist of each channel (channels.list, 50 a page). A channel YouTube does not return is left out. */
export async function fetchYoutubeUploadsPlaylists(
  apiKey: string,
  channelIds: string[],
): Promise<Map<string, string>> {
  const playlists = new Map<string, string>();
  for (let start = 0; start < channelIds.length; start += YOUTUBE_PAGE_SIZE) {
    const body = (await youtubeGet(
      apiKey,
      "channels",
      { part: "contentDetails", id: channelIds.slice(start, start + YOUTUBE_PAGE_SIZE).join(","), maxResults: "50" },
    )) as { items?: Array<{ id?: string; contentDetails?: { relatedPlaylists?: { uploads?: string } } }> };
    for (const item of body.items ?? []) {
      const uploads = item.contentDetails?.relatedPlaylists?.uploads;
      if (item.id && uploads) playlists.set(item.id, uploads);
    }
  }
  return playlists;
}

type PlaylistItemsResponse = {
  nextPageToken?: string;
  items?: Array<{
    snippet?: { title?: string; channelId?: string; channelTitle?: string; videoOwnerChannelTitle?: string; thumbnails?: Thumbnails };
    contentDetails?: { videoId?: string; videoPublishedAt?: string };
  }>;
};

/**
 * Uploads published at or after `since`, newest first, reading at most `maxPages` pages.
 * A playlist YouTube no longer has (404) reads as empty, as a deleted channel has no new uploads.
 */
export async function listYoutubeUploads(
  apiKey: string,
  { playlistId, channelId, since, maxPages }: { playlistId: string; channelId: string; since: string; maxPages: number },
): Promise<RaidVideoSearchCandidate[]> {
  const sinceTime = Date.parse(since);
  const uploads: RaidVideoSearchCandidate[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    let body: PlaylistItemsResponse;
    try {
      body = (await youtubeGet(
        apiKey,
        "playlistItems",
        {
          part: "snippet,contentDetails",
          playlistId,
          maxResults: String(YOUTUBE_PAGE_SIZE),
          ...(pageToken ? { pageToken } : {}),
        },
      )) as PlaylistItemsResponse;
    } catch (error) {
      if (error instanceof RaidVideoYoutubeError && error.status === 404) return uploads;
      throw error;
    }
    let reachedOlder = false;
    for (const item of body.items ?? []) {
      const youtubeId = item.contentDetails?.videoId;
      const publishedAt = item.contentDetails?.videoPublishedAt;
      // Private and deleted uploads have no videoPublishedAt.
      if (!youtubeId || !publishedAt) continue;
      if (Date.parse(publishedAt) < sinceTime) {
        reachedOlder = true;
        continue;
      }
      uploads.push({
        youtubeId,
        title: item.snippet?.title ?? "",
        channelId,
        channelTitle: item.snippet?.videoOwnerChannelTitle ?? item.snippet?.channelTitle ?? "",
        thumbnailUrl: thumbnailUrl(youtubeId, item.snippet?.thumbnails),
        publishedAt,
      });
    }
    if (reachedOlder || !body.nextPageToken) break;
    pageToken = body.nextPageToken;
  }
  return uploads;
}

export type YoutubeVideoDetails = {
  youtubeId: string;
  title: string;
  description: string;
  channelId: string;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string;
};

/** videos.list snippets, 50 ids a call. A video YouTube does not return (deleted or private) is left out. */
export async function fetchYoutubeVideoDetails(
  apiKey: string,
  youtubeIds: string[],
): Promise<Map<string, YoutubeVideoDetails>> {
  const details = new Map<string, YoutubeVideoDetails>();
  const ids = [...new Set(youtubeIds)];
  for (let start = 0; start < ids.length; start += YOUTUBE_PAGE_SIZE) {
    const body = (await youtubeGet(
      apiKey,
      "videos",
      { part: "snippet", id: ids.slice(start, start + YOUTUBE_PAGE_SIZE).join(","), maxResults: "50" },
    )) as {
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          description?: string;
          channelId?: string;
          channelTitle?: string;
          publishedAt?: string;
          thumbnails?: Thumbnails;
        };
      }>;
    };
    for (const item of body.items ?? []) {
      if (!item.id || !item.snippet?.publishedAt) continue;
      details.set(item.id, {
        youtubeId: item.id,
        title: item.snippet.title ?? "",
        description: item.snippet.description ?? "",
        channelId: item.snippet.channelId ?? "",
        channelTitle: item.snippet.channelTitle ?? "",
        thumbnailUrl: thumbnailUrl(item.id, item.snippet.thumbnails),
        publishedAt: item.snippet.publishedAt,
      });
    }
  }
  return details;
}
