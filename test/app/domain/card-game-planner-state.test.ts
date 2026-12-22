import { describe, expect, it } from "@jest/globals";
import {
  createEmptyGuestPlanner,
  guestPlannerHasData,
  normalizeGuestPlanner,
  parseGuestPlanner,
} from "~/domain/guest-planner";
import {
  normalizeCardGamePlan,
  normalizeCardGamePlannerProgress,
  projectPlannerStateDocument,
} from "~/domain/planner-state";

const plan = {
  games: [
    { progress: 5, done: true },
    { progress: 21, done: false },
  ],
  sweeps: 7,
  sweepsDone: 2,
};

const emptyRows = {
  resources: [],
  timelineItems: [],
  plannerOptions: [],
  collectedSources: [],
  eventData: [],
  eventShops: [],
};

describe("card game plan storage", () => {
  describe("normalizeCardGamePlan", () => {
    it("keeps a plan with games, sweeps and the sweeps done", () => {
      expect(normalizeCardGamePlan(plan)).toEqual(plan);
    });

    it.each([
      ["no games", { ...plan, games: [] }],
      ["a negative progress", { ...plan, games: [{ progress: -1, done: false }] }],
      ["a fractional progress", { ...plan, games: [{ progress: 1.5, done: false }] }],
      ["a game without done", { ...plan, games: [{ progress: 1 }] }],
      ["a negative sweep count", { ...plan, sweeps: -1 }],
      ["an edit stamp that is not a count", { ...plan, editedAt: "now" }],
      ["a negative edit stamp", { ...plan, editedAt: -1 }],
      ["a missing sweep count", { games: plan.games }],
      ["a string", "plan"],
      ["null", null],
    ])("rejects %s", (_name, value) => {
      expect(normalizeCardGamePlan(value)).toBeNull();
    });

    it("keeps more sweeps done than sweeps, which are read capped", () => {
      expect(normalizeCardGamePlan({ ...plan, sweeps: 1, sweepsDone: 10 })).toEqual({
        ...plan,
        sweeps: 1,
        sweepsDone: 10,
      });
    });

    it("keeps the edit stamp when there is one, and has none when there is not", () => {
      expect(normalizeCardGamePlan({ ...plan, editedAt: 1_700_000_000_000 })).toEqual({
        ...plan,
        editedAt: 1_700_000_000_000,
      });
      expect(normalizeCardGamePlan(plan)).not.toHaveProperty("editedAt");
    });

    it("drops fields it does not know", () => {
      expect(normalizeCardGamePlan({ ...plan, extra: 1, games: [{ progress: 1, done: false, extra: 2 }] })).toEqual({
        games: [{ progress: 1, done: false }],
        sweeps: 7,
        sweepsDone: 2,
      });
    });
  });

  describe("normalizeCardGamePlannerProgress", () => {
    it("treats a missing value as no saved plans", () => {
      expect(normalizeCardGamePlannerProgress(undefined)).toEqual({});
    });

    it("keeps one plan per shop state and rejects any malformed one", () => {
      expect(normalizeCardGamePlannerProgress({ "shop-1": plan })).toEqual({ "shop-1": plan });
      expect(normalizeCardGamePlannerProgress({ "shop-1": plan, "shop-2": { games: [] } })).toBeNull();
      expect(normalizeCardGamePlannerProgress({ "": plan })).toBeNull();
      expect(normalizeCardGamePlannerProgress([plan])).toBeNull();
    });
  });

  describe("planner state document", () => {
    it("leaves card game progress out of the document until a plan exists", () => {
      expect(projectPlannerStateDocument(emptyRows)).not.toHaveProperty("cardGameProgress");
      expect(projectPlannerStateDocument({ ...emptyRows, cardGameProgress: {} })).not.toHaveProperty(
        "cardGameProgress",
      );
    });

    it("carries the saved plans", () => {
      expect(
        projectPlannerStateDocument({ ...emptyRows, cardGameProgress: { "shop-1": plan } }).cardGameProgress,
      ).toEqual({
        "shop-1": plan,
      });
    });

    it("rejects a malformed saved plan", () => {
      expect(() =>
        projectPlannerStateDocument({ ...emptyRows, cardGameProgress: { "shop-1": { games: [] } } as never }),
      ).toThrow();
    });
  });

  describe("guest planner", () => {
    it("keeps the plan through the browser's stored JSON and counts it as data", () => {
      const envelope = createEmptyGuestPlanner("dataset-1");
      expect(guestPlannerHasData(envelope)).toBe(false);
      envelope.document.cardGameProgress = { "shop-1": plan };
      expect(guestPlannerHasData(envelope)).toBe(true);

      const restored = parseGuestPlanner(JSON.stringify(envelope));
      expect(restored?.document.cardGameProgress).toEqual({ "shop-1": plan });
      expect(restored && guestPlannerHasData(restored)).toBe(true);
    });

    it("rejects a stored envelope whose plan is malformed", () => {
      const envelope = createEmptyGuestPlanner("dataset-1");
      envelope.document.cardGameProgress = { "shop-1": { games: [] } as never };
      expect(normalizeGuestPlanner(JSON.parse(JSON.stringify(envelope)))).toBeNull();
    });
  });
});
