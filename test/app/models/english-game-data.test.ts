import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { print } from "graphql";
import { runQuery } from "~/lib/baql";
import { getTranslatedFurnitureCatalogSource } from "~/models/furniture-catalog";
import { getMainStories, getTranslatedMainStories } from "~/models/main-story";
import { getTranslatedRaidBossNames } from "~/models/raid";
import { getTranslatedGroupStories, getTranslatedMiniStories } from "~/models/side-story";

const mockedRunQuery = runQuery as jest.MockedFunction<typeof runQuery>;
jest.mock("~/lib/baql", () => ({ runQuery: jest.fn() }));

const mockCacheKeys: string[] = [];
const mockRead = (_env: Env, key: string, fetch: () => Promise<unknown>) => {
  mockCacheKeys.push(key);
  return fetch();
};
jest.mock("~/lib/cache", () => ({
  ...jest.requireActual<typeof import("~/lib/cache")>("~/lib/cache"),
  fetchSourceCached: (env: Env, key: string, fetch: () => Promise<unknown>) => mockRead(env, key, fetch),
  fetchLazySourceCached: (env: Env, key: string, fetch: () => Promise<unknown>) => mockRead(env, key, fetch),
}));

const env = {} as Env;
const translation = (value: string) => ({ language: "en", value });
const japanese = (value: string) => ({ language: "ja", value });

function answer(data: Record<string, unknown>) {
  mockedRunQuery.mockResolvedValue({ data, error: undefined } as never);
}

function sentQuery(): string {
  return print(mockedRunQuery.mock.calls[0][0] as never);
}

beforeEach(() => {
  mockedRunQuery.mockReset();
  mockCacheKeys.length = 0;
});

describe("English game data", () => {
  it("reads furniture names in English, then Japanese, then none, without the Korean description", async () => {
    answer({
      furnitures: [
        {
          uid: "1",
          localizedName: translation("White Coffee Table"),
          imageUrl: "https://assets.example/1",
          rarity: 1,
          category: "furnitures",
          subCategory: null,
          tags: [],
          interactionStudents: [{ uid: "10000", localizedName: japanese("アル") }],
        },
      ],
      furnitureThemes: [{ uid: "100", localizedName: null, previews: [], furnitures: [{ uid: "1" }] }],
    });

    const source = await getTranslatedFurnitureCatalogSource(env, "en");

    expect(source.furnitures[0].name).toBe("White Coffee Table");
    expect(source.furnitures[0].interactionStudents).toEqual([
      { uid: "10000", name: { value: "アル", language: "ja" } },
    ]);
    expect(source.themes[0]).toMatchObject({ name: null, description: null, furnitureUids: ["1"] });
    expect(sentQuery()).toContain("localizedName(languages: $languages)");
    expect(mockedRunQuery.mock.calls[0][1]).toEqual({ languages: ["en", "ja"] });
    expect(mockCacheKeys).toEqual([expect.stringContaining("all:en")]);
  });

  it("reads main story names for the English page under their own cache key", async () => {
    answer({
      mainStories: [
        {
          uid: "v1",
          name: "대책위원회 편",
          label: "Vol.1",
          season: 1,
          sortOrder: 1,
          localizedName: translation("Foreclosure Task Force"),
          chapters: [
            {
              uid: "c1",
              name: "장",
              chapterNumber: 1,
              localizedName: null,
              parts: [{ uid: "p1", name: "전편", localizedName: japanese("前編"), schedules: [] }],
            },
          ],
        },
      ],
    });

    const [volume] = await getTranslatedMainStories(env, "en");
    await getMainStories(env);

    expect(volume.name).toBe("Foreclosure Task Force");
    expect(volume.chapters[0].name).toBeNull();
    expect(volume.chapters[0].parts[0].name).toEqual({ value: "前編", language: "ja" });
    expect(mockedRunQuery.mock.calls.map((call) => call[1])).toEqual([
      { translated: true, languages: ["en", "ja"] },
      { translated: false, languages: [] },
    ]);
    expect(mockCacheKeys[0]).toBe(`${mockCacheKeys[1]}:en`);
  });

  it("reads mini and group story titles for the English page", async () => {
    answer({
      miniStories: [{ uid: "m1", localizedTitle: japanese("竜宮への道"), episodeCount: 2, schedules: [] }],
    });
    await expect(getTranslatedMiniStories(env, "en")).resolves.toMatchObject([
      { title: { value: "竜宮への道", language: "ja" } },
    ]);

    answer({
      groupStories: [
        {
          uid: "g1",
          localizedTitle: null,
          episodeCount: 1,
          unlockClub: { uid: "club" },
          unlockStudentCount: 2,
          schedules: [],
        },
      ],
    });
    await expect(getTranslatedGroupStories(env, "en")).resolves.toMatchObject([{ title: null }]);
    expect(mockCacheKeys).toEqual([expect.stringContaining("all:en"), expect.stringContaining("all:en")]);
  });

  it("names every raid boss of both servers once", async () => {
    answer({
      raidBosses: { nodes: [{ uid: "binah", localizedName: translation("Binah"), japaneseName: japanese("ビナー") }] },
    });

    await expect(getTranslatedRaidBossNames(env, "en")).resolves.toEqual([
      { uid: "binah", name: "Binah", japaneseName: "ビナー" },
    ]);
    expect(mockedRunQuery).toHaveBeenCalledTimes(1);
    expect(sentQuery()).toContain("localizedName(languages: $languages)");
    expect(mockedRunQuery.mock.calls[0][1]).toEqual({ languages: ["en", "ja"] });
    expect(mockCacheKeys).toEqual([expect.stringContaining("all:en")]);
  });

  it("names a boss also under the uid other schedules give it", async () => {
    answer({
      raidBosses: {
        nodes: [{ uid: "nightmare_train", localizedName: japanese("悪夢急行"), japaneseName: null }],
      },
    });
    const name = { value: "悪夢急行", language: "ja" };

    await expect(getTranslatedRaidBossNames(env, "en")).resolves.toEqual([
      { uid: "nightmare_train", name, japaneseName: null },
      { uid: "nightmare", name, japaneseName: null },
    ]);
  });
});
