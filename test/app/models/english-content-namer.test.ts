import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { contentNameText, type EnglishContentNameRow } from "~/domain/english-content-name";
import { runQuery } from "~/lib/baql";
import { createEnglishNameReader, getEnglishContentNamer } from "~/models/english-content-namer";

jest.mock("~/lib/baql", () => ({ runQuery: jest.fn() }));

const mockScheduledReads: string[] = [];
const mockLazyReads: string[] = [];
jest.mock("~/lib/cache", () => ({
  ...jest.requireActual<typeof import("~/lib/cache")>("~/lib/cache"),
  fetchSourceCached: (_env: Env, key: string, fetch: () => Promise<unknown>) => {
    mockScheduledReads.push(key);
    return fetch();
  },
  fetchLazySourceCached: (_env: Env, key: string, fetch: () => Promise<unknown>) => {
    mockLazyReads.push(key);
    return fetch();
  },
}));

const ANSWERS: Record<string, unknown> = {
  EnglishTimelineContentNames: {
    eventContents: [],
    miniStories: [{ uid: "m1", localizedTitle: { language: "en", value: "Road to the Palace" } }],
    miniEventContents: [],
    campaigns: [],
    jointFiringDrills: [],
  },
  MainStories: { mainStories: [] },
  // The story page's own read of the same titles, which is cached for the route's fresh time.
  StoryMiniStories: {
    miniStories: [
      { uid: "m1", localizedTitle: { language: "en", value: "Road to the Palace" }, episodeCount: 1, schedules: [] },
    ],
  },
  EnglishRaidBossNames: { raidBosses: { nodes: [] } },
  AllRaidSchedules: { raidSchedules: { nodes: [] } },
};

const mockedRunQuery = runQuery as jest.MockedFunction<typeof runQuery>;
const operationName = (query: unknown) =>
  (query as { definitions: { name: { value: string } }[] }).definitions[0].name.value;

beforeEach(() => {
  mockScheduledReads.length = 0;
  mockLazyReads.length = 0;
  mockedRunQuery.mockReset();
  mockedRunQuery.mockImplementation((async (query: unknown) => ({ data: ANSWERS[operationName(query)] })) as never);
});

describe("English content names", () => {
  it("reads every name from a source the scheduled jobs refresh", async () => {
    const name = await getEnglishContentNamer({} as Env);
    const miniStory: EnglishContentNameRow = {
      contentType: "mini_story",
      contentUid: "m1",
      nameI18n: { ko: "용궁으로 가는 길" },
    };

    expect(contentNameText(name(miniStory))).toBe("Road to the Palace");
    // A source cached for the route's fresh time would make a visitor wait for BAQL every ten minutes.
    expect(mockLazyReads).toEqual([]);
    expect(mockScheduledReads).toHaveLength(5);
  });

  it("keeps the names of the other sources when one source fails, if the caller takes the failure", async () => {
    mockedRunQuery.mockImplementation((async (query: unknown) => {
      if (operationName(query) === "EnglishRaidBossNames") throw new Error("failed");
      return { data: ANSWERS[operationName(query)] };
    }) as never);
    const onSourceError = jest.fn();

    const name = await createEnglishNameReader({} as Env).everyNamer(onSourceError);

    expect(contentNameText(name({ contentType: "mini_story", contentUid: "m1", nameI18n: { ko: "용궁" } }))).toBe(
      "Road to the Palace",
    );
    expect(contentNameText(name({ contentType: "raid", contentUid: "r1", nameI18n: { ko: "비나" } }))).toBe(
      "Name unavailable",
    );
    expect(onSourceError).toHaveBeenCalledTimes(1);
    await expect(createEnglishNameReader({} as Env).everyNamer()).rejects.toThrow("failed");
  });
});
