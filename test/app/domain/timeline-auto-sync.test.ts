import { describe, expect, it } from "@jest/globals";
import {
  DEFAULT_TIMELINE_AUTO_SYNC_UPDATE_POLICY,
  planTimelineAutoSync,
  type TimelineAutoSyncCandidate,
  type TimelineAutoSyncExistingRow,
} from "~/domain/timeline-auto-sync";
import { toUtcIso } from "~/lib/date-time";

const NOW = toUtcIso("2026-11-02T00:00:00Z");

function candidate(overrides: Partial<TimelineAutoSyncCandidate> = {}): TimelineAutoSyncCandidate {
  return {
    contentType: "campaign",
    contentUid: "20261103",
    runType: "first",
    occurrence: null,
    startAt: toUtcIso("2026-11-02T19:00:00Z"),
    contentEndAt: toUtcIso("2026-11-09T19:00:00Z"),
    create: { uid: "campaign-20261103", nameI18n: { ko: "임무(Normal) 보상량 2배" }, confirmed: true },
    ...overrides,
  };
}

function row(overrides: Partial<TimelineAutoSyncExistingRow> = {}): TimelineAutoSyncExistingRow {
  return {
    uid: "campaign-20261103",
    contentType: "campaign",
    contentUid: "20261103",
    runType: "first",
    occurrence: null,
    startAt: toUtcIso("2026-11-02T19:00:00Z"),
    endAt: toUtcIso("2026-11-09T19:00:00Z"),
    endless: false,
    ...overrides,
  };
}

function eventCandidate(overrides: Partial<TimelineAutoSyncCandidate> = {}): TimelineAutoSyncCandidate {
  return candidate({ contentType: "event", contentUid: "844", runType: "rerun", create: null, ...overrides });
}

function eventRow(overrides: Partial<TimelineAutoSyncExistingRow> = {}): TimelineAutoSyncExistingRow {
  return row({ uid: "pandemic-hazard-rerun", contentType: "event", contentUid: "844", runType: "rerun", ...overrides });
}

describe("planTimelineAutoSync", () => {
  it("creates a row whose end is the content end when no row shows the content", () => {
    const plan = planTimelineAutoSync("campaign", [candidate()], [], NOW);

    expect(plan.creates).toEqual([
      {
        uid: "campaign-20261103",
        contentType: "campaign",
        contentUid: "20261103",
        runType: "first",
        occurrence: null,
        nameI18n: { ko: "임무(Normal) 보상량 2배" },
        confirmed: true,
        startAt: toUtcIso("2026-11-02T19:00:00Z"),
        endAt: toUtcIso("2026-11-09T19:00:00Z"),
        endless: false,
      },
    ]);
    expect(plan.updates).toEqual([]);
  });

  it("does nothing when the schedule already matches, even across instant spellings", () => {
    const plan = planTimelineAutoSync(
      "campaign",
      [candidate()],
      [row({ startAt: toUtcIso("2026-11-02T19:00:00.000Z") })],
      NOW,
    );

    expect(plan).toEqual({
      updateStartedRows: false,
      creates: [],
      updates: [],
      conflictUids: [],
      duplicateUids: [],
      missingUids: [],
    });
  });

  it("follows the source schedule on a non-endless row", () => {
    const plan = planTimelineAutoSync(
      "campaign",
      [candidate({ contentEndAt: toUtcIso("2026-11-10T19:00:00Z") })],
      [row()],
      NOW,
    );

    expect(plan.updates).toEqual([
      {
        uid: "campaign-20261103",
        match: expect.any(Object),
        readSchedule: expect.any(Object),
        startAt: toUtcIso("2026-11-02T19:00:00Z"),
        endAt: toUtcIso("2026-11-10T19:00:00Z"),
        endless: false,
      },
    ]);
  });

  it("never writes the content end into an endless row's exposure end", () => {
    const unchanged = planTimelineAutoSync(
      "campaign",
      [candidate()],
      [row({ endless: true, endAt: toUtcIso("2026-12-31T19:00:00Z") })],
      NOW,
    );
    expect(unchanged.updates).toEqual([]);

    const shifted = planTimelineAutoSync(
      "campaign",
      [candidate({ startAt: toUtcIso("2026-11-03T19:00:00Z") })],
      [row({ endless: true, endAt: toUtcIso("2026-12-31T19:00:00Z") })],
      NOW,
    );
    expect(shifted.updates).toEqual([
      {
        uid: "campaign-20261103",
        match: expect.any(Object),
        readSchedule: expect.any(Object),
        startAt: toUtcIso("2026-11-03T19:00:00Z"),
        endAt: new Date("2027-01-01T19:00:00Z").toISOString(),
        endless: true,
      },
    ]);
  });

  it("keeps a row's own end when the source knows no end", () => {
    const plan = planTimelineAutoSync(
      "event",
      [
        candidate({
          contentType: "event",
          startAt: toUtcIso("2026-11-03T19:00:00Z"),
          contentEndAt: null,
          create: null,
        }),
      ],
      [row({ contentType: "event" })],
      NOW,
    );

    expect(plan.updates).toEqual([
      {
        uid: "campaign-20261103",
        match: expect.any(Object),
        readSchedule: expect.any(Object),
        startAt: toUtcIso("2026-11-03T19:00:00Z"),
        endAt: new Date("2026-11-10T19:00:00Z").toISOString(),
        endless: false,
      },
    ]);
  });

  it("matches a row by its content, not by its irregular uid", () => {
    const plan = planTimelineAutoSync(
      "event",
      [eventCandidate({ startAt: toUtcIso("2026-11-03T19:00:00Z"), contentEndAt: toUtcIso("2026-11-10T19:00:00Z") })],
      [eventRow()],
      NOW,
    );

    expect(plan.creates).toEqual([]);
    expect(plan.updates).toEqual([
      {
        uid: "pandemic-hazard-rerun",
        match: { contentType: "event", contentUid: "844", runType: "rerun", occurrence: null },
        readSchedule: {
          startAt: toUtcIso("2026-11-02T19:00:00Z"),
          endAt: toUtcIso("2026-11-09T19:00:00Z"),
          endless: false,
        },
        startAt: toUtcIso("2026-11-03T19:00:00Z"),
        endAt: toUtcIso("2026-11-10T19:00:00Z"),
        endless: false,
      },
    ]);
  });

  it("matches on run type and occurrence as part of the content", () => {
    const plan = planTimelineAutoSync(
      "event",
      [candidate({ contentType: "event", contentUid: "844", runType: "rerun", occurrence: 2, create: null })],
      [
        row({ uid: "first-run", contentType: "event", contentUid: "844", runType: "first", occurrence: 2 }),
        row({ uid: "other-occurrence", contentType: "event", contentUid: "844", runType: "rerun", occurrence: 1 }),
      ],
      NOW,
    );

    expect(plan.updates).toEqual([]);
    expect(plan.creates).toEqual([]);
    expect(plan.missingUids).toEqual(["first-run", "other-occurrence"]);
  });

  it("never changes confirmed on an existing row", () => {
    const plan = planTimelineAutoSync(
      "event",
      [eventCandidate({ startAt: toUtcIso("2026-11-03T19:00:00Z") })],
      [eventRow()],
      NOW,
    );

    expect(plan.updates).toHaveLength(1);
    expect(plan.updates[0]).not.toHaveProperty("confirmed");
  });

  it("leaves every row sharing one content key alone and reports them", () => {
    const plan = planTimelineAutoSync(
      "event",
      [eventCandidate({ startAt: toUtcIso("2026-11-03T19:00:00Z") })],
      [eventRow(), eventRow({ uid: "pandemic-hazard-rerun-copy" })],
      NOW,
    );

    expect(plan.duplicateUids).toEqual(["pandemic-hazard-rerun", "pandemic-hazard-rerun-copy"]);
    expect(plan.creates).toEqual([]);
    expect(plan.updates).toEqual([]);
    expect(plan.missingUids).toEqual([]);
  });

  it("never touches a past or ongoing row, and never creates a second row for its content", () => {
    const plan = planTimelineAutoSync(
      "campaign",
      [candidate({ contentEndAt: toUtcIso("2026-11-10T19:00:00Z") })],
      [row({ startAt: toUtcIso("2026-11-01T19:00:00Z") })],
      NOW,
    );

    expect(plan).toEqual({
      updateStartedRows: false,
      creates: [],
      updates: [],
      conflictUids: [],
      duplicateUids: [],
      missingUids: [],
    });
  });

  it("creates nothing for a candidate that may only update", () => {
    const plan = planTimelineAutoSync("event", [candidate({ contentType: "event", create: null })], [], NOW);

    expect(plan.creates).toEqual([]);
    expect(plan.updates).toEqual([]);
  });

  it("leaves a uid held by a different content alone and reports it", () => {
    const plan = planTimelineAutoSync("campaign", [candidate()], [row({ contentType: "event" })], NOW);

    expect(plan.conflictUids).toEqual(["campaign-20261103"]);
    expect(plan.creates).toEqual([]);
    expect(plan.updates).toEqual([]);
  });

  it("reports only future source-linked rows of the type that the source does not list, and changes none", () => {
    const plan = planTimelineAutoSync(
      "campaign",
      [],
      [
        row({ uid: "campaign-dropped" }),
        row({ uid: "campaign-started", startAt: toUtcIso("2026-11-01T00:00:00Z") }),
        row({ uid: "campaign-manual", contentUid: null }),
        row({ uid: "event-other", contentType: "event" }),
      ],
      NOW,
    );

    expect(plan.missingUids).toEqual(["campaign-dropped"]);
    expect(plan.creates).toEqual([]);
    expect(plan.updates).toEqual([]);
  });

  describe("the update policy of campaigns", () => {
    const STARTED_ROWS = { updateStartedRows: true, keepOwnEndWithoutSourceEnd: false } as const;

    it("updates a matched row that has already started, such as a running campaign whose end changed", () => {
      const ongoing = row({ startAt: toUtcIso("2026-11-01T19:00:00Z") });
      const candidateWithNewEnd = candidate({
        startAt: toUtcIso("2026-11-01T19:00:00Z"),
        contentEndAt: toUtcIso("2026-11-12T19:00:00Z"),
      });

      const plan = planTimelineAutoSync("campaign", [candidateWithNewEnd], [ongoing], NOW, STARTED_ROWS);
      expect(plan.updateStartedRows).toBe(true);
      expect(plan.updates).toEqual([
        {
          uid: "campaign-20261103",
          match: expect.any(Object),
          readSchedule: expect.any(Object),
          startAt: toUtcIso("2026-11-01T19:00:00Z"),
          endAt: toUtcIso("2026-11-12T19:00:00Z"),
          endless: false,
        },
      ]);

      const defaultPlan = planTimelineAutoSync("campaign", [candidateWithNewEnd], [ongoing], NOW);
      expect(defaultPlan.updateStartedRows).toBe(false);
      expect(defaultPlan.updates).toEqual([]);
    });

    it("makes a non-endless row endless without an end when the source knows no end, as before", () => {
      const campaignRow = row();
      const campaignCandidate = candidate({ contentEndAt: null });

      expect(planTimelineAutoSync("campaign", [campaignCandidate], [campaignRow], NOW, STARTED_ROWS).updates).toEqual([
        {
          uid: "campaign-20261103",
          startAt: toUtcIso("2026-11-02T19:00:00Z"),
          endAt: null,
          endless: true,
          match: {
            contentType: "campaign",
            contentUid: "20261103",
            runType: "first",
            occurrence: null,
          },
          readSchedule: {
            startAt: toUtcIso("2026-11-02T19:00:00Z"),
            endAt: toUtcIso("2026-11-09T19:00:00Z"),
            endless: false,
          },
        },
      ]);
      expect(
        planTimelineAutoSync(
          "campaign",
          [campaignCandidate],
          [campaignRow],
          NOW,
          DEFAULT_TIMELINE_AUTO_SYNC_UPDATE_POLICY,
        ).updates,
      ).toEqual([]);
    });

    it("still matches by content and creates rows as the source asks", () => {
      const plan = planTimelineAutoSync(
        "campaign",
        [
          candidate(),
          candidate({
            contentUid: "20261104",
            create: { uid: "campaign-20261104", nameI18n: { ko: "x" }, confirmed: true },
          }),
        ],
        [
          row({
            uid: "irregular-campaign-uid",
            startAt: toUtcIso("2026-11-01T19:00:00Z"),
            endAt: toUtcIso("2026-11-08T19:00:00Z"),
          }),
        ],
        NOW,
        STARTED_ROWS,
      );

      expect(plan.updates.map((update) => update.uid)).toEqual(["irregular-campaign-uid"]);
      expect(plan.creates.map((create) => create.uid)).toEqual(["campaign-20261104"]);
    });
  });
});
