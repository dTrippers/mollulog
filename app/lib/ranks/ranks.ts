import type { Defense } from "~/graphql/graphql";
import type { RaidType } from "~/models/content.d";
import { createProtobufRootCache, fetchProtobuf, RANK_API_BASE_URL } from "./base";

export const RANKS_PROTO_SCHEMA = `
syntax = "proto3";

package ranks;

option go_package = "github.com/dTrippers/mollulog-rank/api";

message RankResponse {
  int64 total_count = 1;
  repeated Rank ranks = 2;
}

message Rank {
  int64 score = 1;
  int32 rank = 2;
  int32 final_rank = 3;
  repeated Party parties = 4;
  repeated string youtube_ids = 5;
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
  optional int32 starting_skill_order = 6;
}
`;

type ServerStudent = {
  uid: string;
  level: number;
  tier: number;
  weaponTier?: number;
  isAssist?: boolean;
  startingSkillOrder?: number;
};

type ServerStudentSlot = {
  slot: "student" | "empty";
  student?: ServerStudent;
  empty?: Record<string, never>;
};

type ServerParty = {
  students: ServerStudentSlot[];
};

type ServerRank = {
  score: string | number;
  rank: number;
  finalRank: number;
  parties: ServerParty[];
  youtubeIds?: string[];
};

type ServerRankResponse = {
  totalCount: string | number;
  ranks: ServerRank[];
};

const getProtobufRoot = createProtobufRootCache();

export type RaidRankPartyCountFilter = { eq?: number; gte?: number };

export type ParsedRaidRankDocument = {
  raidType: RaidType;
  seasonIndex: number;
  defenseType: Defense;
  rank: number;
  finalRank: number;
  score: number;
  parties: {
    partyIndex: number;
    slots: {
      slotIndex: number;
      tier: number | null;
      level: number | null;
      isAssist: boolean | null;
      startingSkillOrder?: number | null;
      studentUid: string | null;
    }[];
  }[];
  youtubeIds: string[];
};

export type RawPartySlotStudent =
  | {
      uid?: string | null;
      level?: number | null;
      tier?: number | null;
      weaponTier?: number | null;
      isAssist?: boolean | null;
      startingSkillOrder?: number | null;
    }
  | null
  | undefined;

export function convertRawPartySlot(
  slot: RawPartySlotStudent,
  slotIndex: number,
): ParsedRaidRankDocument["parties"][number]["slots"][number] {
  if (!slot?.uid) {
    return { slotIndex, tier: null, level: null, isAssist: null, studentUid: null };
  }

  const totalTier = convertToTotalTier(Number(slot.tier || 0), slot.weaponTier ?? 0);
  const startingSkillOrder = getStartingSkillOrder(slot.startingSkillOrder ?? undefined);
  return {
    slotIndex,
    tier: totalTier > 0 ? totalTier : null,
    level: slot.level ? Number(slot.level) : null,
    isAssist: slot.isAssist ?? false,
    ...(startingSkillOrder === null ? {} : { startingSkillOrder }),
    studentUid: slot.uid,
  };
}

function getStartingSkillOrder(value: number | undefined): number | null {
  return value != null && value >= 1 && value <= 5 ? value : null;
}

export function convertTier(totalTier: number): { tier: number; weaponTier?: number } {
  if (totalTier <= 5) {
    return { tier: totalTier };
  }

  return { tier: 5, weaponTier: totalTier - 5 };
}

export function convertToTotalTier(tier: number, weaponTier?: number): number {
  return tier + (weaponTier || 0);
}

function convertServerRankToParsed(
  serverRank: ServerRank,
  raidType: RaidType,
  seasonIndex: number,
  defenseType: Defense,
): ParsedRaidRankDocument {
  const parties = (serverRank.parties || []).map((party, partyIndex) => {
    const slots = (party.students || []).map((studentSlot, slotIndex) => {
      if (studentSlot.slot === "empty" || !studentSlot.student) {
        return {
          slotIndex,
          tier: null,
          level: null,
          isAssist: null,
          studentUid: null,
        };
      }

      const student = studentSlot.student;
      const totalTier = convertToTotalTier(Number(student.tier || 0), student.weaponTier ?? 0);
      const startingSkillOrder = getStartingSkillOrder(student.startingSkillOrder);

      return {
        slotIndex,
        tier: totalTier > 0 ? totalTier : null,
        level: student.level ? Number(student.level) : null,
        isAssist: student.isAssist ?? false,
        ...(startingSkillOrder === null ? {} : { startingSkillOrder }),
        studentUid: student.uid || null,
      };
    });

    while (slots.length < 6) {
      slots.push({
        slotIndex: slots.length,
        tier: null,
        level: null,
        isAssist: null,
        studentUid: null,
      });
    }

    return { partyIndex, slots };
  });

  return {
    raidType,
    seasonIndex,
    defenseType,
    rank: Number(serverRank.rank),
    finalRank: Number(serverRank.finalRank),
    score: Number(serverRank.score),
    parties,
    youtubeIds: serverRank.youtubeIds ?? [],
  };
}

export async function fetchRanks(params: {
  raidType: RaidType;
  season: number;
  defenseType: Defense;
  score?: { gte?: number; lt?: number };
  exactParties?: string[][];
  includeStudents: { uid: string; tiers: Array<[number] | [number, number]> }[];
  excludeStudents: { uid: string; tiers: Array<[number] | [number, number]>; borrowable?: true }[];
  maxBorrowedSlots?: 0 | 1;
  // Only entries with exactly `eq` parties, or with `gte` or more.
  partyCount?: RaidRankPartyCountFilter;
  perPage: number;
  page: number;
  signal?: AbortSignal;
}): Promise<{ totalCount: number; ranks: ParsedRaidRankDocument[] }> {
  const {
    raidType,
    season,
    defenseType,
    score,
    exactParties,
    includeStudents,
    excludeStudents,
    perPage,
    page,
    signal,
  } = params;

  const queryParams = new URLSearchParams({
    raidType,
    season: season.toString(),
    defenseType,
  });

  const body: {
    perPage: number;
    page: number;
    score?: {
      gte?: number;
      lt?: number;
    };
    exactParties?: string[][];
    includeStudents: typeof includeStudents;
    excludeStudents: typeof excludeStudents;
    maxBorrowedSlots?: 0 | 1;
    partyCount?: RaidRankPartyCountFilter;
  } = {
    perPage,
    page,
    includeStudents,
    excludeStudents,
  };

  if (params.maxBorrowedSlots !== undefined) {
    body.maxBorrowedSlots = params.maxBorrowedSlots;
  }
  if (params.partyCount && (params.partyCount.eq !== undefined || params.partyCount.gte !== undefined)) {
    body.partyCount = params.partyCount;
  }

  if (exactParties && exactParties.length > 0) {
    body.exactParties = exactParties;
  }

  if (score) {
    body.score = {};
    if (score.gte !== undefined) {
      body.score.gte = score.gte;
    }
    if (score.lt !== undefined) {
      body.score.lt = score.lt;
    }
  }

  const protobufData = await fetchProtobuf<ServerRankResponse>({
    url: `${RANK_API_BASE_URL}/v1/ranks?${queryParams.toString()}`,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal,
    schema: RANKS_PROTO_SCHEMA,
    messageType: "ranks.RankResponse",
    getRoot: getProtobufRoot,
  });

  return {
    totalCount: Number(protobufData.totalCount || 0),
    ranks: (protobufData.ranks || []).map((rank) => convertServerRankToParsed(rank, raidType, season, defenseType)),
  };
}
