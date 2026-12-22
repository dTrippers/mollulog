/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";

jest.mock("~/lib/google-analytics-events.client", () => ({ trackGoogleAnalyticsEvent: jest.fn() }));
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: jest.fn() }));
jest.mock("~/models/community.server", () => ({ getCommunityFeedPage: jest.fn() }));
jest.mock("~/models/sensei", () => ({ getHideRecruitmentOpinions: jest.fn() }));
jest.mock("~/views/community.server", () => ({ enrichCommunityFeedPosts: jest.fn() }));

import CommunityPage from "~/routes/community";

// The placeholder rows of the loading state (each one is a direct child of the divided list).
const placeholderRows = () => document.querySelectorAll('[aria-hidden="true"].divide-y > div').length;

describe("the feed's loading state", () => {
  it("draws six placeholder posts for a first load and four after a type switch", async () => {
    // A feed that never arrives keeps the loading state on screen.
    const router = createMemoryRouter(
      [
        {
          path: "/community",
          Component: CommunityPage,
          loader: ({ request }) => ({
            postTypes: new URL(request.url).searchParams.getAll("type"),
            now: "2026-12-20T00:00:00.000Z",
            feed: new Promise(() => undefined),
          }),
        },
      ],
      { initialEntries: ["/community"] },
    );
    render(<RouterProvider router={router} />);

    await waitFor(() => expect(placeholderRows()).toBe(6));

    fireEvent.click(await screen.findByRole("button", { name: "영상 컨텐츠" }));
    await waitFor(() => expect(router.state.location.search).toBe("?type=youtube_video"));
    await waitFor(() => expect(placeholderRows()).toBe(4));

    // The type the screen opened with, picked again, is still a switch.
    fireEvent.click(screen.getByRole("button", { name: "영상 컨텐츠" }));
    await waitFor(() => expect(router.state.location.search).toBe(""));
    await waitFor(() => expect(placeholderRows()).toBe(4));
  });
});
