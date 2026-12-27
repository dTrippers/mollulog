import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import {
  clonePostgresWalkthroughTimeline,
  deletePostgresWalkthroughTimelineWithCommunityPost,
  getPostgresWalkthroughTimeline,
} from "~/db/postgres/walkthrough-timelines";
import { getSenseiById } from "~/models/sensei";
import { copySourceVideo, readSourceVideo, removeSourceVideo } from "~/models/timeline-extraction.server";
import { readTimelineVideo } from "~/routes/timeline-extractor._components/source-video.server";
import { action } from "~/routes/timelines.$uid";

const mockedGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockedDeleteTimeline = deletePostgresWalkthroughTimelineWithCommunityPost as jest.MockedFunction<
  typeof deletePostgresWalkthroughTimelineWithCommunityPost
>;
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/db/postgres/walkthrough-timelines", () => ({
  clonePostgresWalkthroughTimeline: jest.fn(),
  deletePostgresWalkthroughTimelineWithCommunityPost: jest.fn(),
  getPostgresWalkthroughTimeline: jest.fn(),
}));
jest.mock("~/models/sensei", () => ({
  getSenseiById: jest.fn(),
  isSenseiProfileVisibleTo: () => true,
}));
jest.mock("~/models/timeline-extraction.server", () => ({
  copySourceVideo: jest.fn(),
  readSourceVideo: jest.fn(),
  removeSourceVideo: jest.fn(),
}));
jest.mock("~/lib/observability.server", () => ({
  getLogger: () => logger,
}));

const env = {} as Env;
const ctx = {} as ExecutionContext;

function actionArgs(request: Request) {
  return {
    context: { cloudflare: { env, ctx } },
    request,
    params: { uid: "timeline-1" },
  } as never;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedGetActiveSensei.mockResolvedValue({ id: 7, username: "sensei" } as never);
  mockedDeleteTimeline.mockResolvedValue(true);
});

describe("walkthrough timeline detail delete action", () => {
  it("returns a safe retryable error when deletion fails unexpectedly", async () => {
    const internalError = new Error("database timeout; password=secret");
    mockedDeleteTimeline.mockRejectedValueOnce(internalError);

    const formData = new FormData();
    formData.set("intent", "delete");
    const response = await action(
      actionArgs(new Request("https://mollulog.test/timelines/timeline-1", { method: "POST", body: formData })),
    );

    expect(response).toMatchObject({
      data: { error: "타임라인을 삭제하지 못했어요." },
      init: { status: 500 },
    });
    expect(JSON.stringify(response)).not.toContain("password=secret");
    expect(logger.error).toHaveBeenCalledWith(
      "Failed to delete walkthrough timeline",
      internalError,
      expect.objectContaining({ operation: "delete", timelineUid: "timeline-1", userId: 7 }),
    );
  });
});

describe("the source video of a walkthrough timeline", () => {
  const submit = (intent: string) => {
    const formData = new FormData();
    formData.set("intent", intent);
    return action(
      actionArgs(new Request("https://mollulog.test/timelines/timeline-1", { method: "POST", body: formData })),
    ) as Promise<Response>;
  };

  beforeEach(() => {
    jest.mocked(getPostgresWalkthroughTimeline).mockResolvedValue({ userId: 7, visibility: "private" } as never);
    jest.mocked(getSenseiById).mockResolvedValue({ id: 7 } as never);
    jest.mocked(clonePostgresWalkthroughTimeline).mockResolvedValue({ uid: "timeline-2" } as never);
  });

  it("is copied with a clone", async () => {
    const response = await submit("clone");

    expect(response.headers.get("Location")).toBe("/timelines/timeline-2/edit");
    expect(copySourceVideo).toHaveBeenCalledWith(
      env,
      { fromTimelineUid: "timeline-1", toTimelineUid: "timeline-2" },
      { ctx },
    );
  });

  it("is removed with a deleted timeline, and kept when the deletion is refused", async () => {
    await submit("delete");
    expect(removeSourceVideo).toHaveBeenCalledWith(env, "timeline-1", { ctx });

    jest.mocked(removeSourceVideo).mockClear();
    mockedDeleteTimeline.mockResolvedValueOnce(false);
    await submit("delete").catch(() => undefined);
    expect(removeSourceVideo).not.toHaveBeenCalled();
  });

  it("does not stop a clone or a deletion when its own write fails", async () => {
    jest.mocked(copySourceVideo).mockRejectedValueOnce(new Error("unavailable"));
    jest.mocked(removeSourceVideo).mockRejectedValueOnce(new Error("unavailable"));

    expect((await submit("clone")).status).toBe(302);
    expect((await submit("delete")).status).toBe(302);
    expect(logger.error).toHaveBeenCalledTimes(2);
  });

  it("is left out of the page when it cannot be read", async () => {
    jest.mocked(readSourceVideo).mockRejectedValueOnce(new Error("unavailable"));

    await expect(readTimelineVideo(env, ctx, "timeline-1")).resolves.toBeNull();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });
});
