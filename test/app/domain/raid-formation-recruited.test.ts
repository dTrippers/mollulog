import { describe, expect, it } from "@jest/globals";
import { canFieldRaidFormation, isRecruitedStudent, raidFormationKey } from "~/domain/raid-formation";

const tiers = { a: 5, b: 5, c: 3, d: 5, primary: 5 };
const forms = { form: { primaryUid: "primary" } };
const isRecruited = (uid: string) => isRecruitedStudent(uid, tiers, forms);

describe("canFieldRaidFormation", () => {
  it("passes a formation of recruited students only", () => {
    expect(
      canFieldRaidFormation(
        raidFormationKey([
          ["a", "b"],
          ["c", "d"],
        ]),
        isRecruited,
      ),
    ).toBe(true);
  });

  it("passes a formation with one student to borrow as a helper", () => {
    expect(
      canFieldRaidFormation(
        raidFormationKey([
          ["a", "b"],
          ["c", "x"],
        ]),
        isRecruited,
      ),
    ).toBe(true);
  });

  it("drops a formation whose two students not recruited sit in different parties", () => {
    expect(
      canFieldRaidFormation(
        raidFormationKey([
          ["a", "x"],
          ["c", "y"],
        ]),
        isRecruited,
      ),
    ).toBe(false);
  });

  it("counts another form of a student as recruited through its representative", () => {
    expect(isRecruited("form")).toBe(true);
    expect(
      canFieldRaidFormation(
        raidFormationKey([
          ["a", "form"],
          ["c", "x"],
        ]),
        isRecruited,
      ),
    ).toBe(true);
  });
});
