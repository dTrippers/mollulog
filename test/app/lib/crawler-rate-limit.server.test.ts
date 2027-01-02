import { describe, expect, it, jest } from "@jest/globals";
import {
  CRAWLER_REQUEST_LIMIT,
  CrawlerRequestWindow,
  crawlerName,
  createCrawlerRateLimitResponse,
} from "~/lib/crawler-rate-limit.server";

const SHAP_BOT = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ShapBot/0.1.0";
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36";

function limiter(hit: () => Promise<number>) {
  const getByName = jest.fn((_name: string) => ({ hit }));
  return { getByName, env: { CRAWLER_RATE_LIMITER: { getByName } } as unknown as Env };
}

const withinLimit = async () => 0;
const overLimit = async () => 42;

function request(userAgent: string | null, path = "/ja/timelines") {
  return new Request(`https://mollulog.test${path}`, { headers: userAgent ? { "User-Agent": userAgent } : {} });
}

describe("crawlerName", () => {
  // User-Agent values from the production logs.
  it.each([
    [SHAP_BOT, "shapbot"],
    ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "googlebot"],
    [
      "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.107 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "googlebot",
    ],
    [
      "Mozilla/5.0 (compatible; Bytespider; spider-feedback@bytedance.com) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/70.0.0.0 Safari/537.36",
      "bytespider",
    ],
    ["Mozilla/5.0 (compatible; ExaUser/1.0; +https://exauser.crawler.exa.ai)", "exauser"],
    ["Mozilla/5.0+(compatible; UptimeRobot/2.0; http://www.uptimerobot.com/)", "uptimerobot"],
    ["RiverBot/1.0 (+https://river.ai/bot)", "riverbot"],
  ])("reads the name in %s", (userAgent, name) => {
    expect(crawlerName(userAgent)).toBe(name);
  });

  it.each([null, "", CHROME, "Amazon CloudFront"])("finds no crawler in %s", (userAgent) => {
    expect(crawlerName(userAgent)).toBeNull();
  });
});

describe("CrawlerRequestWindow", () => {
  function fill(window: CrawlerRequestWindow, now: number) {
    return Array.from({ length: CRAWLER_REQUEST_LIMIT }, () => window.hit(now));
  }

  it("lets the limit through and then tells the seconds until the window ends", () => {
    const window = new CrawlerRequestWindow();
    expect(fill(window, 1_000)).toEqual(Array(CRAWLER_REQUEST_LIMIT).fill(0));
    expect(window.hit(1_000)).toBe(60);
    expect(window.hit(31_500)).toBe(30);
    expect(window.hit(60_999)).toBe(1);
  });

  it("starts again after the window, also for a crawler that kept asking", () => {
    const window = new CrawlerRequestWindow();
    fill(window, 1_000);
    expect(window.hit(60_999)).toBeGreaterThan(0);
    expect(fill(window, 61_000)).toEqual(Array(CRAWLER_REQUEST_LIMIT).fill(0));
    expect(window.hit(61_000)).toBe(60);
  });
});

describe("createCrawlerRateLimitResponse", () => {
  it("lets a crawler within the limit through, counted by its name", async () => {
    const { getByName, env } = limiter(withinLimit);
    expect(await createCrawlerRateLimitResponse(request(SHAP_BOT), env)).toBeNull();
    expect(getByName).toHaveBeenCalledWith("shapbot");
  });

  it("refuses a crawler over the limit and says when to come back", async () => {
    const response = await createCrawlerRateLimitResponse(request(SHAP_BOT), limiter(overLimit).env);
    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBe("42");
    expect(response?.headers.get("Cache-Control")).toBe("no-store");
  });

  it("serves the page and logs the error when the count fails", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    const failing = limiter(async () => {
      throw new Error("Durable Object reset");
    });
    expect(await createCrawlerRateLimitResponse(request(SHAP_BOT), failing.env)).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });

  it.each([
    ["a browser", request(CHROME)],
    ["CloudFront itself", request("Amazon CloudFront", "/apple-touch-icon.png")],
    ["the AOI runner", request("python-httpx/0.28.1", "/internal/timeline-extractions/claim")],
    ["a crawler on an address that programs call", request(SHAP_BOT, "/api/students/10005/items")],
  ])("does not count %s", async (_caller, uncounted) => {
    const { getByName, env } = limiter(overLimit);
    expect(await createCrawlerRateLimitResponse(uncounted, env)).toBeNull();
    expect(getByName).not.toHaveBeenCalled();
  });
});
