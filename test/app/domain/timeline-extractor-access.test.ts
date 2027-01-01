import { describe, expect, it } from "@jest/globals";
import { canUseTimelineExtractor } from "~/domain/timeline-extractor-access";

describe("canUseTimelineExtractor", () => {
  it.each<[string, Parameters<typeof canUseTimelineExtractor>[0], boolean]>([
    ["an active admin", { active: true, role: "admin", labels: [] }, true],
    ["an active account with the label", { active: true, role: "guest", labels: ["timeline_extractor_access"] }, true],
    ["an account with another label only", { active: true, role: "guest", labels: ["chat_access"] }, false],
    ["an account without labels", { active: true, role: "guest", labels: [] }, false],
    ["an inactive admin", { active: false, role: "admin", labels: ["timeline_extractor_access"] }, false],
  ])("answers for %s", (_case, account, allowed) => {
    expect(canUseTimelineExtractor(account)).toBe(allowed);
  });
});
