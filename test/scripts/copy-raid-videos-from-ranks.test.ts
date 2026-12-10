import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "@jest/globals";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

const matched = {
  youtubeId: "m1",
  title: "総力戦 ビナー 39,480,562",
  channelTitle: "Channel's",
  thumbnailUrl: "https://i.ytimg.com/vi/m1/hqdefault.jpg",
  publishedAt: "2026-04-12T09:00:00Z",
  raidType: "total_assault",
  boss: "binah",
  defenseType: "light",
  terrain: "street",
  score: 39480562,
  sourceParties: [{ source: "tl_search", parties: [{ students: [{ uid: "10085" }, { uid: "10123" }] }] }],
  rankMatch: {
    raidType: "total_assault",
    season: 80,
    defenseType: "light",
    rank: 123,
    finalRank: 120,
    parties: [{ students: [{ uid: "10085", level: 90, tier: 5, weaponTier: 4, isAssist: false }, null] }],
  },
};

const hinted = {
  youtubeId: "h1",
  title: "模擬総力戦 ビナー",
  channelTitle: "c",
  thumbnailUrl: "",
  publishedAt: "2026-04-13T09:00:00Z",
  raidType: "total_assault",
  boss: "binah",
  defenseType: "unknown",
  terrain: "unknown",
  sourceParties: [{ source: "tl_search", parties: [{ students: [{ uid: "10085" }] }] }],
  rankHint: { rank: 55 },
};

const plain = { ...hinted, youtubeId: "p1", title: "대결전 비나", rankHint: null, sourceParties: [] };

function runScript(videos: unknown[]) {
  const directory = mkdtempSync(join(tmpdir(), "copy-raid-videos-"));
  temporaryDirectories.push(directory);
  const input = join(directory, "videos.json");
  const output = join(directory, "copy.sql");
  writeFileSync(input, JSON.stringify(videos));
  const result = spawnSync(
    process.execPath,
    ["scripts/copy-raid-videos-from-ranks.mjs", "--out", output, "--from-json", input],
    { encoding: "utf8" },
  );
  expect(result.status).toBe(0);
  return readFileSync(output, "utf8");
}

describe("copy-raid-videos-from-ranks", () => {
  it("writes idempotent inserts for videos, parties, matches, hints and the seeds", () => {
    const sql = runScript([matched, hinted, plain]);

    expect(sql).toMatch(/^-- Raid videos copied from BAQL ranks \/v1\/videos at .*: 3 videos\.\nBEGIN;/);
    expect(sql.trimEnd().endsWith("COMMIT;")).toBe(true);
    for (const table of [
      "raid_videos",
      "raid_video_source_parties",
      "raid_video_rank_matches",
      "raid_video_rank_hints",
      "raid_video_channels",
      "raid_video_search_queries",
    ]) {
      expect(sql).toContain(`INSERT INTO ${table} (`);
    }
    expect(sql.match(/ON CONFLICT/g)).toHaveLength(6);
    // A matched video: score, final rank match state, quotes escaped.
    expect(sql).toContain(
      "('m1', '総力戦 ビナー 39,480,562', 'Channel''s', 'https://i.ytimg.com/vi/m1/hqdefault.jpg', '2026-04-12T09:00:00Z', 'total_assault', 'binah', 'light', 'street', 39480562, false, 'ranks_copy', 'total_assault', 80, true, '",
    );
    // A hinted mock video: unknown terrain is null, the 模擬 title is a mock, the hint is final.
    expect(sql).toMatch(
      /\('h1', '模擬総力戦 ビナー', 'c', 'https:\/\/i\.ytimg\.com\/vi\/h1\/hqdefault\.jpg', '2026-04-13T09:00:00Z', 'total_assault', 'binah', 'unknown', NULL, NULL, true, 'ranks_copy', NULL, NULL, true, '[^']+'\)/,
    );
    // A video with neither waits for the daily rank match.
    expect(sql).toContain("NULL, NULL, false, 'ranks_copy', NULL, NULL, NULL, NULL)");
    expect(sql).toContain(`('m1', 'tl_search', '[["10085","10123"]]'::jsonb)`);
    expect(sql).toContain(
      `('m1', 'total_assault', 80, 'light', 123, 120, '[{"students":[{"uid":"10085","level":90,"tier":5,"weaponTier":4,"isAssist":false},null]}]'::jsonb)`,
    );
    expect(sql).toContain("('h1', 55)");
    expect(sql).toContain("('UCzWM083vBqlJl_yRd6MZybw', 'nktt', 'seed')");
    expect(sql).toContain("('模擬総力戦')");
  });
});
