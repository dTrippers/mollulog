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

describe("/ai/recruit 배포 pickups", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getActiveSensei).mockResolvedValue(null);
    jest.mocked(getRecruitGoal).mockResolvedValue(null);
    jest.mocked(getFavoritedCounts).mockResolvedValue([]);
  });

  function pickup(studentUid: string, recruitmentType: string) {
    return {
      favoriteKey: studentUid,
      pickup: true,
      rerun: false,
      recruitmentType,
      since: "2099-06-09T02:00:00.000Z",
      until: null,
      studentName: studentUid,
      student: { uid: studentUid, name: studentUid },
    };
  }

  function futureContent(uid: string, recruitments: ReturnType<typeof pickup>[]) {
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
      contentUid: null,
      shopContentUid: null,
      recruitmentGroupUid: "group-1",
      recruitmentPeriod: null,
      raidInfo: undefined,
      recruitments,
    };
  }

  it("leaves 배포 pickups out and does not show a content whose pickups are all 배포", async () => {
    jest
      .mocked(getFutureContents)
      .mockResolvedValue([
        futureContent("mixed", [pickup("10001", "usual"), pickup("10002", "given")]),
        futureContent("given-only", [pickup("10003", "given")]),
      ] as never);

    const result = await recruitLoader({
      request: new Request("https://mollulog.test/ai/recruit"),
      context: { cloudflare: { env: {} as Env, ctx: {} as ExecutionContext } },
      params: {},
    } as never);

    if (result.status !== "available") throw new Error("expected the recruit page data");
    expect(result.contents.map(({ uid, pickups }) => ({ uid, students: pickups.map((p) => p.studentUid) }))).toEqual([
      { uid: "mixed", students: ["10001"] },
    ]);
  });
});
