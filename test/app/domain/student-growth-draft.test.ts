import { describe, expect, it } from "@jest/globals";
import type { StudentCalculatorState } from "~/domain/student-calculator";
import {
  applyStudentGrowthEdits,
  createStudentGrowthDraftStorageKey,
  dropSavedStudentGrowthEdits,
  getStudentGrowthDraftEdits,
  getStudentGrowthDraftState,
  parseStudentGrowthDraft,
  serializeStudentGrowthDraft,
} from "~/domain/student-growth-draft";

const state: StudentCalculatorState = {
  level: 90,
  tier: 8,
  bond: 50,
  skillEx: 5,
  skillNormal: 10,
  skillEnhanced: 10,
  skillSub: 10,
  equip1: 10,
  equip2: 9,
  equip3: 8,
  equip1Level: 70,
  equip2Level: 65,
  equip3Level: 60,
  equipSpecial: 2,
  weaponLevel: 50,
  abilityHp: 25,
  abilityAtk: 20,
  abilityHeal: 15,
};

describe("student growth draft", () => {
  it("separates browser storage by user and primary student", () => {
    expect(createStudentGrowthDraftStorageKey(12, "10098")).toBe("mollulog:student-growth-draft:v1:12:10098");
  });

  it("round-trips a valid calculator state", () => {
    expect(parseStudentGrowthDraft(serializeStudentGrowthDraft(state))).toEqual(state);
  });

  it("round-trips an EX level 6 draft", () => {
    const extended = { ...state, skillEx: 6 };
    expect(parseStudentGrowthDraft(serializeStudentGrowthDraft(extended))).toEqual(extended);
  });

  it("rejects malformed, outdated, or out-of-range drafts", () => {
    expect(parseStudentGrowthDraft("not-json")).toBeNull();
    expect(parseStudentGrowthDraft(JSON.stringify({ version: 2, state }))).toBeNull();
    expect(parseStudentGrowthDraft(JSON.stringify({ version: 1, state: { ...state, skillEx: 7 } }))).toBeNull();
    expect(parseStudentGrowthDraft(JSON.stringify({ version: 1, state: { ...state, level: "90" } }))).toBeNull();
  });
});

describe("student growth edits", () => {
  const empty = getStudentGrowthDraftState({});

  it("follows the saved state in every field that has no edit", () => {
    expect(applyStudentGrowthEdits(state, {})).toEqual(state);
    expect(applyStudentGrowthEdits({ ...state, bond: 60, level: 80 }, { level: 85 })).toEqual({
      ...state,
      bond: 60,
      level: 85,
    });
  });

  it("restores only the values a draft holds, so an empty one keeps the saved value", () => {
    const edits = getStudentGrowthDraftEdits({ ...empty, level: 60, abilityHp: 0 });
    expect(edits).toEqual({ level: 60, abilityHp: 0 });
    expect(applyStudentGrowthEdits({ ...empty, bond: 7 }, edits)).toEqual({
      ...empty,
      bond: 7,
      level: 60,
      abilityHp: 0,
    });
  });

  it("stores only the edited fields in the draft", () => {
    expect(getStudentGrowthDraftState({ bond: 12 })).toEqual({ ...empty, bond: 12 });
    expect(Object.keys(empty).sort()).toEqual(Object.keys(state).sort());
  });

  it("drops the edits the saved state now holds and keeps the others", () => {
    expect(dropSavedStudentGrowthEdits({ bond: 50, level: 85 }, { ...state, bond: 50, level: 90 })).toEqual({
      level: 85,
    });
  });

  it("drops an unequipped 애용품 edit once the save stores it as no value", () => {
    expect(
      dropSavedStudentGrowthEdits({ equipSpecial: 0, level: 85 }, { ...state, equipSpecial: null, level: 90 }),
    ).toEqual({
      level: 85,
    });
    expect(dropSavedStudentGrowthEdits({ equipSpecial: 0 }, { ...state, equipSpecial: 2 })).toEqual({
      equipSpecial: 0,
    });
  });
});
