import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("~/lib/with-timeout", () =>
  jest
    .requireActual<typeof import("../../helpers/cut-inflight-waits")>("../../helpers/cut-inflight-waits")
    .withCuttableInflightWaits(jest.requireActual("~/lib/with-timeout")),
);

import {
  cacheKey,
  cacheQuery,
  DEFAULT_KV_EXPIRATION_TTL,
  fetchCached,
  fetchLazySourceCached,
  fetchLazySourceCachedBatch,
  fetchRouteCached,
  fetchSourceCached,
  getLostKvWriteCount,
  isKvCacheWindowFresh,
  markKvCacheWindow,
  SOURCE_CACHE_EXPIRATION_TTL,
  SOURCE_CACHE_MAX_STALE_TTL,
} from "../../../app/lib/cache";
import { createCacheRefreshScope } from "../../../app/lib/cache/refresh-scope";
import { runInCacheRefreshScope } from "../../../app/lib/cache/refresh-scope.server";
import { cutInflightWaits, inflightWaitCount, resetInflightWaits } from "../../helpers/cut-inflight-waits";

type CacheEnv = Parameters<typeof fetchCached>[0];

function createEnv(raw: string | null, disableCache?: string) {
  const kv = {
    get: jest.fn(async (_key: string) => raw),
    put: jest.fn(async (_key: string, _value: string, _opts?: { expirationTtl?: number }) => undefined),
    delete: jest.fn(async (_key: string) => undefined),
    list: jest.fn(async (_opts?: { prefix?: string; cursor?: string }) => ({ keys: [], list_complete: true })),
  };

  return {
    env: {
      KV_CACHE: kv,
      DISABLE_CACHE: disableCache,
    } as unknown as CacheEnv,
    kv,
  };
}

function createKeyedEnv(rawByKey: Map<string, string | null>, disableCache?: string) {
  const kv = {
    get: jest.fn(async (key: string) => rawByKey.get(key) ?? null),
    put: jest.fn(async (_key: string, _value: string, _opts?: { expirationTtl?: number }) => undefined),
    delete: jest.fn(async (_key: string) => undefined),
    list: jest.fn(async (_opts?: { prefix?: string; cursor?: string }) => ({ keys: [], list_complete: true })),
  };

  return {
    env: {
      KV_CACHE: kv,
      DISABLE_CACHE: disableCache,
    } as unknown as CacheEnv,
    kv,
  };
}

async function flushPromises() {
  for (let i = 0; i < 5; i += 1) {
    await Promise.resolve();
  }
}

function createTracingContext() {
  const spans: Array<{ name: string; attributes: Record<string, unknown> }> = [];
  const waitUntil = jest.fn();
  const enterSpan = jest.fn(
    (name: string, callback: (span: { setAttribute: (key: string, value: unknown) => void }) => unknown) => {
      const attributes: Record<string, unknown> = {};
      spans.push({ name, attributes });
      return callback({
        setAttribute(key, value) {
          attributes[key] = value;
        },
      });
    },
  );

  return {
    ctx: {
      waitUntil,
      tracing: { enterSpan },
    } as unknown as ExecutionContext,
    enterSpan,
    spans,
    waitUntil,
  };
}

function never<T>() {
  return new Promise<T>(() => {
    // Never settles, like a KV operation that stopped responding.
  });
}

function envelope(data: unknown, cachedAt = Date.now()) {
  return JSON.stringify({ _ver: 2, data, cachedAt });
}

function silenceConsole() {
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  jest.spyOn(console, "error").mockImplementation(() => undefined);
}

function loggedContexts(level: "warn" | "error", message: string) {
  return (console[level] as jest.Mock).mock.calls
    .filter(([logged]) => logged === message)
    .map(([, context]) => context as Record<string, unknown>);
}

afterEach(() => {
  resetInflightWaits();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("fetchCached", () => {
  it("bypasses KV when DISABLE_CACHE is set", async () => {
    const freshData = ["fresh-video"];
    const { env, kv } = createEnv(JSON.stringify(["cached-video"]), "true");
    const fn = jest.fn(async () => freshData);

    await expect(fetchCached(env, "youtube", fn, 60 * 30)).resolves.toEqual(freshData);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(kv.get).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("reads and writes under CACHE_KEY_PREFIX when it is set", async () => {
    const { env, kv } = createEnv(null);
    env.CACHE_KEY_PREFIX = "preview:some-branch";

    await fetchCached(env, "youtube", async () => ["new-video"], 60 * 30);

    expect(kv.get).toHaveBeenCalledWith("preview:some-branch::youtube");
    expect(kv.put).toHaveBeenCalledWith("preview:some-branch::youtube", expect.any(String), expect.any(Object));
  });

  it("returns fresh cached data without calling fn", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const cachedData = ["cached-video"];
    const { env, kv } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: cachedData,
        cachedAt: now - 1_000,
      }),
    );
    const fn = jest.fn(async () => ["new-video"]);

    await expect(fetchCached(env, "youtube", fn, 60 * 30)).resolves.toEqual(cachedData);

    expect(fn).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("refreshes stale cache and writes a new envelope when fn succeeds", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env, kv } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: ["stale-video"],
        cachedAt: now - 1_900_000,
      }),
    );
    const newData = ["fresh-video"];
    const fn = jest.fn(async () => newData);

    await expect(fetchCached(env, "youtube", fn, 60 * 30)).resolves.toEqual(newData);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(kv.put).toHaveBeenCalledWith(
      "youtube",
      JSON.stringify({
        _ver: 2,
        data: newData,
        cachedAt: now,
      }),
      { expirationTtl: DEFAULT_KV_EXPIRATION_TTL },
    );
  });

  it("refreshes cachedAt and expiration when stale cached data is unchanged", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const data = [{ publishedAt: "2026-05-01T00:00:00.000Z" }];
    const { env, kv } = createEnv(
      JSON.stringify({
        _ver: 2,
        data,
        cachedAt: now - 1_900_000,
      }),
    );
    const fn = jest.fn(async () => data);

    await expect(fetchCached(env, "youtube", fn, 60 * 30)).resolves.toEqual(data);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(kv.put).toHaveBeenCalledWith(
      "youtube",
      JSON.stringify({
        _ver: 2,
        data,
        cachedAt: now,
      }),
      { expirationTtl: DEFAULT_KV_EXPIRATION_TTL },
    );
  });

  it("ignores corrupted cache JSON and replaces it with fresh data", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env, kv } = createEnv("{not-json");
    const data = ["fresh-video"];
    const fn = jest.fn(async () => data);

    await expect(fetchCached(env, "youtube", fn, 60 * 30)).resolves.toEqual(data);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(kv.put).toHaveBeenCalledWith(
      "youtube",
      JSON.stringify({
        _ver: 2,
        data,
        cachedAt: now,
      }),
      { expirationTtl: DEFAULT_KV_EXPIRATION_TTL },
    );
  });

  it("returns stale cached data when refresh fails", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const staleData = ["stale-video"];
    const { env, kv } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: staleData,
        cachedAt: now - 1_900_000,
      }),
    );
    const fn = jest.fn(async () => {
      throw new Error("refresh failed");
    });

    await expect(fetchCached(env, "youtube", fn, 60 * 30)).resolves.toEqual(staleData);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("returns stale cached data when refresh times out", async () => {
    jest.useFakeTimers();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const staleData = ["stale-video"];
    const { env, kv } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: staleData,
        cachedAt: now - 1_900_000,
      }),
    );
    const fn = jest.fn(
      () =>
        new Promise<string[]>(() => {
          // Never settles; fetchCached should stop awaiting it and serve stale data.
        }),
    );

    const result = fetchCached(env, "youtube", fn, 60 * 30);
    await flushPromises();
    expect(fn).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(5_000);

    await expect(result).resolves.toEqual(staleData);
    expect(kv.put).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(
      "[io-watchdog] timeout",
      expect.objectContaining({
        label: "cache.fn",
        timeoutMs: 5_000,
      }),
    );
  });

  it("treats a KV read timeout as a cache miss", async () => {
    jest.useFakeTimers();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env, kv } = createEnv(null);
    kv.get.mockImplementation(
      () =>
        new Promise<string | null>(() => {
          // Never settles; fetchCached should stop awaiting it and refresh.
        }),
    );
    const freshData = ["fresh-video"];
    const fn = jest.fn(async () => freshData);

    const result = fetchCached(env, "youtube", fn, 60 * 30);
    await flushPromises();
    expect(fn).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(2_000);
    await flushPromises();

    await expect(result).resolves.toEqual(freshData);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(kv.put).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(
      "[io-watchdog] timeout",
      expect.objectContaining({
        label: "kv.get",
        timeoutMs: 2_000,
      }),
    );
    expect(loggedContexts("error", "[cache] kv.circuit_open")).toHaveLength(0);
  });

  it("skips later KV operations during the timeout cooldown", async () => {
    jest.useFakeTimers();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env, kv } = createEnv(null);
    kv.get.mockImplementation(() => never<string | null>());

    for (const key of ["youtube", "raids", "events"]) {
      const data = [`fresh-${key}`];
      const result = fetchCached(
        env,
        key,
        jest.fn(async () => data),
        60 * 30,
      );
      await jest.advanceTimersByTimeAsync(2_000);
      await expect(result).resolves.toEqual(data);
    }
    expect(kv.get).toHaveBeenCalledTimes(3);

    kv.get.mockClear();
    kv.put.mockClear();
    const secondData = ["fresh-students"];
    const secondFn = jest.fn(async () => secondData);

    await expect(fetchCached(env, "students", secondFn, 60 * 30)).resolves.toEqual(secondData);

    expect(secondFn).toHaveBeenCalledTimes(1);
    expect(kv.get).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalled();

    // The circuit announces itself once when it opens, not once per skipped
    // operation — this request skipped both a get and a put and added no logs.
    const circuitOpenLogs = (console.error as jest.Mock).mock.calls.filter(
      ([message]) => message === "[cache] kv.circuit_open",
    );
    expect(circuitOpenLogs).toHaveLength(1);
  });

  it("returns fresh data when a KV write times out", async () => {
    jest.useFakeTimers();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env, kv } = createEnv(null);
    kv.put.mockImplementation(
      () =>
        new Promise<undefined>(() => {
          // Never settles; fetchCached should return fresh data anyway.
        }),
    );
    const freshData = ["fresh-video"];
    const fn = jest.fn(async () => freshData);

    const result = fetchCached(env, "youtube", fn, 60 * 30);
    await flushPromises();
    expect(fn).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(2_000);

    await expect(result).resolves.toEqual(freshData);
    expect(console.error).toHaveBeenCalledWith(
      "[io-watchdog] timeout",
      expect.objectContaining({
        label: "kv.put",
        timeoutMs: 2_000,
      }),
    );
  });

  it("propagates the error when there is no cache to fall back to", async () => {
    const { env, kv } = createEnv(null);
    const fn = jest.fn(async () => {
      throw new Error("refresh failed");
    });

    await expect(fetchCached(env, "youtube", fn, 60 * 30)).rejects.toThrow("refresh failed");

    expect(fn).toHaveBeenCalledTimes(1);
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("upgrades old-format cache after a successful refresh", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const oldData = ["old-video"];
    const newData = ["fresh-video"];
    const { env, kv } = createEnv(JSON.stringify(oldData));
    const fn = jest.fn(async () => newData);

    await expect(fetchCached(env, "youtube", fn, 60 * 30)).resolves.toEqual(newData);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(kv.put).toHaveBeenCalledWith(
      "youtube",
      JSON.stringify({
        _ver: 2,
        data: newData,
        cachedAt: now,
      }),
      { expirationTtl: DEFAULT_KV_EXPIRATION_TTL },
    );
  });

  it("returns old-format cache when refresh fails", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const oldData = ["old-video"];
    const { env, kv } = createEnv(JSON.stringify(oldData));
    const fn = jest.fn(async () => {
      throw new Error("refresh failed");
    });

    await expect(fetchCached(env, "youtube", fn, 60 * 30)).resolves.toEqual(oldData);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("deduplicates concurrent same-key refreshes in one isolate", async () => {
    let resolveRefresh!: (value: string[]) => void;
    const { env, kv } = createEnv(null);
    const fn = jest.fn(
      () =>
        new Promise<string[]>((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    const first = fetchCached(env, "youtube", fn, 60 * 30);
    const second = fetchCached(env, "youtube", fn, 60 * 30);
    await flushPromises();

    expect(kv.get).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledTimes(1);

    resolveRefresh(["fresh-video"]);

    await expect(Promise.all([first, second])).resolves.toEqual([["fresh-video"], ["fresh-video"]]);
  });

  it("evicts stale in-flight refreshes before piggybacking", async () => {
    jest.useFakeTimers();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env, kv } = createEnv(null);
    const firstFn = jest.fn(
      () =>
        new Promise<string[]>(() => {
          // Never settles; a later request must not keep piggybacking on it.
        }),
    );

    const first = fetchCached(env, "youtube", firstFn, 60 * 30);
    await flushPromises();

    expect(kv.get).toHaveBeenCalledTimes(1);
    expect(firstFn).toHaveBeenCalledTimes(1);

    jest.spyOn(Date, "now").mockReturnValue(now + 10_001);
    kv.get.mockClear();
    kv.put.mockClear();

    const secondData = ["fresh-video"];
    const secondFn = jest.fn(async () => secondData);
    await expect(fetchCached(env, "youtube", secondFn, 60 * 30)).resolves.toEqual(secondData);

    expect(secondFn).toHaveBeenCalledTimes(1);
    expect(kv.get).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      "[io-watchdog] cache.inflight",
      expect.objectContaining({
        phase: "evicted",
        inflightAgeMs: 10_001,
      }),
    );

    await expect(Promise.race([first, Promise.resolve("still-pending")])).resolves.toBe("still-pending");
  });

  it("does not let a forceRefresh caller piggyback on an inflight non-force request", async () => {
    // Guard against force callers receiving stale data by piggybacking on an in-flight
    // non-force caller. Force must always issue its own BAQL request.
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const cachedRaw = JSON.stringify({
      _ver: 2,
      data: ["cached-video"],
      cachedAt: now - 1_000, // Cache is fresh (inside TTL).
    });
    const { env } = createEnv(cachedRaw);
    const fn = jest.fn(async () => ["fresh-video"]);

    const nonForce = fetchCached(env, "youtube", fn, 60 * 30);
    const forced = fetchCached(env, "youtube", fn, 60 * 30, true);

    await expect(nonForce).resolves.toEqual(["cached-video"]);
    await expect(forced).resolves.toEqual(["fresh-video"]);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("forced source refresh failures", () => {
  it("rejects an affected forced refresh while preserving the existing cache", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env, kv } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: ["cached-students"],
        cachedAt: now - 1_900_000,
      }),
    );

    await expect(
      fetchSourceCached(
        env,
        "source::student::v1::all",
        async () => {
          throw new Error("upstream unavailable");
        },
        true,
        { rejectOnForcedRefresh: true },
      ),
    ).rejects.toThrow("upstream unavailable");
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("keeps stale fallback behavior for ordinary source requests", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: ["cached-students"],
        cachedAt: now - 1_900_000,
      }),
    );

    await expect(
      fetchSourceCached(env, "source::student::v1::all", async () => {
        throw new Error("upstream unavailable");
      }),
    ).resolves.toEqual(["cached-students"]);
  });

  it("keeps stale fallback for an ordinary caller during a failing forced refresh", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const staleData = ["cached-students"];
    const forcedFailure = new Error("upstream unavailable");
    const { env } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: staleData,
        cachedAt: now - (SOURCE_CACHE_MAX_STALE_TTL * 1000 + 1),
      }),
    );
    let rejectForced!: (error: Error) => void;
    const fn = jest.fn(() => {
      if (fn.mock.calls.length === 1) {
        return new Promise<string[]>((_resolve, reject) => {
          rejectForced = reject;
        });
      }
      return Promise.reject(forcedFailure);
    });

    const forced = fetchSourceCached(env, "source::student::v1::all", fn, true, { rejectOnForcedRefresh: true });
    await flushPromises();
    expect(fn).toHaveBeenCalledTimes(1);

    const ordinary = fetchSourceCached(env, "source::student::v1::all", fn);
    await flushPromises();

    rejectForced(forcedFailure);
    await expect(ordinary).resolves.toEqual(staleData);
    await expect(forced).rejects.toThrow("upstream unavailable");
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe("fetchRouteCached", () => {
  it("returns stale data immediately and schedules one background refresh", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const staleData = ["stale-route"];
    const freshData = ["fresh-route"];
    const { env, kv } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: staleData,
        cachedAt: now - 61_000,
      }),
    );
    const waitUntil = jest.fn();
    const ctx = { waitUntil } as unknown as ExecutionContext;
    const fn = jest.fn(async () => freshData);

    await expect(
      fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, { freshTtl: 60, maxStaleTtl: 120 }),
    ).resolves.toEqual(staleData);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(waitUntil).toHaveBeenCalledTimes(1);

    await expect(waitUntil.mock.calls[0][0]).resolves.toEqual(freshData);
    expect(kv.put).toHaveBeenCalledTimes(1);
    expect(kv.put).toHaveBeenCalledWith(
      "route::home::v1::all",
      JSON.stringify({
        _ver: 2,
        data: freshData,
        cachedAt: now,
      }),
      { expirationTtl: 7 * 24 * 60 * 60 },
    );
  });

  it("returns fresh route data without refreshing", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const cachedData = ["cached-route"];
    const { env, kv } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: cachedData,
        cachedAt: now - 1_000,
      }),
    );
    const waitUntil = jest.fn();
    const ctx = { waitUntil } as unknown as ExecutionContext;
    const fn = jest.fn(async () => ["fresh-route"]);

    await expect(
      fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, { freshTtl: 60, maxStaleTtl: 120 }),
    ).resolves.toEqual(cachedData);

    expect(fn).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalled();
    expect(waitUntil).not.toHaveBeenCalled();
  });

  it("records a fresh hit decision span when route cache is fresh", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const cachedData = ["cached-route"];
    const { env } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: cachedData,
        cachedAt: now - 1_000,
      }),
    );
    const { ctx, spans } = createTracingContext();
    const fn = jest.fn(async () => ["fresh-route"]);

    await expect(
      fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, { freshTtl: 60, maxStaleTtl: 120 }),
    ).resolves.toEqual(cachedData);

    expect(fn).not.toHaveBeenCalled();
    expect(spans).toEqual([
      {
        name: "cache.decision",
        attributes: {
          "cache.key": "route::home::v1::all",
          "cache.result": "fresh_hit",
        },
      },
    ]);
  });

  it("records a stale SWR decision span while preserving background refresh", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const staleData = ["stale-route"];
    const freshData = ["fresh-route"];
    const { env } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: staleData,
        cachedAt: now - 61_000,
      }),
    );
    const { ctx, spans, waitUntil } = createTracingContext();
    const fn = jest.fn(async () => freshData);

    await expect(
      fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, { freshTtl: 60, maxStaleTtl: 120 }),
    ).resolves.toEqual(staleData);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(waitUntil).toHaveBeenCalledTimes(1);
    await expect(waitUntil.mock.calls[0][0]).resolves.toEqual(freshData);
    expect(spans).toEqual([
      {
        name: "cache.decision",
        attributes: {
          "cache.key": "route::home::v1::all",
          "cache.result": "stale_swr",
        },
      },
    ]);
  });

  it("records a miss decision span while preserving synchronous regeneration", async () => {
    const { env, kv } = createEnv(null);
    const { ctx, spans, waitUntil } = createTracingContext();
    const fn = jest.fn(async () => ["fresh-route"]);

    await expect(fetchRouteCached(env, ctx, "route::home::v1::all", fn)).resolves.toEqual(["fresh-route"]);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(kv.put).toHaveBeenCalledTimes(1);
    expect(waitUntil).not.toHaveBeenCalled();
    expect(spans).toEqual([
      {
        name: "cache.decision",
        attributes: {
          "cache.key": "route::home::v1::all",
          "cache.result": "miss_regenerate",
        },
      },
    ]);
  });

  it("deduplicates concurrent background refreshes for stale route data", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: ["stale-route"],
        cachedAt: now - 61_000,
      }),
    );
    const waitUntil = jest.fn();
    const ctx = { waitUntil } as unknown as ExecutionContext;
    let resolveRefresh!: (value: string[]) => void;
    const fn = jest.fn(
      () =>
        new Promise<string[]>((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    const first = fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, {
      freshTtl: 60,
      maxStaleTtl: 120,
    });
    const second = fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, {
      freshTtl: 60,
      maxStaleTtl: 120,
    });

    await expect(Promise.all([first, second])).resolves.toEqual([["stale-route"], ["stale-route"]]);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(waitUntil).toHaveBeenCalledTimes(1);

    resolveRefresh(["fresh-route"]);
    await expect(waitUntil.mock.calls[0][0]).resolves.toEqual(["fresh-route"]);
  });

  it("refreshes synchronously on a cold route miss", async () => {
    const { env } = createEnv(null);
    const waitUntil = jest.fn();
    const ctx = { waitUntil } as unknown as ExecutionContext;
    const fn = jest.fn(async () => ["fresh-route"]);

    await expect(fetchRouteCached(env, ctx, "route::home::v1::all", fn)).resolves.toEqual(["fresh-route"]);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(waitUntil).not.toHaveBeenCalled();
  });

  it("refreshes synchronously when route data is beyond max stale", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: ["too-stale-route"],
        cachedAt: now - 121_000,
      }),
    );
    const waitUntil = jest.fn();
    const ctx = { waitUntil } as unknown as ExecutionContext;
    const fn = jest.fn(async () => ["fresh-route"]);

    await expect(
      fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, { freshTtl: 60, maxStaleTtl: 120 }),
    ).resolves.toEqual(["fresh-route"]);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(waitUntil).not.toHaveBeenCalled();
  });

  it("logs background refresh failures without throwing to the stale caller", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: ["stale-route"],
        cachedAt: now - 61_000,
      }),
    );
    const waitUntil = jest.fn();
    const ctx = { waitUntil } as unknown as ExecutionContext;
    const fn = jest.fn(async () => {
      throw new Error("refresh failed");
    });

    await expect(
      fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, { freshTtl: 60, maxStaleTtl: 120 }),
    ).resolves.toEqual(["stale-route"]);
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined();

    expect(console.error).toHaveBeenCalledWith(
      "[cache] swr_refresh_failed",
      expect.objectContaining({
        label: "cache.swr_refresh_failed",
        errorName: "Error",
        error: expect.objectContaining({ message: "refresh failed" }),
      }),
    );
  });

  it("deduplicates concurrent cold route misses", async () => {
    const { env, kv } = createEnv(null);
    const ctx = { waitUntil: jest.fn() } as unknown as ExecutionContext;
    let resolveRefresh!: (value: string[]) => void;
    const fn = jest.fn(
      () =>
        new Promise<string[]>((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    const first = fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, { freshTtl: 60, maxStaleTtl: 120 });
    const second = fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, { freshTtl: 60, maxStaleTtl: 120 });
    await flushPromises();

    // Both cold-miss callers share one regeneration instead of each calling fn.
    expect(fn).toHaveBeenCalledTimes(1);

    resolveRefresh(["fresh-route"]);
    await expect(Promise.all([first, second])).resolves.toEqual([["fresh-route"], ["fresh-route"]]);
    expect(kv.put).toHaveBeenCalledTimes(1);
  });

  it("deduplicates concurrent refreshes beyond max stale", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env } = createEnv(
      JSON.stringify({
        _ver: 2,
        data: ["too-stale-route"],
        cachedAt: now - 121_000,
      }),
    );
    const ctx = { waitUntil: jest.fn() } as unknown as ExecutionContext;
    let resolveRefresh!: (value: string[]) => void;
    const fn = jest.fn(
      () =>
        new Promise<string[]>((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    const first = fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, { freshTtl: 60, maxStaleTtl: 120 });
    const second = fetchRouteCached(env, ctx, "route::home::v1::all", fn, false, { freshTtl: 60, maxStaleTtl: 120 });
    await flushPromises();

    expect(fn).toHaveBeenCalledTimes(1);

    resolveRefresh(["fresh-route"]);
    await expect(Promise.all([first, second])).resolves.toEqual([["fresh-route"], ["fresh-route"]]);
  });

  it("frees a concurrent cold-miss caller instead of hanging it when the shared refresh stalls", async () => {
    jest.useFakeTimers();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env } = createEnv(null);
    const ctx = { waitUntil: jest.fn() } as unknown as ExecutionContext;
    const stalledFn = jest.fn(
      () =>
        new Promise<string[]>(() => {
          // Never settles; the cache.fn timeout must cut it loose.
        }),
    );
    const recoveredFn = jest.fn(async () => ["recovered-route"]);

    const first = fetchRouteCached(env, ctx, "route::home::v1::all", stalledFn, false, {
      freshTtl: 60,
      maxStaleTtl: 120,
    });
    // Cold miss + a stalled fn eventually rejects with no stale fallback; swallow it.
    first.catch(() => undefined);
    await flushPromises();
    expect(stalledFn).toHaveBeenCalledTimes(1);

    const second = fetchRouteCached(env, ctx, "route::home::v1::all", recoveredFn, false, {
      freshTtl: 60,
      maxStaleTtl: 120,
    });
    await flushPromises();
    // The second caller piggybacked on the stalled shared refresh and has not run its own fn yet.
    expect(recoveredFn).not.toHaveBeenCalled();

    // The shared regeneration is cut by the cache.fn timeout, freeing the piggybacking
    // caller to run its own refresh rather than hanging on the dead shared promise.
    await jest.advanceTimersByTimeAsync(5_000);
    await flushPromises();

    await expect(second).resolves.toEqual(["recovered-route"]);
    expect(recoveredFn).toHaveBeenCalledTimes(1);
  });
});

type SharedRead = (env: CacheEnv, key: string, fn: () => Promise<string[]>) => Promise<string[]>;
const sharedReads: [name: string, read: SharedRead][] = [
  ["fetchSourceCached", (env, key, fn) => fetchSourceCached(env, key, fn)],
  ["fetchLazySourceCached", (env, key, fn) => fetchLazySourceCached(env, key, fn, 60)],
  ["fetchRouteCached", (env, key, fn) => fetchRouteCached(env, undefined, key, fn)],
];

/** A read that stays pending until the test answers it. */
function createPendingRead() {
  let resolve!: (value: string[]) => void;
  let reject!: (error: Error) => void;
  const fn = jest.fn(
    () =>
      new Promise<string[]>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
      }),
  );
  return { fn, resolve: (value: string[]) => resolve(value), reject: (error: Error) => reject(error) };
}

describe.each(sharedReads)("%s, when the request that started a shared read ends first", (_name, read) => {
  const KEY = "shared::key";

  function start() {
    // The reads of ended requests never settle, so their real timers would outlive the test.
    jest.useFakeTimers({ doNotFake: ["setImmediate"] });
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const { env } = createEnv(null);
    const orphanedLogs = () =>
      warn.mock.calls.filter(
        ([message, details]) =>
          message === "[io-watchdog] cache.inflight" && (details as { phase?: string }).phase === "orphaned",
      );
    return { env, orphanedLogs };
  }

  it("reads again for a waiting request and logs the cut wait", async () => {
    const { env, orphanedLogs } = start();
    void read(env, KEY, createPendingRead().fn);
    await flushPromises();
    const fn = jest.fn(async () => ["own"]);
    const waiting = read(env, KEY, fn);
    await flushPromises();
    expect(inflightWaitCount()).toBe(1);

    cutInflightWaits();

    await expect(waiting).resolves.toEqual(["own"]);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(orphanedLogs()).toHaveLength(1);
  });

  it("reads again only once for all waiting requests and the ones that follow", async () => {
    const { env } = start();
    void read(env, KEY, createPendingRead().fn);
    await flushPromises();
    const again = createPendingRead();
    const waiting = [read(env, KEY, again.fn), read(env, KEY, again.fn), read(env, KEY, again.fn)];
    await flushPromises();
    expect(inflightWaitCount()).toBe(3);

    cutInflightWaits();
    await new Promise(setImmediate);
    const later = read(env, KEY, again.fn);
    await new Promise(setImmediate);
    expect(again.fn).toHaveBeenCalledTimes(1);

    again.resolve(["again"]);
    await expect(Promise.all([...waiting, later])).resolves.toEqual(Array(4).fill(["again"]));
    expect(again.fn).toHaveBeenCalledTimes(1);
  });

  it("gives a real failure to every waiting request without reading again", async () => {
    const { env, orphanedLogs } = start();
    const shared = createPendingRead();
    const reads = [read(env, KEY, shared.fn), read(env, KEY, shared.fn), read(env, KEY, shared.fn)];
    const results = Promise.allSettled(reads);
    await flushPromises();
    expect(inflightWaitCount()).toBe(2);

    const failure = new Error("upstream unavailable");
    shared.reject(failure);

    await expect(results).resolves.toEqual(Array(3).fill({ status: "rejected", reason: failure }));
    expect(shared.fn).toHaveBeenCalledTimes(1);
    expect(orphanedLogs()).toEqual([]);
  });

  it("gives a real failure of the second read to the requests that wait on it", async () => {
    const { env } = start();
    void read(env, KEY, createPendingRead().fn);
    await flushPromises();
    const again = createPendingRead();
    const results = Promise.allSettled([read(env, KEY, again.fn), read(env, KEY, again.fn)]);
    await flushPromises();

    cutInflightWaits();
    await new Promise(setImmediate);
    const failure = new Error("upstream unavailable");
    again.reject(failure);

    await expect(results).resolves.toEqual(Array(2).fill({ status: "rejected", reason: failure }));
    expect(again.fn).toHaveBeenCalledTimes(1);
  });

  it("waits on a second read only once, then reads unshared", async () => {
    const { env } = start();
    void read(env, KEY, createPendingRead().fn);
    await flushPromises();
    // The first waiting request starts the second read, and its request ends as well.
    void read(env, KEY, createPendingRead().fn);
    const fn = jest.fn(async () => ["own"]);
    const waiting = [read(env, KEY, fn), read(env, KEY, fn)];
    await flushPromises();
    expect(inflightWaitCount()).toBe(3);

    cutInflightWaits();
    await new Promise(setImmediate);
    expect(inflightWaitCount()).toBe(2);
    expect(fn).not.toHaveBeenCalled();

    cutInflightWaits();
    await expect(Promise.all(waiting)).resolves.toEqual([["own"], ["own"]]);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(inflightWaitCount()).toBe(0);
  });

  it("reads only the inner value again when a shared read waits on another one", async () => {
    const { env } = start();
    void fetchSourceCached(env, "inner", createPendingRead().fn);
    await flushPromises();
    const innerAgain = createPendingRead();
    const outerFn = jest.fn(async () => ["outer", ...(await fetchSourceCached(env, "inner", innerAgain.fn))]);
    const outer = read(env, KEY, outerFn);
    await new Promise(setImmediate);
    expect(inflightWaitCount()).toBe(1);

    cutInflightWaits();
    await new Promise(setImmediate);
    const waitingOnOuter = read(env, KEY, outerFn);
    await new Promise(setImmediate);
    innerAgain.resolve(["inner"]);

    await expect(Promise.all([outer, waitingOnOuter])).resolves.toEqual(Array(2).fill(["outer", "inner"]));
    expect(outerFn).toHaveBeenCalledTimes(1);
    expect(innerAgain.fn).toHaveBeenCalledTimes(1);
  });
});

describe("background refreshes and shared reads of ended requests", () => {
  const KEY = "route::home::v1::all";
  const NOW = 1_800_000_000_000;
  const TTL = { freshTtl: 60, maxStaleTtl: 120 };
  const staleRaw = JSON.stringify({ _ver: 2, data: ["stale"], cachedAt: NOW - 61_000 });

  function start() {
    jest.useFakeTimers({ doNotFake: ["setImmediate"] });
    jest.spyOn(Date, "now").mockReturnValue(NOW);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const background: Promise<unknown>[] = [];
    const ctx = { waitUntil: (promise: Promise<unknown>) => background.push(promise) } as unknown as ExecutionContext;
    return { ctx, background, consoleError };
  }

  it("completes a background refresh whose inner read was started by a request that ended", async () => {
    const { ctx, background, consoleError } = start();
    const { env, kv } = createKeyedEnv(new Map([[KEY, staleRaw]]));
    void fetchLazySourceCached(env, "inner", createPendingRead().fn, 60);
    await flushPromises();
    const inner = jest.fn(async () => ["inner"]);
    const outer = jest.fn(() => fetchLazySourceCached(env, "inner", inner, 60));

    await expect(fetchRouteCached(env, ctx, KEY, outer, false, TTL)).resolves.toEqual(["stale"]);
    await flushPromises();
    cutInflightWaits();
    await Promise.all(background);

    expect(outer).toHaveBeenCalledTimes(1);
    expect(inner).toHaveBeenCalledTimes(1);
    expect(kv.put).toHaveBeenCalledWith(KEY, expect.stringContaining('"inner"'), expect.anything());
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("gives a real failure of a background refresh to a request that waits on it, without reading again", async () => {
    const { ctx, background } = start();
    const { env, kv } = createEnv(null);
    kv.get.mockResolvedValueOnce(staleRaw);
    const refresh = createPendingRead();
    await expect(fetchRouteCached(env, ctx, KEY, refresh.fn, false, TTL)).resolves.toEqual(["stale"]);

    const waiting = Promise.allSettled([fetchRouteCached(env, ctx, KEY, refresh.fn, false, TTL)]);
    await flushPromises();
    expect(inflightWaitCount()).toBe(1);
    const failure = new Error("upstream unavailable");
    refresh.reject(failure);

    await expect(waiting).resolves.toEqual([{ status: "rejected", reason: failure }]);
    expect(refresh.fn).toHaveBeenCalledTimes(1);
    await Promise.all(background);
  });

  it("starts a background refresh again once the entry of an ended request is too old", async () => {
    const { ctx } = start();
    const { env } = createEnv(staleRaw);
    void fetchRouteCached(env, ctx, KEY, createPendingRead().fn, false, TTL);
    await flushPromises();

    const fn = jest.fn(async () => ["fresh"]);
    jest.spyOn(Date, "now").mockReturnValue(NOW + 10_000);
    await expect(fetchRouteCached(env, ctx, KEY, fn, false, TTL)).resolves.toEqual(["stale"]);
    expect(fn).not.toHaveBeenCalled();

    jest.spyOn(Date, "now").mockReturnValue(NOW + 10_001);
    await expect(fetchRouteCached(env, ctx, KEY, fn, false, TTL)).resolves.toEqual(["stale"]);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      "[io-watchdog] cache.inflight",
      expect.objectContaining({ phase: "evicted", inflightAgeMs: 10_001 }),
    );
  });
});

describe("fetchLazySourceCachedBatch", () => {
  const entries = [
    { key: "a", dataKey: "source::thing::v1::uid=a" },
    { key: "b", dataKey: "source::thing::v1::uid=b" },
  ];

  it("returns a full fresh hit without loading missing keys", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env, kv } = createKeyedEnv(
      new Map([
        ["source::thing::v1::uid=a", JSON.stringify({ _ver: 2, data: "cached-a", cachedAt: now - 1_000 })],
        ["source::thing::v1::uid=b", JSON.stringify({ _ver: 2, data: "cached-b", cachedAt: now - 1_000 })],
      ]),
    );
    const loadMissing = jest.fn(async () => new Map<string, string>());

    await expect(fetchLazySourceCachedBatch(env, entries, loadMissing, 60)).resolves.toEqual(
      new Map([
        ["a", "cached-a"],
        ["b", "cached-b"],
      ]),
    );

    expect(loadMissing).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("limits concurrent KV reads to 32 entries", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const manyEntries = Array.from({ length: 40 }, (_, index) => ({
      key: `key-${index}`,
      dataKey: `source::thing::v1::uid=key-${index}`,
    }));
    let activeReads = 0;
    let maxActiveReads = 0;
    const pendingReads: Array<() => void> = [];
    const kv = {
      get: jest.fn(
        (key: string) =>
          new Promise<string>((resolve) => {
            activeReads += 1;
            maxActiveReads = Math.max(maxActiveReads, activeReads);
            pendingReads.push(() => {
              activeReads -= 1;
              resolve(JSON.stringify({ _ver: 2, data: key, cachedAt: now }));
            });
          }),
      ),
      put: jest.fn(async () => undefined),
      delete: jest.fn(async () => undefined),
      list: jest.fn(async () => ({ keys: [], list_complete: true })),
    };
    const env = { KV_CACHE: kv } as unknown as CacheEnv;
    const loadMissing = jest.fn(async () => new Map<string, string>());

    const result = fetchLazySourceCachedBatch(env, manyEntries, loadMissing, 60);
    await flushPromises();

    expect(maxActiveReads).toBe(32);
    while (pendingReads.length > 0) {
      pendingReads.splice(0).forEach((resolve) => {
        resolve();
      });
      await flushPromises();
    }

    expect((await result).size).toBe(40);
    expect(loadMissing).not.toHaveBeenCalled();
  });

  it("loads and writes only missing batch keys", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env, kv } = createKeyedEnv(
      new Map([["source::thing::v1::uid=a", JSON.stringify({ _ver: 2, data: "cached-a", cachedAt: now - 1_000 })]]),
    );
    const loadMissing = jest.fn(async (missingKeys: string[]) => new Map(missingKeys.map((key) => [key, "loaded-b"])));

    await expect(fetchLazySourceCachedBatch(env, entries, loadMissing, 60)).resolves.toEqual(
      new Map([
        ["a", "cached-a"],
        ["b", "loaded-b"],
      ]),
    );

    expect(loadMissing).toHaveBeenCalledWith(["b"]);
    expect(kv.put).toHaveBeenCalledWith(
      "source::thing::v1::uid=b",
      JSON.stringify({ _ver: 2, data: "loaded-b", cachedAt: now }),
      { expirationTtl: SOURCE_CACHE_EXPIRATION_TTL },
    );
  });

  it("preserves loaded null values when another batch key is a cache hit", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env } = createKeyedEnv(
      new Map([["source::thing::v1::uid=a", JSON.stringify({ _ver: 2, data: "cached-a", cachedAt: now - 1_000 })]]),
    );
    const loadMissing = jest.fn(async (_missingKeys: string[]) => new Map<string, string | null>([["b", null]]));

    await expect(fetchLazySourceCachedBatch(env, entries, loadMissing, 60)).resolves.toEqual(
      new Map([
        ["a", "cached-a"],
        ["b", null],
      ]),
    );

    expect(loadMissing).toHaveBeenCalledWith(["b"]);
  });

  it("loads every key when all batch keys miss", async () => {
    const { env } = createKeyedEnv(new Map());
    const loadMissing = jest.fn(async (missingKeys: string[]) => new Map(missingKeys.map((key) => [key, key])));

    await expect(fetchLazySourceCachedBatch(env, entries, loadMissing, 60)).resolves.toEqual(
      new Map([
        ["a", "a"],
        ["b", "b"],
      ]),
    );

    expect(loadMissing).toHaveBeenCalledWith(["a", "b"]);
  });

  it("treats a per-key KV get timeout as a miss", async () => {
    jest.useFakeTimers();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);

    const kv = {
      get: jest.fn((key: string) =>
        key.endsWith("uid=a")
          ? new Promise<string | null>(() => undefined)
          : Promise.resolve(JSON.stringify({ _ver: 2, data: "cached-b", cachedAt: Date.now() })),
      ),
      put: jest.fn(async (_key: string, _value: string, _opts?: { expirationTtl?: number }) => undefined),
      delete: jest.fn(async (_key: string) => undefined),
      list: jest.fn(async (_opts?: { prefix?: string; cursor?: string }) => ({ keys: [], list_complete: true })),
    };
    const env = { KV_CACHE: kv } as unknown as CacheEnv;
    const loadMissing = jest.fn(async (_missingKeys: string[]) => new Map([["a", "loaded-a"]]));

    const result = fetchLazySourceCachedBatch(env, entries, loadMissing, 60);
    await flushPromises();
    await jest.advanceTimersByTimeAsync(2_000);

    await expect(result).resolves.toEqual(
      new Map([
        ["a", "loaded-a"],
        ["b", "cached-b"],
      ]),
    );
    expect(loadMissing).toHaveBeenCalledWith(["a"]);
    expect(console.error).toHaveBeenCalledWith(
      "[io-watchdog] timeout",
      expect.objectContaining({
        label: "kv.get",
        timeoutMs: 2_000,
      }),
    );
  });

  it("falls back to stale values when loading missing keys fails", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env, kv } = createKeyedEnv(
      new Map([["source::thing::v1::uid=a", JSON.stringify({ _ver: 2, data: "stale-a", cachedAt: now - 120_000 })]]),
    );
    const loadMissing = jest.fn(async () => {
      throw new Error("loader failed");
    });

    await expect(fetchLazySourceCachedBatch(env, [entries[0]], loadMissing, 60)).resolves.toEqual(
      new Map([["a", "stale-a"]]),
    );

    expect(kv.put).not.toHaveBeenCalled();
  });

  it("preserves stale null values when loading missing keys fails", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);

    const { env, kv } = createKeyedEnv(
      new Map([["source::thing::v1::uid=a", JSON.stringify({ _ver: 2, data: null, cachedAt: now - 120_000 })]]),
    );
    const loadMissing = jest.fn(async () => {
      throw new Error("loader failed");
    });

    await expect(fetchLazySourceCachedBatch(env, [entries[0]], loadMissing, 60)).resolves.toEqual(
      new Map([["a", null]]),
    );

    expect(kv.put).not.toHaveBeenCalled();
  });

  it("throws load failures when a missing key has no stale fallback", async () => {
    const { env } = createKeyedEnv(new Map());
    const loadMissing = jest.fn(async () => {
      throw new Error("loader failed");
    });

    await expect(fetchLazySourceCachedBatch(env, [entries[0]], loadMissing, 60)).rejects.toThrow("loader failed");
  });

  it("bypasses KV when DISABLE_CACHE is set", async () => {
    const { env, kv } = createKeyedEnv(new Map(), "true");
    const loadMissing = jest.fn(async (missingKeys: string[]) => new Map(missingKeys.map((key) => [key, key])));

    await expect(fetchLazySourceCachedBatch(env, entries, loadMissing, 60)).resolves.toEqual(
      new Map([
        ["a", "a"],
        ["b", "b"],
      ]),
    );

    expect(kv.get).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalled();
    expect(loadMissing).toHaveBeenCalledWith(["a", "b"]);
  });
});

describe("admin cache refresh scope", () => {
  const routeKey = "route::events::v4::list";

  function staleEnvelope(data: unknown, now: number) {
    return JSON.stringify({ _ver: 2, data, cachedAt: now - 1_900_000 });
  }

  it("rejects a failed forced refresh instead of serving the stale value", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const { env, kv } = createEnv(staleEnvelope(["stale-event"], now));
    const fn = async (): Promise<string[]> => {
      throw new Error("upstream unavailable");
    };

    await expect(fetchRouteCached(env, undefined, routeKey, fn, true)).resolves.toEqual(["stale-event"]);
    await expect(
      runInCacheRefreshScope(createCacheRefreshScope(), () => fetchRouteCached(env, undefined, routeKey, fn, true)),
    ).rejects.toThrow("upstream unavailable");
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("regenerates a key once per scope and shares it with later forced requests", async () => {
    const { env, kv } = createEnv(null);
    const scope = createCacheRefreshScope();
    const fn = jest.fn(async () => ["fresh-event"]);

    const first = await runInCacheRefreshScope(scope, () => fetchRouteCached(env, undefined, routeKey, fn, true));
    const second = await runInCacheRefreshScope(scope, () => fetchRouteCached(env, undefined, routeKey, fn, true));

    expect(first).toEqual(["fresh-event"]);
    expect(second).toBe(first);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(kv.put).toHaveBeenCalledTimes(1);

    await runInCacheRefreshScope(createCacheRefreshScope(), () => fetchRouteCached(env, undefined, routeKey, fn, true));
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("retries a key whose earlier forced refresh failed in the same scope", async () => {
    const { env } = createEnv(null);
    const scope = createCacheRefreshScope();
    const fn = jest
      .fn<() => Promise<string[]>>()
      .mockRejectedValueOnce(new Error("upstream unavailable"))
      .mockResolvedValueOnce(["fresh-event"]);

    await expect(
      runInCacheRefreshScope(scope, () => fetchRouteCached(env, undefined, routeKey, fn, true)),
    ).rejects.toThrow("upstream unavailable");
    await expect(
      runInCacheRefreshScope(scope, () => fetchRouteCached(env, undefined, routeKey, fn, true)),
    ).resolves.toEqual(["fresh-event"]);
  });

  it("gives regenerations inside the scope the job deadline", async () => {
    jest.useFakeTimers();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const { env, kv } = createEnv(null);
    const fn = jest.fn(
      () =>
        new Promise<string[]>((resolve) => {
          setTimeout(() => resolve(["slow-future"]), 10_000);
        }),
    );

    const result = runInCacheRefreshScope(createCacheRefreshScope(), () =>
      fetchRouteCached(env, undefined, "route::futures::v5::all", fn, true),
    );
    await jest.advanceTimersByTimeAsync(10_000);

    await expect(result).resolves.toEqual(["slow-future"]);
    expect(kv.put).toHaveBeenCalledTimes(1);
  });

  it("rejects a failed forced batch load instead of serving stale values", async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, "now").mockReturnValue(now);
    const entry = { key: "a", dataKey: "source::thing::v1::uid=a" };
    const { env } = createKeyedEnv(new Map([[entry.dataKey, staleEnvelope("stale-a", now)]]));
    const loadMissing = async (): Promise<Map<string, string>> => {
      throw new Error("loader failed");
    };

    await expect(fetchLazySourceCachedBatch(env, [entry], loadMissing, 60, true)).resolves.toEqual(
      new Map([["a", "stale-a"]]),
    );
    await expect(
      runInCacheRefreshScope(createCacheRefreshScope(), () =>
        fetchLazySourceCachedBatch(env, [entry], loadMissing, 60, true),
      ),
    ).rejects.toThrow("loader failed");
  });

  it("rejects a forced refresh whose KV write fails, and only that one", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const { env, kv } = createEnv(null);
    kv.put.mockRejectedValue(new Error("KV PUT failed: 500"));
    const fn = jest.fn(async () => ["fresh-event"]);

    await expect(fetchRouteCached(env, undefined, routeKey, fn, true)).resolves.toEqual(["fresh-event"]);
    await expect(
      runInCacheRefreshScope(createCacheRefreshScope(), () => fetchRouteCached(env, undefined, routeKey, fn, false)),
    ).resolves.toEqual(["fresh-event"]);
    await expect(
      runInCacheRefreshScope(createCacheRefreshScope(), () => fetchRouteCached(env, undefined, routeKey, fn, true)),
    ).rejects.toThrow(`KV write failed: ${routeKey}`);
  });

  it("returns a forced source value outside the scope when only its KV write fails", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const { env, kv } = createEnv(null);
    kv.put.mockRejectedValue(new Error("KV PUT failed: 500"));

    await expect(
      fetchSourceCached(env, "source::student::v1::all", async () => ["fresh-student"], true, {
        rejectOnForcedRefresh: true,
      }),
    ).resolves.toEqual(["fresh-student"]);
    expect(kv.put).toHaveBeenCalledTimes(1);
  });

  it("rejects a forced refresh whose KV write the open circuit skipped", async () => {
    jest.useFakeTimers();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const { env, kv } = createEnv(null);
    kv.get.mockImplementation(() => never<string | null>());
    kv.put.mockImplementation(() => never<undefined>());
    const scope = createCacheRefreshScope();
    const fn = jest.fn(async () => ["fresh-event"]);

    const first = runInCacheRefreshScope(scope, () =>
      fetchRouteCached(env, undefined, "route::futures::v5::all", fn, true),
    );
    const firstRejection = expect(first).rejects.toThrow("KV write failed: route::futures::v5::all");
    await jest.advanceTimersByTimeAsync(4_000);
    await firstRejection;

    // The read is the third timeout in a row and opens the circuit before the write.
    kv.put.mockClear();
    const second = runInCacheRefreshScope(scope, () => fetchRouteCached(env, undefined, routeKey, fn, true));
    const secondRejection = expect(second).rejects.toThrow(
      `KV write skipped while the KV circuit is open: ${routeKey}`,
    );
    await jest.advanceTimersByTimeAsync(2_000);
    await secondRejection;
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("rejects a forced batch load whose KV write fails", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const entry = { key: "a", dataKey: "source::thing::v1::uid=a" };
    const { env, kv } = createKeyedEnv(new Map());
    kv.put.mockRejectedValue(new Error("KV PUT failed: 500"));
    const loadMissing = async () => new Map([["a", "fresh-a"]]);

    await expect(fetchLazySourceCachedBatch(env, [entry], loadMissing, 60, true)).resolves.toEqual(
      new Map([["a", "fresh-a"]]),
    );
    await expect(
      runInCacheRefreshScope(createCacheRefreshScope(), () =>
        fetchLazySourceCachedBatch(env, [entry], loadMissing, 60, true),
      ),
    ).rejects.toThrow(`KV write failed: ${entry.dataKey}`);
  });
});

describe("KV timeout circuit", () => {
  const timeoutMs = 2_000;
  const cooldownMs = 15_000;
  const freshTtl = 60 * 30;

  // `isKvCacheWindowFresh` is one KV read and `markKvCacheWindow` one KV write, so each call is exactly one operation.
  const read = (env: CacheEnv, key = "marker") => isKvCacheWindowFresh(env, key, freshTtl);
  const write = (env: CacheEnv, key = "marker") => markKvCacheWindow(env, key);

  async function timeOut(operation: Promise<unknown>) {
    await jest.advanceTimersByTimeAsync(timeoutMs);
    await operation;
  }

  const circuitOpenCount = () => loggedContexts("error", "[cache] kv.circuit_open").length;

  beforeEach(() => {
    jest.useFakeTimers();
    silenceConsole();
  });

  it("keeps using KV after a single read timeout", async () => {
    const { env, kv } = createEnv(null);
    kv.get.mockImplementationOnce(() => never<string | null>());
    await timeOut(read(env));

    kv.get.mockResolvedValueOnce(envelope(["stored-student"]));
    const fn = jest.fn(async () => ["regenerated-student"]);

    await expect(fetchCached(env, "students", fn, freshTtl)).resolves.toEqual(["stored-student"]);
    expect(fn).not.toHaveBeenCalled();
    expect(circuitOpenCount()).toBe(0);
  });

  it("counts reads that were waiting together as one timeout", async () => {
    const { env, kv } = createEnv(null);
    kv.get.mockImplementation(() => never<string | null>());

    // The second half starts a second later, but still before the first timeout.
    const first = Array.from({ length: 20 }, (_, index) => read(env, `first-${index}`));
    await jest.advanceTimersByTimeAsync(1_000);
    const second = Array.from({ length: 20 }, (_, index) => read(env, `second-${index}`));
    await jest.advanceTimersByTimeAsync(timeoutMs);
    await Promise.all([...first, ...second]);
    expect(loggedContexts("error", "[io-watchdog] timeout")).toHaveLength(40);
    expect(circuitOpenCount()).toBe(0);

    // They were one timeout, so the circuit opens on the second one after them.
    await timeOut(read(env));
    expect(circuitOpenCount()).toBe(0);
    await timeOut(read(env));
    expect(circuitOpenCount()).toBe(1);
  });

  it("opens after three timeouts in a row and skips KV for the cooldown", async () => {
    const { env, kv } = createEnv(null);
    kv.get.mockImplementation(() => never<string | null>());
    await timeOut(read(env));
    await timeOut(read(env));
    expect(circuitOpenCount()).toBe(0);
    await timeOut(read(env));
    expect(circuitOpenCount()).toBe(1);

    kv.get.mockClear();
    await read(env);
    await jest.advanceTimersByTimeAsync(cooldownMs - 1);
    await read(env);
    await write(env);
    expect(kv.get).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalled();

    // The count starts at zero again once the circuit has closed.
    await jest.advanceTimersByTimeAsync(1);
    await timeOut(read(env));
    await timeOut(read(env));
    expect(kv.get).toHaveBeenCalledTimes(2);
    expect(loggedContexts("warn", "[cache] kv.circuit_closed")).toEqual([
      expect.objectContaining({ reason: "kv.get", skippedOperations: 3 }),
    ]);
    expect(circuitOpenCount()).toBe(1);
    await timeOut(read(env));
    expect(circuitOpenCount()).toBe(2);
  });

  it.each([
    ["a read with a value", async (env: CacheEnv) => expect(await read(env)).toBe(true), () => envelope(true)],
    ["a read without a value", async (env: CacheEnv) => expect(await read(env)).toBe(false), () => null],
    ["a write", (env: CacheEnv) => write(env), () => null],
  ])("starts counting again after %s", async (_name, succeed, stored) => {
    const { env, kv } = createEnv(null);
    const hangOnce = () => kv.get.mockImplementationOnce(() => never<string | null>());

    hangOnce();
    await timeOut(read(env));
    hangOnce();
    await timeOut(read(env));
    kv.get.mockResolvedValueOnce(stored());
    await succeed(env);
    kv.get.mockReset();

    kv.get.mockImplementation(() => never<string | null>());
    await timeOut(read(env));
    await timeOut(read(env));
    expect(circuitOpenCount()).toBe(0);
    await timeOut(read(env));
    expect(circuitOpenCount()).toBe(1);
  });

  it("does not count the rest of a counted group after a success", async () => {
    const { env, kv } = createEnv(null);
    kv.get.mockImplementation(() => never<string | null>());

    const first = read(env);
    await jest.advanceTimersByTimeAsync(1_000);
    const second = read(env);
    await jest.advanceTimersByTimeAsync(1_000);
    await first;
    await write(env);
    await jest.advanceTimersByTimeAsync(1_000);
    await second;

    await timeOut(read(env));
    await timeOut(read(env));
    expect(circuitOpenCount()).toBe(0);
  });

  it("does not take an answer after the time limit for a success", async () => {
    const { env, kv } = createEnv(null);
    kv.get.mockImplementation(
      () =>
        new Promise<string | null>((resolve) => {
          setTimeout(() => resolve(envelope(true)), timeoutMs + 500);
        }),
    );

    for (let i = 0; i < 3; i += 1) {
      expect(circuitOpenCount()).toBe(0);
      const late = read(env);
      // 500ms longer than the time limit, so the answer arrives before the next read starts.
      await jest.advanceTimersByTimeAsync(timeoutMs + 500);
      await expect(late).resolves.toBe(false);
    }
    expect(circuitOpenCount()).toBe(1);
  });

  it("keeps the count when a KV error that is not a timeout comes between", async () => {
    const { env, kv } = createEnv(null);
    kv.get.mockImplementation(() => never<string | null>());

    await timeOut(read(env));
    await timeOut(read(env));
    kv.get.mockRejectedValueOnce(new Error("KV GET failed: 500"));
    await read(env);
    expect(circuitOpenCount()).toBe(0);
    await timeOut(read(env));
    expect(circuitOpenCount()).toBe(1);
  });

  it("starts the cooldown over when an operation that was waiting times out after the circuit opened", async () => {
    const { env, kv } = createEnv(null);
    kv.get.mockImplementation(() => never<string | null>());

    await timeOut(read(env));
    await timeOut(read(env));
    const third = read(env);
    await jest.advanceTimersByTimeAsync(1_000);
    const waiting = read(env);
    await jest.advanceTimersByTimeAsync(1_000);
    await third;
    expect(circuitOpenCount()).toBe(1);
    await jest.advanceTimersByTimeAsync(1_000);
    await waiting;
    expect(circuitOpenCount()).toBe(1);

    kv.get.mockReset();
    kv.get.mockResolvedValue(envelope(true));
    await jest.advanceTimersByTimeAsync(cooldownMs - 1);
    await expect(read(env)).resolves.toBe(false);
    expect(kv.get).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    await expect(read(env)).resolves.toBe(true);
  });

  describe("while reads and writes both hang", () => {
    function createHangingEnv() {
      const { env, kv } = createEnv(null);
      kv.get.mockImplementation(() => never<string | null>());
      kv.put.mockImplementation(() => never<undefined>());
      return { env, kv };
    }

    const loadAfter = <T>(ms: number, data: T) =>
      jest.fn(
        () =>
          new Promise<T>((resolve) => {
            setTimeout(() => resolve(data), ms);
          }),
      );

    it("finishes a cached read inside another one before the outer deadline", async () => {
      const { env } = createHangingEnv();
      const load = loadAfter(1_250, ["raid"]);
      const result = fetchRouteCached(env, undefined, "route::navigation-bar::v6::raw", () =>
        fetchSourceCached(env, "source::raid-schedule::v1::region=gl", load),
      );
      const settled = expect(result).resolves.toEqual(["raid"]);

      // The outer read, the inner read and the load. No write is waited for.
      await jest.advanceTimersByTimeAsync(2_000 + 2_000 + 1_250);
      await settled;
    });

    it("shares one slow regeneration between callers", async () => {
      const { env } = createHangingEnv();
      const load = loadAfter(3_000, ["item"]);
      const first = fetchSourceCached(env, "source::student-favorite-item::v1::all", load);
      await jest.advanceTimersByTimeAsync(100);
      const second = fetchSourceCached(env, "source::student-favorite-item::v1::all", load);
      await jest.advanceTimersByTimeAsync(4_900);

      await expect(Promise.all([first, second])).resolves.toEqual([["item"], ["item"]]);
      expect(load).toHaveBeenCalledTimes(1);
    });
  });

  it("writes only the batch values whose read did not time out, unless the refresh is forced", async () => {
    const entries = ["a", "b"].map((key) => ({ key, dataKey: `source::thing::v1::uid=${key}` }));
    const { env, kv } = createEnv(null);
    kv.get.mockImplementation((key: string) =>
      key.endsWith("uid=a") ? never<string | null>() : Promise.resolve(null),
    );
    const load = async (keys: string[]) => new Map(keys.map((key) => [key, `loaded-${key}`]));
    const loaded = new Map([
      ["a", "loaded-a"],
      ["b", "loaded-b"],
    ]);
    const writtenKeys = () => kv.put.mock.calls.map(([key]) => key);

    const ordinary = fetchLazySourceCachedBatch(env, entries, load, 60);
    await jest.advanceTimersByTimeAsync(timeoutMs);
    await expect(ordinary).resolves.toEqual(loaded);
    expect(writtenKeys()).toEqual([entries[1].dataKey]);

    kv.put.mockClear();
    const forced = fetchLazySourceCachedBatch(env, entries, load, 60, true);
    await jest.advanceTimersByTimeAsync(timeoutMs);
    await expect(forced).resolves.toEqual(loaded);
    expect(writtenKeys()).toEqual(entries.map(({ dataKey }) => dataKey));
  });

  it("counts write timeouts by the same rules", async () => {
    const { env, kv } = createEnv(null);
    kv.put.mockImplementation(() => never<undefined>());

    await timeOut(Promise.all([write(env, "a"), write(env, "b"), write(env, "c")]));
    await timeOut(write(env));
    await read(env);
    await timeOut(write(env));
    await timeOut(write(env));
    expect(circuitOpenCount()).toBe(0);

    await timeOut(write(env));
    expect(loggedContexts("error", "[cache] kv.circuit_open")).toEqual([
      expect.objectContaining({ reason: "kv.put", cooldownMs }),
    ]);
  });

  it("counts the values that were not saved because KV did not answer", async () => {
    const { env, kv } = createEnv(null);
    const fetchStudents = () => fetchCached(env, "students", async () => ["student"], freshTtl);
    expect(getLostKvWriteCount(env)).toBe(0);

    await fetchStudents();
    kv.put.mockRejectedValueOnce(new Error("KV PUT failed: 500"));
    await fetchStudents();
    expect(getLostKvWriteCount(env)).toBe(0);

    kv.put.mockImplementationOnce(() => never<undefined>());
    await timeOut(fetchStudents());
    expect(getLostKvWriteCount(env)).toBe(1);

    kv.get.mockImplementation(() => never<string | null>());
    await timeOut(fetchStudents());
    expect(getLostKvWriteCount(env)).toBe(2);

    // The third timeout in a row opens the circuit, which skips the next write.
    await timeOut(read(env));
    expect(circuitOpenCount()).toBe(1);
    await fetchStudents();
    expect(getLostKvWriteCount(env)).toBe(3);
  });

  it("logs only the category and name of the key on a timeout", async () => {
    const { env, kv } = createEnv(null);
    env.CACHE_KEY_PREFIX = "preview:some-branch";
    kv.get.mockImplementation(() => never<string | null>());
    kv.put.mockImplementation(() => never<undefined>());

    await timeOut(read(env, cacheKey("route", "student-page", 1, cacheQuery({ query: "detail", uid: "10000" }))));
    await timeOut(write(env, cacheKey("route", "user-pickup-record-count", 1, "987654")));
    // Not built by `cacheKey`, so no part of it is known to be safe.
    await timeOut(read(env, "feed::sensei-name"));

    const logs = loggedContexts("error", "[io-watchdog] timeout");
    expect(logs).toEqual([
      expect.objectContaining({ label: "kv.get", timeoutMs, cacheName: "route::student-page" }),
      expect.objectContaining({ label: "kv.put", timeoutMs, cacheName: "route::user-pickup-record-count" }),
      expect.objectContaining({ label: "kv.get", timeoutMs, cacheName: undefined }),
    ]);
    const output = JSON.stringify(logs);
    for (const secret of ["10000", "detail", "987654", "sensei-name", "some-branch"]) {
      expect(output).not.toContain(secret);
    }
  });
});
