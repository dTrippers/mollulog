/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { describe, expect, it } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { FeedLikeButton } from "~/components/v2/features/feed/FeedLikeButton";

function renderLike(
  action: () => unknown,
  props: { liked?: boolean; likeCount?: number; onFailedChange?: (failed: boolean) => void } = {},
) {
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: () => (
        <FeedLikeButton
          targetUid="post-1"
          action="/like"
          liked={props.liked ?? false}
          likeCount={props.likeCount ?? 3}
          signedIn
          variant="feed"
          onFailedChange={props.onFailedChange}
        />
      ),
    },
    { path: "/like", action: action as never },
  ]);
  render(<Stub initialEntries={["/"]} />);
}

describe("FeedLikeButton", () => {
  it("shows the count right away and keeps what the server answers", async () => {
    renderLike(() => ({ kind: "likeChanged", targetUid: "post-1", likeCount: 4, liked: true }));
    fireEvent.click(await screen.findByRole("button", { name: "좋아요 3개" }));
    expect(screen.getByRole("button", { name: "좋아요 4개" }).getAttribute("aria-pressed")).toBe("true");
    await waitFor(() => expect(screen.getByRole("button", { name: "좋아요 4개" })).toBeTruthy());
  });

  it("goes back to the previous count and says so when the like could not be saved", async () => {
    const failures: boolean[] = [];
    renderLike(() => ({ kind: "communityEngagementFailed", targetUid: "post-1" }), {
      onFailedChange: (failed) => failures.push(failed),
    });
    fireEvent.click(await screen.findByRole("button", { name: "좋아요 3개" }));
    const restored = await screen.findByRole("button", { name: "좋아요 3개" });
    expect(restored.getAttribute("aria-pressed")).toBe("false");
    expect(failures.at(-1)).toBe(true);
  });

  it("keeps keyboard focus on the button after a failed like", async () => {
    renderLike(() => ({ kind: "communityEngagementFailed", targetUid: "post-1" }));
    const button = await screen.findByRole("button", { name: "좋아요 3개" });
    button.focus();
    fireEvent.click(button);
    const restored = await screen.findByRole("button", { name: "좋아요 3개" });
    await waitFor(() => expect(restored.getAttribute("aria-disabled")).toBeNull());
    expect(document.activeElement).toBe(restored);
    expect(restored.hasAttribute("disabled")).toBe(false);
  });

  it("shows a zero count", async () => {
    renderLike(() => ({}), { likeCount: 0 });
    expect((await screen.findByRole("button", { name: "좋아요 0개" })).textContent).toBe("0");
  });
});
