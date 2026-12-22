import { describe, expect, it } from "@jest/globals";
import {
  createEmptyGuestPlanner,
  guestPlannerHasData,
  normalizeGuestPlanner,
  parseGuestPlanner,
} from "~/domain/guest-planner";
import {
  normalizeEventLocationPlan,
  normalizeEventLocationPlannerProgress,
  projectPlannerStateDocument,
} from "~/domain/planner-state";

const plan = { targetRuns: 28, doneRuns: 3, opartsUid: "110" };

const emptyRows = {
  resources: [],
  timelineItems: [],
  plannerOptions: [],
  collectedSources: [],
  eventData: [],
  eventShops: [],
};

describe("event location plan storage", () => {
  describe("normalizeEventLocationPlan", () => {
    it("keeps a plan with the target, the runs done and the oparts", () => {
      expect(normalizeEventLocationPlan(plan)).toEqual(plan);
      expect(normalizeEventLocationPlan({ ...plan, opartsUid: null })).toEqual({ ...plan, opartsUid: null });
    });

    it.each([
      ["a negative target", { ...plan, targetRuns: -1 }],
      ["a fractional target", { ...plan, targetRuns: 1.5 }],
      ["a negative done count", { ...plan, doneRuns: -1 }],
      ["a done count that is not a number", { ...plan, doneRuns: "3" }],
      ["a blank oparts", { ...plan, opartsUid: "" }],
      ["a missing oparts", { targetRuns: 1, doneRuns: 0 }],
      ["an edit stamp that is not a count", { ...plan, editedAt: "now" }],
      ["a negative edit stamp", { ...plan, editedAt: -1 }],
      ["a string", "plan"],
      ["null", null],
    ])("rejects %s", (_name, value) => {
      expect(normalizeEventLocationPlan(value)).toBeNull();
    });

    it("keeps a target with no upper limit and more runs done than the target", () => {
      expect(normalizeEventLocationPlan({ ...plan, targetRuns: 10_000_000, doneRuns: 20_000_000 })).toEqual({
        ...plan,
        targetRuns: 10_000_000,
        doneRuns: 20_000_000,
      });
    });

    it("keeps the edit stamp when there is one, and has none when there is not", () => {
      expect(normalizeEventLocationPlan({ ...plan, editedAt: 1_700_000_000_000 })).toEqual({
        ...plan,
        editedAt: 1_700_000_000_000,
      });
      expect(normalizeEventLocationPlan(plan)).not.toHaveProperty("editedAt");
    });

    it("drops fields it does not know", () => {
      expect(normalizeEventLocationPlan({ ...plan, extra: 1 })).toEqual(plan);
    });
  });

  describe("normalizeEventLocationPlannerProgress", () => {
    it("treats a missing value as no saved plans", () => {
      expect(normalizeEventLocationPlannerProgress(undefined)).toEqual({});
    });

    it("keeps one plan per shop state and rejects any malformed one", () => {
      expect(normalizeEventLocationPlannerProgress({ "shop-1": plan })).toEqual({ "shop-1": plan });
      expect(normalizeEventLocationPlannerProgress({ "shop-1": plan, "shop-2": { targetRuns: -1 } })).toBeNull();
      expect(normalizeEventLocationPlannerProgress({ "": plan })).toBeNull();
      expect(normalizeEventLocationPlannerProgress([plan])).toBeNull();
    });
  });

  describe("planner state document", () => {
    it("leaves event location progress out of the document until a plan exists", () => {
      expect(projectPlannerStateDocument(emptyRows)).not.toHaveProperty("eventLocationProgress");
      expect(projectPlannerStateDocument({ ...emptyRows, eventLocationProgress: {} })).not.toHaveProperty(
        "eventLocationProgress",
      );
    });

    it("carries the saved plans, apart from the shop plan and the card game plan", () => {
      const document = projectPlannerStateDocument({ ...emptyRows, eventLocationProgress: { "shop-1": plan } });
      expect(document.eventLocationProgress).toEqual({ "shop-1": plan });
      expect(document).not.toHaveProperty("cardGameProgress");
    });

    it("rejects a malformed saved plan", () => {
      expect(() =>
        projectPlannerStateDocument({ ...emptyRows, eventLocationProgress: { "shop-1": { targetRuns: -1 } } as never }),
      ).toThrow();
    });
  });

  describe("guest planner", () => {
    it("keeps the plan through the browser's stored JSON and counts it as data", () => {
      const envelope = createEmptyGuestPlanner("dataset-1");
      expect(guestPlannerHasData(envelope)).toBe(false);
      envelope.document.eventLocationProgress = { "shop-1": plan };
      expect(guestPlannerHasData(envelope)).toBe(true);

      const restored = parseGuestPlanner(JSON.stringify(envelope));
      expect(restored?.document.eventLocationProgress).toEqual({ "shop-1": plan });
      expect(restored && guestPlannerHasData(restored)).toBe(true);
    });

    it("rejects a stored envelope whose plan is malformed", () => {
      const envelope = createEmptyGuestPlanner("dataset-1");
      envelope.document.eventLocationProgress = { "shop-1": { targetRuns: -1 } as never };
      expect(normalizeGuestPlanner(JSON.parse(JSON.stringify(envelope)))).toBeNull();
    });
  });
});
