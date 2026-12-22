/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";

const trackGoogleAnalyticsEvent = jest.fn();
jest.mock("~/lib/google-analytics-events.client", () => ({
  trackGoogleAnalyticsEvent: (...args: unknown[]) => trackGoogleAnalyticsEvent(...args),
}));

import { FeedTypeChips } from "~/routes/community._components/FeedTypeChips";
import { parseSelectedPostTypes } from "~/routes/community._components/feed-type-filter";

function Page() {
  const location = useLocation();
  const selected = parseSelectedPostTypes(new URLSearchParams(location.search));
  return (
    <>
      <FeedTypeChips selected={selected} />
      <output data-testid="url">{`${location.pathname}${location.search}`}</output>
    </>
  );
}

function renderAt(url: string) {
  const router = createMemoryRouter([{ path: "/community", element: <Page /> }], { initialEntries: [url] });
  render(<RouterProvider router={router} />);
}

const pressed = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed");
const url = () => screen.getByTestId("url").textContent;

describe("FeedTypeChips", () => {
  beforeEach(() => {
    trackGoogleAnalyticsEvent.mockClear();
  });

  it("presses only 모든 컨텐츠 when no type is selected", async () => {
    renderAt("/community");
    await screen.findByRole("group", { name: "컨텐츠 종류" });
    expect(pressed("모든 컨텐츠")).toBe("true");
    expect(pressed("학생 평가")).toBe("false");
  });

  it("narrows to one type on the first press, adds a second on the next, and drops page", async () => {
    renderAt("/community?page=3");
    fireEvent.click(await screen.findByRole("button", { name: "영상 컨텐츠" }));
    expect(url()).toBe("/community?type=youtube_video");
    expect(pressed("모든 컨텐츠")).toBe("false");
    expect(pressed("영상 컨텐츠")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "학생 평가" }));
    expect(url()).toBe("/community?type=student_review&type=youtube_video");
  });

  it("returns to the unfiltered feed when the last type is turned off or 모든 컨텐츠 is pressed", async () => {
    renderAt("/community?type=youtube_video");
    fireEvent.click(await screen.findByRole("button", { name: "영상 컨텐츠" }));
    expect(url()).toBe("/community");
    fireEvent.click(screen.getByRole("button", { name: "학생 평가" }));
    fireEvent.click(screen.getByRole("button", { name: "모든 컨텐츠" }));
    expect(url()).toBe("/community");
  });

  it("returns to the unfiltered feed when all five types are on", async () => {
    renderAt("/community?type=student_review&type=event_opinion&type=youtube_video&type=recruitment_result");
    fireEvent.click(await screen.findByRole("button", { name: "공략/타임라인" }));
    expect(url()).toBe("/community");
  });

  it("sends one filter_apply event for each press that changes the filter", async () => {
    renderAt("/community");
    fireEvent.click(await screen.findByRole("button", { name: "모집 결과" }));
    expect(trackGoogleAnalyticsEvent).toHaveBeenCalledTimes(1);
    expect(trackGoogleAnalyticsEvent).toHaveBeenCalledWith("filter_apply", { scope: "community", filter: "type" });
  });
});
