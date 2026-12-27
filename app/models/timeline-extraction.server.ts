import {
  attachTimelineSourceVideo,
  claimTimelineExtraction,
  completeTimelineExtraction,
  copyTimelineSourceVideo,
  failTimelineExtraction,
  listTimelineExtractions,
  readTimelineExtraction,
  readTimelineSourceVideo,
  readVideoRaidType,
  releaseTimelineExtraction,
  removeTimelineSourceVideo,
  requestTimelineExtraction,
  type TimelineExtractionCast as SdkCast,
  type TimelineExtractionErrorCode as SdkErrorCode,
  type TimelineExtraction as SdkExtraction,
  type TimelineExtractionParty as SdkParty,
  type TimelineExtractionProgress as SdkProgress,
  type TimelineExtractionRaid as SdkRaid,
  type TimelineExtractionResult as SdkResult,
  type TimelineExtractionStage as SdkStage,
  type TimelineExtractionStatus as SdkStatus,
  type TimelineExtractionSummary as SdkSummary,
  type TimelineExtractionVideo as SdkVideo,
  type SqlQuery,
  saveTimelineExtractionProgress,
  TIMELINE_EXTRACTION_MAX_ATTEMPTS,
} from "@dtrippers/mollulog-sdk";
import { nanoid } from "nanoid/non-secure";
import type {
  TimelineExtraction,
  TimelineExtractionCast,
  TimelineExtractionErrorCode,
  TimelineExtractionParty,
  TimelineExtractionProgress,
  TimelineExtractionRaid,
  TimelineExtractionResult,
  TimelineExtractionStage,
  TimelineExtractionStatus,
  TimelineExtractionSummary,
  TimelineExtractionVideo,
} from "~/domain/timeline-extraction";
import type { UtcIsoString } from "~/lib/date-time";
import { createPostgresClient, type PostgresClientFactory, withPostgresClient } from "~/lib/postgres.server";

// The screens hold their own copies of the data layer's types. This fails the type check when a copy differs.
type Same<A, B> = [A, keyof A] extends [B, keyof B] ? ([B, keyof B] extends [A, keyof A] ? true : false) : false;
type Expect<T extends true> = T;
export type TimelineExtractionTypesMatch = [
  Expect<Same<TimelineExtractionStage, SdkStage>>,
  Expect<Same<TimelineExtractionStatus, SdkStatus>>,
  Expect<Same<TimelineExtractionErrorCode, SdkErrorCode>>,
  Expect<Same<TimelineExtractionCast, SdkCast>>,
  Expect<Same<TimelineExtractionParty, SdkParty>>,
  Expect<Same<TimelineExtractionParty["units"][number], SdkParty["units"][number]>>,
  Expect<Same<TimelineExtractionProgress, SdkProgress>>,
  Expect<Same<TimelineExtractionResult, SdkResult>>,
  Expect<Same<TimelineExtractionVideo, SdkVideo>>,
  Expect<Same<TimelineExtractionRaid, SdkRaid>>,
  Expect<Same<TimelineExtraction, SdkExtraction>>,
  Expect<Same<TimelineExtractionSummary, SdkSummary>>,
];

export type TimelineExtractionOptions = {
  ctx?: ExecutionContext;
  createClient?: PostgresClientFactory;
};

type DatabaseEnv = Pick<Env, "HYPERDRIVE">;

// Runs one of the data layer's operations on one client.
async function run<T>(
  env: DatabaseEnv,
  operationName: string,
  operation: (query: SqlQuery) => Promise<T>,
  { ctx, createClient = createPostgresClient }: TimelineExtractionOptions = {},
): Promise<T> {
  return withPostgresClient(
    env,
    async (client) => {
      const query: SqlQuery = async (text, params) => (await client.query(text, [...params])).rows;
      const execute = () => operation(query);
      return ctx ? ctx.tracing.enterSpan(`timeline_extraction.${operationName}`, execute) : execute();
    },
    createClient,
    ctx,
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The account
// ---------------------------------------------------------------------------------------------------------------------

/** With `inProgress`, nothing was queued: the uid is the account's other extraction that has not ended. */
export async function requestExtraction(
  env: DatabaseEnv,
  input: { senseiId: number; video: TimelineExtractionVideo },
  options?: TimelineExtractionOptions,
): Promise<{ uid: string; inProgress: boolean }> {
  return run(
    env,
    "request",
    (query) => requestTimelineExtraction(query, { ...input, uid: nanoid(12), requestUid: nanoid(12) }),
    options,
  );
}

/** An extraction the account asked for, or null. */
export async function readExtraction(
  env: DatabaseEnv,
  input: { senseiId: number; uid: string },
  options?: TimelineExtractionOptions,
): Promise<TimelineExtraction | null> {
  return run(env, "read", (query) => readTimelineExtraction(query, input), options);
}

/** The raid type the video collection has of a video, or null. */
export async function readRaidTypeOfVideo(
  env: DatabaseEnv,
  youtubeId: string,
  options?: TimelineExtractionOptions,
): Promise<string | null> {
  return run(env, "read_raid_type", (query) => readVideoRaidType(query, youtubeId), options);
}

export async function listExtractions(
  env: DatabaseEnv,
  input: { senseiId: number; since: UtcIsoString },
  options?: TimelineExtractionOptions,
): Promise<TimelineExtractionSummary[]> {
  return run(env, "list", (query) => listTimelineExtractions(query, input), options);
}

// ---------------------------------------------------------------------------------------------------------------------
// The worker
// ---------------------------------------------------------------------------------------------------------------------

export const TIMELINE_EXTRACTION_LEASE_SECONDS = 180;
export const TIMELINE_EXTRACTION_KEPT_DAYS = 30;

export async function claimExtraction(
  env: DatabaseEnv,
  now: Date,
  options?: TimelineExtractionOptions,
): Promise<{ uid: string; youtubeId: string; attempt: number; leaseToken: string } | null> {
  const leaseToken = crypto.randomUUID();
  const purgeBefore = new Date(now.getTime() - TIMELINE_EXTRACTION_KEPT_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const task = await run(
    env,
    "claim",
    (query) =>
      claimTimelineExtraction(query, {
        leaseToken,
        leaseSeconds: TIMELINE_EXTRACTION_LEASE_SECONDS,
        maxAttempts: TIMELINE_EXTRACTION_MAX_ATTEMPTS,
        purgeBefore,
      }),
    options,
  );
  return task && { ...task, leaseToken };
}

/** False when the lease is not the worker's any more, here and in the writes below. */
export async function saveExtractionProgress(
  env: DatabaseEnv,
  input: {
    uid: string;
    leaseToken: string;
    progress: TimelineExtractionProgress;
    frame: string | null;
    video?: { youtubeId?: string; title: string | null; channelTitle: string | null };
  },
  options?: TimelineExtractionOptions,
): Promise<boolean> {
  return run(
    env,
    "save_progress",
    (query) => saveTimelineExtractionProgress(query, { ...input, leaseSeconds: TIMELINE_EXTRACTION_LEASE_SECONDS }),
    options,
  );
}

export async function completeExtraction(
  env: DatabaseEnv,
  input: { uid: string; leaseToken: string; result: TimelineExtractionResult },
  options?: TimelineExtractionOptions,
): Promise<boolean> {
  return run(env, "complete", (query) => completeTimelineExtraction(query, input), options);
}

export async function failExtraction(
  env: DatabaseEnv,
  input: { uid: string; leaseToken: string; errorCode: TimelineExtractionErrorCode; retry: boolean },
  options?: TimelineExtractionOptions,
): Promise<boolean> {
  return run(env, "fail", (query) => failTimelineExtraction(query, input), options);
}

export async function releaseExtraction(
  env: DatabaseEnv,
  input: { uid: string; leaseToken: string },
  options?: TimelineExtractionOptions,
): Promise<boolean> {
  return run(env, "release", (query) => releaseTimelineExtraction(query, input), options);
}

// ---------------------------------------------------------------------------------------------------------------------
// The video a timeline was extracted from
// ---------------------------------------------------------------------------------------------------------------------

/** Records it from the account's own extraction. The caller checks that the timeline is the account's. */
export async function attachSourceVideo(
  env: DatabaseEnv,
  input: { senseiId: number; timelineUid: string; extractionUid: string },
  options?: TimelineExtractionOptions,
): Promise<boolean> {
  return run(env, "attach_source_video", (query) => attachTimelineSourceVideo(query, input), options);
}

export async function readSourceVideo(
  env: DatabaseEnv,
  timelineUid: string,
  options?: TimelineExtractionOptions,
): Promise<TimelineExtractionVideo | null> {
  return run(env, "read_source_video", (query) => readTimelineSourceVideo(query, timelineUid), options);
}

export async function copySourceVideo(
  env: DatabaseEnv,
  input: { fromTimelineUid: string; toTimelineUid: string },
  options?: TimelineExtractionOptions,
): Promise<void> {
  return run(env, "copy_source_video", (query) => copyTimelineSourceVideo(query, input), options);
}

export async function removeSourceVideo(
  env: DatabaseEnv,
  timelineUid: string,
  options?: TimelineExtractionOptions,
): Promise<void> {
  return run(env, "remove_source_video", (query) => removeTimelineSourceVideo(query, timelineUid), options);
}
