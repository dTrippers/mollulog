import { describe, expect, it } from "@jest/globals";
import { displayAccountLabels } from "~/domain/account-label";
import { getChatAccess } from "~/domain/chat-access";
import { chatQuotaState, getChatQuotaWeek } from "~/domain/chat-quota";

describe("AI chat access", () => {
  it("opens the chat to admins without a limit and to selected accounts with the weekly limit", () => {
    expect(getChatAccess({ active: true, role: "admin", labels: [] })).toEqual({ weeklyQuestionLimit: null });
    expect(getChatAccess({ active: true, role: "guest", labels: ["official", "chat_early_access"] })).toEqual({
      weeklyQuestionLimit: 30,
    });
  });

  it("keeps it closed to other accounts and to deactivated ones", () => {
    expect(getChatAccess({ active: true, role: "guest", labels: ["official"] })).toBeNull();
    expect(getChatAccess({ active: true, role: "app_developer", labels: [] })).toBeNull();
    expect(getChatAccess({ active: false, role: "admin", labels: ["chat_early_access"] })).toBeNull();
  });

  it("never lists the access label among the labels shown to others", () => {
    expect(displayAccountLabels(["chat_early_access"])).toEqual([]);
    expect(displayAccountLabels(["chat_early_access", "official"])).toEqual(["official"]);
    expect(displayAccountLabels(null)).toEqual([]);
  });
});

describe("AI chat quota state", () => {
  it.each([
    [0, "normal", 30],
    [24, "normal", 6],
    [25, "low", 5],
    [30, "exhausted", 0],
    [31, "exhausted", 0],
  ])("is right with %d of 30 questions used", (used, kind, remaining) => {
    expect(chatQuotaState(30, used)).toEqual({ kind, remaining });
  });
});

describe("AI chat quota week", () => {
  it.each([
    ["2026-12-20T18:59:59.999Z", "2026-12-13T19:00:00.000Z", "2026-12-20T19:00:00.000Z"],
    ["2026-12-20T19:00:00.000Z", "2026-12-20T19:00:00.000Z", "2026-12-27T19:00:00.000Z"],
    ["2026-12-23T01:00:00.000Z", "2026-12-20T19:00:00.000Z", "2026-12-27T19:00:00.000Z"],
    ["2027-01-01T00:00:00.000Z", "2026-12-27T19:00:00.000Z", "2027-01-03T19:00:00.000Z"],
  ])("puts %s in the week from Monday 04:00 KST", (now, startsAt, resetsAt) => {
    expect(getChatQuotaWeek(new Date(now))).toEqual({ startsAt, resetsAt });
  });
});
