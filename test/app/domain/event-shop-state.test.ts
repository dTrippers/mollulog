import { describe, expect, it } from "@jest/globals";
import {
  createDefaultEventShopState,
  type EventShopState,
  eventShopSaveBase,
  eventShopStatesEqual,
  mergeEventShopStateChanges,
  normalizeEventShopState,
  patchEventShopOwnedQuantities,
} from "~/domain/event-shop-state";

describe("event shop state", () => {
  it("creates the detailed planner defaults and patches only current owned quantities", () => {
    const defaults = createDefaultEventShopState(
      [
        { uid: "stage-8", entryAp: 10, index: "8", difficulty: 1, rewards: [] },
        { uid: "stage-9", entryAp: 10, index: "9", difficulty: 1, rewards: [] },
      ],
      ["student-1"],
    );

    expect(defaults.enabledStages).toEqual({ "stage-8": false, "stage-9": true });
    expect(defaults.selectedBonusStudentUids).toEqual(["student-1"]);
    expect(defaults.cardFlipStrategy).toBe("all-open");

    const patched = patchEventShopOwnedQuantities(defaults, { "currency-1": 650, "currency-2": 0 });
    expect(patched.existingPaymentItemQuantities).toEqual({ "currency-1": 650, "currency-2": 0 });
    expect(patched.itemQuantities).toEqual(defaults.itemQuantities);
    expect(patched.enabledStages).toEqual(defaults.enabledStages);
    expect(patched.selectedBonusStudentUids).toEqual(defaults.selectedBonusStudentUids);
  });

  it("enables only the later normal stages by default, leaving story and challenge stages off", () => {
    const defaults = createDefaultEventShopState(
      [
        { uid: "normal-8", entryAp: 15, index: "8", difficulty: 1, rewards: [] },
        { uid: "normal-9", entryAp: 20, index: "9", difficulty: 1, rewards: [] },
        { uid: "story-9", entryAp: 10, index: "9", difficulty: 0, rewards: [] },
        { uid: "story-10", entryAp: 10, index: "10", difficulty: 0, rewards: [] },
        { uid: "challenge-ex", entryAp: 5, index: "Ex", difficulty: 2, rewards: [] },
      ],
      [],
    );

    expect(defaults.enabledStages).toEqual({
      "normal-8": false,
      "normal-9": true,
      "story-9": false,
      "story-10": false,
      "challenge-ex": false,
    });
  });

  it("treats omitted and zero quantities as equivalent only where calculations do", () => {
    const state = createDefaultEventShopState([], []);
    const explicitZeros = {
      ...state,
      itemQuantities: { "item-1": 0 },
      existingPaymentItemQuantities: { "currency-1": 0 },
      extraStageRuns: { "stage-1": 0 },
    };

    expect(eventShopStatesEqual(state, explicitZeros)).toBe(true);
    expect(
      eventShopStatesEqual(state, {
        ...state,
        overriddenRequiredQuantities: { "item-1": 0 },
      }),
    ).toBe(false);
  });

  it("rejects invalid stored quantities instead of normalizing them to zero", () => {
    const state = createDefaultEventShopState([], []);
    expect(normalizeEventShopState({ ...state, existingPaymentItemQuantities: { "currency-1": -1 } })).toBeNull();
    expect(normalizeEventShopState({ ...state, minigamePaymentQuantityMode: "unknown" })).toBeNull();
    expect(normalizeEventShopState({ ...state, cardFlipStrategy: "unsupported" })).toBeNull();
    expect(normalizeEventShopState({ ...state, cardFlipStrategy: undefined })?.cardFlipStrategy).toBe("all-open");
    expect(normalizeEventShopState({ ...state, cardFlipStrategy: "sr-reset" })?.cardFlipStrategy).toBe("sr-reset");
  });

  it("ignores legacy stored janken plays and drops them from the normalized shop state", () => {
    const state = createDefaultEventShopState([], []);
    const legacy = { ...state, jankenStagePlays: { normal1: 2 } };
    expect(normalizeEventShopState(legacy)).toEqual(state);
  });

  it("preserves fields changed elsewhere when the detailed screen submits an older full state", () => {
    const base = {
      ...createDefaultEventShopState([], []),
      existingPaymentItemQuantities: { "currency-1": 10 },
    };
    const submitted = { ...base, itemQuantities: { "item-1": 2 } };
    const latest = { ...base, existingPaymentItemQuantities: { "currency-1": 55 } };

    expect(mergeEventShopStateChanges(base, submitted, latest)).toMatchObject({
      itemQuantities: { "item-1": 2 },
      existingPaymentItemQuantities: { "currency-1": 55 },
    });
  });

  it("merges map fields per key when concurrent saves change different items", () => {
    const base = {
      ...createDefaultEventShopState([], []),
      itemQuantities: { "item-a": 1, "item-b": 2 },
    };
    const submitted = { ...base, itemQuantities: { "item-a": 3, "item-b": 2 } };
    const latest = { ...base, itemQuantities: { "item-a": 1, "item-b": 4 } };

    const merged = mergeEventShopStateChanges(base, submitted, latest);

    expect(merged.itemQuantities).toEqual({ "item-a": 3, "item-b": 4 });
    expect(normalizeEventShopState(merged)).toEqual(merged);
  });

  it("lets the later save win when concurrent map edits change the same key", () => {
    const base = { ...createDefaultEventShopState([], []), itemQuantities: { "item-a": 1 } };
    const submitted = { ...base, itemQuantities: { "item-a": 5 } };
    const latest = { ...base, itemQuantities: { "item-a": 3 } };

    expect(mergeEventShopStateChanges(base, submitted, latest).itemQuantities).toEqual({ "item-a": 5 });
  });

  it("deletes a map key only when the latest save left it unchanged", () => {
    const base = { ...createDefaultEventShopState([], []), itemQuantities: { "item-a": 1, "item-b": 2 } };
    const submitted = { ...base, itemQuantities: { "item-b": 2 } };
    const unchangedLatest = { ...base, itemQuantities: { "item-a": 1, "item-b": 3 } };
    const changedLatest = { ...base, itemQuantities: { "item-a": 4, "item-b": 3 } };

    expect(mergeEventShopStateChanges(base, submitted, unchangedLatest).itemQuantities).toEqual({ "item-b": 3 });
    expect(mergeEventShopStateChanges(base, submitted, changedLatest).itemQuantities).toEqual({
      "item-a": 4,
      "item-b": 3,
    });
  });

  it("merges selected bonus students per item key", () => {
    const base = {
      ...createDefaultEventShopState([], []),
      selectedBonusStudentUidsByItem: {
        "item-a": ["student-base"],
        "item-b": ["student-base"],
      },
    };
    const submitted = {
      ...base,
      selectedBonusStudentUidsByItem: {
        "item-a": ["student-a"],
        "item-b": ["student-base"],
      },
    };
    const latest = {
      ...base,
      selectedBonusStudentUidsByItem: {
        "item-a": ["student-base"],
        "item-b": ["student-b"],
      },
    };

    expect(mergeEventShopStateChanges(base, submitted, latest).selectedBonusStudentUidsByItem).toEqual({
      "item-a": ["student-a"],
      "item-b": ["student-b"],
    });
  });
});

describe("base of a save that passes an unacknowledged one", () => {
  const plan = (ticket: number | undefined, round: number): EventShopState => ({
    ...createDefaultEventShopState([], []),
    itemQuantities: ticket === undefined ? {} : { ticket },
    minigameStartRound: round,
  });

  it("ends with the newer state for every mix of confirmed, sent, and newer values", () => {
    const tickets = [undefined, 1, 2, 3];
    const rounds = [1, 2, 3];
    const lost: string[] = [];
    for (const [b, p, c] of tickets.flatMap((b) => tickets.flatMap((p) => tickets.map((c) => [b, p, c])))) {
      for (const [bRound, pRound, cRound] of rounds.flatMap((x) =>
        rounds.flatMap((y) => rounds.map((z) => [x, y, z])),
      )) {
        const [confirmed, sent, next] = [plan(b, bRound), plan(p, pRound), plan(c, cRound)];
        const base = eventShopSaveBase(confirmed, [sent], next);
        const landed = mergeEventShopStateChanges(base, next, sent);
        expect(landed).toEqual(normalizeEventShopState(next));
        const dropped = mergeEventShopStateChanges(base, next, confirmed);
        if (!eventShopStatesEqual(dropped, next)) lost.push(`${b} ${p} ${c}`);
      }
    }
    // One request cannot name both values a removal may meet, so it follows the sent one, which normally arrives.
    expect([...new Set(lost)].sort()).toEqual(
      ["1 2 undefined", "1 3 undefined", "2 1 undefined", "2 3 undefined", "3 1 undefined", "3 2 undefined"].sort(),
    );
  });
});
