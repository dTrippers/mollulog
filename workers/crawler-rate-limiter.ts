import { DurableObject } from "cloudflare:workers";
import { CrawlerRequestWindow } from "~/lib/crawler-rate-limit.server";

/**
 * The request count of one crawler, one object per crawler name. The Worker runs in many isolates at once, and the
 * Workers rate limiting binding counts in each of them apart, which let through the limit many times over.
 *
 * The count is only in memory. A deploy, or 10 seconds without a request, can start it again, which lets a crawler
 * through a little early and costs no storage write per request.
 */
export class CrawlerRateLimiter extends DurableObject<Env> {
  readonly #window = new CrawlerRequestWindow();

  /** Counts a request. Returns 0 when it is within the limit, or else the seconds until the count starts again. */
  hit(): number {
    return this.#window.hit(Date.now());
  }
}
