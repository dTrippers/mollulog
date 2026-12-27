import type {
  TimelineExtraction,
  TimelineExtractionCast,
  TimelineExtractionParty,
  TimelineExtractionStatus,
  TimelineExtractionSummary,
  TimelineRaidContext,
} from "~/domain/timeline-extraction";

export const extractionContext: TimelineRaidContext = {
  bossUid: "binah",
  terrain: "outdoor",
  defenseType: "heavy",
  difficulty: "torment",
};

export function extractionCast(overrides: Partial<TimelineExtractionCast> = {}): TimelineExtractionCast {
  return {
    videoSec: 10,
    remaining: "03:50.000",
    cost: 4.5,
    studentUid: "s1",
    targetStudentUid: null,
    targetMissing: false,
    copied: false,
    variant: null,
    partyIndex: 0,
    ...overrides,
  };
}

/** A party as the extraction reports it: four strikers and two specials, filled from the front. */
export function extractionParty(
  units: [string | null, number | null][],
  overrides: Partial<TimelineExtractionParty> = {},
): TimelineExtractionParty {
  return {
    startSec: 0,
    endSec: null,
    units: Array.from({ length: 6 }, (_, slot) => ({
      studentUid: units[slot]?.[0] ?? null,
      tier: units[slot]?.[1] ?? null,
    })),
    startingSkillStudentUids: [],
    ...overrides,
  };
}

export function extraction(overrides: Partial<TimelineExtraction> = {}): TimelineExtraction {
  return {
    uid: "ex1",
    status: "done",
    video: { youtubeId: "abcdefghijk", title: "비나 토먼트", channelTitle: "채널" },
    raid: { raidType: "total_assault", ...extractionContext },
    aheadCount: 0,
    progress: null,
    frame: null,
    result: { durationSec: 240, casts: [extractionCast()], parties: [extractionParty([["s1", 5]])] },
    errorCode: null,
    savedTimelineUid: null,
    createdAt: "2026-12-20T00:00:00.000Z" as TimelineExtraction["createdAt"],
    completedAt: "2026-12-20T00:05:00.000Z" as TimelineExtraction["completedAt"],
    ...overrides,
  };
}

export function extractionSummary(status: TimelineExtractionStatus, youtubeId: string): TimelineExtractionSummary {
  const { raid, createdAt } = extraction();
  return {
    uid: `ex-${youtubeId}`,
    status,
    video: { youtubeId, title: null, channelTitle: null },
    raid,
    castCount: 0,
    partyCount: 0,
    requestedAt: createdAt,
    errorCode: null,
  };
}
