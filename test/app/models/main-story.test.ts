import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { print } from "graphql";
import { runQuery } from "~/lib/baql";
import { fetchSourceCached } from "~/lib/cache";
import { getKoreanMainStories } from "~/models/main-story.server";
import { getMainStoryScheduleRows } from "~/models/timeline-content.server";

jest.mock("~/lib/cache", () => ({
  cacheKey: (category: string, domain: string, version: number, query: string) =>
    `${category}::${domain}::v${version}::${query}`,
  fetchSourceCached: jest.fn((_env: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
}));
jest.mock("~/lib/baql", () => ({ runQuery: jest.fn() }));
jest.mock("~/models/timeline-content.server", () => ({ getMainStoryScheduleRows: jest.fn() }));

const mockedRunQuery = jest.mocked(runQuery);
const mockedGetMainStoryScheduleRows = jest.mocked(getMainStoryScheduleRows);
const env = {} as Env;

function part(uid: string, schedules: { region: string; releasedAt: string }[]) {
  return { uid, name: null, episodeStart: 1, episodeEnd: 4, sortOrder: 1, schedules };
}

function mainStoriesResult(parts: ReturnType<typeof part>[]) {
  return {
    data: {
      mainStories: [
        {
          uid: "volume-2-2",
          name: "에덴 조약 편",
          label: "Vol.2-2",
          season: 2,
          sortOrder: 1,
          chapters: [{ uid: "chapter-2-2-1", name: null, chapterNumber: 1, parts }],
        },
      ],
    },
    error: undefined,
  } as never;
}

function mainStoryRow(uid: string, contentUid: string, startAt: string) {
  return { uid, contentType: "main_story" as const, contentUid, startAt };
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("getKoreanMainStories", () => {
  it("gives each part BAQL's gl release date, a forecast from its main story row, or none", async () => {
    mockedRunQuery.mockResolvedValue(
      mainStoriesResult([
        part("2-2-1-1", [
          { region: "jp", releasedAt: "2025-06-01T02:00:00Z" },
          { region: "gl", releasedAt: "2026-12-08T02:00:00Z" },
        ]),
        part("2-2-1-2", [{ region: "jp", releasedAt: "2025-06-15T02:00:00Z" }]),
        part("2-2-1-3", [{ region: "jp", releasedAt: "2025-07-01T02:00:00Z" }]),
      ]),
    );
    mockedGetMainStoryScheduleRows.mockResolvedValue([
      // BAQL's gl date wins over the row of a part that has one.
      mainStoryRow("mainstory-s2-2-1-1", "2-2-1-1", "2026-12-01T02:00:00.000Z"),
      mainStoryRow("mainstory-s2-2-1-2", "2-2-1-2", "2026-12-22T02:00:00.000Z"),
    ]);

    const [volume] = await getKoreanMainStories(env);

    expect(volume.chapters[0].parts).toEqual([
      expect.objectContaining({
        uid: "2-2-1-1",
        koreanRelease: { kind: "confirmed", releasedAt: "2026-12-08T02:00:00.000Z" },
      }),
      expect.objectContaining({
        uid: "2-2-1-2",
        koreanRelease: { kind: "forecast", releasedAt: "2026-12-22T02:00:00.000Z" },
      }),
      expect.objectContaining({ uid: "2-2-1-3", koreanRelease: null }),
    ]);
    expect(volume.chapters[0].parts[0]).not.toHaveProperty("schedules");
  });

  it("does not request BAQL's deprecated confirmed field and keeps the BAQL list under a new cache key", async () => {
    mockedRunQuery.mockResolvedValue(mainStoriesResult([]));
    mockedGetMainStoryScheduleRows.mockResolvedValue([]);

    await getKoreanMainStories(env, { forceRefresh: true });

    expect(print(mockedRunQuery.mock.calls[0][0] as never)).not.toContain("confirmed");
    expect(fetchSourceCached).toHaveBeenCalledWith(env, "source::main-story::v2::all", expect.any(Function), true);
  });

  it("surfaces a failure to read the main story rows instead of returning BAQL's dates alone", async () => {
    mockedRunQuery.mockResolvedValue(mainStoriesResult([part("2-2-1-1", [])]));
    mockedGetMainStoryScheduleRows.mockRejectedValue(new Error("database unavailable"));

    await expect(getKoreanMainStories(env)).rejects.toThrow("database unavailable");
  });
});
