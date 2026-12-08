import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { runQuery } from "~/lib/baql";
import { getMiniStories } from "~/models/side-story";

jest.mock("~/lib/cache", () => ({
  cacheKey: (category: string, domain: string, version: number, query: string) =>
    `${category}::${domain}::v${version}::${query}`,
  ROUTE_CACHE_FRESH_TTL: 10 * 60,
  fetchLazySourceCached: jest.fn((_env: unknown, _key: string, loader: () => Promise<unknown>) => loader()),
}));

jest.mock("~/lib/baql", () => ({ runQuery: jest.fn() }));

const mockedRunQuery = runQuery as jest.MockedFunction<typeof runQuery>;
const env = {} as Env;

afterEach(() => {
  jest.clearAllMocks();
});

describe("getMiniStories", () => {
  it("keeps BAQL's null episode count of a story made from a notice, never 0", async () => {
    mockedRunQuery.mockResolvedValue({
      data: {
        miniStories: [
          {
            uid: "noticed",
            title: "공지로 만든 미니 스토리",
            episodeCount: null,
            schedules: [{ region: "jp", releasedAt: "2026-12-16T02:00:00Z" }],
          },
          { uid: "known", title: "용궁으로 가는 길", episodeCount: 2, schedules: [] },
        ],
      },
      error: undefined,
    } as never);

    await expect(getMiniStories(env)).resolves.toEqual([
      {
        uid: "noticed",
        title: "공지로 만든 미니 스토리",
        episodeCount: null,
        schedules: [{ region: "jp", releasedAt: "2026-12-16T02:00:00.000Z" }],
      },
      { uid: "known", title: "용궁으로 가는 길", episodeCount: 2, schedules: [] },
    ]);
  });

  it("names a story by its Japanese title while BAQL has no Korean one, and by neither when it has none", async () => {
    mockedRunQuery.mockResolvedValue({
      data: {
        miniStories: [
          // The 2026-12-09 plan creates this story from a JP notice with its Japanese title alone.
          { uid: "jp-only", title: null, titleJa: "怪しい配送業者", episodeCount: null, schedules: [] },
          { uid: "both", title: "용궁으로 가는 길", titleJa: "竜宮への道", episodeCount: 2, schedules: [] },
          { uid: "none", title: null, titleJa: null, episodeCount: null, schedules: [] },
        ],
      },
      error: undefined,
    } as never);

    const stories = await getMiniStories(env);

    expect(stories.map(({ uid, title }) => [uid, title])).toEqual([
      ["jp-only", "怪しい配送業者"],
      ["both", "용궁으로 가는 길"],
      ["none", null],
    ]);
  });
});
