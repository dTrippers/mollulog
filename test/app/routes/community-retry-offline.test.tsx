/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub, Outlet, type ShouldRevalidateFunction } from "react-router";
import { FeedFailed } from "~/components/v2/features/feed/InfiniteFeed";
// The production rule: the root skips a load of the feed, so a root that cannot load does not take the page.
import { shouldRevalidate as rootShouldRevalidate } from "~/root";

jest.mock("../../../app/tailwind.css?url", () => "tailwind.css", { virtual: true });
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn(async () => null) }));
jest.mock("~/views/navigation", () => ({ getNavigationBarContents: jest.fn(async () => ({})) }));
jest.mock("~/views/site-banner", () => ({ getSiteBanner: jest.fn(async () => null) }));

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
  return { feedLoads, rootLoadCount: () => rootLoads };
}

describe("retrying a failed feed while the connection is still lost", () => {
  it("keeps the failure and its retry in place when the root cannot load", async () => {
    const { feedLoads, rootLoadCount } = renderFeedFailed(rootShouldRevalidate);
    fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(feedLoads).toHaveBeenCalledTimes(2));
    // The feed's own loader ran again and the root's did not (a root load now would fail and take the page).
    await waitFor(() => expect(screen.getByRole("button", { name: "다시 시도" })).toBeTruthy());
    expect(rootLoadCount()).toBe(1);
    expect(screen.queryByText("루트 오류 화면")).toBeNull();
    expect(screen.getByText("피드를 불러오지 못했어요.")).toBeTruthy();
  });

  it("would show the root's error page without the rule (the case this guards)", async () => {
    renderFeedFailed(undefined);
    fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("루트 오류 화면")).toBeTruthy();
  });
});
