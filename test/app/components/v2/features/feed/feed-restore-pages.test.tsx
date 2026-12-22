/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { saveFeedPageDepth } from "~/components/v2/features/feed/feed-restore";
import { type FeedPageData, InfiniteFeed } from "~/components/v2/features/feed/InfiniteFeed";

class NoopIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
Object.defineProperty(globalThis, "IntersectionObserver", { value: NoopIntersectionObserver, configurable: true });

jest.mock("~/components/v2/features/feed/FeedPost", () => ({
  FeedPost: ({ post }: { post: { uid: string } }) => <article>{`post ${post.uid}`}</article>,
  FeedPostGroup: ({ posts }: { posts: { uid: string }[] }) => (
    <article>{posts.map((post) => `post ${post.uid}`).join(" ")}</article>
  ),
}));

const post = (uid: string, username = uid) => ({ uid, postType: "event_opinion", origin: "user", author: { username } }) as never;
const page = (n: number, totalPages: number, uids: string[]): FeedPageData => ({
  page: n,
  totalPages,
  signedIn: false,
  studentsByUid: {},
  posts: uids.map((uid) => post(uid)),
  failed: false,
});

// The feed's entry sits first in the history and another screen after it, so going back is a POP to the feed.
function renderHistory(requested: number[], key = "feed-entry") {
  // Five pages in all, so a restore that goes too far has pages left to load and shows it.
  const byPage = new Map([2, 3, 4, 5].map((n) => [n, page(n, 5, [`page${n}`])]));
  const router = createMemoryRouter(
    [
      {
        path: "/community",
        loader: ({ request }) => {
          const requestedPage = Number(new URL(request.url).searchParams.get("page") ?? "1");
          requested.push(requestedPage);
          return { feed: byPage.get(requestedPage) };
        },
        element: (
          <InfiniteFeed
            {...page(1, 5, ["a", "b"])}
            variant="feed"
            now="2026-12-20T12:00:00.000Z"
            emptyText="비어 있음"
            resetKey="/community"
            getPageUrl={(next) => `/community?page=${next}`}
          />
        ),
      },
      { path: "/other", element: <p>다른 화면</p> },
    ],
    { initialEntries: [{ pathname: "/community", key }, "/other"], initialIndex: 1 },
  );
  render(<RouterProvider router={router} />);
  return router;
}

async function goBack(router: ReturnType<typeof renderHistory>) {
  await screen.findByText("다른 화면");
  await act(async () => {
    await router.navigate(-1);
  });
  await screen.findByText(/post a/);
}

// Lets any further page that the feed would still ask for arrive.
const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

describe("a return to the feed by the back button", () => {
  beforeEach(() => window.sessionStorage.clear());
  afterEach(() => window.sessionStorage.clear());

  it("loads exactly the pages that were open, one after the other, from the server", async () => {
    saveFeedPageDepth(window.sessionStorage, "feed-entry", 2);
    const requested: number[] = [];
    await goBack(renderHistory(requested));
    await waitFor(() => expect(screen.getByText(/post page3/)).toBeTruthy());
    await settle();
    expect(requested.filter((value) => value > 1)).toEqual([2, 3]);
    expect(screen.getByText(/post page2/)).toBeTruthy();
    expect(screen.queryByText(/post page4/)).toBeNull();
  });

  it("restores one page when one page was open", async () => {
    saveFeedPageDepth(window.sessionStorage, "feed-entry", 1);
    const requested: number[] = [];
    await goBack(renderHistory(requested));
    await waitFor(() => expect(screen.getByText(/post page2/)).toBeTruthy());
    await settle();
    expect(requested.filter((value) => value > 1)).toEqual([2]);
    expect(screen.queryByText(/post page3/)).toBeNull();
  });

  it("loads nothing extra when the visit had only the first page", async () => {
    const requested: number[] = [];
    await goBack(renderHistory(requested, "other-entry"));
    await settle();
    expect(requested.filter((value) => value > 1)).toEqual([]);
    expect(screen.queryByText(/post page2/)).toBeNull();
  });

  it("uses a saved depth once", async () => {
    saveFeedPageDepth(window.sessionStorage, "feed-entry", 1);
    await goBack(renderHistory([]));
    await waitFor(() => expect(screen.getByText(/post page2/)).toBeTruthy());
    expect(window.sessionStorage.getItem("mllg:community-feed-page-depth")).not.toContain("feed-entry");
  });

  it("keeps the depth of another history entry for that entry", async () => {
    saveFeedPageDepth(window.sessionStorage, "someone-elses-entry", 3);
    const requested: number[] = [];
    await goBack(renderHistory(requested));
    await settle();
    expect(requested.filter((value) => value > 1)).toEqual([]);
    expect(window.sessionStorage.getItem("mllg:community-feed-page-depth")).toContain("someone-elses-entry");
  });

  it("saves how many pages were opened when the visitor leaves the feed", async () => {
    const router = renderHistory([]);
    await act(async () => {
      await router.navigate(-1);
    });
    await screen.findByText(/post a/);
    fireEvent.click(await screen.findByRole("button", { name: "더 보기" }));
    await screen.findByText(/post page2/);
    fireEvent.click(await screen.findByRole("button", { name: "더 보기" }));
    await screen.findByText(/post page3/);
    await act(async () => {
      await router.navigate("/other");
    });
    expect(window.sessionStorage.getItem("mllg:community-feed-page-depth")).toBe(
      '[{"entryKey":"feed-entry","extraPages":2}]',
    );
  });
});
