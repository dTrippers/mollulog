import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { captureServerError, getLogger } from "~/lib/observability.server";
import { getContentsCommentSummaries } from "~/models/content.server";
import { getFavoritedCounts, getUserFavoritedStudents } from "~/models/favorite-students";
import { getRecruitmentResultsByRecruitmentGroupUids } from "~/models/recruitment-result.server";
import { getHideRecruitmentOpinions } from "~/models/sensei";
import { clientLoader, loader } from "~/routes/futures";
import { getFutureContents } from "~/views/futures";

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: jest.fn(),
}));

jest.mock("~/models/content.server", () => ({
  getContentsCommentSummaries: jest.fn(),
}));

jest.mock("~/lib/observability.server", () => ({
  captureServerError: jest.fn(),
  getLogger: jest.fn(),
}));

jest.mock("~/models/favorite-students", () => ({
  getFavoritedCounts: jest.fn(),
  getUserFavoritedStudents: jest.fn(),
}));

jest.mock("~/models/recruitment-result.server", () => ({
  getRecruitmentResultsByRecruitmentGroupUids: jest.fn(),
}));

jest.mock("~/models/sensei", () => ({
  getHideRecruitmentOpinions: jest.fn(),
}));

jest.mock("~/views/futures", () => ({
  getFutureContents: jest.fn(),
}));

const env = {} as Env;

const mockedGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockedCaptureServerError = captureServerError as jest.MockedFunction<typeof captureServerError>;
const mockedGetLogger = getLogger as jest.MockedFunction<typeof getLogger>;
const mockedGetContentsCommentSummaries = getContentsCommentSummaries as jest.MockedFunction<
  typeof getContentsCommentSummaries
>;
const mockedGetFavoritedCounts = getFavoritedCounts as jest.MockedFunction<typeof getFavoritedCounts>;
const mockedGetUserFavoritedStudents = getUserFavoritedStudents as jest.MockedFunction<typeof getUserFavoritedStudents>;
const mockedGetRecruitmentResults = getRecruitmentResultsByRecruitmentGroupUids as jest.MockedFunction<
  typeof getRecruitmentResultsByRecruitmentGroupUids
>;
const mockedGetFutureContents = getFutureContents as jest.MockedFunction<typeof getFutureContents>;
const mockedGetHideRecruitmentOpinions = getHideRecruitmentOpinions as jest.MockedFunction<
  typeof getHideRecruitmentOpinions
>;
const logger = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

const span = { setAttribute: jest.fn() };
const ctx = {
  tracing: {
    enterSpan: jest.fn(
      async (_name: string, fn: (currentSpan: { setAttribute(name: string, value: unknown): void }) => unknown) =>
        fn(span),
    ),
  },
} as unknown as ExecutionContext;

function createLoaderArgs() {
  return {
    request: new Request("https://mollulog.net/futures.data"),
    context: { cloudflare: { env, ctx } },
    params: {},
  } as never;
}

describe("futures loader data source routing", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetFutureContents.mockResolvedValue([]);
    mockedGetLogger.mockReturnValue(logger);
    mockedGetContentsCommentSummaries.mockResolvedValue({});
    mockedGetFavoritedCounts.mockResolvedValue([]);
    mockedGetUserFavoritedStudents.mockResolvedValue([]);
    mockedGetRecruitmentResults.mockResolvedValue([]);
    mockedGetHideRecruitmentOpinions.mockResolvedValue(true);
  });

  // The loader defers viewer state and comment summaries. These tests read them once they settle, as the page does.
  async function settleLoaderData(result: Awaited<ReturnType<typeof loader>>) {
    const [viewer, commentSummaries] = await Promise.all([result.viewer, result.commentSummaries]);
    return { ...result, favoritedStudents: viewer.favorites, recruitmentResults: viewer.results, commentSummaries };
  }

  it("hands the server result over un-awaited, so client navigation commits before it settles", () => {
    const serverResult = new Promise<never>(() => {});
    const serverLoader = jest.fn(() => serverResult);

    const result = clientLoader({ serverLoader } as never);

    expect(serverLoader).toHaveBeenCalledTimes(1);
    expect(result).not.toBeInstanceOf(Promise);
    expect(Object.keys(result)).toEqual(["pending"]);
    expect(result.pending).toBeInstanceOf(Promise);
  });

  it("hands a rejected server result over as the page's failed state, not a throw to the root boundary", async () => {
    const serverLoader = jest.fn(() => Promise.reject(new Error("network down")));

    const result = clientLoader({ serverLoader } as never);

    await expect(result.pending).resolves.toMatchObject({ contentsStatus: "unavailable", contents: [] });
  });

  it("turns an auth failure into the page's failed state, with the header kept and the error reported", async () => {
    const error = new Error("auth timeout");
    mockedGetActiveSensei.mockRejectedValue(error);

    const result = await loader(createLoaderArgs());

    expect(result).toMatchObject({ contentsStatus: "unavailable" });
    expect(mockedCaptureServerError).toHaveBeenCalledWith(error, { route: "futures.loader", operation: "auth" });
  });

  it("turns a recruitment opinion setting failure into the page's failed state", async () => {
    const error = new Error("setting timeout");
    mockedGetActiveSensei.mockResolvedValue({ id: 42, uid: "sensei-42", username: "sensei" } as never);
    mockedGetHideRecruitmentOpinions.mockRejectedValue(error);

    const result = await loader(createLoaderArgs());

    expect(result).toMatchObject({ contentsStatus: "unavailable" });
    expect(mockedCaptureServerError).toHaveBeenCalledWith(error, {
      route: "futures.loader",
      operation: "recruitment_opinion_setting",
    });
  });

  it("turns a favorite-count failure into the page's failed state, with an empty count list", async () => {
    const error = new Error("favorites timeout");
    mockedGetActiveSensei.mockResolvedValue(null);
    mockedGetFavoritedCounts.mockRejectedValue(error);

    const result = await loader(createLoaderArgs());

    expect(result).toMatchObject({ contentsStatus: "unavailable", favoritedCounts: [] });
    expect(mockedCaptureServerError).toHaveBeenCalledWith(error, {
      route: "futures.loader",
      operation: "favorited_counts",
    });
  });

  it("hands the cached view's simulator availability of each content to the page, without a read of its own", async () => {
    const content = (uid: string, simulatorAvailable: boolean) =>
      ({
        uid,
        name: uid,
        startAt: "2026-12-20T00:00:00.000Z",
        endAt: "2026-12-30T00:00:00.000Z",
        featuredUntil: null,
        endless: false,
        contentType: "event",
        runType: "first",
        contentUid: uid,
        shopContentUid: null,
        recruitmentGroupUid: null,
        recruitmentPeriod: null,
        confirmed: true,
        isSpoiler: false,
        tags: [],
        minigameType: null,
        recruitments: [],
        raidInfo: null,
        simulatorAvailable,
      }) as never;
    mockedGetFutureContents.mockResolvedValue([content("accepted", true), content("other", false)]);
    mockedGetActiveSensei.mockResolvedValue(null);

    const result = await loader(createLoaderArgs());

    expect(result.contents.map((item) => [item.uid, item.simulatorAvailable])).toEqual([
      ["accepted", true],
      ["other", false],
    ]);
    expect(ctx.tracing.enterSpan).not.toHaveBeenCalledWith("simulator_availability", expect.anything());
  });

  it("routes anonymous public aggregates through the PostgreSQL environment", async () => {
    mockedGetActiveSensei.mockResolvedValue(null);

    const result = await settleLoaderData(await loader(createLoaderArgs()));

    expect(result).toMatchObject({
      signedIn: false,
      favoritedStudents: { status: "available", value: null },
      favoritedCounts: [],
      recruitmentResults: { status: "available", value: [] },
      commentSummaries: { status: "available", summaries: {} },
    });
    expect(mockedGetFutureContents).toHaveBeenCalledWith(env, false, ctx);
    expect(result.hideRecruitmentOpinions).toBe(true);
    expect(mockedGetHideRecruitmentOpinions).toHaveBeenCalledWith(env, null, { ctx });
    expect(mockedGetContentsCommentSummaries).toHaveBeenCalledWith(env, [], undefined, undefined, {
      hideRecruitmentOpinions: true,
      ctx,
    });
    expect(mockedGetFavoritedCounts).toHaveBeenCalledWith(env, [], { ctx });
    expect(mockedGetUserFavoritedStudents).not.toHaveBeenCalled();
    expect(mockedGetRecruitmentResults).not.toHaveBeenCalled();
  });

  it("keeps signed-in comment and personalized reads on primary", async () => {
    const currentUser = { id: 42, uid: "sensei-42", username: "sensei" };
    mockedGetActiveSensei.mockResolvedValue(currentUser as never);
    mockedGetHideRecruitmentOpinions.mockResolvedValue(false);

    const result = await settleLoaderData(await loader(createLoaderArgs()));

    expect(result).toMatchObject({
      signedIn: true,
      favoritedStudents: { status: "available", value: [] },
      favoritedCounts: [],
      recruitmentResults: { status: "available", value: [] },
    });
    expect(result.hideRecruitmentOpinions).toBe(false);
    expect(mockedGetHideRecruitmentOpinions).toHaveBeenCalledWith(env, currentUser, { ctx });
    expect(mockedGetContentsCommentSummaries).toHaveBeenCalledWith(env, [], 42, undefined, {
      hideRecruitmentOpinions: false,
      ctx,
    });
    expect(mockedGetFutureContents).toHaveBeenCalledWith(env, false, ctx);
    expect(mockedGetFavoritedCounts).toHaveBeenCalledWith(env, [], { ctx });
    expect(mockedGetUserFavoritedStudents).toHaveBeenCalledWith(env, 42, undefined, { ctx });
    expect(mockedGetRecruitmentResults).toHaveBeenCalledWith(env, 42, []);
  });

  it("keeps the futures loader available when comment summaries fail", async () => {
    const error = new Error("PostgreSQL timeout");
    mockedGetActiveSensei.mockResolvedValue(null);
    mockedGetContentsCommentSummaries.mockRejectedValue(error);

    const result = await settleLoaderData(await loader(createLoaderArgs()));

    expect(result).toMatchObject({
      signedIn: false,
      favoritedStudents: { status: "available", value: null },
      favoritedCounts: [],
      recruitmentResults: { status: "available", value: [] },
      commentSummaries: { status: "unavailable" },
    });
    expect(logger.error).toHaveBeenCalledWith("Failed to load futures comment summaries", error, {
      route: "futures.loader",
      operation: "comment_summaries",
      signedIn: false,
      contentCount: 0,
    });
    expect(mockedCaptureServerError).toHaveBeenCalledWith(error, {
      route: "futures.loader",
      operation: "comment_summaries",
      signedIn: false,
      contentCount: 0,
    });
  });

  it("passes the normalized recruitment period through the loader without caching a notice", async () => {
    mockedGetActiveSensei.mockResolvedValue(null);
    mockedGetFutureContents.mockResolvedValue([
      {
        uid: "future-event",
        name: "미래 이벤트",
        startAt: "2030-01-10T00:00:00.000Z",
        endAt: "2030-01-20T00:00:00.000Z",
        endless: false,
        contentType: "event",
        runType: "first",
        contentUid: "event-1",
        shopContentUid: "event-1-shop",
        recruitmentGroupUid: "group-a",
        recruitmentPeriod: {
          startAt: "2030-01-11T00:00:00.000Z",
          endAt: "2030-01-21T00:00:00.000Z",
        },
        imageUrl: null,
        confirmed: true,
        isSpoiler: false,
        tags: [],
        minigameType: "treasure_hunt",
        recruitments: [],
      },
    ] as never);

    const result = await loader(createLoaderArgs());

    expect(result.contents[0]).toMatchObject({
      // The page picks the logo from these: the shop event's for a row without content_uid.
      contentUid: "event-1",
      shopContentUid: "event-1-shop",
      recruitmentGroupUid: "group-a",
      minigameType: "treasure_hunt",
      recruitmentPeriod: {
        startAt: "2030-01-11T00:00:00.000Z",
        endAt: "2030-01-21T00:00:00.000Z",
      },
    });
    expect(result.contents[0]).not.toHaveProperty("recruitmentPeriodNotice");
  });
});
