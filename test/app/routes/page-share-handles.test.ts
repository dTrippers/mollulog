import { describe, expect, it, jest } from "@jest/globals";
import { isPageShareHidden, resolvePageShareUrl } from "~/lib/page-share";
import { handle as userHandle } from "~/routes/$username";
import { handle as userStudentsHandle } from "~/routes/$username.students";
import { handle as pickupEditHandle } from "~/routes/$username_.pickups.edit.$id";
import { handle as raidEditHandle } from "~/routes/$username_.raids.$id_.edit";
import { handle as raidNewHandle } from "~/routes/$username_.raids.new";
import { handle as raidTableHandle } from "~/routes/$username_.raids.table";
import { handle as chatHandle } from "~/routes/chat";
import { handle as scannerHandle } from "~/routes/scanner";
import { handle as securityCampaignHandle } from "~/routes/security-campaign";
import { handle as studentGradeHandle } from "~/routes/students.$id.grade";
import { handle as timelineHandle } from "~/routes/timelines.$uid";
import { handle as timelineViewerHandle } from "~/routes/timelines.$uid_.viewer";
import { handle as timelinePartiesHandle } from "~/routes/timelines.parties.$username";

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: jest.fn(async () => null),
}));

const search = (value = "") => new URLSearchParams(value);

describe("routes that declare a page share rule", () => {
  it("hide the share button on a private profile", () => {
    for (const handle of [userHandle, timelinePartiesHandle]) {
      expect(isPageShareHidden([{ handle, data: { profileVisibility: "public" } }], search())).toBe(false);
      expect(isPageShareHidden([{ handle, data: { profileVisibility: "private" } }], search())).toBe(true);
    }
  });

  it("hide it on a growth view others cannot open", () => {
    const at = (profileVisibility: string, growthVisibility: boolean) => [
      { handle: userHandle, data: { profileVisibility } },
      { handle: userStudentsHandle, data: { view: "growth", profileVisibility, growthVisibility } },
    ];
    expect(isPageShareHidden(at("public", true), search("view=growth"))).toBe(false);
    expect(isPageShareHidden(at("public", false), search("view=growth"))).toBe(true);
  });

  // Neither route sends a signed-out visitor to `/unauthorized` (the chat answers 404, the grading page sends them to the
  // student page), so the sign-in guard test does not cover them and they are pinned here by name.
  it("always hide it on the chat and on a student grading page", () => {
    expect(isPageShareHidden([{ handle: chatHandle, data: {} }], search())).toBe(true);
    expect(isPageShareHidden([{ handle: studentGradeHandle, data: {} }], search())).toBe(true);
  });

  it("always hide it on the chat, the scanner and the owner's record editors", () => {
    for (const handle of [
      chatHandle,
      scannerHandle,
      pickupEditHandle,
      raidEditHandle,
      raidNewHandle,
      raidTableHandle,
    ]) {
      expect(isPageShareHidden([{ handle, data: null }], search())).toBe(true);
    }
  });

  it("hide it on a timeline only its author can open", () => {
    for (const handle of [timelineHandle, timelineViewerHandle]) {
      const at = (timelineVisibility: string, authorProfileVisibility: string) => [
        { handle, data: { timelineVisibility, authorProfileVisibility } },
      ];
      expect(isPageShareHidden(at("public", "public"), search())).toBe(false);
      expect(isPageShareHidden(at("unlisted", "public"), search())).toBe(false);
      expect(isPageShareHidden(at("private", "public"), search())).toBe(true);
      expect(isPageShareHidden(at("unlisted", "private"), search())).toBe(true);
    }
  });

  it("drop the referral parameters from a security campaign link", () => {
    expect(
      resolvePageShareUrl(
        [{ handle: securityCampaignHandle, data: {} }],
        "https://mollulog.test/security-campaign?ref=token&from=site-banner",
      ),
    ).toBe("https://mollulog.test/security-campaign");
  });
});
