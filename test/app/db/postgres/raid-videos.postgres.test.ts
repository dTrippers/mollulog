import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "@jest/globals";
import { Client } from "pg";
import {
  fillRaidVideoDetails,
  findRaidVideoTexts,
  findStoredRaidVideos,
  listRaidVideosForDescriptionParties,
  listRaidVideosToClassify,
  listRaidVideosToRankMatch,
  type NewRaidVideo,
  queryPostgresRaidVideos,
  saveRaidVideoClassifications,
  saveRaidVideoCollectionProgress,
  saveRaidVideoDescriptionParties,
  saveRaidVideoRankMatches,
  saveRaidVideoTlSearchBlock,
  startRaidVideoCollectionRun,
  upsertRaidVideos,
} from "~/db/postgres/raid-videos";
import type { RaidVideoClassification, RaidVideoClassifyCandidate } from "~/domain/raid-video";
import { classificationUpdate, initialRaidVideoCollectionProgress } from "~/models/raid-video-collection.server";

// Runs against a real PostgreSQL (the PG* environment), in a schema of its own that is dropped afterwards.
const describeDatabase = process.env.MOLLULOG_RAID_VIDEOS_POSTGRES === "1" ? describe : describe.skip;
const schema = `raid_videos_test_${randomUUID().replaceAll("-", "")}`;
const migrations = [
  "20261210120000_create_raid_videos.sql",
  "20261211120000_add_raid_videos_approximate_score.sql",
].map((file) => readFileSync(resolve("db/postgres/migrations", file), "utf8"));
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
    approximateScore: null,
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
    for (const migration of migrations) await admin.query(migration);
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

  it("carries the previous run's unclassified candidates over once, keeping their query and details", async () => {
    const day = 24 * 60 * 60;
    const p = initialRaidVideoCollectionProgress();
    const candidate = (
      youtubeId: string,
      extra: Partial<RaidVideoClassifyCandidate> = {},
    ): RaidVideoClassifyCandidate => ({
      youtubeId,
      title: `title ${youtubeId}`,
      channelId: `channel-${youtubeId}`,
      channelTitle: `channel ${youtubeId}`,
      thumbnailUrl: "",
      publishedAt: "2026-12-09T00:00:00Z",
      source: "youtube_search",
      searchQuery: "総力戦",
      ...extra,
    });
    const details = {
      title: "title read",
      description: "description read",
      channelId: "channel-read",
      channelTitle: "channel read",
      thumbnailUrl: "",
      publishedAt: "2026-12-09T00:00:00Z",
    };
    const finish = async (
      run: Awaited<ReturnType<typeof startRaidVideoCollectionRun>>,
      classifyCandidates: RaidVideoClassifyCandidate[],
      completedAt: string,
    ) =>
      saveRaidVideoCollectionProgress(
        env,
        run!.id,
        JSON.stringify(run!.progress),
        { ...p, step: "failed", classifyCandidates },
        completedAt,
        options,
      );

    const first = await startRaidVideoCollectionRun(env, "2026-12-10T00:00:00.000Z", day, p, options);
    expect(first!.progress.classifyCandidates).toEqual([]);
    await finish(
      first,
      [candidate("read", { details }), candidate("unread"), candidate("unread", { searchQuery: "other" })],
      "2026-12-10T05:00:00.000Z",
    );

    const second = await startRaidVideoCollectionRun(env, "2026-12-11T00:00:00.000Z", day, p, options);
    expect(second!.progress.classifyCandidates).toEqual([
      candidate("read", { details, carriedFromRunId: first!.id }),
      candidate("unread", { carriedFromRunId: first!.id }),
    ]);
    const stored = await query(
      `SELECT progress->'classifyCandidates' AS c FROM raid_video_collection_runs WHERE id = ${second!.id}`,
    );
    expect(stored[0].c).toEqual(second!.progress.classifyCandidates);

    // Left again, a carried candidate goes no further; the second run's own leftovers are carried once.
    await finish(
      second,
      [...second!.progress.classifyCandidates!, candidate("later", { source: "youtube_channel", searchQuery: null })],
      "2026-12-11T05:00:00.000Z",
    );
    const third = await startRaidVideoCollectionRun(env, "2026-12-12T00:00:00.000Z", day, p, options);
    expect(third!.progress.classifyCandidates).toEqual([
      candidate("later", { source: "youtube_channel", searchQuery: null, carriedFromRunId: second!.id }),
    ]);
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

  it("fills details of more than a page of videos, one statement a page", async () => {
    const ids = Array.from({ length: 120 }, (_, index) => `page-${index + 1}`);
    await upsertRaidVideos(
      env,
      ids.map((id) => video(id)),
      options,
    );
    await fillRaidVideoDetails(
      env,
      ids.map((id, index) => ({
        youtubeId: id,
        description: `it's ${id}`,
        channelId: index === 0 ? "" : `c-${id}`,
        channelTitle: `ch ${id}`,
      })),
      options,
    );
    expect(
      await query(
        "SELECT count(*)::int AS filled FROM raid_videos WHERE youtube_id LIKE 'page-%' AND description = 'it''s ' || youtube_id AND channel_title = 'ch ' || youtube_id",
      ),
    ).toEqual([{ filled: 120 }]);
    expect(
      await query(
        "SELECT youtube_id, channel_id FROM raid_videos WHERE youtube_id IN ('page-1', 'page-51', 'page-120') ORDER BY id",
      ),
    ).toEqual([
      { youtube_id: "page-1", channel_id: null },
      { youtube_id: "page-51", channel_id: "c-page-51" },
      { youtube_id: "page-120", channel_id: "c-page-120" },
    ]);
  });

  it("lists videos to classify by cursor, ranks copies and older prompt versions included", async () => {
    const classified = (promptVersion: string) =>
      ({ promptVersion, kind: "run" }) as unknown as RaidVideoClassification;
    await upsertRaidVideos(
      env,
      [
        { ...video("copy"), description: "d" },
        {
          ...video("old"),
          source: "youtube_search",
          classification: classified("v1"),
          classifiedAt: "2026-12-01T00:00:00Z",
        },
        {
          ...video("current"),
          source: "youtube_search",
          classification: classified("v2"),
          classifiedAt: "2026-12-01T00:00:00Z",
        },
        video("later"),
      ],
      options,
    );
    const rows = await query("SELECT id::int AS id, youtube_id FROM raid_videos ORDER BY id");
    const idOf = (youtubeId: string) => rows.find((row) => row.youtube_id === youtubeId)!.id as number;

    const first = await listRaidVideosToClassify(
      env,
      { afterId: 0, promptVersion: "v2", currentWithoutAuto: [], limit: 2 },
      options,
    );
    expect(first).toEqual([
      { id: idOf("copy"), youtubeId: "copy", title: "t", description: "d" },
      { id: idOf("old"), youtubeId: "old", title: "t", description: null },
    ]);
    const next = await listRaidVideosToClassify(
      env,
      { afterId: first[1]!.id, promptVersion: "v2", currentWithoutAuto: [], limit: 2 },
      options,
    );
    expect(next.map((row) => row.youtubeId)).toEqual(["later"]);
    expect((await findRaidVideoTexts(env, ["later", "copy", "later"], options)).map((row) => row.youtubeId)).toEqual([
      "copy",
      "later",
    ]);

    const forParties = await listRaidVideosForDescriptionParties(env, { afterId: 0, limit: 10 }, options);
    expect(forParties.map((row) => row.youtubeId)).toEqual(["copy"]);
    expect(await listRaidVideosForDescriptionParties(env, { afterId: idOf("copy"), limit: 10 }, options)).toEqual([]);
  });

  it("reclassifies an earlier version's classification only when its auto is set, then takes the new auto", async () => {
    const classified = (promptVersion: string, auto?: boolean | null) =>
      ({ promptVersion, kind: "run", ...(auto === undefined ? {} : { auto }) }) as unknown as RaidVideoClassification;
    const at = { source: "youtube_search" as const, classifiedAt: "2026-12-01T00:00:00Z" };
    await upsertRaidVideos(
      env,
      [
        { ...video("v2-auto-null"), ...at, classification: classified("v2", null) },
        { ...video("v2-auto-true"), ...at, score: 100, classification: classified("v2", true) },
        { ...video("v2-auto-false"), ...at, classification: classified("v2", false) },
        { ...video("v1"), ...at, classification: classified("v1") },
        { ...video("v3"), ...at, classification: classified("v3", true) },
        video("unclassified"),
      ],
      options,
    );
    const listed = await listRaidVideosToClassify(
      env,
      { afterId: 0, promptVersion: "v3", currentWithoutAuto: ["v2"], limit: 10 },
      options,
    );
    expect(listed.map((row) => row.youtubeId)).toEqual(["v2-auto-true", "v2-auto-false", "v1", "unclassified"]);

    // The new classification replaces the stored one, auto included; the stored columns still win.
    const v3 = {
      model: "m",
      promptVersion: "v3",
      kind: "run",
      raidType: "total_assault",
      mock: false,
      boss: "kaiten",
      armors: [],
      difficulty: null,
      score: 200,
      terrain: null,
      region: null,
      auto: null,
    } as RaidVideoClassification;
    await saveRaidVideoClassifications(
      env,
      [classificationUpdate("v2-auto-true", v3, 200)],
      "2026-12-12T00:00:00.000Z",
      options,
    );
    expect(
      await query(
        "SELECT score::int AS score, classification->>'promptVersion' AS version, classification->'auto' AS auto FROM raid_videos WHERE youtube_id = 'v2-auto-true'",
      ),
    ).toEqual([{ score: 100, version: "v3", auto: null }]);
  });

  it("keeps stored values when saving a classification, filling only empty ones", async () => {
    await upsertRaidVideos(
      env,
      [
        { ...video("typed"), score: 100, terrain: "indoor", defenseType: "light" },
        { ...video("untyped"), raidType: "", isMock: true },
      ],
      options,
    );
    const classification = {
      model: "m",
      promptVersion: "v2",
      kind: "run",
      raidType: "elimination",
      mock: false,
      boss: "kaiten",
      armors: ["heavy"],
      difficulty: null,
      score: 200,
      terrain: "outdoor",
      region: null,
      auto: true,
    } as RaidVideoClassification;
    await saveRaidVideoClassifications(
      env,
      [classificationUpdate("typed", classification, 200), classificationUpdate("untyped", classification, 200)],
      "2026-12-10T00:00:00.000Z",
      options,
    );
    expect(
      await query(
        "SELECT youtube_id, raid_type, is_mock, score::int AS score, terrain, defense_type, classification->>'auto' AS auto FROM raid_videos ORDER BY id",
      ),
    ).toEqual([
      {
        youtube_id: "typed",
        raid_type: "total_assault",
        is_mock: false,
        score: 100,
        terrain: "indoor",
        defense_type: "light",
        auto: "true",
      },
      {
        youtube_id: "untyped",
        raid_type: "elimination",
        is_mock: true,
        score: 200,
        terrain: "outdoor",
        defense_type: "heavy",
        auto: "true",
      },
    ]);

    // A type MolluLog does not collect leaves an empty raid type empty; a mock flag is never cleared.
    await query("UPDATE raid_videos SET raid_type = '', is_mock = false WHERE youtube_id = 'typed'");
    await saveRaidVideoClassifications(
      env,
      [classificationUpdate("typed", { ...classification, raidType: "unlimit", mock: true }, null)],
      "2026-12-10T00:00:00.000Z",
      options,
    );
    expect(await query("SELECT raid_type, is_mock FROM raid_videos WHERE youtube_id = 'typed'")).toEqual([
      { raid_type: "", is_mock: true },
    ]);
  });

  it("filters and sorts by the exact score, else the approximate one", async () => {
    await upsertRaidVideos(
      env,
      [
        { ...video("exact"), score: 45000000, publishedAt: "2026-11-01T00:00:00Z" },
        { ...video("approximate"), approximateScore: 52920000, publishedAt: "2026-11-02T00:00:00Z" },
        // An exact score wins over an approximate one.
        { ...video("both"), score: 30000000, approximateScore: 50000000, publishedAt: "2026-11-03T00:00:00Z" },
        { ...video("none"), publishedAt: "2026-11-04T00:00:00Z" },
      ],
      options,
    );
    const page = async (query: Parameters<typeof queryPostgresRaidVideos>[1]) => {
      const { videos, total } = await queryPostgresRaidVideos(
        env,
        { raidType: "total_assault", boss: "kaiten", ...query },
        options,
      );
      return { ids: videos.map(({ youtubeId }) => youtubeId), total };
    };

    expect(await page({ sort: "score_desc" })).toEqual({ ids: ["approximate", "exact", "both", "none"], total: 4 });
    expect(await page({ scoreGte: 44025000, sort: "score_desc" })).toEqual({ ids: ["approximate", "exact"], total: 2 });
    expect(await page({ scoreGte: 40000000, scoreLt: 50000000 })).toEqual({ ids: ["exact"], total: 1 });
    expect(await page({ scoreLt: 31076000 })).toEqual({ ids: ["both"], total: 1 });
    const { videos } = await queryPostgresRaidVideos(env, { sort: "score_desc", limit: 1 }, options);
    expect(videos[0]).toMatchObject({ youtubeId: "approximate", score: null, approximateScore: 52920000 });
  });

  it("fills an empty approximate score only, on a later sighting and on a classification", async () => {
    await upsertRaidVideos(env, [{ ...video("kept"), approximateScore: 40000000 }, video("filled")], options);
    await upsertRaidVideos(
      env,
      [
        { ...video("kept"), approximateScore: 41000000 },
        { ...video("filled"), approximateScore: 42000000 },
      ],
      options,
    );
    expect(await query("SELECT youtube_id, approximate_score::int AS a FROM raid_videos ORDER BY id")).toEqual([
      { youtube_id: "kept", a: 40000000 },
      { youtube_id: "filled", a: 42000000 },
    ]);

    await query("UPDATE raid_videos SET approximate_score = NULL WHERE youtube_id = 'filled'");
    const classification = {
      model: "m",
      promptVersion: "v2",
      kind: "run",
      raidType: "total_assault",
      mock: false,
      boss: "kaiten",
      armors: [],
      difficulty: null,
      score: 43000000,
      terrain: null,
      region: null,
      auto: null,
    } as RaidVideoClassification;
    await saveRaidVideoClassifications(
      env,
      [
        classificationUpdate("kept", classification, null, 43000000),
        classificationUpdate("filled", classification, null, 43000000),
      ],
      "2026-12-10T00:00:00.000Z",
      options,
    );
    expect(await query("SELECT youtube_id, approximate_score::int AS a FROM raid_videos ORDER BY id")).toEqual([
      { youtube_id: "kept", a: 40000000 },
      { youtube_id: "filled", a: 43000000 },
    ]);
  });
});
