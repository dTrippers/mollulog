import { describe, expect, it } from "@jest/globals";
import { getAccumulatedRelationshipExpForLevel, RELATIONSHIP_EXP_TABLE } from "~/domain/relationship-level";

describe("relationship EXP table", () => {
  it("accumulates each rank's EXP to the next rank, from rank 1 to 100", () => {
    expect(RELATIONSHIP_EXP_TABLE.map((entry) => entry.level)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );
    expect(getAccumulatedRelationshipExpForLevel(1)).toBe(0);
    for (const [index, entry] of RELATIONSHIP_EXP_TABLE.slice(1).entries()) {
      const previous = RELATIONSHIP_EXP_TABLE[index];
      expect(previous.expToNext).toBeGreaterThan(0);
      expect(entry.accumulatedExp).toBe(previous.accumulatedExp + previous.expToNext);
    }
    expect(RELATIONSHIP_EXP_TABLE.at(-1)?.expToNext).toBe(0);
  });
});
