/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { saveContentScrollPosition } from "~/lib/content-scroll-restoration";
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

// The content area of the real app is the scroll container. This one is as tall as its posts (300px each) in a 400px
// window, and a scroll offset beyond the end is clamped, as in a browser.
const POST_HEIGHT = 300;
const VIEW_HEIGHT = 400;
function ScrollArea() {
  return (
    <div
      className="mllg-content-area"
      ref={(element) => {
        if (!element || "scrollTopStub" in element) {
          return;
        }
        let top = 0;
        const max = () => Math.max(0, element.querySelectorAll("article").length * POST_HEIGHT - VIEW_HEIGHT);
        Object.defineProperty(element, "scrollTopStub", { value: true });
        Object.defineProperty(element, "scrollTop", {
          get: () => Math.min(top, max()),
          set: (value: number) => {
            top = Math.min(Math.max(0, value), max());
          },
          configurable: true,
        });
      }}
    >
      <Outlet />
    </div>
  );
}

type SlowOptions = { delayMs: number; failPage3Once?: boolean; strict: boolean };

function renderSlowHistory(requested: number[], { delayMs, failPage3Once = false, strict }: SlowOptions) {
  let page3Failures = failPage3Once ? 1 : 0;
  const router = createMemoryRouter(
    [
      {
        element: <ScrollArea />,
        children: [
          {
            path: "/community",
            loader: async ({ request }) => {
              const requestedPage = Number(new URL(request.url).searchParams.get("page") ?? "1");
              requested.push(requestedPage);
              await new Promise((resolve) => setTimeout(resolve, delayMs));
              if (requestedPage === 3 && page3Failures > 0) {
                page3Failures -= 1;
                return { feed: { ...page(3, 5, []), failed: true } };
              }
              return { feed: page(requestedPage, 5, [`page${requestedPage}`]) };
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
      },
    ],
    { initialEntries: [{ pathname: "/community", key: "feed-entry" }, "/other"], initialIndex: 1 },
  );
  const tree = <RouterProvider router={router} />;
  render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  return router;
}

const scrollArea = () => document.querySelector(".mllg-content-area") as HTMLElement;

describe.each([
  ["without Strict Mode", false],
  ["with Strict Mode", true],
])("the scroll place on a return by the back button, %s", (_label, strict) => {
  beforeEach(() => window.sessionStorage.clear());
  afterEach(() => window.sessionStorage.clear());

  // Three pages saved, so the list gets five posts: 1500px tall, which holds the offset of 1000px. The pages arrive after
  // 750ms each, 2.25 seconds in all, longer than the root's own two-second retry of a saved offset.
  it("applies the offset after the last page is in, even when the pages take longer than two seconds", async () => {
    saveFeedPageDepth(window.sessionStorage, "feed-entry", 3);
    saveContentScrollPosition(window.sessionStorage, "feed-entry", 1000);
    const requested: number[] = [];
    const router = renderSlowHistory(requested, { delayMs: 750, strict });
    await screen.findByText("다른 화면");
    scrollArea().scrollTop = 0;
    await act(async () => {
      await router.navigate(-1);
    });
    await screen.findByText(/post a/);
    // Nothing has been scrolled while the pages are still on their way.
    expect(scrollArea().scrollTop).toBe(0);
    await screen.findByText(/post page4/, undefined, { timeout: 4000 });
    await waitFor(() => expect(scrollArea().scrollTop).toBe(1000));
    expect(requested.filter((value) => value > 1)).toEqual([2, 3, 4]);
  }, 10000);

  it("keeps the offset through a failed page and applies it after the retry", async () => {
    saveFeedPageDepth(window.sessionStorage, "feed-entry", 3);
    saveContentScrollPosition(window.sessionStorage, "feed-entry", 1000);
    const requested: number[] = [];
    const router = renderSlowHistory(requested, { delayMs: 20, failPage3Once: true, strict });
    await screen.findByText("다른 화면");
    scrollArea().scrollTop = 0;
    await act(async () => {
      await router.navigate(-1);
    });
    // A real press also sends these before the click, and they must not count as the visitor scrolling away.
    const retry = await screen.findByRole("button", { name: "다시 시도" });
    fireEvent.pointerDown(retry);
    fireEvent.touchStart(retry);
    fireEvent.keyDown(retry, { key: "Enter" });
    fireEvent.click(retry);
    await screen.findByText(/post page4/);
    await waitFor(() => expect(scrollArea().scrollTop).toBe(1000));
    // The retry went on to the saved depth: page 3 asked for twice, nothing past page 4.
    expect(requested.filter((value) => value > 1)).toEqual([2, 3, 3, 4]);
  });

  it("drops the restore once the visitor scrolls: no offset, and no further pages", async () => {
    saveFeedPageDepth(window.sessionStorage, "feed-entry", 3);
    saveContentScrollPosition(window.sessionStorage, "feed-entry", 1000);
    const router = renderSlowHistory([], { delayMs: 150, strict });
    await screen.findByText("다른 화면");
    scrollArea().scrollTop = 0;
    await act(async () => {
      await router.navigate(-1);
    });
    await screen.findByText(/post a/);
    fireEvent.wheel(scrollArea());
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(scrollArea().scrollTop).toBe(0);
    expect(screen.queryByText(/post page4/)).toBeNull();
  });
});
