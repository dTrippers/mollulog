import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "@jest/globals";
import { Client } from "pg";
import {
  fillRaidVideoDetails,
  findStoredRaidVideos,
  listRaidVideosToRankMatch,
  type NewRaidVideo,
  saveRaidVideoCollectionProgress,
  saveRaidVideoDescriptionParties,
  saveRaidVideoRankMatches,
  saveRaidVideoTlSearchBlock,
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

function video(youtubeId: string, tlSearchParties: string[][] | null = null): NewRaidVideo {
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
    tlSearchParties,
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
    await admin.query("TRUNCATE raid_videos, raid_video_channels, raid_video_collection_runs");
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
    await saveRaidVideoCollectionProgress(
      env,
      runId,
      JSON.stringify(results[0]!.progress),
      { ...p, step: "done" },
      "2026-12-10T01:00:00.000Z",
      options,
    );
    expect(await startRaidVideoCollectionRun(env, "2026-12-10T20:00:00.000Z", day, p, options)).toBeNull();
    const next = await startRaidVideoCollectionRun(env, "2026-12-11T00:00:01.000Z", day, p, options);
    expect(next?.id).not.toBe(runId);
    // The open run is returned rather than a new one.
    expect((await startRaidVideoCollectionRun(env, "2026-12-13T00:00:00.000Z", day, p, options))?.id).toBe(next!.id);
  });

  it("carries each query's searched-until time over from the latest run", async () => {
    const day = 24 * 60 * 60;
    const p = initialRaidVideoCollectionProgress();
    const first = await startRaidVideoCollectionRun(env, "2026-12-10T00:00:00.000Z", day, p, options);
    expect(first?.progress.searchedUntil).toEqual({});
    const searchedUntil = { 総力戦: "2026-12-10T00:00:00.000Z" };
    await saveRaidVideoCollectionProgress(
      env,
      first!.id,
      JSON.stringify(first!.progress),
      { ...p, step: "done", searchedUntil },
      "2026-12-10T01:00:00.000Z",
      options,
    );
    const second = await startRaidVideoCollectionRun(env, "2026-12-11T00:00:00.000Z", day, p, options);
    expect(second?.progress.searchedUntil).toEqual(searchedUntil);
    const stored = await query(
      `SELECT progress->'searchedUntil' AS s FROM raid_video_collection_runs WHERE id = ${second!.id}`,
    );
    expect(stored[0].s).toEqual(searchedUntil);
  });

  it("saves progress only over what a tick read, and keeps a block a lost save carried", async () => {
    const p = initialRaidVideoCollectionProgress();
    const run = await startRaidVideoCollectionRun(env, "2026-12-10T00:00:00.000Z", 24 * 60 * 60, p, options);
    const read = JSON.stringify(run!.progress);
    const searchedUntil = { 総力戦: "2026-12-10T00:00:00.000Z" };
    // The faster tick saves first; the slower one, which read the same progress, may not save over it.
    expect(await saveRaidVideoCollectionProgress(env, run!.id, read, { ...p, searchedUntil }, null, options)).toBe(
      true,
    );
    expect(await saveRaidVideoCollectionProgress(env, run!.id, read, { ...p, step: "channels" }, null, options)).toBe(
      false,
    );
    const block = { status: 429, message: "TL Search returned status 429", at: "2026-12-10T00:10:00.000Z" };
    await saveRaidVideoTlSearchBlock(env, run!.id, block, options);
    const stored = await query(`SELECT progress, completed_at FROM raid_video_collection_runs WHERE id = ${run!.id}`);
    expect(stored[0].progress).toEqual({ ...p, searchedUntil, tlSearchBlocked: block });
    expect(stored[0].completed_at).toBeNull();
  });

  it("re-queues on new parties except a final null, and fills details only where missing", async () => {
    const a = ["10001", "10002", "10003", "10004", "10005", "10006"];
    const b = ["10011", "10012", "10013", "10014", "10015", "10016"];
    await upsertRaidVideos(env, [video("final"), video("pending"), video("loaded"), video("none")], options);
    expect(await listRaidVideosToRankMatch(env, "2026-12-10T00:00:00.000Z", 10, options)).toEqual([]);
    await saveRaidVideoDescriptionParties(
      env,
      ["final", "pending", "loaded", "none"],
      ["final", "pending", "loaded"].map((youtubeId) => ({ youtubeId, parties: [a, []] })),
      "2026-12-09T00:00:00.000Z",
      options,
    );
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
    await upsertRaidVideos(env, [video("final", [b]), video("pending", [b]), video("loaded", [b])], options);
    const rows = await query(
      "SELECT youtube_id, rank_matched_at IS NULL AS queued, rank_match_ranks_loaded FROM raid_videos ORDER BY youtube_id",
    );
    expect(rows).toEqual([
      { youtube_id: "final", queued: false, rank_match_ranks_loaded: null },
      { youtube_id: "loaded", queued: true, rank_match_ranks_loaded: false },
      { youtube_id: "none", queued: true, rank_match_ranks_loaded: null },
      { youtube_id: "pending", queued: true, rank_match_ranks_loaded: null },
    ]);
    // A stored set is never replaced; the description keeps its dropped party as an empty array.
    await upsertRaidVideos(env, [video("loaded", [a])], options);
    await saveRaidVideoDescriptionParties(
      env,
      ["loaded"],
      [{ youtubeId: "loaded", parties: [b] }],
      "2026-12-10T00:00:00.000Z",
      options,
    );
    expect(
      await query("SELECT tl_search_parties, description_parties FROM raid_videos WHERE youtube_id = 'loaded'"),
    ).toEqual([{ tl_search_parties: [b], description_parties: [a, []] }]);
    const toMatch = await listRaidVideosToRankMatch(env, "2026-12-10T00:00:00.000Z", 10, options);
    expect(toMatch.map((v) => [v.youtubeId, v.sourceParties])).toEqual([
      [
        "pending",
        [
          { source: "description", parties: [a, []] },
          { source: "tl_search", parties: [b] },
        ],
      ],
      [
        "loaded",
        [
          { source: "description", parties: [a, []] },
          { source: "tl_search", parties: [b] },
        ],
      ],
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
});
