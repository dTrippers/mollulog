import { describe, expect, it } from "@jest/globals";
import { type TimelineExtractionDraftInput, timelineDraftFromExtraction } from "~/domain/timeline-extraction-draft";
import {
  parseWalkthroughTimelineDocument,
  WALKTHROUGH_TIMELINE_LIMITS,
  walkthroughSaveProblems,
} from "~/domain/walkthrough-timeline";
import { extractionCast, extractionContext, extractionParty } from "../../helpers/timeline-extraction-fixtures";

function draft(overrides: Partial<TimelineExtractionDraftInput> = {}) {
  let uid = 0;
  return timelineDraftFromExtraction({
    videoTitle: "비나 토먼트",
    result: { casts: [extractionCast()], parties: [extractionParty([["s1", 5]])] },
    context: extractionContext,
    partySize: 6,
    knownStudentUids: new Set(["s1", "s2", "s3"]),
    createUid: () => `uid${uid++}`,
    ...overrides,
  });
}

describe("timelineDraftFromExtraction", () => {
  it("takes the video's title, the raid conditions, the units, the starting skills, and the steps", () => {
    const value = draft({
      result: {
        casts: [extractionCast({ targetStudentUid: "s2" })],
        parties: [
          extractionParty(
            [
              ["s1", 5],
              ["s2", 3],
            ],
            { startingSkillStudentUids: ["s2", "s1", "s2", "gone"] },
          ),
        ],
      },
    });

    expect(value.title).toBe("비나 토먼트");
    expect(value.document.context).toEqual({
      bossUid: "binah",
      terrain: "outdoor",
      defenseType: "heavy",
      maxDifficulty: "torment",
    });
    expect(value.document.parties[0].units.filter((unit) => unit.studentUid)).toEqual([
      { slot: 0, studentUid: "s1", snapshot: { tier: 5 } },
      { slot: 1, studentUid: "s2", snapshot: { tier: 3 } },
    ]);
    expect(value.document.parties[0].startingSkillStudentUids).toEqual(["s2", "s1"]);
    expect(value.document.parties[0].steps[0]).toMatchObject({
      marker: { kind: "time_remaining", value: "03:50.000 · 4.5코" },
      actions: [{ kind: "student_ex", studentUid: "s1", targetStudentUid: "s2" }],
    });
    expect(() => parseWalkthroughTimelineDocument(value.document)).not.toThrow();
  });

  it("invents neither a tier nor a student, so the editor's save rules ask for them", () => {
    const value = draft({
      result: {
        casts: [extractionCast(), extractionCast({ videoSec: 20, studentUid: null })],
        parties: [extractionParty([["s1", null]])],
      },
    });

    expect(value.document.parties[0].units[0]).toEqual({ slot: 0, studentUid: "s1" });
    expect(value.document.parties[0].steps[1].actions[0].studentUid).toBeUndefined();
    expect(walkthroughSaveProblems(value)).toEqual([
      { field: "party", partyIndex: 0, reason: "no_tier" },
      { field: "step", partyIndex: 0, stepIndex: 1, reason: "empty_text" },
    ]);
    // The browser draft keeps such a step; the save still refuses it.
    expect(() => parseWalkthroughTimelineDocument(value.document, { draft: true })).not.toThrow();
    expect(() => parseWalkthroughTimelineDocument(value.document)).toThrow();
  });

  it("reads a student the site does not know as not identified", () => {
    const value = draft({
      result: {
        casts: [extractionCast({ studentUid: "gone", targetStudentUid: "gone" })],
        parties: [
          extractionParty([
            ["gone", 5],
            ["s1", 12],
          ]),
        ],
      },
    });

    const [party] = value.document.parties;
    expect(party.units.filter((unit) => unit.studentUid)).toEqual([{ slot: 1, studentUid: "s1" }]);
    expect(party.steps[0].actions[0]).toMatchObject({ kind: "student_ex" });
    expect(party.steps[0].actions[0].studentUid).toBeUndefined();
    expect(party.steps[0].actions[0].targetStudentUid).toBeUndefined();
  });

  it("gives each party its own casts, with charge, fire, and copied uses", () => {
    const value = draft({
      result: {
        casts: [
          extractionCast({ variant: "charge" }),
          extractionCast({ videoSec: 20, variant: "fire" }),
          extractionCast({ videoSec: 130, studentUid: "s2", copied: true, partyIndex: 1 }),
        ],
        parties: [extractionParty([["s1", 5]]), extractionParty([["s2", 4]], { startSec: 120 })],
      },
    });

    expect(value.document.parties.map((party) => party.steps.map((step) => step.actions[0]))).toEqual([
      [
        expect.objectContaining({ studentUid: "s1", text: "충전" }),
        expect.objectContaining({ studentUid: "s1", text: "발사" }),
      ],
      [expect.objectContaining({ studentUid: "s2", copied: true })],
    ]);
    expect(walkthroughSaveProblems(value)).toEqual([]);
  });

  it("puts every cast in one empty party while the parties are not known", () => {
    const value = draft({ result: { casts: [extractionCast({ partyIndex: null })], parties: [] } });

    expect(value.document.parties).toHaveLength(1);
    expect(value.document.parties[0].units.every((unit) => !unit.studentUid)).toBe(true);
    expect(value.document.parties[0].steps).toHaveLength(1);
  });

  it("lays a party out for a ten-student raid", () => {
    const value = draft({
      partySize: 10,
      result: {
        casts: [],
        parties: [
          extractionParty([
            ["s1", 5],
            [null, null],
            [null, null],
            [null, null],
            ["s2", 4],
          ]),
        ],
      },
    });

    expect(value.document.parties[0].units.filter((unit) => unit.studentUid)).toEqual([
      { slot: 0, studentUid: "s1", snapshot: { tier: 5 } },
      { slot: 6, studentUid: "s2", snapshot: { tier: 4 } },
    ]);
  });

  it("stays inside the limits of a timeline", () => {
    const value = draft({
      videoTitle: `${"가".repeat(99)}😀`,
      result: {
        casts: Array.from({ length: WALKTHROUGH_TIMELINE_LIMITS.stepsPerParty + 5 }, (_, at) =>
          extractionCast({ videoSec: at }),
        ),
        parties: Array.from({ length: WALKTHROUGH_TIMELINE_LIMITS.parties + 1 }, () => extractionParty([["s1", 5]])),
      },
    });

    expect(value.title).toBe("가".repeat(99));
    expect(value.document.parties).toHaveLength(WALKTHROUGH_TIMELINE_LIMITS.parties);
    expect(value.document.parties[0].steps).toHaveLength(WALKTHROUGH_TIMELINE_LIMITS.stepsPerParty);
    expect(() => parseWalkthroughTimelineDocument(value.document)).not.toThrow();
  });
});
