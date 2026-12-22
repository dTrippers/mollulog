import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getCommunityFeedPage } from "~/models/community.server";
import { getHideRecruitmentOpinions } from "~/models/sensei";
import { loader } from "~/routes/community";
import { enrichCommunityFeedPosts } from "~/views/community.server";

const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => logger }));
jest.mock("~/models/community.server", () => ({ getCommunityFeedPage: jest.fn() }));
jest.mock("~/models/sensei", () => ({ getHideRecruitmentOpinions: jest.fn() }));
jest.mock("~/views/community.server", () => ({ enrichCommunityFeedPosts: jest.fn() }));

const mockSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockHide = getHideRecruitmentOpinions as jest.MockedFunction<typeof getHideRecruitmentOpinions>;
const mockFeedPage = getCommunityFeedPage as jest.MockedFunction<typeof getCommunityFeedPage>;
const mockEnrich = enrichCommunityFeedPosts as jest.MockedFunction<typeof enrichCommunityFeedPosts>;

function callLoader(search = "") {
  return loader({
    request: new Request(`https://mollulog.test/community${search}`),
    context: { cloudflare: { env: {} as Env, ctx: {} as ExecutionContext } },
    params: {},
  } as never);
}

beforeEach(() => {
  jest.resetAllMocks();
  mockSensei.mockResolvedValue({ id: 7 } as never);
  mockFeedPage.mockResolvedValue({ items: [], page: 1, totalPages: 1 } as never);
  mockEnrich.mockResolvedValue({ posts: [], studentsByUid: {} } as never);
});

describe("community loader", () => {
  it("answers with the viewer's setting before the feed has loaded, and queries the feed with it", async () => {
    mockHide.mockResolvedValue(false);
    mockFeedPage.mockReturnValue(new Promise(() => undefined) as never);

    const data = await callLoader();
    expect(data.hideRecruitmentOpinions).toBe(false);
    expect(mockFeedPage).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ hideRecruitmentOpinions: false }),
    );
  });

  it("asks for every type when a viewer without recruitment results has all of their chips pressed", async () => {
    mockHide.mockResolvedValue(true);
    await (await callLoader("?type=student_review&type=event_opinion&type=youtube_video")).feed;
    const postTypes = (mockFeedPage.mock.calls[0]?.[1] as { postTypes: string[] }).postTypes;
    expect(postTypes).toHaveLength(5);
  });

  it("answers a feed that failed, and queries no posts, when the setting cannot be read", async () => {
    mockHide.mockRejectedValue(new Error("db down"));

    const data = await callLoader();
    expect(data.hideRecruitmentOpinions).toBeNull();
    expect(await data.feed).toMatchObject({ failed: true, posts: [] });
    expect(mockFeedPage).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });
});
