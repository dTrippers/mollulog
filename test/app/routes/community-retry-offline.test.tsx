/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { createRoutesStub, Outlet, type ShouldRevalidateFunction } from "react-router";
import { FeedFailed } from "~/components/v2/features/feed/InfiniteFeed";
import { isCommunityFeedLoad } from "~/lib/revalidation";

// The same rule as app/root.tsx: the root skips a load of the feed, so a root that cannot load does not take the page.
const rootShouldRevalidate: ShouldRevalidateFunction = (args) => !isCommunityFeedLoad(args) && args.defaultShouldRevalidate;

function renderFeedFailed(rootShouldRevalidateFn: ShouldRevalidateFunction | undefined) {
  let rootLoads = 0;
  const feedLoads = jest.fn(() => ({ ok: true }));
  const Stub = createRoutesStub([
    {
      id: "root",
      path: "/",
      Component: () => <Outlet />,
      ErrorBoundary: () => <p>루트 오류 화면</p>,
      // The first load works. After the connection is lost, the root's load fails.
      loader: () => {
        rootLoads += 1;
        if (rootLoads > 1) {
          throw new TypeError("Failed to fetch");
        }
        return { ok: true };
      },
      shouldRevalidate: rootShouldRevalidateFn,
      children: [
        {
          path: "community",
          loader: feedLoads,
          Component: () => <FeedFailed text="피드를 불러오지 못했어요." feed />,
        },
      ],
    },
  ]);
  render(<Stub initialEntries={["/community?type=youtube_video"]} />);
  return { feedLoads };
}

describe("retrying a failed feed while the connection is still lost", () => {
  it("keeps the failure and its retry in place when the root cannot load", async () => {
    const { feedLoads } = renderFeedFailed(rootShouldRevalidate);
    fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    await screen.findByRole("button", { name: "다시 시도" });
    // The feed's own loader ran again; the root did not take the page.
    expect(feedLoads).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("루트 오류 화면")).toBeNull();
    expect(screen.getByText("피드를 불러오지 못했어요.")).toBeTruthy();
  });

  it("would show the root's error page without the rule (the case this guards)", async () => {
    renderFeedFailed(undefined);
    fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("루트 오류 화면")).toBeTruthy();
  });
});
