import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { raidFormationVideoCursor } from "~/domain/raid-formation";
import { getRaidFormationVideos } from "~/models/raid-video-formations.server";
import { getRecruitedStudentTiers } from "~/models/recruited-student";
import { getStudentForms } from "~/models/student";
import { loader } from "~/routes/api.raid-formation-videos";

const mockGetFormationVideos = getRaidFormationVideos as jest.MockedFunction<typeof getRaidFormationVideos>;

const mockGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockGetRecruitedTiers = getRecruitedStudentTiers as jest.MockedFunction<typeof getRecruitedStudentTiers>;
const mockGetStudentForms = getStudentForms as jest.MockedFunction<typeof getStudentForms>;

jest.mock("~/models/raid-video-formations.server", () => ({ getRaidFormationVideos: jest.fn() }));
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/models/recruited-student", () => ({ getRecruitedStudentTiers: jest.fn() }));
jest.mock("~/models/student", () => ({ getStudentForms: jest.fn() }));

const env = {} as Env;
const ctx = {} as ExecutionContext;
const after = { score: null, publishedAt: "2026-12-01T00:00:00.000Z", youtubeId: "v3" };

function loaderArgs(query: string) {
  return {
    request: new Request(`https://mollulog.test/api/raid-formation-videos?${query}`),
    context: { cloudflare: { env, ctx } },
  } as never;
}

function video(youtubeId: string) {
  return {
    youtubeId,
    title: youtubeId,
    channelTitle: "channel",
    thumbnailUrl: "",
    publishedAt: "2026-11-30T00:00:00.000Z",
    raidType: "total_assault",
    score: null,
    approximateScore: null,
    rank: null,
    parties: [["s1"]],
    partyTiers: null,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetActiveSensei.mockResolvedValue(null);
  mockGetRecruitedTiers.mockResolvedValue({});
  mockGetStudentForms.mockResolvedValue({});
});

describe("raid formation videos API", () => {
  it("returns the videos after the cursor and the cursor of the ones after them", async () => {
    const next = { score: null, publishedAt: "2026-11-30T00:00:00.000Z", youtubeId: "v4" };
    mockGetFormationVideos.mockResolvedValue(new Map([["nightmare:heavy:s1", { videos: [video("v4")], next }]]));
    const params = new URLSearchParams({
      boss: "nightmare_train",
      defenseType: "heavy",
      formationTerrain: "outdoor",
      key: "s1",
      sort: "recent",
      after: raidFormationVideoCursor(after),
    });

    const result = await loader(loaderArgs(params.toString()));

    expect(mockGetFormationVideos).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ boss: "nightmare_train", defenseType: "heavy" }),
      expect.objectContaining({
        formations: [{ boss: "nightmare_train", terrain: "outdoor", defenseType: "heavy", key: "s1" }],
        after,
        sort: "recent",
        limit: 10,
      }),
      { ctx },
    );
    expect(result).toEqual({
      videos: [expect.objectContaining({ youtubeId: "v4" })],
      nextCursor: raidFormationVideoCursor(next),
    });
  });

  it("reads the HTML escapes some stored titles and channels keep as text", async () => {
    mockGetFormationVideos.mockResolvedValue(
      new Map([
        [
          "kaiten:heavy:s1",
          {
            videos: [
              {
                ...video("v5"),
                title: "神秘 &amp;爆発 &quot;TL&quot; &lt;3&gt; Sensei&#39;s",
                channelTitle: "Tom &amp; Jerry",
              },
            ],
            next: null,
          },
        ],
      ]),
    );
    const params = new URLSearchParams({
      boss: "kaiten",
      defenseType: "heavy",
      formationTerrain: "indoor",
      key: "s1",
      after: raidFormationVideoCursor(after),
    });

    const result = (await loader(loaderArgs(params.toString()))) as {
      videos: { title: string; channelTitle: string }[];
    };

    expect(result.videos[0]).toMatchObject({ title: `神秘 &爆発 "TL" <3> Sensei's`, channelTitle: "Tom & Jerry" });
  });

  it("marks the videos the signed-in Sensei can clear with their tiers, and none for signed-out readers", async () => {
    mockGetFormationVideos.mockResolvedValue(
      new Map([
        [
          "kaiten:heavy:a,b",
          {
            videos: [
              { ...video("fits"), parties: [["a", "b"]], partyTiers: [[5, 8]] },
              { ...video("short"), parties: [["a", "b"]], partyTiers: [[6, 8]] },
              { ...video("untiered"), parties: [["a", "b"]], partyTiers: null },
            ],
            next: null,
          },
        ],
      ]),
    );
    mockGetRecruitedTiers.mockResolvedValue({ a: 5, b: 7 });
    const params = new URLSearchParams({
      boss: "kaiten",
      defenseType: "heavy",
      formationTerrain: "indoor",
      key: "a,b",
      after: raidFormationVideoCursor(after),
    });
    const badges = async () => {
      const result = (await loader(loaderArgs(params.toString()))) as {
        videos: { youtubeId: string; clearableWithTiers: boolean }[];
      };
      return Object.fromEntries(result.videos.map((v) => [v.youtubeId, v.clearableWithTiers]));
    };

    await expect(badges()).resolves.toEqual({ fits: false, short: false, untiered: false });
    expect(mockGetRecruitedTiers).not.toHaveBeenCalled();

    mockGetActiveSensei.mockResolvedValue({ id: 7, username: "sensei" } as never);
    await expect(badges()).resolves.toEqual({ fits: true, short: false, untiered: false });
    expect(mockGetRecruitedTiers).toHaveBeenCalledWith(env, 7);
  });

  it("asks for the unknown-terrain card's videos by no terrain, whatever the page's terrain filter", async () => {
    mockGetFormationVideos.mockResolvedValue(new Map());
    const params = new URLSearchParams({
      boss: "kaiten",
      defenseType: "heavy",
      formationTerrain: "",
      key: "s1",
      after: raidFormationVideoCursor(after),
    });

    await loader(loaderArgs(params.toString()));

    expect(mockGetFormationVideos).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ terrain: null }),
      expect.objectContaining({ formations: [{ boss: "kaiten", terrain: null, defenseType: "heavy", key: "s1" }] }),
      { ctx },
    );
  });

  it("rejects a request that does not name the card's terrain", async () => {
    const params = new URLSearchParams({
      boss: "kaiten",
      defenseType: "heavy",
      key: "s1",
      after: raidFormationVideoCursor(after),
    });

    await expect(loader(loaderArgs(params.toString()))).rejects.toMatchObject({ init: { status: 400 } });
    expect(mockGetFormationVideos).not.toHaveBeenCalled();
  });

  it("rejects a request without a cursor it can read", async () => {
    for (const cursor of ["", "3", '["x"]', '[null,"not a date","v3"]']) {
      const params = new URLSearchParams({
        boss: "kaiten",
        defenseType: "heavy",
        formationTerrain: "indoor",
        key: "s1",
        after: cursor,
      });
      await expect(loader(loaderArgs(params.toString()))).rejects.toMatchObject({ init: { status: 400 } });
    }
    expect(mockGetFormationVideos).not.toHaveBeenCalled();
  });
});
