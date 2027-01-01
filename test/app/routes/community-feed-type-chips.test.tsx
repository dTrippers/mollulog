/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLoaderData, useLocation } from "react-router";

const trackGoogleAnalyticsEvent = jest.fn();
jest.mock("~/lib/google-analytics-events.client", () => ({
  trackGoogleAnalyticsEvent: (...args: unknown[]) => trackGoogleAnalyticsEvent(...args),
}));

import { FeedTypeChips } from "~/routes/community._components/FeedTypeChips";
import { parseSelectedPostTypes } from "~/routes/community._components/feed-type-filter";

function Page({ recruitmentResultsVisible = true }: { recruitmentResultsVisible?: boolean }) {
  const location = useLocation();
  const selected = parseSelectedPostTypes(new URLSearchParams(location.search));
  return (
    <>
      <FeedTypeChips selected={selected} recruitmentResultsVisible={recruitmentResultsVisible} />
      <output data-testid="url">{`${location.pathname}${location.search}`}</output>
    </>
  );
}

function renderAt(url: string, recruitmentResultsVisible = true) {
  const element = <Page recruitmentResultsVisible={recruitmentResultsVisible} />;
  const router = createMemoryRouter([{ path: "/community", element }], { initialEntries: [url] });
  render(<RouterProvider router={router} />);
}

const pressed = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed");
const url = () => screen.getByTestId("url").textContent;

describe("FeedTypeChips", () => {
  beforeEach(() => {
    trackGoogleAnalyticsEvent.mockClear();
  });

  const names = () => screen.getAllByRole("button").map((button) => button.textContent);

  it("presses nothing when no type is selected", async () => {
    renderAt("/community");
    await screen.findByRole("group", { name: "컨텐츠 종류" });
    expect(names()).toEqual(["학생 평가", "이벤트 의견", "영상 컨텐츠", "모집 결과"]);
    expect(names().map((name) => pressed(name as string))).toEqual(["false", "false", "false", "false"]);
  });

  it("leaves 모집 결과 out for a viewer who cannot see recruitment results", async () => {
    renderAt("/community", false);
    await screen.findByRole("group", { name: "컨텐츠 종류" });
    expect(names()).toEqual(["학생 평가", "이벤트 의견", "영상 컨텐츠"]);
  });

  it("shows the chip of a type that only the address selects, pressed, until it is turned off", async () => {
    renderAt("/community?type=walkthrough_timeline", false);
    fireEvent.click(await screen.findByRole("button", { name: "공략/타임라인", pressed: true }));
    expect(url()).toBe("/community");
    expect(screen.queryByRole("button", { name: "공략/타임라인" })).toBeNull();
  });

  it("narrows to one type on the first press, adds a second on the next, and drops page", async () => {
    renderAt("/community?page=3");
    fireEvent.click(await screen.findByRole("button", { name: "영상 컨텐츠" }));
    expect(url()).toBe("/community?type=youtube_video");
    expect(pressed("영상 컨텐츠")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "학생 평가" }));
    expect(url()).toBe("/community?type=student_review&type=youtube_video");
  });

  it("returns to the unfiltered feed when the last type is turned off", async () => {
    renderAt("/community?type=youtube_video");
    fireEvent.click(await screen.findByRole("button", { name: "영상 컨텐츠" }));
    expect(url()).toBe("/community");
  });

  it("keeps all of them pressed when the last one is turned on", async () => {
    renderAt("/community?type=student_review&type=event_opinion&type=youtube_video");
    fireEvent.click(await screen.findByRole("button", { name: "모집 결과" }));
    expect(url()).toBe(
      "/community?type=student_review&type=event_opinion&type=youtube_video&type=recruitment_result",
    );
    expect(names().map((name) => pressed(name as string))).toEqual(["true", "true", "true", "true"]);
  });

  it("sends one filter_apply event for each press that changes the filter", async () => {
    renderAt("/community");
    fireEvent.click(await screen.findByRole("button", { name: "모집 결과" }));
    expect(trackGoogleAnalyticsEvent).toHaveBeenCalledTimes(1);
    expect(trackGoogleAnalyticsEvent).toHaveBeenCalledWith("filter_apply", { scope: "community", filter: "type" });
  });

  it("shows a press at once and builds the next press on it while the first navigation is still loading", async () => {
    const requested: string[] = [];
    const releases: Array<() => void> = [];
    // The route's own loader answers with the selection of the address, as the feed's loader does, but only when released.
    function LoadedPage() {
      const loaded = useLoaderData() as { postTypes: ReturnType<typeof parseSelectedPostTypes> };
      return <FeedTypeChips selected={loaded.postTypes} recruitmentResultsVisible />;
    }
    const router = createMemoryRouter(
      [
        {
          path: "/community",
          loader: ({ request }) => {
            const search = new URL(request.url).search;
            requested.push(search);
            const answer = { postTypes: parseSelectedPostTypes(new URLSearchParams(search)) };
            if (requested.length === 1) {
              return answer;
            }
            return new Promise((resolve) => releases.push(() => resolve(answer)));
          },
          element: <LoadedPage />,
        },
      ],
      { initialEntries: ["/community"] },
    );
    render(<RouterProvider router={router} />);
    fireEvent.click(await screen.findByRole("button", { name: "영상 컨텐츠" }));
    // The loader has not answered, yet the pressed state already follows the destination.
    expect(pressed("영상 컨텐츠")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "학생 평가" }));
    expect(pressed("영상 컨텐츠")).toBe("true");
    expect(pressed("학생 평가")).toBe("true");
    await act(async () => {
      for (const release of releases) {
        release();
      }
    });
    expect(requested.at(-1)).toBe("?type=student_review&type=youtube_video");
    expect(pressed("영상 컨텐츠")).toBe("true");
    expect(pressed("학생 평가")).toBe("true");
  });
});

describe("FeedTypeChips on a narrow row", () => {
  // jsdom has no layout: the row is 300px wide, each button 100px, spaced 120px, and the row scrolls horizontally.
  function stubLayout(row: HTMLElement) {
    Object.defineProperty(row, "scrollWidth", { value: 720, configurable: true });
    Object.defineProperty(row, "clientWidth", { value: 300, configurable: true });
    row.getBoundingClientRect = () => ({ left: 0, right: 300, top: 0, bottom: 40, width: 300, height: 40 }) as DOMRect;
    row.querySelectorAll("button").forEach((button, index) => {
      button.getBoundingClientRect = () => {
        const left = index * 120 - row.scrollLeft;
        return { left, right: left + 100, top: 0, bottom: 40, width: 100, height: 40 } as DOMRect;
      };
    });
  }

  function renderNarrow(url: string) {
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const windowScroll = jest.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    const router = createMemoryRouter([{ path: "/community", element: <Page /> }], { initialEntries: [url] });
    return { router, scrollIntoView, windowScroll };
  }

  const bounds = (name: string, row: HTMLElement) => {
    const rect = screen.getByRole("button", { name }).getBoundingClientRect();
    return { left: rect.left, right: rect.right, rowRight: row.getBoundingClientRect().right };
  };

  it("brings a selected button that is off screen fully into view by moving only the row", async () => {
    const { router, scrollIntoView, windowScroll } = renderNarrow("/community?type=walkthrough_timeline");
    const before = document.activeElement;
    // The layout is stubbed once the row exists, so draw first and then run the effect again with a new address.
    render(<RouterProvider router={router} />);
    const row = await screen.findByRole("group", { name: "컨텐츠 종류" });
    stubLayout(row);
    await act(async () => {
      await router.navigate("/community?type=recruitment_result&type=walkthrough_timeline", { replace: true });
    });
    const { left, right, rowRight } = bounds("모집 결과", row);
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(rowRight);
    expect(row.scrollLeft).toBeGreaterThan(0);
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(windowScroll).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(before);
  });

  it("shows the selected button on the first draw", async () => {
    // Layout for every element before the first draw, by the element's place in the row.
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    const saved = {
      rect: HTMLElement.prototype.getBoundingClientRect,
      scrollWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth"),
      clientWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth"),
    };
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", { get: () => 720, configurable: true });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { get: () => 300, configurable: true });
    proto.getBoundingClientRect = function (this: HTMLElement) {
      if (this.getAttribute("role") === "group") {
        return { left: 0, right: 300, top: 0, bottom: 40, width: 300, height: 40 } as DOMRect;
      }
      const index = Array.from(this.parentElement?.children ?? []).indexOf(this);
      const left = index * 120 - (this.parentElement?.scrollLeft ?? 0);
      return { left, right: left + 100, top: 0, bottom: 40, width: 100, height: 40 } as DOMRect;
    };
    try {
      const { router } = renderNarrow("/community?type=walkthrough_timeline");
      render(<RouterProvider router={router} />);
      const row = await screen.findByRole("group", { name: "컨텐츠 종류" });
      const rect = screen.getByRole("button", { name: "공략/타임라인" }).getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(0);
      expect(rect.right).toBeLessThanOrEqual(300);
      expect(row.scrollLeft).toBeGreaterThan(0);
    } finally {
      proto.getBoundingClientRect = saved.rect;
      if (saved.scrollWidth) Object.defineProperty(HTMLElement.prototype, "scrollWidth", saved.scrollWidth);
      if (saved.clientWidth) Object.defineProperty(HTMLElement.prototype, "clientWidth", saved.clientWidth);
    }
  });

  it("leaves the row alone when the selected button is already visible", async () => {
    const { router } = renderNarrow("/community");
    render(<RouterProvider router={router} />);
    const row = await screen.findByRole("group", { name: "컨텐츠 종류" });
    stubLayout(row);
    await act(async () => {
      await router.navigate("/community?type=student_review", { replace: true });
    });
    expect(row.scrollLeft).toBe(0);
  });

  it("does not move a button the visitor just pressed", async () => {
    const { router } = renderNarrow("/community");
    render(<RouterProvider router={router} />);
    const row = await screen.findByRole("group", { name: "컨텐츠 종류" });
    stubLayout(row);
    row.scrollLeft = 200;
    fireEvent.click(screen.getByRole("button", { name: "모집 결과" }));
    expect(row.scrollLeft).toBe(200);
  });

  it.each(["/", "/en"])("keeps a first press that is still loading when a second follows, under %s", async (basename) => {
    let finishLoading = () => {};
    const loading = new Promise<null>((resolve) => {
      finishLoading = () => resolve(null);
    });
    const router = createMemoryRouter(
      [
        {
          path: "/community",
          element: <Page />,
          loader: ({ request }) => (new URL(request.url).search ? loading : null),
          HydrateFallback: () => null,
        },
      ],
      { basename, initialEntries: [basename === "/" ? "/community" : "/en/community"] },
    );
    render(<RouterProvider router={router} />);
    fireEvent.click(await screen.findByRole("button", { name: "영상 컨텐츠" }));
    expect(pressed("영상 컨텐츠")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "학생 평가" }));
    await act(async () => finishLoading());

    expect(url()).toBe("/community?type=student_review&type=youtube_video");
  });
});
