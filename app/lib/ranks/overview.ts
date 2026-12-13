import type { Defense } from "~/graphql/graphql";
import type { RaidType } from "~/models/content.d";
import { createProtobufRootCache, fetchProtobuf, RANK_API_BASE_URL } from "./base";

export const OVERVIEW_PROTO_SCHEMA = `
syntax = "proto3";

package overview;

option go_package = "github.com/dTrippers/mollulog-rank/api";

message RaidOverviewResponse {
  map<string, int64> clear_levels = 1;
  repeated StudentStatistics student_stats = 2;
  repeated OftenUsedParty often_used_parties = 3;
  repeated RankCutline cutlines = 5;
}

message RankCutline {
  int32 rank = 1;
  int64 score = 2;
  string difficulty = 3;
  string kind = 4;
}

message StudentStatistics {
  string student_uid = 1;
  repeated TierStatistics statistics = 2;
}

message TierStatistics {
  int32 tier = 1;
  optional int32 weapon_tier = 2;
  int64 count = 3;
  int64 assist_count = 4;
}

message OftenUsedParty {
  int64 count = 1;
  int32 max_rank = 2;
  int64 max_score = 3;
  repeated Party parties = 4;
}

message Party {
  repeated StudentSlot students = 1;
}

message StudentSlot {
  oneof slot {
    Student student = 1;
    EmptySlot empty = 2;
  }
}

message EmptySlot {}

message Student {
  string uid = 1;
  int32 level = 2;
  int32 tier = 3;
  int32 weapon_tier = 4;
  bool is_assist = 5;
}
`;

const getOverviewProtobufRoot = createProtobufRootCache();

type ServerStudent = {
  uid: string;
  level: number;
  tier: number;
  weaponTier?: number;
  isAssist?: boolean;
};

type ServerStudentSlot = {
  slot: "student" | "empty";
  student?: ServerStudent;
  empty?: Record<string, never>;
};

type ServerParty = {
  students: ServerStudentSlot[];
};

type ServerTierStatistics = {
  tier: number;
  weaponTier?: number;
  count: string | number;
  assistCount: string | number;
};

type ServerStudentStatistics = {
  studentUid: string;
  statistics: ServerTierStatistics[];
};

type ServerOftenUsedParty = {
  count: string | number;
  maxRank: number;
  maxScore: string | number;
  parties: ServerParty[];
};

type ServerRankCutline = {
  rank: number;
  score: string | number;
  difficulty: string;
  kind: string;
};

export type ServerRaidOverviewResponse = {
  clearLevels: Record<string, string | number>;
  studentStats: ServerStudentStatistics[];
  oftenUsedParties: ServerOftenUsedParty[];
  // Added after the first overview release, so older responses leave it out.
  cutlines?: ServerRankCutline[] | null;
};

export type RaidCutlineKind = "rank" | "platinum_cut" | "difficulty_boundary";

// A rank and the score at that rank. `difficulty` is the difficulty of that score; for a boundary it is the difficulty
// whose lowest clear the row names.
export type RaidCutline = {
  rank: number;
  score: number;
  difficulty: string;
  kind: RaidCutlineKind;
};

export type RaidOverview = Omit<ServerRaidOverviewResponse, "cutlines"> & {
  // Empty when the response has none.
  cutlines: RaidCutline[];
};

const CUTLINE_KINDS: ReadonlySet<string> = new Set<RaidCutlineKind>(["rank", "platinum_cut", "difficulty_boundary"]);

export function convertRaidOverview(response: ServerRaidOverviewResponse): RaidOverview {
  const { cutlines, ...rest } = response;
  return {
    ...rest,
    clearLevels: rest.clearLevels ?? {},
    studentStats: rest.studentStats ?? [],
    oftenUsedParties: rest.oftenUsedParties ?? [],
    cutlines: (cutlines ?? []).flatMap((cutline) => {
      const rank = Number(cutline.rank);
      const score = Number(cutline.score);
      // An unknown kind is from a newer service; it is left out instead of being shown as a rank row.
      if (!CUTLINE_KINDS.has(cutline.kind) || !Number.isFinite(score) || rank <= 0) {
        return [];
      }
      return [{ rank, score, difficulty: cutline.difficulty, kind: cutline.kind as RaidCutlineKind }];
    }),
  };
}

export async function fetchRaidOverview(params: {
  raidType: RaidType;
  season: number;
  defenseType: Defense;
}): Promise<RaidOverview> {
  const queryParams = new URLSearchParams({
    raidType: params.raidType,
    season: params.season.toString(),
    defenseType: params.defenseType,
  });

  const response = await fetchProtobuf<ServerRaidOverviewResponse>({
    url: `${RANK_API_BASE_URL}/v1/overview?${queryParams.toString()}`,
    method: "GET",
    schema: OVERVIEW_PROTO_SCHEMA,
    messageType: "overview.RaidOverviewResponse",
    getRoot: getOverviewProtobufRoot,
  });
  return convertRaidOverview(response);
}
