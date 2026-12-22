import type { Defense } from "~/graphql/graphql";
import type { RaidType } from "~/models/content.d";
import { createProtobufRootCache, fetchProtobuf, RANK_API_BASE_URL } from "./base";

export const SCORE_DISTRIBUTION_PROTO_SCHEMA = `
syntax = "proto3";

package ranks;

message ScoreDistributionResponse {
  repeated Bin bins = 1;
  int64 total_count = 2;
  int64 min_score = 3;
  int64 max_score = 4;
}

message Bin {
  int64 lo = 1;
  int64 hi = 2;
  int64 count = 3;
}
`;

const getScoreDistributionProtobufRoot = createProtobufRootCache();

// The API takes at most this many bins per request.
export const SCORE_DISTRIBUTION_MAX_BINS = 200;

export type ServerScoreDistributionResponse = {
  bins: { lo: string | number; hi: string | number; count: string | number }[];
  totalCount: string | number;
  minScore: string | number;
  maxScore: string | number;
};

export type ScoreDistribution = {
  // Half-open score ranges [lo, hi).
  bins: { lo: number; hi: number; count: number }[];
  totalCount: number;
  minScore: number;
  maxScore: number;
};

export type FetchScoreDistributionParams = {
  raidType: RaidType;
  season: number;
  defenseType: Defense;
  // Strictly ascending whole-number score bounds; bin i is [bounds[i], bounds[i + 1]).
  bounds: number[];
  signal?: AbortSignal;
};

// Why a score-distribution request failed. "request": the bounds break the API's contract, so the request is not sent
// (a bug in the caller, which retrying cannot fix). "invalid-response": the response does not hold exactly the bins
// asked for, so its counts cannot be placed on the bars. "unavailable": the request, its body, or its decoding failed.
export type ScoreDistributionErrorKind = "request" | "invalid-response" | "unavailable";

export class ScoreDistributionError extends Error {
  constructor(
    readonly kind: ScoreDistributionErrorKind,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ScoreDistributionError";
  }
}

// The bounds one request may carry: at least one bin, at most SCORE_DISTRIBUTION_MAX_BINS, whole numbers ascending.
export function scoreDistributionBoundsError(bounds: number[]): string | null {
  if (bounds.length < 2) {
    return "at least two bounds are needed";
  }
  if (bounds.length - 1 > SCORE_DISTRIBUTION_MAX_BINS) {
    return `${bounds.length - 1} bins exceed the limit of ${SCORE_DISTRIBUTION_MAX_BINS}`;
  }
  for (const [index, bound] of bounds.entries()) {
    if (!Number.isSafeInteger(bound) || bound < 0) {
      return `bound ${index} is not a whole score`;
    }
    if (index > 0 && bound <= bounds[index - 1]) {
      return `bound ${index} is not above the previous one`;
    }
  }
  return null;
}

function toCount(value: string | number): number | null {
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}

// The API answers with one bin per pair of bounds, in order, empty bins included. Anything else is rejected rather
// than read as zero records.
export function convertScoreDistribution(
  bounds: number[],
  response: ServerScoreDistributionResponse,
): ScoreDistribution {
  if (response.bins.length !== bounds.length - 1) {
    throw new ScoreDistributionError(
      "invalid-response",
      `expected ${bounds.length - 1} bins, received ${response.bins.length}`,
    );
  }
  const bins = response.bins.map((bin, index) => {
    const lo = Number(bin.lo);
    const hi = Number(bin.hi);
    const count = toCount(bin.count);
    if (lo !== bounds[index] || hi !== bounds[index + 1] || count === null) {
      throw new ScoreDistributionError("invalid-response", `bin ${index} does not match the requested bounds`);
    }
    return { lo, hi, count };
  });
  const totalCount = toCount(response.totalCount);
  if (totalCount === null) {
    throw new ScoreDistributionError("invalid-response", "total count is not a count");
  }
  return { bins, totalCount, minScore: Number(response.minScore), maxScore: Number(response.maxScore) };
}

export async function fetchScoreDistribution(params: FetchScoreDistributionParams): Promise<ScoreDistribution> {
  const boundsError = scoreDistributionBoundsError(params.bounds);
  if (boundsError) {
    throw new ScoreDistributionError("request", boundsError);
  }
  const queryParams = new URLSearchParams({
    raidType: params.raidType,
    season: params.season.toString(),
    defenseType: params.defenseType,
    bounds: params.bounds.join(","),
  });

  let response: ServerScoreDistributionResponse;
  try {
    response = await fetchProtobuf<ServerScoreDistributionResponse>({
      url: `${RANK_API_BASE_URL}/v1/score-distribution?${queryParams.toString()}`,
      method: "GET",
      schema: SCORE_DISTRIBUTION_PROTO_SCHEMA,
      messageType: "ranks.ScoreDistributionResponse",
      getRoot: getScoreDistributionProtobufRoot,
      signal: params.signal,
    });
  } catch (error) {
    // An abort stays an abort, so the caller can tell it from a failure.
    if (params.signal?.aborted) {
      throw error;
    }
    throw new ScoreDistributionError("unavailable", "score distribution request failed", { cause: error });
  }
  return convertScoreDistribution(params.bounds, response);
}
