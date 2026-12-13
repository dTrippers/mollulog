import { describe, expect, it } from "@jest/globals";
import { partiesContainExactParties } from "~/domain/raid-exact-parties";

describe("records holding an exact formation", () => {
  it("matches parties with the same students in any order", () => {
    expect(partiesContainExactParties([["b", "a", null], ["c"]], [["a", "b"]])).toBe(true);
    expect(partiesContainExactParties([["a", "b"]], [["a", "b"], ["c"]])).toBe(false);
    expect(partiesContainExactParties([["a", "b", "c"]], [["a", "b"]])).toBe(false);
  });

  it("uses each recorded party once", () => {
    expect(partiesContainExactParties([["a"]], [["a"], ["a"]])).toBe(false);
    expect(partiesContainExactParties([["a"], ["a"]], [["a"], ["a"]])).toBe(true);
  });
});
