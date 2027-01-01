import { describe, expect, it } from "@jest/globals";
import { findRecruitmentGroupCompletionEntry } from "~/domain/pyroxene-recruitment-group-entry";

const entry = (uid: string, recruitmentGroupUid: string | null) => ({ kind: "event", uid, recruitmentGroupUid });

describe("findRecruitmentGroupCompletionEntry", () => {
  it("picks the merged entry of a shared group even when a reward-only sibling comes first", () => {
    const contents = [entry("rerun", "g"), entry("group:g", "g"), entry("permanent", "g")];

    expect(findRecruitmentGroupCompletionEntry(contents, "g")?.uid).toBe("group:g");
  });

  it("picks the only event of an unshared group", () => {
    const contents = [entry("other", "h"), entry("event", "g")];

    expect(findRecruitmentGroupCompletionEntry(contents, "g")?.uid).toBe("event");
  });

  it("finds nothing for a group outside the schedule", () => {
    expect(findRecruitmentGroupCompletionEntry([entry("event", "g"), { kind: "raid", uid: "raid" }], "x")).toBe(
      undefined,
    );
  });
});
