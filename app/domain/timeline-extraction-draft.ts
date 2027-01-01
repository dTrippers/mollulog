// A finished extraction as a new, unsaved timeline of the editor. Nothing that was not read is filled in: a student who
// was not identified stays missing, and so does a star tier, so the editor shows them and its save rules ask for them.
import { STUDENT_GROWTH_EDIT_RANGES } from "~/domain/student-growth-edit";
import {
  extractionTimelineStep,
  groupCastsByParty,
  type TimelineExtractionCast,
  type TimelineExtractionParty,
  type TimelineExtractionResult,
  type TimelineRaidContext,
} from "~/domain/timeline-extraction";
import {
  resizeWalkthroughParty,
  WALKTHROUGH_TIMELINE_LIMITS,
  WALKTHROUGH_TIMELINE_SCHEMA_VERSION,
  WALKTHROUGH_TIMELINE_TITLE_MAX_LENGTH,
  type WalkthroughParty,
  type WalkthroughTimelineDocument,
  type WalkthroughUnit,
  walkthroughStartingSkillLimit,
} from "~/domain/walkthrough-timeline";

// An extraction reads parties of four strikers and two specials.
const EXTRACTED_PARTY_SIZE = 6;

export type TimelineExtractionDraftInput = {
  videoTitle: string | null;
  result: Pick<TimelineExtractionResult, "casts" | "parties">;
  context: TimelineRaidContext;
  // The party size of the boss's raid.
  partySize: WalkthroughTimelineDocument["partySize"];
  // The students the site knows. A reading of anyone else counts as not identified.
  knownStudentUids: ReadonlySet<string>;
  createUid: () => string;
};

// The title field takes this many characters; a character cut in half is left out.
function clippedTitle(title: string): string {
  return title
    .trim()
    .slice(0, WALKTHROUGH_TIMELINE_TITLE_MAX_LENGTH)
    .replace(/[\uD800-\uDBFF]$/, "");
}

export function timelineDraftFromExtraction({
  videoTitle,
  result,
  context,
  partySize,
  knownStudentUids,
  createUid,
}: TimelineExtractionDraftInput) {
  const known = (uid: string | null) => (uid !== null && knownStudentUids.has(uid) ? uid : null);
  const casts: TimelineExtractionCast[] = result.casts.map((cast) => ({
    ...cast,
    studentUid: known(cast.studentUid),
    targetStudentUid: known(cast.targetStudentUid),
  }));

  const toParty = (
    extracted: TimelineExtractionParty | undefined,
    partyCasts: readonly TimelineExtractionCast[],
    order: number,
  ): WalkthroughParty => {
    const units: WalkthroughUnit[] = [];
    const members = new Set<string>();
    extracted?.units.slice(0, EXTRACTED_PARTY_SIZE).forEach((unit, slot) => {
      const studentUid = known(unit.studentUid);
      // A student stands in a party once, so a second reading of the same student leaves its slot empty.
      if (!studentUid || members.has(studentUid)) return;
      members.add(studentUid);
      const { min, max } = STUDENT_GROWTH_EDIT_RANGES.tier;
      const tier = unit.tier !== null && unit.tier >= min && unit.tier <= max ? unit.tier : undefined;
      units.push(tier === undefined ? { slot, studentUid } : { slot, studentUid, snapshot: { tier } });
    });
    const party: WalkthroughParty = {
      uid: createUid(),
      order,
      startingSkillStudentUids: [...new Set(extracted?.startingSkillStudentUids ?? [])]
        .filter((uid) => members.has(uid))
        .slice(0, walkthroughStartingSkillLimit(EXTRACTED_PARTY_SIZE)),
      units,
      steps: partyCasts
        .slice(0, WALKTHROUGH_TIMELINE_LIMITS.stepsPerParty)
        .map((cast, step) => extractionTimelineStep(cast, createUid(), step)),
    };
    return resizeWalkthroughParty(party, EXTRACTED_PARTY_SIZE, partySize);
  };

  const groups = groupCastsByParty(casts, result.parties);
  // Without parties, the casts go to one party whose students are still to be chosen.
  const parties = groups
    ? groups.slice(0, WALKTHROUGH_TIMELINE_LIMITS.parties).map((group) =>
        toParty(
          group.party,
          group.casts.map(({ cast }) => cast),
          group.partyIndex,
        ),
      )
    : [toParty(undefined, casts, 0)];

  const document: WalkthroughTimelineDocument = {
    type: "walkthrough_timeline",
    schemaVersion: WALKTHROUGH_TIMELINE_SCHEMA_VERSION,
    partySize,
    context: {
      bossUid: context.bossUid,
      terrain: context.terrain,
      defenseType: context.defenseType,
      maxDifficulty: context.difficulty,
    },
    parties,
  };
  // The fields in the editor's order: it compares the two as text to tell whether anything changed.
  return {
    title: clippedTitle(videoTitle ?? ""),
    body: null,
    visibility: "private" as const,
    isAuto: false,
    document,
  };
}
