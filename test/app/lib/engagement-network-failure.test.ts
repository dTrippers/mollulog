import { describe, expect, it } from "@jest/globals";
import { answerNetworkFailureAsData } from "~/lib/engagement-network-failure";

describe("answerNetworkFailureAsData", () => {
  it("passes a real answer through", async () => {
    expect(await answerNetworkFailureAsData(async () => ({ kind: "likeChanged" }), "post-1")).toEqual({
      kind: "likeChanged",
    });
  });

  it("answers a request that got no answer as the failure data of the target", async () => {
    const failed = await answerNetworkFailureAsData(async () => {
      throw new TypeError("Failed to fetch");
    }, "post-1");
    expect(failed).toEqual({ kind: "communityEngagementFailed", targetUid: "post-1" });
  });

  it("does not hide a thrown response (a 404 or a redirect is an answer)", async () => {
    await expect(
      answerNetworkFailureAsData(async () => {
        throw new Response("not found", { status: 404 });
      }, "post-1"),
    ).rejects.toBeInstanceOf(Response);
  });
});
