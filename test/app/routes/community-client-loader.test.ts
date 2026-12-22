import { describe, expect, it } from "@jest/globals";
import { clientLoader } from "~/routes/community";

const loaderArgs = (serverLoader: () => Promise<unknown>, url = "/community?type=youtube_video&page=2") =>
  ({ request: new Request(`http://localhost${url}`), serverLoader }) as never;

describe("community clientLoader", () => {
  it("answers a request with no answer as a feed that failed, for the same address", async () => {
    const result = (await clientLoader(
      loaderArgs(async () => {
        throw new TypeError("Failed to fetch");
      }),
    )) as { postTypes: string[]; feed: Promise<{ failed: boolean; page: number; posts: unknown[] }> };
    expect(result.postTypes).toEqual(["youtube_video"]);
    expect(await result.feed).toMatchObject({ failed: true, page: 2, posts: [] });
  });

  it("does not hide a thrown response", async () => {
    await expect(
      clientLoader(
        loaderArgs(async () => {
          throw new Response("gone", { status: 404 });
        }),
      ),
    ).rejects.toBeInstanceOf(Response);
  });

  it("passes the server's answer through", async () => {
    const answer = { postTypes: [], hideRecruitmentOpinions: false, now: "2026-12-20T00:00:00.000Z", feed: null };
    expect(await clientLoader(loaderArgs(async () => answer))).toBe(answer);
  });
});
