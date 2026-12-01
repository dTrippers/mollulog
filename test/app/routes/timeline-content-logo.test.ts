import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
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

describe("/ai/recruit content logos", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getActiveSensei).mockResolvedValue(null);
    jest.mocked(getRecruitGoal).mockResolvedValue(null);
    jest.mocked(getFavoritedCounts).mockResolvedValue([]);
  });

  function futureContent(uid: string, contentType: string, contentUid: string | null, shopContentUid: string | null) {
    return {
      uid,
      name: uid,
      contentType,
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

  it("shows the shop event's image for a row without content_uid and an event row's own image", async () => {
    jest
      .mocked(getFutureContents)
      .mockResolvedValue([
        futureContent("steel-continent-malkuth", "event", null, "854"),
        futureContent("steel-continent", "event", "854", null),
        futureContent("mainstory-s2-ex-3-1", "main_story", "2-ex-3-1", "863"),
      ] as never);

    const result = await recruitLoader({
      request: new Request("https://mollulog.test/ai/recruit"),
      context: { cloudflare: { env: {} as Env, ctx: {} as ExecutionContext } },
      params: {},
    } as never);

    if (result.status !== "available") throw new Error("expected the recruit page data");
    // The rows are first runs starting in 2099: the event row's own image is Japanese only, and a shop event's image
    // keeps the Korean file first. A main story row's own content_uid names no image.
    expect(result.contents.map(({ uid, eventImage }) => ({ uid, eventImage }))).toEqual([
      { uid: "steel-continent-malkuth", eventImage: { eventUid: "854", locales: ["kr", "jp"] } },
      { uid: "steel-continent", eventImage: { eventUid: "854", locales: ["jp"] } },
      { uid: "mainstory-s2-ex-3-1", eventImage: null },
    ]);
  });
});
