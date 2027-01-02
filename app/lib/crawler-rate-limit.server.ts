import { isbot, isbotMatch } from "isbot";
import { getLogger } from "./observability.server";
import { isPagePath } from "./site-language-routing.server";

/**
 * Page requests of one crawler per window. From 2026-12-27 to 2027-01-02 Googlebot sent at most 53 and bingbot 61 in a
 * minute, and the crawlers that slowed the site down sent 400 to 600.
 */
export const CRAWLER_REQUEST_LIMIT = 100;
const WINDOW_MS = 60_000;

/**
 * CloudFront sends its own name in place of the visitor's when it fetches a file it caches, so these requests are
 * for all visitors together.
 */
const CDN_USER_AGENT = "Amazon CloudFront";

/** `Mozilla/5.0 (compatible; GPTBot/1.4; …)` and `…; compatible; ShapBot/0.1.0` */
const COMPATIBLE_NAME = /\bcompatible;\s*([a-z][\w.-]*)/i;
const BOT_NAME = /[\w.-]*(?:bot|spider|crawler)[\w-]*/i;

/** Counts requests in windows of a minute. The first request after a window ends starts the next one. */
export class CrawlerRequestWindow {
  #startedAt = Number.NEGATIVE_INFINITY;
  #count = 0;

  /** Counts a request. Returns 0 when it is within the limit, or else the seconds until the window ends. */
  hit(now: number): number {
    if (now - this.#startedAt >= WINDOW_MS) {
      this.#startedAt = now;
      this.#count = 0;
    }
    this.#count += 1;
    return this.#count <= CRAWLER_REQUEST_LIMIT ? 0 : Math.ceil((this.#startedAt + WINDOW_MS - now) / 1000);
  }
}

/**
 * The name a crawler gives itself, without its version, or null for a visitor's browser. One crawler sends several
 * User-Agent values, and its requests are counted together.
 */
export function crawlerName(userAgent: string | null): string | null {
  if (!userAgent || userAgent === CDN_USER_AGENT || !isbot(userAgent)) return null;
  const name = userAgent.match(COMPATIBLE_NAME)?.[1] ?? userAgent.match(BOT_NAME)?.[0] ?? isbotMatch(userAgent);
  return name?.toLowerCase() ?? null;
}

/**
 * Refuses a crawler that asks for more pages than the limit, and returns null for every other request. Each crawler has
 * its own count. A crawler that hides behind a browser's User-Agent is not counted, and neither are the addresses that
 * programs call: the HTTP clients of our own programs, such as the AOI runner, look like bots.
 */
export async function createCrawlerRateLimitResponse(
  request: Request,
  env: Env,
  ctx?: ExecutionContext,
): Promise<Response | null> {
  const name = crawlerName(request.headers.get("user-agent"));
  if (!name || !isPagePath(new URL(request.url).pathname)) return null;

  let retryAfterSeconds: number;
  try {
    retryAfterSeconds = await env.CRAWLER_RATE_LIMITER.getByName(name).hit();
  } catch (error) {
    // The page does not depend on the count, so a search engine must not get an error because of it.
    getLogger(env, ctx, { route: "crawler-rate-limit" }).error("Failed to count a crawler request", error);
    return null;
  }
  if (retryAfterSeconds === 0) return null;
  return new Response("Too Many Requests", {
    status: 429,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "Retry-After": String(retryAfterSeconds),
    },
  });
}
