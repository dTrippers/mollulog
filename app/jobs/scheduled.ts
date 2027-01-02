import { cacheKey, cacheQuery, getLostKvWriteCount, isKvCacheWindowFresh, markKvCacheWindow } from "~/lib/cache";
import { mapWithConcurrencyLimit } from "~/lib/concurrency";
import { getIoWatchdogContext, watchIo } from "~/lib/io-watchdog";
import { getLogger } from "~/lib/observability.server";
import { serializeErrorForLogging } from "~/lib/privacy-scrub";
import { RUNTIME_TIMEOUTS } from "~/lib/runtime-timeouts";
import { isTimeoutError, withTimeout } from "~/lib/with-timeout";
import { syncEventContentsList } from "~/models/event-content";
import { getTranslatedFurnitureCatalogSource, getFurnitureCatalogSource } from "~/models/furniture-catalog";
import { getStudentGearData, getStudentSkillCosts } from "~/models/growth-resource";
import { getTranslatedItemCatalogNames, getItemCatalogResources } from "~/models/item-catalog";
import { getTranslatedMainStories, getMainStories } from "~/models/main-story";
import { publishPendingOcrOutbox, reconcileOcrJobs } from "~/models/ocr-job";
import { migrateProvisionalFavorites } from "~/models/provisional-favorite-migration.server";
import { getTranslatedRaidBossNames } from "~/models/raid";
import { warmKoreanRaidCache } from "~/models/raid-season.server";
import { collectRaidVideos } from "~/models/raid-video-collection.server";
import { getRecruitTicketSource } from "~/models/recruit-ticket";
import { warmRecruitmentPagesCache } from "~/models/recruitment-pages.server";
import { getAllStudentsFavoriteItems } from "~/models/resource";
import { getCampaignFarmingStages, getTranslatedCampaignStageNames } from "~/models/stage";
import { getAllStudents, getStudentSkillItemsBatch, syncRawStudents } from "~/models/student";
import { syncStudentDirectory } from "~/models/student-directory";
import { syncTimelineContentsFromSources } from "~/models/timeline-auto-sync.server";
import { syncAllTimelineContentsMeta } from "~/models/timeline-content.server";
import { getTranslatedTimelineContentNames } from "~/models/timeline-content-names";
import { syncYoutubeCommunityPosts } from "~/models/youtube";
import { refreshTranslatedEventShopContent, warmActiveUpcomingEventContent } from "~/views/events";
import type { TranslatedLanguage } from "~/lib/site-language";

type ScheduledJobName =
  | "maintainOcrJobs"
  | "syncYoutubeCommunityPosts"
  | "refreshSourceCaches"
  | "refreshEnglishSourceCaches"
  | "refreshJapaneseSourceCaches"
  | "syncTimelineContents"
  | "migrateProvisionalFavorites"
  | "collectRaidVideos";

type ScheduledJob = {
  name: ScheduledJobName;
  run: () => Promise<unknown>;
  // A soft-failing job logs its failure at warn level and does not fail the scheduled run.
  softFailure?: boolean;
};

type ScheduledRunContext = {
  cron?: string;
  scheduledTime?: number;
};

const SCHEDULED_JOB_TIMEOUT_MS = RUNTIME_TIMEOUTS.scheduled.job;
export const OCR_MAINTENANCE_CRON = "* * * * *";
const SOURCE_REFRESH_CONCURRENCY = 1;
const SOURCE_WARM_WINDOW_SECONDS = 60 * 60;
const SOURCE_WARM_MARKER_KEY = cacheKey("source", "cron-source-warm", 1, cacheQuery({ name: "students-events" }));
const SOURCE_FORCED_REFRESH_WINDOW_SECONDS = 60 * 60;
const SOURCE_FORCED_REFRESH_MARKER_KEY = cacheKey(
  "source",
  "cron-source-refresh",
  1,
  cacheQuery({ name: "baql-sources" }),
);
const translatedSourceRefreshMarkerKey = (language: TranslatedLanguage) => cacheKey(
  "source",
  "cron-source-refresh",
  // Version 3: the English sources have new keys, which the first run after a deploy fills.
  3,
  cacheQuery({ name: "baql-sources", language }),
);
const TIMELINE_AUTO_SYNC_WINDOW_SECONDS = 60 * 60;
const TIMELINE_AUTO_SYNC_MARKER_KEY = cacheKey(
  "source",
  "cron-timeline-auto-sync",
  1,
  cacheQuery({ name: "timeline-contents" }),
);

const YOUTUBE_SYNC_WINDOW_SECONDS = 60 * 60;
const YOUTUBE_SYNC_MARKER_KEY = cacheKey(
  "source",
  "cron-youtube-sync",
  1,
  cacheQuery({ name: "youtube-community-posts" }),
);

async function runSourceRefreshTasks(tasks: Array<() => Promise<unknown>>, errorMessage: string): Promise<void> {
  const errors: unknown[] = [];
  await mapWithConcurrencyLimit(tasks, SOURCE_REFRESH_CONCURRENCY, async (run) => {
    try {
      await run();
    } catch (error) {
      errors.push(error);
    }
  });

  if (errors.length > 0) {
    throw new AggregateError(errors, errorMessage);
  }
}

/**
 * Fills caches once per window. The window is recorded only after every task succeeded and every value was saved, so a
 * run that lost a write to a slow KV is repeated by the next cron (10 min later) instead of leaving the key as it was for
 * the full hour. The jobs of one run share the count of lost writes: a write that another job lost repeats this one too,
 * which costs a refresh but never skips one. Cron runs are ~60s-capped and 10 min apart, so they never overlap and there
 * is no concurrency window to protect against by claiming first.
 */
async function fillCachesOncePerWindow(
  env: Env,
  ctx: ExecutionContext | undefined,
  markerKey: string,
  windowSeconds: number,
  fill: () => Promise<void>,
): Promise<void> {
  if (await isKvCacheWindowFresh(env, markerKey, windowSeconds)) {
    return;
  }

  const lostBefore = getLostKvWriteCount(env);
  await fill();
  const lostWrites = getLostKvWriteCount(env) - lostBefore;
  if (lostWrites > 0) {
    getLogger(env, ctx, { job: "scheduled" }).warn("Cache values were not saved; the next cron fills them again", {
      marker: markerKey,
      lostWrites,
    });
    return;
  }
  await markKvCacheWindow(env, markerKey);
}

async function warmStudentSourceCaches(env: Env, forceRefresh = false): Promise<void> {
  const studentUids = (await getAllStudents(env, true)).map((student) => student.uid);
  await runSourceRefreshTasks(
    [
      () => getStudentSkillItemsBatch(env, studentUids, forceRefresh),
      () => getStudentGearData(env, studentUids, forceRefresh),
      () => getStudentSkillCosts(env, studentUids, forceRefresh),
    ],
    "One or more student source cache warm tasks failed",
  );
}

async function warmPeriodicLazySourceCaches(env: Env, ctx?: ExecutionContext): Promise<void> {
  await fillCachesOncePerWindow(env, ctx, SOURCE_WARM_MARKER_KEY, SOURCE_WARM_WINDOW_SECONDS, () =>
    runSourceRefreshTasks(
      [() => warmStudentSourceCaches(env, false), () => warmActiveUpcomingEventContent(env, false, ctx)],
      "One or more periodic lazy source cache warm tasks failed",
    ),
  );
}

async function refreshForcedSourceCaches(env: Env, ctx?: ExecutionContext): Promise<void> {
  // These BAQL-sourced snapshots change at most a few times a day. Read paths use
  // fetchSourceCached (long freshness window) so a normal request never blocks on
  // them; this hourly gate is what lets cron force a refresh instead, without
  // forcing on every 10-minute tick.
  const tasks: Array<() => Promise<unknown>> = [
    () => syncRawStudents(env, true),
    () => syncStudentDirectory(env, true),
    () => warmRecruitmentPagesCache(env, true),
    () => warmKoreanRaidCache(env, true, ctx),
    () => getMainStories(env, true),
    () => getAllStudentsFavoriteItems(env, true),
    () => syncAllTimelineContentsMeta(env, true, { ctx }),
    () => syncEventContentsList(env, true),
    () => getItemCatalogResources(env, true),
    () => getFurnitureCatalogSource(env, true),
    () => getCampaignFarmingStages(env, true),
    () => getRecruitTicketSource(env, true),
  ];

  await fillCachesOncePerWindow(
    env,
    ctx,
    SOURCE_FORCED_REFRESH_MARKER_KEY,
    SOURCE_FORCED_REFRESH_WINDOW_SECONDS,
    () => runSourceRefreshTasks(tasks, "One or more hourly forced source refresh tasks failed"),
  );
}

// The sources of each translated site have their own hourly window, so that a failed or slow one neither delays the Korean
// sources nor makes them refresh again.
async function refreshTranslatedSourceCaches(env: Env, language: TranslatedLanguage, ctx?: ExecutionContext): Promise<void> {
  await fillCachesOncePerWindow(
    env,
    ctx,
    translatedSourceRefreshMarkerKey(language),
    SOURCE_FORCED_REFRESH_WINDOW_SECONDS,
    () =>
      runSourceRefreshTasks(
        [
          () => syncStudentDirectory(env, true, language),
          () => getTranslatedMainStories(env, language, true),
          () => getTranslatedFurnitureCatalogSource(env, language, true),
          () => getTranslatedRaidBossNames(env, language, true),
          () => getTranslatedTimelineContentNames(env, language, true),
          () => refreshTranslatedEventShopContent(env, language, ctx),
          () => getTranslatedItemCatalogNames(env, language, true),
          () => getTranslatedCampaignStageNames(env, language, true),
        ],
        `One or more hourly ${language} source refresh tasks failed`,
      ),
  );
}

async function refreshSourceCaches(env: Env, ctx?: ExecutionContext): Promise<void> {
  const tasks: Array<() => Promise<unknown>> = [
    () => refreshForcedSourceCaches(env, ctx),
    () => warmPeriodicLazySourceCaches(env, ctx),
  ];

  await runSourceRefreshTasks(tasks, "One or more source cache refresh tasks failed");
}

async function syncTimelineContentsHourly(env: Env, ctx?: ExecutionContext): Promise<void> {
  if (await isKvCacheWindowFresh(env, TIMELINE_AUTO_SYNC_MARKER_KEY, TIMELINE_AUTO_SYNC_WINDOW_SECONDS)) {
    return;
  }

  // A failed run leaves no marker, so the next 10-minute cron retries it.
  await syncTimelineContentsFromSources(env, ctx);
  await markKvCacheWindow(env, TIMELINE_AUTO_SYNC_MARKER_KEY);
}

async function syncYoutubeCommunityPostsHourly(env: Env, ctx?: ExecutionContext): Promise<void> {
  if (await isKvCacheWindowFresh(env, YOUTUBE_SYNC_MARKER_KEY, YOUTUBE_SYNC_WINDOW_SECONDS)) {
    return;
  }

  // Unlike the other hourly jobs, record the window before the attempt: a failed sync waits for
  // the next hourly window instead of retrying on every 10-minute cron, since YouTube's feed
  // endpoint fails intermittently and the data is not time-sensitive.
  await markKvCacheWindow(env, YOUTUBE_SYNC_MARKER_KEY);
  await syncYoutubeCommunityPosts(env, ctx);
}

export async function runScheduledJobs(
  env: Env,
  ctx?: ExecutionContext,
  runContext: ScheduledRunContext = {},
): Promise<void> {
  const logger = getLogger(env, ctx, { job: "scheduled" });
  const jobs: ScheduledJob[] =
    runContext.cron === OCR_MAINTENANCE_CRON
      ? [
          {
            name: "maintainOcrJobs",
            run: async () => {
              await reconcileOcrJobs(env, { ctx });
              await publishPendingOcrOutbox(env, 50, { ctx });
            },
          },
        ]
      : [
          {
            name: "syncYoutubeCommunityPosts",
            run: () => syncYoutubeCommunityPostsHourly(env, ctx),
            softFailure: true,
          },
          { name: "refreshSourceCaches", run: () => refreshSourceCaches(env, ctx) },
          { name: "refreshEnglishSourceCaches", run: () => refreshTranslatedSourceCaches(env, "en", ctx) },
          { name: "refreshJapaneseSourceCaches", run: () => refreshTranslatedSourceCaches(env, "ja", ctx) },
          { name: "syncTimelineContents", run: () => syncTimelineContentsHourly(env, ctx) },
          // Every 10 minutes, as fresh as the forecast banners a page reads: a name BAQL links to a student keeps its
          // favorites. Favorites no single student takes over fail the job, so the cron failure alert fires.
          { name: "migrateProvisionalFavorites", run: () => migrateProvisionalFavorites(env, ctx) },
          // Once a day (its own KV window, marked when a run completes), a bounded part of the run on each tick.
          { name: "collectRaidVideos", run: () => collectRaidVideos(env, { ctx }) },
        ];

  const results = await Promise.allSettled(
    jobs.map(async (job) => {
      const startedAt = Date.now();
      const context = {
        eventType: "scheduled",
        phase: "job",
        jobName: job.name,
        cron: runContext.cron,
        scheduledTime: runContext.scheduledTime,
      };

      try {
        await watchIo(
          "scheduled.job",
          withTimeout(job.run(), SCHEDULED_JOB_TIMEOUT_MS, `scheduled.${job.name}`),
          context,
          RUNTIME_TIMEOUTS.watchdogWarnMs.scheduled,
        );
      } catch (error) {
        if (isTimeoutError(error)) {
          console.error(
            "[io-watchdog] timeout",
            getIoWatchdogContext({ label: "scheduled.job", timeoutMs: SCHEDULED_JOB_TIMEOUT_MS, ...context }),
          );
        }
        if (job.softFailure) {
          logger.warn("Scheduled job failed softly", {
            scheduledJob: job.name,
            durationMs: Date.now() - startedAt,
            cron: runContext.cron,
            scheduledTime: runContext.scheduledTime,
            error: serializeErrorForLogging(error),
          });
          return;
        }
        throw error;
      }

      logger.info("Scheduled job completed", {
        scheduledJob: job.name,
        durationMs: Date.now() - startedAt,
        cron: runContext.cron,
        scheduledTime: runContext.scheduledTime,
      });
    }),
  );

  const failedJobs = results
    .map((result, index) => ({ result, job: jobs[index] }))
    .filter(
      (entry): entry is { result: PromiseRejectedResult; job: ScheduledJob } => entry.result.status === "rejected",
    );

  for (const failed of failedJobs) {
    logger.error("Scheduled job failed", failed.result.reason, {
      scheduledJob: failed.job.name,
    });
  }

  if (failedJobs.length > 0) {
    throw new AggregateError(
      failedJobs.map((failed) => failed.result.reason),
      "One or more scheduled jobs failed",
    );
  }
}
