import protobuf from "protobufjs";
import type { Defense } from "~/graphql/graphql";
import type { RaidType } from "~/models/content.d";
import { fetchProtobufBytes, RANK_API_BASE_URL } from "./base";

// Server-only, like overview-student-usage.ts: these decoders need protobufjs synchronously, and they read only the
// fields the raid index needs, so a battle's full response never has to be built as objects.

export type RaidBattleUsage = {
  // Platinum clears by difficulty, as /v1/overview's clear_levels map names them ("lunatic", "torment", ...).
  clearLevels: Record<string, number>;
  // Own and assist slots per student over the same clears, from /v1/stats.
  studentCounts: Record<string, number>;
};

function readClearLevelEntry(reader: protobuf.Reader, end: number): { level: string; count: number } {
  let level = "";
  let count = 0;
  while (reader.pos < end) {
    const tag = reader.uint32();
    if (tag >>> 3 === 1) {
      level = reader.string();
    } else if (tag >>> 3 === 2) {
      count = Number(reader.int64().toString());
    } else {
      reader.skipType(tag & 7);
    }
  }
  return { level, count };
}

// RaidOverviewResponse field 1: map<string, int64> clear_levels.
export function decodeRaidOverviewClearLevels(data: ArrayBuffer): Record<string, number> {
  const clearLevels: Record<string, number> = {};
  const reader = protobuf.Reader.create(new Uint8Array(data));
  while (reader.pos < reader.len) {
    const tag = reader.uint32();
    if (tag >>> 3 === 1) {
      const { level, count } = readClearLevelEntry(reader, reader.uint32() + reader.pos);
      if (level) {
        clearLevels[level] = (clearLevels[level] ?? 0) + count;
      }
    } else {
      reader.skipType(tag & 7);
    }
  }
  return clearLevels;
}

// TierStatistics: count (3) is the student's own slots, assist_count (4) the slots it filled as an assist.
function readTierSlotCount(reader: protobuf.Reader, end: number): number {
  let count = 0;
  while (reader.pos < end) {
    const tag = reader.uint32();
    const field = tag >>> 3;
    if (field === 3 || field === 4) {
      count += Number(reader.int64().toString());
    } else {
      reader.skipType(tag & 7);
    }
  }
  return count;
}

function readStudentStatistics(reader: protobuf.Reader, end: number): { studentUid: string; count: number } {
  let studentUid = "";
  let count = 0;
  while (reader.pos < end) {
    const tag = reader.uint32();
    if (tag >>> 3 === 1) {
      studentUid = reader.string();
    } else if (tag >>> 3 === 2) {
      count += readTierSlotCount(reader, reader.uint32() + reader.pos);
    } else {
      reader.skipType(tag & 7);
    }
  }
  return { studentUid, count };
}

// StudentStatisticsResponse field 1: repeated StudentStatistics students, each with repeated TierStatistics (field 2).
export function decodeRaidStatsStudentCounts(data: ArrayBuffer): Record<string, number> {
  const studentCounts: Record<string, number> = {};
  const reader = protobuf.Reader.create(new Uint8Array(data));
  while (reader.pos < reader.len) {
    const tag = reader.uint32();
    if (tag >>> 3 === 1) {
      const { studentUid, count } = readStudentStatistics(reader, reader.uint32() + reader.pos);
      if (studentUid && count > 0) {
        studentCounts[studentUid] = (studentCounts[studentUid] ?? 0) + count;
      }
    } else {
      reader.skipType(tag & 7);
    }
  }
  return studentCounts;
}

export async function fetchRaidBattleUsage(params: {
  raidType: RaidType;
  season: number;
  defenseType: Defense;
}): Promise<RaidBattleUsage> {
  const query = new URLSearchParams({
    raidType: params.raidType,
    season: params.season.toString(),
    defenseType: params.defenseType,
  }).toString();
  const [overview, stats] = await Promise.all([
    fetchProtobufBytes({ url: `${RANK_API_BASE_URL}/v1/overview?${query}` }),
    fetchProtobufBytes({ url: `${RANK_API_BASE_URL}/v1/stats?${query}` }),
  ]);
  return {
    clearLevels: decodeRaidOverviewClearLevels(overview),
    studentCounts: decodeRaidStatsStudentCounts(stats),
  };
}
