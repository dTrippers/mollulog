// The tactic timeline extractor: what the extraction reports, and the pure rules its screens follow. The extraction
// types keep the names and shapes of the data layer's contract.
import {
  type TimelineStep,
  WALKTHROUGH_TIMELINE_DEFENSE_TYPES,
  WALKTHROUGH_TIMELINE_DIFFICULTIES,
  WALKTHROUGH_TIMELINE_TERRAINS,
  type WalkthroughTimelineDefenseType,
  type WalkthroughTimelineDifficulty,
  type WalkthroughTimelineTerrain,
} from "~/domain/walkthrough-timeline";
import { formatInstant, formatInstantDateKey, parseUtcTimestamp, type UtcIsoString } from "~/lib/date-time";

export type TimelineExtractionStage = "fetch" | "ex" | "formation" | "tier" | "target";
export type TimelineExtractionStatus = "queued" | "running" | "done" | "failed";
export type TimelineExtractionErrorCode =
  | "video_unavailable" // private, deleted or blocked: the video could not be read
  | "no_battle" // no battle clock or no EX use found
  | "unsupported" // more than six students in a party (unlimit raid)
  | "failed"; // anything else

export type TimelineExtractionCast = {
  videoSec: number;
  remaining: string | null; // "MM:SS.mmm"
  cost: number | null; // visible cost, one decimal
  studentUid: string | null; // null: a cast was seen, the student was not identified
  targetStudentUid: string | null;
  targetMissing: boolean; // the skill selects one ally and the target was not read
  copied: boolean;
  variant: "charge" | "fire" | null;
  partyIndex: number | null; // null until the parties are known
};

export type TimelineExtractionParty = {
  startSec: number;
  endSec: number | null;
  units: { studentUid: string | null; tier: number | null }[]; // six slots: four strikers, two specials
  startingSkillStudentUids: string[];
};

export type TimelineExtractionProgress = {
  stage: TimelineExtractionStage;
  ratio: number; // 0..1 inside the stage
  scannedSec: number | null; // position in the video while stage is "ex"
  durationSec: number | null;
  casts: TimelineExtractionCast[]; // everything known so far
  parties: TimelineExtractionParty[]; // empty until known; units without a reading are null
};

export type TimelineExtractionResult = {
  durationSec: number;
  casts: TimelineExtractionCast[];
  parties: TimelineExtractionParty[];
};

export type TimelineExtractionVideo = { youtubeId: string; title: string | null; channelTitle: string | null };

// Raid facts of the collected video. A field is null when it is not known for certain.
export type TimelineExtractionRaid = {
  raidType: string | null;
  bossUid: string | null;
  terrain: string | null;
  defenseType: string | null;
  difficulty: string | null;
};

export type TimelineExtraction = {
  uid: string;
  status: TimelineExtractionStatus;
  video: TimelineExtractionVideo;
  raid: TimelineExtractionRaid;
  aheadCount: number; // extractions before this one while queued, the running one included; else 0
  progress: TimelineExtractionProgress | null;
  frame: string | null; // data URL, only while running
  result: TimelineExtractionResult | null;
  errorCode: TimelineExtractionErrorCode | null;
  savedTimelineUid: string | null; // the timeline the account saved from it last
  createdAt: UtcIsoString;
  completedAt: UtcIsoString | null;
};

// One of the account's extractions, as the list of recent videos shows it.
export type TimelineExtractionSummary = {
  uid: string;
  status: TimelineExtractionStatus;
  video: TimelineExtractionVideo;
  raid: TimelineExtractionRaid;
  castCount: number;
  partyCount: number;
  requestedAt: UtcIsoString;
  errorCode: TimelineExtractionErrorCode | null;
};

// ---------------------------------------------------------------------------------------------------------------------
// Video
// ---------------------------------------------------------------------------------------------------------------------

export function extractionThumbnailUrl(youtubeId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(youtubeId)}/hqdefault.jpg`;
}

// The player starts a second before the cast, so the skill is seen being used.
export function extractionEmbedUrl(youtubeId: string, videoSec: number): string {
  const start = Math.max(0, Math.floor(videoSec) - 1);
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?autoplay=1&playsinline=1&start=${start}`;
}

export function formatVideoTime(videoSec: number): string {
  const seconds = Math.max(0, Math.floor(videoSec));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// A party of the unlimit raid has ten students, which the extractor cannot read.
export function isExtractableRaidType(raidType: string | null): boolean {
  return raidType !== "unlimit";
}

// The account's video that is still waiting or being read. An account has one at a time, and asking for that same video
// again is not another one.
export function extractionInProgress<T extends Pick<TimelineExtractionSummary, "status" | "video">>(
  recent: readonly T[],
  askedYoutubeId?: string,
): T | undefined {
  const open = recent.filter(({ status }) => status === "queued" || status === "running");
  return open.some(({ video }) => video.youtubeId === askedYoutubeId) ? undefined : open[0];
}

// ---------------------------------------------------------------------------------------------------------------------
// Casts and parties
// ---------------------------------------------------------------------------------------------------------------------

// The cast closest to a moment of the video, as an index into `casts`; -1 without casts.
export function nearestCastIndex(casts: readonly Pick<TimelineExtractionCast, "videoSec">[], videoSec: number): number {
  let nearest = -1;
  let distance = Number.POSITIVE_INFINITY;
  casts.forEach((cast, index) => {
    const next = Math.abs(cast.videoSec - videoSec);
    if (next < distance) {
      nearest = index;
      distance = next;
    }
  });
  return nearest;
}

export type TimelineCastEntry = { cast: TimelineExtractionCast; index: number };

export type TimelineCastGroup = { party: TimelineExtractionParty; partyIndex: number; casts: TimelineCastEntry[] };

// Each party with its casts, or null while the parties are not known. A cast without a party number goes to the last
// party that had started by then.
export function groupCastsByParty(
  casts: readonly TimelineExtractionCast[],
  parties: readonly TimelineExtractionParty[],
): TimelineCastGroup[] | null {
  if (parties.length === 0) return null;
  const groups: TimelineCastGroup[] = parties.map((party, partyIndex) => ({ party, partyIndex, casts: [] }));
  casts.forEach((cast, index) => {
    const started = parties.reduce((found, party, at) => (party.startSec <= cast.videoSec ? at : found), 0);
    (groups[cast.partyIndex ?? started] ?? groups[started])?.casts.push({ cast, index });
  });
  return groups;
}

// The remaining battle time and the cost, as the timeline writes the timing of a step.
export function extractionMarkerText(cast: Pick<TimelineExtractionCast, "remaining" | "cost">): string {
  return [cast.remaining, cast.cost === null ? null : `${cast.cost}코`].filter(Boolean).join(" · ");
}

// A cast as a timeline step. A cast whose student was not identified has no student here; the screen marks it, and a
// saved timeline needs its own rule for it.
export function extractionTimelineStep(cast: TimelineExtractionCast, uid: string, order: number): TimelineStep {
  const marker = extractionMarkerText(cast);
  return {
    uid,
    order,
    kind: "actions",
    marker: marker ? { kind: "time_remaining", value: marker } : undefined,
    actions: [
      {
        kind: "student_ex",
        studentUid: cast.studentUid ?? undefined,
        targetStudentUid: cast.targetStudentUid ?? undefined,
        copied: cast.copied || undefined,
        text: cast.variant === "charge" ? "충전" : cast.variant === "fire" ? "발사" : undefined,
      },
    ],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// What could not be read
// ---------------------------------------------------------------------------------------------------------------------

export type TimelineExtractionWarnings = {
  targetCheckCastIndexes: number[];
  // Party numbers, counted from 1.
  partiesWithoutCast: number[];
  tierUnread: boolean;
};

export function extractionWarnings(
  result: Pick<TimelineExtractionResult, "casts" | "parties">,
): TimelineExtractionWarnings {
  return {
    targetCheckCastIndexes: result.casts.flatMap((cast, index) => (cast.targetMissing ? [index] : [])),
    partiesWithoutCast: (groupCastsByParty(result.casts, result.parties) ?? []).flatMap((group) =>
      group.casts.length === 0 ? [group.partyIndex + 1] : [],
    ),
    tierUnread: result.parties.some((party) => party.units.some((unit) => unit.studentUid && unit.tier === null)),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------------------------------------------------

// The stages that read the video, after it is fetched. `weight` is the stage's share of the progress bar.
export const TIMELINE_EXTRACTION_READ_STAGES = [
  { stage: "ex", label: "EX 사용", heading: "EX 사용을 읽고 있어요" },
  { stage: "formation", label: "편성", heading: "편성을 읽고 있어요" },
  { stage: "tier", label: "성급", heading: "성급을 읽고 있어요" },
  { stage: "target", label: "스킬 대상", heading: "스킬 대상을 읽고 있어요" },
] as const;

export function isFetchingVideo(extraction: Pick<TimelineExtraction, "status" | "progress">): boolean {
  return extraction.status === "running" && (extraction.progress === null || extraction.progress.stage === "fetch");
}

export function extractionStatusHeading(extraction: Pick<TimelineExtraction, "status" | "progress">): string {
  if (extraction.status === "queued") return "차례를 기다리고 있어요";
  if (extraction.status === "done") return "다 읽었어요";
  if (extraction.status === "failed") return extractionFailureText("failed").title;
  if (isFetchingVideo(extraction)) return "영상을 받고 있어요";
  const reading = TIMELINE_EXTRACTION_READ_STAGES.find(({ stage }) => stage === extraction.progress?.stage);
  return reading?.heading ?? "영상을 받고 있어요";
}

const clampRatio = (ratio: number) => (Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0);

// How full each reading stage's bar is: the stages before the current one are full.
export function extractionStageRatios(progress: Pick<TimelineExtractionProgress, "stage" | "ratio"> | null): number[] {
  const current = TIMELINE_EXTRACTION_READ_STAGES.findIndex(({ stage }) => stage === progress?.stage);
  return TIMELINE_EXTRACTION_READ_STAGES.map((_, index) => {
    if (index < current) return 1;
    return index === current ? clampRatio(progress?.ratio ?? 0) : 0;
  });
}

export function extractionFailureText(code: TimelineExtractionErrorCode): { title: string; detail: string | null } {
  switch (code) {
    case "video_unavailable":
      return {
        title: "영상을 받지 못했어요",
        detail: "삭제·비공개되었거나 유튜브에서 접근이 제한된 영상일 수 있어요.",
      };
    case "no_battle":
      return {
        title: "전투 장면을 찾지 못했어요",
        detail: "총력전이나 대결전의 전투 화면이 나오는 영상인지 확인해 주세요.",
      };
    case "unsupported":
      return {
        title: "지원하지 않는 영상이에요",
        detail: "제약해제결전처럼 한 파티가 6명을 넘는 레이드는 아직 추출할 수 없어요.",
      };
    case "failed":
      return { title: "타임라인을 추출하지 못했어요", detail: null };
  }
}

// When a recent video was requested: the time today and yesterday, the date before that.
export function recentRequestLabel(requestedAt: UtcIsoString, now: UtcIsoString, timeZone: string): string {
  const day = formatInstantDateKey(requestedAt, timeZone);
  const time = () => formatInstant(requestedAt, { timeZone, format: "HH:mm" });
  if (day === formatInstantDateKey(now, timeZone)) return `오늘 ${time()}`;
  const yesterday = parseUtcTimestamp(now).subtract(1, "day").toDate();
  if (day === formatInstantDateKey(yesterday, timeZone)) return `어제 ${time()}`;
  return formatInstant(requestedAt, { timeZone, format: "YYYY/MM/DD" });
}

// ---------------------------------------------------------------------------------------------------------------------
// Raid conditions
// ---------------------------------------------------------------------------------------------------------------------

export type TimelineRaidContext = {
  bossUid: string;
  terrain: WalkthroughTimelineTerrain;
  defenseType: WalkthroughTimelineDefenseType;
  difficulty: WalkthroughTimelineDifficulty;
};

export type TimelineRaidField = keyof TimelineRaidContext;

export type TimelineRaidAnswers = Partial<TimelineRaidContext>;

// A boss a timeline can be written for, as the timeline editor's boss list gives it.
export type TimelineExtractionBoss = {
  uid: string;
  name: string;
  terrains: readonly WalkthroughTimelineTerrain[];
  defenseTypes: readonly WalkthroughTimelineDefenseType[];
};

export type TimelineRaidState = {
  // What is known: from the video, else from the Sensei's answer.
  values: TimelineRaidAnswers;
  // What the video does not tell, in the order it is asked. It stays listed once answered.
  asked: TimelineRaidField[];
  terrainOptions: readonly WalkthroughTimelineTerrain[];
  defenseTypeOptions: readonly WalkthroughTimelineDefenseType[];
  // All four conditions, or null while one is still missing.
  context: TimelineRaidContext | null;
};

function oneOf<T extends string>(options: readonly T[], value: string | null | undefined): T | undefined {
  return options.find((option) => option === value);
}

function onlyOption<T>(options: readonly T[] | undefined): T | undefined {
  return options?.length === 1 ? options[0] : undefined;
}

export function resolveTimelineRaid(
  raid: TimelineExtractionRaid,
  answers: TimelineRaidAnswers,
  bosses: readonly TimelineExtractionBoss[],
): TimelineRaidState {
  const bossUid = raid.bossUid ?? bosses.find((boss) => boss.uid === answers.bossUid)?.uid;
  const boss = bosses.find((candidate) => candidate.uid === bossUid);
  const terrainOptions = boss?.terrains ?? WALKTHROUGH_TIMELINE_TERRAINS;
  const defenseTypeOptions = boss?.defenseTypes ?? WALKTHROUGH_TIMELINE_DEFENSE_TYPES;
  // A boss with one terrain or one defense type leaves nothing to ask.
  const known = {
    terrain: oneOf(WALKTHROUGH_TIMELINE_TERRAINS, raid.terrain) ?? onlyOption(boss?.terrains),
    defenseType: oneOf(WALKTHROUGH_TIMELINE_DEFENSE_TYPES, raid.defenseType) ?? onlyOption(boss?.defenseTypes),
    difficulty: oneOf(WALKTHROUGH_TIMELINE_DIFFICULTIES, raid.difficulty),
  };
  const values: TimelineRaidAnswers = {
    bossUid: bossUid || undefined,
    terrain: known.terrain ?? oneOf(terrainOptions, answers.terrain),
    defenseType: known.defenseType ?? oneOf(defenseTypeOptions, answers.defenseType),
    difficulty: known.difficulty ?? oneOf(WALKTHROUGH_TIMELINE_DIFFICULTIES, answers.difficulty),
  };
  const asked: TimelineRaidField[] = [
    ...(raid.bossUid ? [] : ["bossUid" as const]),
    ...(known.terrain ? [] : ["terrain" as const]),
    ...(known.defenseType ? [] : ["defenseType" as const]),
    ...(known.difficulty ? [] : ["difficulty" as const]),
  ];
  const context =
    values.bossUid && values.terrain && values.defenseType && values.difficulty
      ? {
          bossUid: values.bossUid,
          terrain: values.terrain,
          defenseType: values.defenseType,
          difficulty: values.difficulty,
        }
      : null;
  return { values, asked, terrainOptions, defenseTypeOptions, context };
}
