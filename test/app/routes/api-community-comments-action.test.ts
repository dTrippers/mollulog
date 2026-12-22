import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import {
  createCommunityComment,
  deleteCommunityComment,
  getNestedCommunityComments,
  updateCommunityComment,
} from "~/models/community.server";
import { clientAction, action as commentsAction } from "~/routes/api.community.posts.$uid.comments";

const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => logger }));
jest.mock("~/models/community.server", () => ({
  createCommunityComment: jest.fn(),
  deleteCommunityComment: jest.fn(),
  getNestedCommunityComments: jest.fn(),
  updateCommunityComment: jest.fn(),
}));

const mockSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockCreate = createCommunityComment as jest.MockedFunction<typeof createCommunityComment>;
const mockUpdate = updateCommunityComment as jest.MockedFunction<typeof updateCommunityComment>;
const mockDelete = deleteCommunityComment as jest.MockedFunction<typeof deleteCommunityComment>;
const mockRead = getNestedCommunityComments as jest.MockedFunction<typeof getNestedCommunityComments>;

const env = {} as Env;
const ctx = {} as ExecutionContext;

function call(body: unknown) {
  const request = new Request("https://mollulog.test/api/community/posts/p1/comments", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
  return commentsAction({ request, params: { uid: "p1" }, context: { cloudflare: { env, ctx } } } as never);
}

beforeEach(() => {
  jest.resetAllMocks();
  mockSensei.mockResolvedValue({ id: 7, username: "arona" } as never);
  mockRead.mockResolvedValue([]);
});

describe("the community comments action", () => {
  it("answers a write that failed as not saved, as data", async () => {
    mockCreate.mockRejectedValue(new Error("database down"));
    const result = await call({ action: "create", body: "안녕" });
    expect(result).toMatchObject({
      data: { kind: "communityEngagementFailed", targetUid: "p1" },
      init: { status: 500 },
    });
    expect(mockRead).not.toHaveBeenCalled();
  });

  it("returns the thread after a write that worked", async () => {
    const result = await call({ action: "create", body: "안녕" });
    expect(result).toEqual({ kind: "communityPostCommentsChanged", postUid: "p1", comments: [] });
  });

  it.each([
    ["create", { action: "create", body: "안녕" }],
    ["update", { action: "update", commentUid: "c1", body: "고침" }],
    ["delete", { action: "delete", commentUid: "c1" }],
  ])("throws a response, not 'not saved', when the %s worked and the thread cannot be read back", async (_name, body) => {
    mockRead.mockRejectedValue(new Error("read failed"));
    let thrown: unknown;
    try {
      await call(body);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(500);
    // The write was made once; nothing offers it for sending again.
    expect(mockCreate.mock.calls.length + mockUpdate.mock.calls.length + mockDelete.mock.calls.length).toBe(1);
    expect(logger.error).toHaveBeenCalled();
  });

  it("passes that response on through the client action instead of turning it into not saved", async () => {
    const serverAction = async () => {
      throw new Response("The comment was saved, but the comments could not be loaded", { status: 500 });
    };
    await expect(clientAction({ serverAction, params: { uid: "p1" } } as never)).rejects.toBeInstanceOf(Response);
  });
});
