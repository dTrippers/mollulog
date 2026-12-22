import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "@jest/globals";
import { Client } from "pg";
import {
  listRaidFormationVideoRows,
  listRaidVideoFormationRows,
  type RaidFormationVideoPage,
} from "~/db/postgres/raid-video-formations";

// Runs against a real PostgreSQL (the PG* environment), in a schema of its own that is dropped afterwards.
const describeDatabase = process.env.MOLLULOG_RAID_VIDEOS_POSTGRES === "1" ? describe : describe.skip;
const schema = `raid_video_formations_test_${randomUUID().replaceAll("-", "")}`;
const migrations = [
  "20261210120000_create_raid_videos.sql",
  "20261211120000_add_raid_videos_approximate_score.sql",
].map((file) => readFileSync(resolve("db/postgres/migrations", file), "utf8"));
const env = {} as Env;
const options = {
  createClient: () => new Client({ options: `-c search_path=${schema}`, connectionTimeoutMillis: 5000 }),
};
let admin: Client;

async function insertVideo(
  youtubeId: string,
  {
    boss = "kaiten",
    publishedAt = "2026-11-02T00:00:00Z",
    score = null as number | null,
    approximateScore = null as number | null,
    parties = [["s1"]],
    terrain = null as string | null,
    classifiedTerrain = undefined as string | null | undefined,
  } = {},
) {
  // classifiedTerrain: the terrain the title classifier read; undefined leaves the video unclassified.
  const classification = classifiedTerrain === undefined ? null : JSON.stringify({ terrain: classifiedTerrain });
  await admin.query(
    `INSERT INTO raid_videos (youtube_id, title, channel_title, thumbnail_url, published_at, raid_type, boss,
       defense_type, terrain, classification, score, approximate_score, is_mock, source, tl_search_parties)
     VALUES ($1, $1, '', '', $2, 'total_assault', $3, 'heavy', $7, $8, $4, $5, false, 'ranks_copy', $6)`,
    [youtubeId, publishedAt, boss, score, approximateScore, JSON.stringify(parties), terrain, classification],
  );
}

const ids = (page: RaidFormationVideoPage | undefined) => page?.videos.map((video) => video.youtubeId);

describeDatabase("raid video formations on PostgreSQL", () => {
  beforeAll(async () => {
    admin = new Client({ connectionTimeoutMillis: 5000 });
    await admin.connect();
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.query(`SET search_path TO ${schema}`);
    for (const migration of migrations) await admin.query(migration);
  });

  beforeEach(async () => {
    await admin.query("TRUNCATE raid_videos");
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

  it("groups and filters a boss's videos under its older uid as the boss", async () => {
    await insertVideo("train", { boss: "nightmare_train", score: 10 });
    await insertVideo("plain", { boss: "nightmare", score: 20 });

    for (const boss of ["nightmare", "nightmare_train"]) {
      await expect(listRaidVideoFormationRows(env, { boss }, options)).resolves.toEqual([
        expect.objectContaining({ boss: "nightmare", defenseType: "heavy", key: "s1", videoCount: 2, bestScore: 20 }),
      ]);
    }
    const pages = await listRaidFormationVideoRows(
      env,
      {},
      {
        formations: [{ boss: "nightmare_train", terrain: null, defenseType: "heavy", key: "s1" }],
        sort: "score",
        after: null,
        limit: 5,
      },
      options,
    );
    expect(ids(pages.get("nightmare::heavy:s1"))).toEqual(["plain", "train"]);
  });

  it("matches the terrain of a season named by an older boss uid", async () => {
    await insertVideo("train", { boss: "nightmare", publishedAt: "2026-10-05T00:00:00Z" });
    const window = {
      raidType: "total_assault",
      boss: "nightmare_train",
      defenseTypes: ["heavy"],
      terrain: "outdoor",
      from: "2026-10-01T00:00:00Z",
      to: "2026-10-29T00:00:00Z",
    };

    await expect(
      listRaidVideoFormationRows(env, { terrain: "outdoor", seasonWindows: [window] }, options),
    ).resolves.toHaveLength(1);
  });

  describe("terrain", () => {
    const window = {
      raidType: "total_assault",
      boss: "kaiten",
      defenseTypes: ["heavy"],
      terrain: "outdoor",
      from: "2026-10-01T00:00:00Z",
      to: "2026-10-29T00:00:00Z",
    };

    beforeEach(async () => {
      // In the season: its terrain wins over what the video says.
      await insertVideo("season", {
        publishedAt: "2026-10-05T00:00:00Z",
        classifiedTerrain: "indoor",
        terrain: "street",
      });
      // Outside every season: the classifier's terrain wins over the stored one.
      await insertVideo("classified", { classifiedTerrain: "indoor", terrain: "street" });
      // The classifier read no terrain: the stored one.
      await insertVideo("stored", { classifiedTerrain: null, terrain: "street" });
      // No source tells the terrain.
      await insertVideo("unknown");
      await insertVideo("unknown-unclassified", { classifiedTerrain: null });
    });

    it("reads a video's terrain from its season, else the classifier, else the stored terrain", async () => {
      const rows = await listRaidVideoFormationRows(env, { seasonWindows: [window] }, options);

      expect(
        rows
          .map(({ terrain, videoCount }) => ({ terrain, videoCount }))
          .sort((a, b) => (a.terrain ?? "").localeCompare(b.terrain ?? "")),
      ).toEqual([
        { terrain: null, videoCount: 2 },
        { terrain: "indoor", videoCount: 1 },
        { terrain: "outdoor", videoCount: 1 },
        { terrain: "street", videoCount: 1 },
      ]);
    });

    it("filters by the same terrain the formations are grouped by", async () => {
      const videosOn = async (terrain: string) => {
        const pages = await listRaidFormationVideoRows(
          env,
          { terrain, seasonWindows: [window] },
          {
            formations: [{ boss: "kaiten", terrain, defenseType: "heavy", key: "s1" }],
            sort: "recent",
            after: null,
            limit: 5,
          },
          options,
        );
        return ids(pages.get(`kaiten:${terrain}:heavy:s1`));
      };

      await expect(videosOn("outdoor")).resolves.toEqual(["season"]);
      await expect(videosOn("indoor")).resolves.toEqual(["classified"]);
      await expect(videosOn("street")).resolves.toEqual(["stored"]);
    });

    it("pages the videos whose terrain is unknown apart from the formation's other terrains", async () => {
      const formation = { boss: "kaiten", defenseType: "heavy", key: "s1" };
      const first = (
        await listRaidFormationVideoRows(
          env,
          { seasonWindows: [window] },
          { formations: [{ ...formation, terrain: null }], sort: "recent", after: null, limit: 1 },
          options,
        )
      ).get("kaiten::heavy:s1");
      expect(first?.videos).toHaveLength(1);

      const rest = (
        await listRaidFormationVideoRows(
          env,
          { seasonWindows: [window] },
          { formations: [{ ...formation, terrain: null }], sort: "recent", after: first?.next ?? null, limit: 5 },
          options,
        )
      ).get("kaiten::heavy:s1");
      expect([...(ids(first) ?? []), ...(ids(rest) ?? [])].sort()).toEqual(["unknown", "unknown-unclassified"]);
      expect(rest?.next).toBeNull();
    });
  });

  it("continues after the last shown video, so a newly arrived video repeats or skips none", async () => {
    await insertVideo("a", { publishedAt: "2026-11-05T00:00:00Z" });
    await insertVideo("b", { publishedAt: "2026-11-04T00:00:00Z" });
    await insertVideo("c", { publishedAt: "2026-11-04T00:00:00Z" });
    await insertVideo("d", { publishedAt: "0001-01-01T00:00:00Z" });
    await insertVideo("e", { publishedAt: "0001-01-01T00:00:00Z" });
    const formations = [{ boss: "kaiten", terrain: null, defenseType: "heavy", key: "s1" }];

    const first = (
      await listRaidFormationVideoRows(env, {}, { formations, sort: "recent", after: null, limit: 2 }, options)
    ).get("kaiten::heavy:s1");
    expect(ids(first)).toEqual(["a", "b"]);
    expect(first?.next).toEqual({ score: null, publishedAt: "2026-11-04T00:00:00.000Z", youtubeId: "b" });

    // A video newer than every shown one arrives before the next request.
    await insertVideo("x", { publishedAt: "2026-11-06T00:00:00Z" });

    const second = (
      await listRaidFormationVideoRows(
        env,
        {},
        { formations, sort: "recent", after: first?.next ?? null, limit: 2 },
        options,
      )
    ).get("kaiten::heavy:s1");
    expect(ids(second)).toEqual(["c", "d"]);
    expect(second?.next).toEqual({ score: null, publishedAt: null, youtubeId: "d" });

    const third = (
      await listRaidFormationVideoRows(
        env,
        {},
        { formations, sort: "recent", after: second?.next ?? null, limit: 2 },
        options,
      )
    ).get("kaiten::heavy:s1");
    expect(ids(third)).toEqual(["e"]);
    expect(third?.next).toBeNull();
  });

  it("pages the best-score order with videos without a score last", async () => {
    await insertVideo("high", { score: 30 });
    await insertVideo("mid-new", { score: 20, publishedAt: "2026-11-03T00:00:00Z" });
    await insertVideo("mid-old", { score: 20, publishedAt: "2026-11-01T00:00:00Z" });
    await insertVideo("none", { score: null });
    const formations = [{ boss: "kaiten", terrain: null, defenseType: "heavy", key: "s1" }];

    const first = (
      await listRaidFormationVideoRows(env, {}, { formations, sort: "score", after: null, limit: 2 }, options)
    ).get("kaiten::heavy:s1");
    expect(ids(first)).toEqual(["high", "mid-new"]);

    const rest = (
      await listRaidFormationVideoRows(
        env,
        {},
        { formations, sort: "score", after: first?.next ?? null, limit: 5 },
        options,
      )
    ).get("kaiten::heavy:s1");
    expect(ids(rest)).toEqual(["mid-old", "none"]);
    expect(rest?.next).toBeNull();
  });

  it("carries each rank-matched slot's total tier beside the parties, and none for TL Search parties", async () => {
    const slot = (uid: string, tier: number, weaponTier: number, isAssist = false) => ({
      uid,
      level: 90,
      tier,
      weaponTier,
      isAssist,
    });
    await insertVideo("tl-search", { parties: [["s1", "s2"], ["s3"]] });
    await insertVideo("ranked", { parties: [["s1"]] });
    await admin.query("UPDATE raid_videos SET rank_match = $1 WHERE youtube_id = 'ranked'", [
      JSON.stringify({
        raidType: "total_assault",
        season: 1,
        defenseType: "heavy",
        rank: 3,
        finalRank: 3,
        parties: [{ students: [slot("s2", 5, 2), null, slot("s1", 4, 0, true)] }, { students: [slot("s3", 5, 0)] }],
      }),
    ]);
    const formations = [{ boss: "kaiten", terrain: null, defenseType: "heavy", key: "s1,s2|s3" }];

    const page = (
      await listRaidFormationVideoRows(env, {}, { formations, sort: "recent", after: null, limit: 5 }, options)
    ).get("kaiten::heavy:s1,s2|s3");

    expect(
      page?.videos
        .map(({ youtubeId, parties, partyTiers }) => ({ youtubeId, parties, partyTiers }))
        .sort((a, b) => a.youtubeId.localeCompare(b.youtubeId)),
    ).toEqual([
      { youtubeId: "ranked", parties: [["s2", "s1"], ["s3"]], partyTiers: [[7, 4], [5]] },
      { youtubeId: "tl-search", parties: [["s1", "s2"], ["s3"]], partyTiers: null },
    ]);
  });

  describe("approximate scores", () => {
    const formations = [{ boss: "kaiten", terrain: null, defenseType: "heavy", key: "s1" }];
    const rangeOf = async () => (await listRaidVideoFormationRows(env, {}, options))[0]?.scoreRange;

    it("ranges over exact and approximate scores, marking an end only an approximate score reached", async () => {
      await insertVideo("exact-high", { score: 26_097_123 });
      await insertVideo("approximate-low", { approximateScore: 25_000_000 });
      await insertVideo("both", { score: 25_500_000, approximateScore: 25_500_000 });
      await insertVideo("none");

      const [row] = await listRaidVideoFormationRows(env, {}, options);
      expect(row).toEqual(
        expect.objectContaining({
          bestScore: 26_097_123,
          videoCount: 4,
          scoreRange: {
            min: { value: 25_000_000, approximate: true },
            max: { value: 26_097_123, approximate: false },
          },
        }),
      );
    });

    it("prefers an exact score at an end both kinds reach", async () => {
      await insertVideo("approximate-top", { approximateScore: 30_000_000 });
      await insertVideo("exact-top", { score: 30_000_000 });

      await expect(rangeOf()).resolves.toEqual({
        min: { value: 30_000_000, approximate: false },
        max: { value: 30_000_000, approximate: false },
      });
    });

    it("gives one video's score as both ends", async () => {
      await insertVideo("only", { approximateScore: 24_000_000 });

      await expect(rangeOf()).resolves.toEqual({
        min: { value: 24_000_000, approximate: true },
        max: { value: 24_000_000, approximate: true },
      });
    });

    it("gives no range when no video has a score", async () => {
      await insertVideo("a");
      await insertVideo("b");

      const [row] = await listRaidVideoFormationRows(env, {}, options);
      expect(row).toEqual(expect.objectContaining({ bestScore: null, scoreRange: null, videoCount: 2 }));
    });

    it("filters a difficulty by the approximate score when the exact one is unknown", async () => {
      await insertVideo("in", { approximateScore: 25_000_000 });
      await insertVideo("out", { approximateScore: 15_000_000 });

      const [row] = await listRaidVideoFormationRows(env, { score: { gte: 20_000_000 } }, options);
      expect(row?.videoCount).toBe(1);
    });

    it("pages the best-score order by the same score the cursor carries", async () => {
      await insertVideo("exact-30", { score: 30 });
      await insertVideo("approximate-25", { approximateScore: 25 });
      await insertVideo("exact-20", { score: 20, approximateScore: 40 });
      await insertVideo("approximate-10", { approximateScore: 10 });
      await insertVideo("none");

      const first = (
        await listRaidFormationVideoRows(env, {}, { formations, sort: "score", after: null, limit: 2 }, options)
      ).get("kaiten::heavy:s1");
      expect(ids(first)).toEqual(["exact-30", "approximate-25"]);
      // The cursor's score is the approximate one the order placed the video by.
      expect(first?.next).toEqual({ score: 25, publishedAt: "2026-11-02T00:00:00.000Z", youtubeId: "approximate-25" });
      expect(first?.videos[1]).toEqual(expect.objectContaining({ score: null, approximateScore: 25 }));

      const rest = (
        await listRaidFormationVideoRows(
          env,
          {},
          { formations, sort: "score", after: first?.next ?? null, limit: 5 },
          options,
        )
      ).get("kaiten::heavy:s1");
      expect(ids(rest)).toEqual(["exact-20", "approximate-10", "none"]);
    });
  });
});
