import { afterEach, describe, expect, it, jest } from "@jest/globals";
import protobuf from "protobufjs";
import { Defense } from "~/graphql/graphql";
import {
  fetchScoreDistribution,
  SCORE_DISTRIBUTION_MAX_BINS,
  SCORE_DISTRIBUTION_PROTO_SCHEMA,
  ScoreDistributionError,
  scoreDistributionBoundsError,
} from "~/lib/ranks/score-distribution";

const responseType = protobuf.parse(SCORE_DISTRIBUTION_PROTO_SCHEMA).root.lookupType("ranks.ScoreDistributionResponse");

type Bin = { lo: number; hi: number; count: number };

function encode(bins: Bin[], totalCount = 20000): ArrayBuffer {
  const encoded = responseType
    .encode(
      responseType.create({
        bins: bins.map((bin) => ({ lo: String(bin.lo), hi: String(bin.hi), count: String(bin.count) })),
        totalCount: String(totalCount),
        minScore: "40044320",
        maxScore: "52926025",
      }),
    )
    .finish();
  const bytes = Uint8Array.from(encoded);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function binsOf(bounds: number[], counts: number[]): Bin[] {
  return bounds.slice(0, -1).map((lo, index) => ({ lo, hi: bounds[index + 1], count: counts[index] ?? 0 }));
}

function mockFetch(body: ArrayBuffer, init: ResponseInit = {}) {
  return jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(body, { headers: { "Content-Type": "application/x-protobuf" }, ...init }));
}

const params = { raidType: "total_assault" as const, season: 92, defenseType: Defense.Special };

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected a rejection");
}

describe("fetchScoreDistribution", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("asks for the given bounds and returns one bin per pair, empty bins included", async () => {
    const bounds = [40048000, 40050400, 40052800, 52926026];
    const fetchSpy = mockFetch(encode(binsOf(bounds, [5129, 0, 5865]), 20000));

    const result = await fetchScoreDistribution({ ...params, bounds });

    const url = new URL(String(fetchSpy.mock.calls[0][0]));
    expect(url.pathname).toBe("/v1/score-distribution");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      raidType: "total_assault",
      season: "92",
      defenseType: Defense.Special,
      bounds: bounds.join(","),
    });
    expect(result.bins).toEqual(binsOf(bounds, [5129, 0, 5865]));
    expect(result.totalCount).toBe(20000);
  });

  it("sends a request of exactly the API's bin limit", async () => {
    const bounds = Array.from({ length: SCORE_DISTRIBUTION_MAX_BINS + 1 }, (_, index) => 40_000_000 + index * 240);
    mockFetch(encode(binsOf(bounds, [])));

    const result = await fetchScoreDistribution({ ...params, bounds });

    expect(result.bins).toHaveLength(SCORE_DISTRIBUTION_MAX_BINS);
  });

  it.each([
    ["more bins than the API takes", Array.from({ length: SCORE_DISTRIBUTION_MAX_BINS + 2 }, (_, index) => index * 10)],
    ["a single bound", [40048000]],
    ["bounds out of order", [40050400, 40048000]],
    ["a repeated bound", [40048000, 40048000, 40050400]],
    ["a fractional bound", [40048000.5, 40050400]],
  ])("refuses %s without sending it", async (_label, bounds) => {
    const fetchSpy = jest.spyOn(globalThis, "fetch");

    const error = await rejectionOf(fetchScoreDistribution({ ...params, bounds }));

    expect(error).toBeInstanceOf(ScoreDistributionError);
    expect((error as ScoreDistributionError).kind).toBe("request");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("reports an HTTP failure as unavailable", async () => {
    mockFetch(new ArrayBuffer(0), { status: 503, statusText: "Service Unavailable" });

    const error = await rejectionOf(fetchScoreDistribution({ ...params, bounds: [40048000, 40050400] }));

    expect(error).toBeInstanceOf(ScoreDistributionError);
    expect((error as ScoreDistributionError).kind).toBe("unavailable");
  });

  it("reports a network failure as unavailable", async () => {
    jest.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await rejectionOf(fetchScoreDistribution({ ...params, bounds: [40048000, 40050400] }));

    expect((error as ScoreDistributionError).kind).toBe("unavailable");
  });

  it("rejects a response that leaves out a bin instead of reading it as zero records", async () => {
    const bounds = [40048000, 40050400, 40052800];
    mockFetch(encode(binsOf(bounds, [5129]).slice(0, 1)));

    const error = await rejectionOf(fetchScoreDistribution({ ...params, bounds }));

    expect((error as ScoreDistributionError).kind).toBe("invalid-response");
  });

  it("rejects a response whose bins are not the requested ones", async () => {
    const bounds = [40048000, 40050400, 40052800];
    mockFetch(
      encode([
        { lo: 40048000, hi: 40049200, count: 10 },
        { lo: 40049200, hi: 40052800, count: 20 },
      ]),
    );

    const error = await rejectionOf(fetchScoreDistribution({ ...params, bounds }));

    expect((error as ScoreDistributionError).kind).toBe("invalid-response");
  });

  it("passes an abort through unchanged, so the caller does not count it as a failure", async () => {
    const controller = new AbortController();
    jest.spyOn(globalThis, "fetch").mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );

    const pending = rejectionOf(
      fetchScoreDistribution({ ...params, bounds: [40048000, 40050400], signal: controller.signal }),
    );
    controller.abort();
    const error = await pending;

    expect(error).not.toBeInstanceOf(ScoreDistributionError);
  });
});

describe("scoreDistributionBoundsError", () => {
  it("accepts whole ascending bounds up to the bin limit", () => {
    expect(scoreDistributionBoundsError([1, 2])).toBeNull();
    expect(
      scoreDistributionBoundsError(Array.from({ length: SCORE_DISTRIBUTION_MAX_BINS + 1 }, (_, i) => i)),
    ).toBeNull();
    expect(
      scoreDistributionBoundsError(Array.from({ length: SCORE_DISTRIBUTION_MAX_BINS + 2 }, (_, i) => i)),
    ).not.toBeNull();
  });
});
