/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { createMemoryRouter, Outlet, RouterProvider, useFetcher } from "react-router";

class NoopIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
Object.defineProperty(globalThis, "IntersectionObserver", { value: NoopIntersectionObserver, configurable: true });

jest.mock("~/lib/google-analytics-events.client", () => ({ trackGoogleAnalyticsEvent: jest.fn() }));
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: jest.fn() }));
jest.mock("~/models/community.server", () => ({ getCommunityFeedPage: jest.fn() }));
jest.mock("~/models/sensei", () => ({ getHideRecruitmentOpinions: jest.fn() }));
jest.mock("~/views/community.server", () => ({ enrichCommunityFeedPosts: jest.fn() }));
jest.mock("~/components/v2/features/feed/FeedPost", () => ({
  FeedPostGroup: ({ posts }: { posts: { uid: string }[] }) => <article>{posts.map((post) => post.uid).join(" ")}</article>,
}));

import { saveFeedPageDepth } from "~/components/v2/features/feed/feed-restore";
import CommunityPage, { shouldRevalidate } from "~/routes/community";

const NOW = "2026-12-20T00:00:00.000Z";
const feedPage = (page: number, uid: string, failed = false) => ({
  page,
  totalPages: failed ? page : 5,
  signedIn: true,
  studentsByUid: {},
  posts: failed ? [] : [{ uid, postType: "event_opinion", origin: "user", author: { username: uid } }],
  failed,
  hideRecruitmentOpinions: true,
});

describe.each([
  ["without Strict Mode", false],
  ["with Strict Mode", true],
])("a return by the back button whose first page fails, %s", (_label, strict) => {
  beforeEach(() => window.sessionStorage.clear());
  afterEach(() => window.sessionStorage.clear());

  it("goes on to the saved depth after the retry", async () => {
    saveFeedPageDepth(window.sessionStorage, "feed-entry", 2);
    const requested: number[] = [];
    const router = createMemoryRouter(
      [
        {
          element: (
            <div className="mllg-content-area">
              <Outlet />
            </div>
          ),
          children: [
            {
              path: "/community",
              Component: CommunityPage,
              shouldRevalidate,
              loader: ({ request }) => {
                const page = Number(new URL(request.url).searchParams.get("page") ?? "1");
                requested.push(page);
                const failed = requested.length === 1;
                return {
                  postTypes: ["student_review"],
                  now: NOW,
                  feed: new Promise((resolve) => setTimeout(() => resolve(feedPage(page, `post-${page}`, failed)), 20)),
                };
              },
            },
            { path: "/other", element: <p>다른 화면</p> },
          ],
        },
      ],
      {
        initialEntries: [{ pathname: "/community", search: "?type=student_review", key: "feed-entry" }, "/other"],
        initialIndex: 1,
      },
    );
    const tree = <RouterProvider router={router} />;
    render(strict ? <StrictMode>{tree}</StrictMode> : tree);
    await screen.findByText("다른 화면");
    await act(async () => {
      await router.navigate(-1);
    });

    // A real press sends the pointer and touch events before the click.
    const retry = await screen.findByRole("button", { name: "다시 시도" });
    fireEvent.pointerDown(retry);
    fireEvent.touchStart(retry);
    fireEvent.click(retry);

    await screen.findByText("post-3");
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(requested).toEqual([1, 1, 2, 3]);
  });
});

describe("a like that is answered while another type is loading", () => {
  function LikeProbe() {
    const fetcher = useFetcher();
    return (
      <button type="button" onClick={() => fetcher.submit({}, { method: "post", action: "/like" })}>
        like {fetcher.data ? "answered" : "waiting"}
      </button>
    );
  }

  function setup() {
    let releaseSwitch = () => {};
    const loads: string[] = [];
    const router = createMemoryRouter(
      [
        {
          element: (
            <>
              <LikeProbe />
              <Outlet />
            </>
          ),
          children: [
            {
              path: "/community",
              Component: CommunityPage,
              shouldRevalidate,
              loader: async ({ request }) => {
                const types = new URL(request.url).searchParams.getAll("type");
                loads.push(types.join(","));
                if (types.length > 0 && loads.length === 2) {
                  await new Promise<void>((resolve) => {
                    releaseSwitch = resolve;
                  });
                }
                return { postTypes: types, now: NOW, feed: Promise.resolve(feedPage(1, types[0] ?? "all")) };
              },
            },
          ],
        },
        { path: "/like", action: () => ({ kind: "likeChanged", targetUid: "all", likeCount: 1, liked: true }) },
      ],
      { initialEntries: ["/community"] },
    );
    render(<RouterProvider router={router} />);
    return { router, loads, release: () => releaseSwitch() };
  }

  it("still ends on the list of the picked type", async () => {
    const { router, release } = setup();
    await screen.findByText("all");
    fireEvent.click(screen.getByRole("button", { name: "학생 평가" }));
    fireEvent.click(screen.getByRole("button", { name: /^like/ }));
    await screen.findByText("like answered");
    release();
    await waitFor(() => expect(router.state.navigation.state).toBe("idle"));
    await screen.findByText("student_review");
    expect(screen.getByRole("button", { name: "학생 평가" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("all")).toBeNull();
  });

  it("does not load the list again when no other type is loading", async () => {
    const { loads } = setup();
    await screen.findByText("all");
    fireEvent.click(screen.getByRole("button", { name: /^like/ }));
    await screen.findByText("like answered");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(loads).toEqual([""]);
  });
});

describe("the type buttons when another type fails to load", () => {
  it("keep 모집 결과 for a viewer who sees recruitment results", async () => {
    let loads = 0;
    const router = createMemoryRouter(
      [
        {
          path: "/community",
          Component: CommunityPage,
          loader: ({ request }) => {
            loads += 1;
            return {
              postTypes: new URL(request.url).searchParams.getAll("type"),
              // A load that failed cannot tell the setting.
              hideRecruitmentOpinions: loads === 1 ? false : null,
              now: NOW,
              feed: Promise.resolve(feedPage(1, "all", loads > 1)),
            };
          },
        },
      ],
      { initialEntries: ["/community"] },
    );
    render(<RouterProvider router={router} />);
    await screen.findByText("all");
    fireEvent.click(screen.getByRole("button", { name: "학생 평가" }));
    await screen.findByText("피드를 불러오지 못했어요.");
    expect(screen.getByRole("button", { name: "모집 결과" })).toBeTruthy();
  });
});
