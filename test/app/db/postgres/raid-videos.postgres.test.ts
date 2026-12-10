import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "@jest/globals";
import { Client } from "pg";
import {
  blockRaidVideoSource,
  fillRaidVideoDetails,
  findRaidVideoSourceBlock,
  findStoredRaidVideos,
  type NewRaidVideo,
  saveRaidVideoCollectionProgress,
  saveRaidVideoRankMatches,
  startRaidVideoCollectionRun,
  upsertRaidVideos,
} from "~/db/postgres/raid-videos";
import { initialRaidVideoCollectionProgress } from "~/models/raid-video-collection.server";

// Runs against a real PostgreSQL (the PG* environment), in a schema of its own that is dropped afterwards.
const describeDatabase = process.env.MOLLULOG_RAID_VIDEOS_POSTGRES === "1" ? describe : describe.skip;
const schema = `raid_videos_test_${randomUUID().replaceAll("-", "")}`;
const migration = readFileSync(resolve("db/postgres/migrations", "20261210120000_create_raid_videos.sql"), "utf8");
const env = {} as Env;
const options = {
  createClient: () => new Client({ options: `-c search_path=${schema}`, connectionTimeoutMillis: 5000 }),
};
let admin: Client;

async function query(text: string) {
  return (await admin.query(text)).rows;
}

function video(
  youtubeId: string,
  parties: string[][],
  source: "description" | "tl_search" = "description",
): NewRaidVideo {
  return {
    youtubeId,
    title: "t",
    description: null as string | null,
    channelId: null as string | null,
    channelTitle: "",
    thumbnailUrl: "",
    publishedAt: "2026-11-02T00:00:00Z",
    raidType: "total_assault",
    boss: "kaiten",
    defenseType: "unknown",
    terrain: null,
    score: null,
    isMock: false,
    source: "ranks_copy" as const,
    searchQuery: null,
    classification: null,
    classifiedAt: null,
    sourceParties: [{ source, parties }],
  };
}

describeDatabase("raid videos on PostgreSQL", () => {
  beforeAll(async () => {
    admin = new Client({ connectionTimeoutMillis: 5000 });
    await admin.connect();
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.query(`SET search_path TO ${schema}`);
    await admin.query(migration);
  });

  beforeEach(async () => {
    await admin.query(
      "TRUNCATE raid_videos, raid_video_source_parties, raid_video_rank_matches, raid_video_collection_runs, raid_video_source_blocks",
    );
  });

  afterAll(async () => {
    if (admin) {
      try {
        await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      } finally {
        await admin.end();
      }
    }
  });

  it("starts one run per day atomically", async () => {
    const day = 24 * 60 * 60;
    const p = initialRaidVideoCollectionProgress();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => startRaidVideoCollectionRun(env, "2026-12-10T00:00:00.000Z", day, p, options)),
    );
    const ids = new Set(results.map((r) => r?.id));
    expect(ids.size).toBe(1);
    expect((await query("SELECT count(*)::int AS n FROM raid_video_collection_runs"))[0].n).toBe(1);
    const runId = results[0]!.id;
    await saveRaidVideoCollectionProgress(env, runId, { ...p, step: "done" }, "2026-12-10T01:00:00.000Z", options);
    expect(await startRaidVideoCollectionRun(env, "2026-12-10T20:00:00.000Z", day, p, options)).toBeNull();
    const next = await startRaidVideoCollectionRun(env, "2026-12-11T00:00:01.000Z", day, p, options);
    expect(next?.id).not.toBe(runId);
    // The open run is returned rather than a new one.
    expect((await startRaidVideoCollectionRun(env, "2026-12-13T00:00:00.000Z", day, p, options))?.id).toBe(next!.id);
  });

  it("re-queues on new parties except a final null, and fills details only where missing", async () => {
    const a = ["10001", "10002", "10003", "10004", "10005", "10006"];
    const b = ["10011", "10012", "10013", "10014", "10015", "10016"];
    await upsertRaidVideos(env, [video("final", [a]), video("pending", [a]), video("loaded", [a])], options);
    await saveRaidVideoRankMatches(
      env,
      [
        {
          youtubeId: "final",
          matchRaidType: null,
          matchSeason: null,
          ranksLoaded: null,
          rankMatch: null,
          rankHint: null,
        },
        {
          youtubeId: "loaded",
          matchRaidType: "total_assault",
          matchSeason: 80,
          ranksLoaded: false,
          rankMatch: null,
          rankHint: null,
        },
      ],
      "2026-12-10T00:00:00.000Z",
      options,
    );
    await upsertRaidVideos(
      env,
      [video("final", [b], "tl_search"), video("pending", [b], "tl_search"), video("loaded", [b], "tl_search")],
      options,
    );
    const rows = await query(
      "SELECT youtube_id, rank_matched_at IS NULL AS queued, rank_match_ranks_loaded FROM raid_videos ORDER BY youtube_id",
    );
    expect(rows).toEqual([
      { youtube_id: "final", queued: false, rank_match_ranks_loaded: null },
      { youtube_id: "loaded", queued: true, rank_match_ranks_loaded: false },
      { youtube_id: "pending", queued: true, rank_match_ranks_loaded: null },
    ]);

    await query(
      "UPDATE raid_videos SET description = 'kept', channel_id = 'c0', channel_title = 'kept' WHERE youtube_id = 'loaded'",
    );
    const stored = await findStoredRaidVideos(env, ["final", "loaded", "absent"], options);
    expect([...stored]).toEqual([
      ["final", { hasDescription: false }],
      ["loaded", { hasDescription: true }],
    ]);
    await fillRaidVideoDetails(
      env,
      [
        { youtubeId: "final", description: "d", channelId: "c1", channelTitle: "ch" },
        { youtubeId: "loaded", description: "new", channelId: "c2", channelTitle: "new" },
      ],
      options,
    );
    expect(
      await query(
        "SELECT youtube_id, description, channel_id, channel_title, boss FROM raid_videos WHERE youtube_id IN ('final','loaded') ORDER BY 1",
      ),
    ).toEqual([
      { youtube_id: "final", description: "d", channel_id: "c1", channel_title: "ch", boss: "kaiten" },
      { youtube_id: "loaded", description: "kept", channel_id: "c0", channel_title: "kept", boss: "kaiten" },
    ]);
  });

  it("keeps a source block until it is removed by hand", async () => {
    expect(await findRaidVideoSourceBlock(env, "tl_search", options)).toBeNull();
    await blockRaidVideoSource(
      env,
      { source: "tl_search", status: 429, message: "m1", blockedAt: "2026-12-10T00:00:00.000Z" },
      options,
    );
    await blockRaidVideoSource(
      env,
      { source: "tl_search", status: 403, message: "m2", blockedAt: "2026-12-11T00:00:00.000Z" },
      options,
    );
    expect(await findRaidVideoSourceBlock(env, "tl_search", options)).toEqual({
      source: "tl_search",
      status: 429,
      message: "m1",
      blockedAt: "2026-12-10T00:00:00.000Z",
    });
    await query("DELETE FROM raid_video_source_blocks WHERE source = 'tl_search'");
    expect(await findRaidVideoSourceBlock(env, "tl_search", options)).toBeNull();
  });
});
