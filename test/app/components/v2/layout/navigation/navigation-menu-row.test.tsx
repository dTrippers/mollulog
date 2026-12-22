import { describe, expect, it } from "@jest/globals";
import { FireIcon } from "@heroicons/react/24/outline";
import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryRouter, RouterProvider } from "react-router";
import { NavigationFavoriteMenuRow, NavigationMenuRow } from "~/components/v2/layout/navigation/NavigationMenuRow";

function renderRow(overrides: Partial<React.ComponentProps<typeof NavigationMenuRow>> = {}): string {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: (
          <NavigationMenuRow
            to="/raids"
            name="총력전 / 대결전"
            OutlineIcon={FireIcon}
            SolidIcon={FireIcon}
            badgeLabel="진행중"
            dot="attention"
            favoriteId="raids"
            onFavoriteToggle={() => undefined}
            {...overrides}
          />
        ),
      },
    ],
    { initialEntries: ["/"] },
  );

  return renderToStaticMarkup(<RouterProvider router={router} />);
}

function renderFavoriteRow(overrides: Partial<React.ComponentProps<typeof NavigationMenuRow>> = {}): string {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: (
          <NavigationFavoriteMenuRow
            to="/raids"
            name="총력전 / 대결전"
            OutlineIcon={FireIcon}
            SolidIcon={FireIcon}
            isActive
            favoriteId="raids"
            onFavoriteToggle={() => undefined}
            {...overrides}
          />
        ),
      },
    ],
    { initialEntries: ["/raids"] },
  );

  return renderToStaticMarkup(<RouterProvider router={router} />);
}

describe("navigation menu row favorite affordance", () => {
  it("suppresses active styling and aria-current for favorite rows", () => {
    const html = renderFavoriteRow();

    expect(html).toContain('aria-label="총력전 / 대결전"');
    expect(html).not.toContain('aria-current="page"');
    expect(html).toContain("font-normal hover:bg-v2-hover hover:text-v2-fg text-v2-fg");
    expect(html).not.toContain("bg-v2-nav-active font-semibold");
  });

  it("keeps the label out of the row, in the accessible name and the hover title, and the dot after the name", () => {
    const html = renderRow();

    expect(html).toContain('aria-label="총력전 / 대결전, 진행중, 새 항목 있음"');
    expect(html).toContain('title="진행중"');
    expect(html).not.toContain(">진행중<");
    expect(html).toContain("min-h-6.5 min-w-0 items-center rounded-md text-xs v2-interaction-transition");
    expect(html).toMatch(/<span class="min-w-0 truncate">총력전 \/ 대결전<\/span><span[^>]*data-navigation-dot="attention"/);
    expect(html).not.toContain("group-hover:opacity-0");

    const starButton = html.match(/<button[^>]*aria-label="총력전 \/ 대결전 즐겨찾기에 추가"[^>]*>/)?.[0];
    const menuLink =
      html.match(/<a\b[^>]*aria-label="총력전 \/ 대결전, 진행중, 새 항목 있음"[^>]*>/)?.[0] ?? "";
    expect(starButton).toBeDefined();
    expect(starButton).toContain("opacity-0 group-hover:opacity-100 focus-visible:opacity-100");
    expect(starButton).toContain("focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus");
    expect(starButton).not.toContain("outline-none");
    expect(menuLink).toContain("focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus");
    expect(menuLink).not.toContain("outline-none");
  });

  it("renders a two-column cell without an icon, one step lighter, and keeps its star", () => {
    const html = renderRow({ twoColumn: true, badgeLabel: undefined, dot: undefined });

    // The favorite star is the only icon left.
    expect(html.match(/<svg/g)).toHaveLength(1);
    expect(html).toContain("text-v2-fg-secondary");
    expect(html).not.toContain("gap-3");
    expect(html).toContain("pr-0.5 pl-2");
    expect(html).toContain('aria-label="총력전 / 대결전 즐겨찾기에 추가"');
  });

  it("keeps badge visibility when the row has no favorite star", () => {
    const html = renderRow({ favoriteId: undefined });

    expect(html).toContain('aria-label="총력전 / 대결전, 진행중, 새 항목 있음"');
    expect(html).not.toContain("group-hover:opacity-0");
    expect(html).not.toContain("group-has-[button:focus-visible]");
  });

  it("keeps the dot and the label of a disabled row for screen readers and the title", () => {
    const html = renderRow({ disabled: true });

    expect(html).toContain('title="진행중"');
    expect(html).toContain('<span class="sr-only">, 진행중</span>');
    expect(html).toContain("bg-v2-unread");
    expect(html).not.toContain("group-hover:opacity-0");
    expect(html).not.toContain("aria-label=\"총력전 / 대결전 즐겨찾기에 추가\"");
  });

  it("keeps the active styling on an active row", () => {
    const html = renderRow({ isActive: true, favoriteId: undefined });

    expect(html).toContain("bg-v2-nav-active font-semibold text-v2-fg");
    expect(html).toContain('aria-current="page"');
  });
});

describe("NavigationMenuRow account dot", () => {
  it("renders the account dot color and announces it as the user's own information", () => {
    const html = renderRow({ dot: "account", badgeLabel: undefined });

    expect(html).toContain('data-navigation-dot="account"');
    expect(html).toContain("bg-v2-account-dot");
    expect(html).toContain('aria-label="총력전 / 대결전, 확인할 내 정보 있음"');
  });
});
