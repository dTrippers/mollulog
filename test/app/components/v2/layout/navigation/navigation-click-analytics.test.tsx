/** @jest-environment jsdom */

import "../layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { FireIcon } from "@heroicons/react/24/outline";
import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { NavigationNowCardView } from "~/components/v2/layout/navigation/NavigationNowCard";
import { NavigationFavoriteMenuRow, NavigationMenuRow } from "~/components/v2/layout/navigation/NavigationMenuRow";
import type { NavigationNowCard } from "~/domain/navigation-now-card";

const track = jest.fn();
jest.mock("~/lib/google-analytics-events.client", () => ({
  trackGoogleAnalyticsEvent: (...args: unknown[]) => track(...args),
}));

function mount(element: React.ReactNode) {
  const router = createMemoryRouter([{ path: "*", element }], { initialEntries: ["/"] });
  return render(<RouterProvider router={router} />);
}

beforeEach(() => {
  track.mockClear();
});

describe("navigation menu click surface", () => {
  const rowProps = { to: "/raids", name: "총력전 / 대결전", OutlineIcon: FireIcon, SolidIcon: FireIcon, menuId: "raids" } as const;

  it("tells the menu list, the favorites list and a flyout apart", () => {
    mount(
      <>
        <NavigationMenuRow {...rowProps} />
        <NavigationFavoriteMenuRow {...rowProps} />
        <NavigationFavoriteMenuRow {...rowProps} surface="flyout" />
      </>,
    );
    for (const link of screen.getAllByRole("link")) fireEvent.click(link);

    expect(track.mock.calls).toEqual([
      ["nav_menu_click", { menu_id: "raids", surface: "menu" }],
      ["nav_menu_click", { menu_id: "raids", surface: "favorite" }],
      ["nav_menu_click", { menu_id: "raids", surface: "flyout" }],
    ]);
  });
});

const card: NavigationNowCard = {
  now: "2026-12-22T03:00:00.000Z",
  event: {
    status: "success",
    data: {
      uid: "e1",
      name: "이벤트 이름",
      imageUrl: null,
      imageBlurhash: null,
      contentType: "event",
      runType: "first",
      startAt: "2026-12-20T03:00:00.000Z",
      endAt: "2026-12-30T03:00:00.000Z",
      ongoing: true,
    },
  },
  raid: {
    status: "success",
    data: {
      raidType: "total_assault",
      seasonIndex: 89,
      bossUid: "binah",
      bossName: "비나",
      startAt: "2026-12-20T03:00:00.000Z",
      endAt: "2026-12-27T03:00:00.000Z",
      ongoing: true,
    },
  },
};

describe("navigation now card click events", () => {
  it("sends one fixed target per link", () => {
    mount(<NavigationNowCardView card={card} timeZone="Asia/Seoul" />);
    for (const link of screen.getAllByRole("link")) fireEvent.click(link);

    expect(track.mock.calls.map(([name, parameters]) => [name, parameters])).toEqual([
      ["nav_now_card_click", { target: "event" }],
      ["nav_now_card_click", { target: "raid" }],
    ]);
  });
});
