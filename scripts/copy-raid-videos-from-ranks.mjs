// One-off copy of BAQL ranks' collected raid videos into MolluLog's raid video tables (migration
// 20261210120000_create_raid_videos.sql), plus the seed channels and search queries of the daily collection.
//
// It only writes a SQL file; it never connects to a database. The owner reviews the file and applies it.
//
//   node scripts/copy-raid-videos-from-ranks.mjs --out <file.sql> [--save-json <videos.json>]
//   node scripts/copy-raid-videos-from-ranks.mjs --out <file.sql> --from-json <videos.json>
//
// Reading ranks: GET /v1/videos with no filter, 100 a page, one request at a time with a pause between pages. Any
// answer other than 200 stops the script (no retry). Videos are deduplicated by YouTube id (paging by offset can
// repeat a video when ranks stores a new one meanwhile).
//
// Every statement is idempotent (ON CONFLICT DO NOTHING), so running the file again adds only what is missing.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const DEFAULT_BASE_URL = "https://ranks.baql.net";
const PAGE_SIZE = 100;
const PAGE_PAUSE_MS = 1000;
const INSERT_CHUNK = 200;
const MOCK_TITLE_PATTERN = /模擬|모의/;
const SEEDS_FILE = resolve(dirname(fileURLToPath(import.meta.url)), "raid-video-seeds.json");

function parseArgs(argv) {
  const args = { baseUrl: DEFAULT_BASE_URL };
  for (let i = 0; i < argv.length; i += 1) {
    const name = argv[i];
    const value = argv[i + 1];
    if (name === "--out") args.out = value;
    else if (name === "--save-json") args.saveJson = value;
    else if (name === "--from-json") args.fromJson = value;
    else if (name === "--base-url") args.baseUrl = value;
    else throw new Error(`Unknown argument: ${name}`);
    i += 1;
  }
  if (!args.out) throw new Error("--out <file.sql> is required");
  return args;
}

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

export async function fetchAllRanksVideos(baseUrl, { pauseMs = PAGE_PAUSE_MS, log = console.error } = {}) {
  const byId = new Map();
  let offset = 0;
  let total = null;
  for (;;) {
    const url = new URL("/v1/videos", baseUrl);
    url.searchParams.set("limit", String(PAGE_SIZE));
    url.searchParams.set("offset", String(offset));
    url.searchParams.set("sort", "published_at_desc");
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (response.status !== 200) {
      await response.body?.cancel();
      throw new Error(`ranks ${url.pathname}?${url.searchParams} answered HTTP ${response.status}; stopping`);
    }
    const body = await response.json();
    const videos = Array.isArray(body.videos) ? body.videos : [];
    total = typeof body.total === "number" ? body.total : total;
    for (const video of videos) {
      if (video?.youtubeId && !byId.has(video.youtubeId)) byId.set(video.youtubeId, video);
    }
    offset += videos.length;
    log(`ranks videos: ${offset}/${total ?? "?"} read, ${byId.size} unique`);
    if (!body.hasMore || videos.length === 0) break;
    await sleep(pauseMs);
  }
  return { videos: [...byId.values()], total };
}

function sqlString(value) {
  if (value === null || value === undefined) return "NULL";
  return `'${String(value).replaceAll("'", "''")}'`;
}

function sqlJson(value) {
  return `${sqlString(JSON.stringify(value))}::jsonb`;
}

function sqlNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? String(Math.trunc(value)) : "NULL";
}

function sqlBoolean(value) {
  if (value === null || value === undefined) return "NULL";
  return value ? "true" : "false";
}

function sourcePartyUids(sourceParty) {
  const parties = (sourceParty?.parties ?? []).map((party) =>
    (party?.students ?? []).map((student) => student?.uid).filter((uid) => typeof uid === "string" && uid !== ""),
  );
  return parties.length > 0 && parties.every((party) => party.length > 0) ? parties : null;
}

function rankMatchParties(rankMatch) {
  return (rankMatch.parties ?? []).map((party) => ({
    students: (party?.students ?? []).map((slot) =>
      slot
        ? {
            uid: slot.uid ?? "",
            level: slot.level ?? 0,
            tier: slot.tier ?? 0,
            weaponTier: slot.weaponTier ?? 0,
            isAssist: slot.isAssist ?? false,
          }
        : null,
    ),
  }));
}

/** The rows one ranks video becomes. */
export function videoRows(video, copiedAt) {
  const sourceParties = (video.sourceParties ?? [])
    .map((sourceParty) => ({ source: sourceParty?.source ?? "", parties: sourcePartyUids(sourceParty) }))
    .filter((sourceParty) => sourceParty.source && sourceParty.parties);
  const rankMatch =
    video.rankMatch && typeof video.rankMatch.season === "number" && typeof video.rankMatch.rank === "number"
      ? video.rankMatch
      : null;
  const rankHint = !rankMatch && typeof video.rankHint?.rank === "number" ? video.rankHint : null;
  // ranks answered with a match or a hint only after it had the season's ranks: final. A video with neither keeps
  // rank_matched_at null, so the daily job asks ranks once and stores whether to retry.
  const answered = Boolean(rankMatch || rankHint);
  const terrain = video.terrain && video.terrain !== "unknown" ? video.terrain : null;
  return {
    video: {
      youtube_id: sqlString(video.youtubeId),
      title: sqlString(video.title ?? ""),
      channel_title: sqlString(video.channelTitle ?? ""),
      thumbnail_url: sqlString(video.thumbnailUrl || `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`),
      published_at: sqlString(video.publishedAt),
      raid_type: sqlString(video.raidType ?? ""),
      boss: sqlString(video.boss ?? ""),
      defense_type: sqlString(video.defenseType || "unknown"),
      terrain: sqlString(terrain),
      score: sqlNumber(video.score),
      is_mock: sqlBoolean(MOCK_TITLE_PATTERN.test(video.title ?? "")),
      source: sqlString("ranks_copy"),
      rank_match_raid_type: sqlString(rankMatch?.raidType ?? null),
      rank_match_season: sqlNumber(rankMatch?.season),
      rank_match_ranks_loaded: answered ? "true" : "NULL",
      rank_matched_at: answered ? sqlString(copiedAt) : "NULL",
    },
    sourceParties: sourceParties.map((sourceParty) => ({
      youtube_id: sqlString(video.youtubeId),
      source: sqlString(sourceParty.source),
      parties: sqlJson(sourceParty.parties),
    })),
    rankMatch: rankMatch
      ? {
          youtube_id: sqlString(video.youtubeId),
          raid_type: sqlString(rankMatch.raidType ?? ""),
          season: sqlNumber(rankMatch.season),
          defense_type: sqlString(rankMatch.defenseType ?? ""),
          rank: sqlNumber(rankMatch.rank),
          final_rank: sqlNumber(rankMatch.finalRank ?? rankMatch.rank),
          parties: sqlJson(rankMatchParties(rankMatch)),
        }
      : null,
    rankHint: rankHint ? { youtube_id: sqlString(video.youtubeId), rank: sqlNumber(rankHint.rank) } : null,
  };
}

function insertStatements(table, rows, conflictTarget) {
  if (rows.length === 0) return [];
  const columns = Object.keys(rows[0]);
  const statements = [];
  for (let start = 0; start < rows.length; start += INSERT_CHUNK) {
    const values = rows
      .slice(start, start + INSERT_CHUNK)
      .map((row) => `  (${columns.map((column) => row[column]).join(", ")})`)
      .join(",\n");
    statements.push(
      `INSERT INTO ${table} (${columns.join(", ")}) VALUES\n${values}\nON CONFLICT (${conflictTarget}) DO NOTHING;`,
    );
  }
  return statements;
}

export function buildCopySql(videos, seeds, copiedAt) {
  const rows = videos.map((video) => videoRows(video, copiedAt));
  const channels = seeds.channels.map((channel) => ({
    channel_id: sqlString(channel.channelId),
    title: sqlString(channel.title),
    found_by: sqlString("seed"),
  }));
  const queries = seeds.searchQueries.map((query) => ({ query: sqlString(query) }));
  return [
    `-- Raid videos copied from BAQL ranks /v1/videos at ${copiedAt}: ${rows.length} videos.`,
    "BEGIN;",
    ...insertStatements(
      "raid_videos",
      rows.map((row) => row.video),
      "youtube_id",
    ),
    ...insertStatements(
      "raid_video_source_parties",
      rows.flatMap((row) => row.sourceParties),
      "youtube_id, source",
    ),
    ...insertStatements(
      "raid_video_rank_matches",
      rows.flatMap((row) => (row.rankMatch ? [row.rankMatch] : [])),
      "youtube_id",
    ),
    ...insertStatements(
      "raid_video_rank_hints",
      rows.flatMap((row) => (row.rankHint ? [row.rankHint] : [])),
      "youtube_id",
    ),
    ...insertStatements("raid_video_channels", channels, "channel_id"),
    ...insertStatements("raid_video_search_queries", queries, "query"),
    "COMMIT;",
    "",
  ].join("\n");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const copiedAt = new Date().toISOString();
  let videos;
  if (args.fromJson) {
    videos = JSON.parse(readFileSync(args.fromJson, "utf8"));
  } else {
    const result = await fetchAllRanksVideos(args.baseUrl);
    videos = result.videos;
    if (result.total !== null && videos.length !== result.total) {
      console.error(`warning: ranks reported ${result.total} videos, ${videos.length} unique were read`);
    }
    if (args.saveJson) writeFileSync(args.saveJson, `${JSON.stringify(videos)}\n`);
  }
  const seeds = JSON.parse(readFileSync(SEEDS_FILE, "utf8"));
  writeFileSync(args.out, buildCopySql(videos, seeds, copiedAt));
  console.error(`wrote ${args.out}: ${videos.length} videos, ${seeds.channels.length} channels, ${seeds.searchQueries.length} queries`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
