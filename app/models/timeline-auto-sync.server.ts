import { applyPostgresTimelineAutoSyncPlan, getPostgresTimelineAutoSyncRows } from "~/db/postgres/timeline-contents";
import {
  planTimelineAutoSync,
  type TimelineAutoSyncCandidate,
  type TimelineAutoSyncExistingRow,
  type TimelineAutoSyncUpdatePolicy,
} from "~/domain/timeline-auto-sync";
import type { TimelineContentType } from "~/domain/timeline-content";
import { graphql } from "~/graphql";
import { runQuery } from "~/lib/baql";
import { toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { getLogger } from "~/lib/observability.server";
import { campaignCategoryLocale } from "~/locales/ko";

// BAQL names the Korean server's schedules "gl". The sync never falls back to another region's schedule.
const AUTO_SYNC_REGION = "gl";

// Only campaign rows are written by this job (decision record 1.1.18 and 1.1.32). Every other row keeps the dates an
// admin entered, and readers show BAQL's GL record of its content in their place (`models/timeline-dates.server`).

type TimelineAutoSyncRejection = { contentUid: string; reason: string };

type TimelineAutoSyncFetchResult = {
  candidates: TimelineAutoSyncCandidate[];
  /** Source items that cannot become a row. The valid ones still sync, then the run fails to surface these. */
  rejected: TimelineAutoSyncRejection[];
};

/** A content type whose schedule is reliable enough to write to the timeline without review. */
export type TimelineAutoSyncSource = {
  contentType: TimelineContentType;
  /** Defaults to touching only future rows and keeping a row's own end when the source knows none. */
  updatePolicy?: TimelineAutoSyncUpdatePolicy;
  /** `rows` holds every timeline row of the content type, whatever its period. */
  fetchCandidates(
    now: UtcIsoString,
    rows: readonly TimelineAutoSyncExistingRow[],
  ): Promise<TimelineAutoSyncFetchResult>;
};

/** Campaigns keep the update rules they had before forecast schedules moved to MolluLog. */
const STARTED_ROWS_UPDATE_POLICY: TimelineAutoSyncUpdatePolicy = {
  updateStartedRows: true,
  keepOwnEndWithoutSourceEnd: false,
};

const timelineAutoSyncCampaignsQuery = graphql(`
  query TimelineAutoSyncCampaigns($region: String!, $endAfter: ISO8601DateTime) {
    campaigns(region: $region, endAfter: $endAfter) {
      uid
      category
      multiplier
      startAt
      endAt
    }
  }
`);

function buildCampaignName(categories: readonly string[], multiplier: number): string | null {
  const names = categories.map((category) => campaignCategoryLocale[category]);
  if (names.length === 0 || names.some((name) => !name)) return null;
  return `${names.join("/")} 보상량 ${multiplier}배`;
}

const campaignSource: TimelineAutoSyncSource = {
  contentType: "campaign",
  updatePolicy: STARTED_ROWS_UPDATE_POLICY,
  async fetchCandidates(now) {
    const { data, error } = await runQuery(timelineAutoSyncCampaignsQuery, {
      region: AUTO_SYNC_REGION,
      endAfter: new Date(now),
    });
    if (error || !data) {
      throw error ?? new Error("failed to fetch campaigns for timeline auto sync");
    }

    const result: TimelineAutoSyncFetchResult = { candidates: [], rejected: [] };
    for (const campaign of data.campaigns) {
      const name = buildCampaignName(campaign.category, campaign.multiplier);
      if (!name) {
        result.rejected.push({
          contentUid: campaign.uid,
          reason: `unknown campaign category: ${campaign.category.join(",")}`,
        });
        continue;
      }

      result.candidates.push({
        contentType: "campaign",
        contentUid: campaign.uid,
        runType: "first",
        occurrence: null,
        startAt: toUtcIso(campaign.startAt),
        contentEndAt: toUtcIso(campaign.endAt),
        // A campaign row points at BAQL content, so its dates and their confirmation come from BAQL by the timeline
        // date rule; no reader reads the stored `confirmed` of such a row.
        create: { uid: `campaign-${campaign.uid}`, nameI18n: { ko: name }, confirmed: false },
      });
    }
    return result;
  },
};

const TIMELINE_AUTO_SYNC_SOURCES: readonly TimelineAutoSyncSource[] = [campaignSource];
export async function syncTimelineContentsFromSources(
  env: Env,
  ctx?: ExecutionContext,
  sources: readonly TimelineAutoSyncSource[] = TIMELINE_AUTO_SYNC_SOURCES,
): Promise<void> {
  const logger = getLogger(env, ctx, { job: "timeline-auto-sync" });
  const now = toUtcIso(new Date());
  const errors: unknown[] = [];

  for (const source of sources) {
    try {
      const rowsOfType = await getPostgresTimelineAutoSyncRows(env, source.contentType, [], { ctx });
      const { candidates, rejected } = await source.fetchCandidates(now, rowsOfType);

      // A new row's uid may be held by a row of another content type.
      const knownUids = new Set(rowsOfType.map((row) => row.uid));
      const newUids = candidates.flatMap((candidate) =>
        candidate.create && !knownUids.has(candidate.create.uid) ? [candidate.create.uid] : [],
      );
      const uidHolders =
        newUids.length > 0
          ? (await getPostgresTimelineAutoSyncRows(env, source.contentType, newUids, { ctx })).filter(
              (row) => !knownUids.has(row.uid),
            )
          : [];

      const plan = planTimelineAutoSync(
        source.contentType,
        candidates,
        [...rowsOfType, ...uidHolders],
        now,
        source.updatePolicy,
      );
      const { createdUids, updatedUids } = await applyPostgresTimelineAutoSyncPlan(
        env,
        plan,
        now,
        { ctx },
      );
      const notWritten = (planned: readonly string[], written: readonly string[]) =>
        planned.filter((uid) => !written.includes(uid));

      logger.info("Timeline auto sync completed", {
        contentType: source.contentType,
        created: createdUids,
        updated: updatedUids,
        // Rows an admin added or changed after the read; the write left them as they were.
        createsSkippedAtWrite: notWritten(
          plan.creates.map((row) => row.uid),
          createdUids,
        ),
        updatesSkippedAtWrite: notWritten(
          plan.updates.map((row) => row.uid),
          updatedUids,
        ),
        conflicts: plan.conflictUids,
        duplicates: plan.duplicateUids,
        missingAtSource: plan.missingUids,
      });

      if (rejected.length > 0) {
        const rejectedError = new Error(
          `${source.contentType}: ${rejected.map((r) => `${r.contentUid} (${r.reason})`).join(", ")}`,
        );
        logger.error("Timeline auto sync rejected source items", rejectedError, { contentType: source.contentType });
        errors.push(rejectedError);
      }
    } catch (error) {
      // Log here because the logging serializer drops AggregateError.errors.
      logger.error("Timeline auto sync source failed", error, { contentType: source.contentType });
      errors.push(error);
    }
  }

  if (errors.length > 0) {
    throw new AggregateError(errors, "One or more timeline auto sync sources failed");
  }
}
