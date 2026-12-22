import { describe, expect, it } from "@jest/globals";
import { canClearWithRecruitedTiers, type RaidFormationTierSlot } from "~/domain/raid-formation";

// a: 5★ (5), b: 전용무기 2 (7), primary: 전용무기 4 (9); x is not recruited.
const tiers = { a: 5, b: 7, primary: 9 };
const forms = { form: { primaryUid: "primary" } };
const canClear = (slots: RaidFormationTierSlot[] | null) => canClearWithRecruitedTiers(slots, tiers, forms);

describe("canClearWithRecruitedTiers", () => {
  it("passes when every slot's tier is met", () => {
    expect(
      canClear([
        { uid: "a", tier: 5 },
        { uid: "b", tier: 7 },
        { uid: "primary", tier: 9 },
      ]),
    ).toBe(true);
  });

  it("passes with one slot short, a student not recruited or one below the tier", () => {
    expect(
      canClear([
        { uid: "a", tier: 5 },
        { uid: "x", tier: 3 },
      ]),
    ).toBe(true);
    expect(
      canClear([
        { uid: "a", tier: 6 },
        { uid: "b", tier: 7 },
      ]),
    ).toBe(true);
  });

  it("fails with two slots short across the parties, one below the tier and one not recruited", () => {
    expect(
      canClear([
        { uid: "a", tier: 6 },
        { uid: "b", tier: 7 },
        { uid: "x", tier: 1 },
      ]),
    ).toBe(false);
  });

  it("counts a helper's slot like any other", () => {
    // The clear borrowed b at 전용무기 3, which the Sensei's b (전용무기 2) is below, and also needs x.
    expect(
      canClear([
        { uid: "b", tier: 8 },
        { uid: "x", tier: 5 },
      ]),
    ).toBe(false);
  });

  it("reads another form's tier from its representative", () => {
    expect(
      canClear([
        { uid: "form", tier: 9 },
        { uid: "x", tier: 5 },
      ]),
    ).toBe(true);
  });

  it("never passes without a known tier for every slot", () => {
    expect(canClear(null)).toBe(false);
    expect(canClear([])).toBe(false);
    expect(
      canClear([
        { uid: "a", tier: 5 },
        { uid: "b", tier: null },
      ]),
    ).toBe(false);
  });
});
