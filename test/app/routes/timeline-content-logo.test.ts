import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { timelineContentLogoUid } from "~/domain/timeline-content";
import { getFavoritedCounts } from "~/models/favorite-students";
import { getRecruitGoal } from "~/models/recruit-recommendation-profile";
import { loader as recruitLoader } from "~/routes/ai.recruit";
import { getFutureContents } from "~/views/futures";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({
  captureServerError: jest.fn(),
  getLogger: jest.fn(() => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() })),
}));
jest.mock("~/models/favorite-students", () => ({ getFavoritedCounts: jest.fn(), getUserFavoritedStudents: jest.fn() }));
jest.mock("~/models/recruit-recommendation-profile", () => ({ getRecruitGoal: jest.fn() }));
jest.mock("~/views/futures", () => ({ getFutureContents: jest.fn() }));

describe("timelineContentLogoUid", () => {
  it("takes a row's own content_uid when it has one, even next to a shop_content_uid", () => {
    expect(timelineContentLogoUid({ contentUid: "854", shopContentUid: "854" })).toBe("854");
    expect(timelineContentLogoUid({ contentUid: "2-ex-3-1", shopContentUid: "863" })).toBe("2-ex-3-1");
  });

  it("takes the shop event's uid for a row without content_uid", () => {
    expect(timelineContentLogoUid({ contentUid: null, shopContentUid: "854" })).toBe("854");
  });

  it("has no logo for a row with neither", () => {
    expect(timelineContentLogoUid({ contentUid: null, shopContentUid: null })).toBeNull();
  });
});

describe("/ai/recruit content logos", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getActiveSensei).mockResolvedValue(null);
    jest.mocked(getRecruitGoal).mockResolvedValue(null);
    jest.mocked(getFavoritedCounts).mockResolvedValue([]);
  });

  function futureContent(uid: string, contentUid: string | null, shopContentUid: string | null) {
    return {
      uid,
      name: uid,
      contentType: "event",
      runType: "first",
      startAt: "2099-06-09T02:00:00.000Z",
      endAt: "2099-06-23T02:00:00.000Z",
      endless: false,
      isSpoiler: false,
      tags: [],
      contentUid,
      shopContentUid,
      recruitmentGroupUid: "group-1",
      recruitmentPeriod: null,
      raidInfo: undefined,
      recruitments: [
        {
          favoriteKey: "10000",
          pickup: true,
          rerun: false,
          recruitmentType: "usual",
          since: "2099-06-09T02:00:00.000Z",
          until: null,
          studentName: "학생",
          student: { uid: "10000", name: "학생" },
        },
      ],
    };
  }

  it("shows the shop event's logo for a row without content_uid and keeps a row's own logo otherwise", async () => {
    jest
      .mocked(getFutureContents)
      .mockResolvedValue([
        futureContent("steel-continent-malkuth", null, "854"),
        futureContent("steel-continent", "854", null),
        futureContent("mainstory-s2-ex-3-1", "2-ex-3-1", "863"),
      ] as never);

    const result = await recruitLoader({
      request: new Request("https://mollulog.test/ai/recruit"),
      context: { cloudflare: { env: {} as Env, ctx: {} as ExecutionContext } },
      params: {},
    } as never);

    if (result.status !== "available") throw new Error("expected the recruit page data");
    expect(result.contents.map(({ uid, logoContentUid }) => ({ uid, logoContentUid }))).toEqual([
      { uid: "steel-continent-malkuth", logoContentUid: "854" },
      { uid: "steel-continent", logoContentUid: "854" },
      { uid: "mainstory-s2-ex-3-1", logoContentUid: "2-ex-3-1" },
    ]);
  });
});
