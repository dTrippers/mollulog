import { describe, expect, it } from "@jest/globals";
import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryRouter, Outlet, RouterProvider, useMatches } from "react-router";
import NavigationBar, { NavigationFavoriteEmptyHint } from "~/components/v2/layout/navigation/NavigationBar";
import type { DesktopNavigationExpandedGroups } from "~/domain/desktop-navigation-preference";
import type { NavigationNowCard, NavigationNowEvent } from "~/domain/navigation-now-card";

function renderNavigation(
  pathname: string,
  collapsed?: boolean,
  username: string | null = null,
  hasUnconsumedCoupons = false,
  expandedGroups?: DesktopNavigationExpandedGroups,
  favoriteNavigationIds: string[] = [],
): string {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: (
          <NavigationBar
            currentUsername={username}
            isAdmin={false}
            canUseChat={false}
            canUseTimelineExtractor={false}
            currentProfileStudentId={null}
            favoriteNavigationIds={favoriteNavigationIds}
            mobileNavigationIds={["feed", "students"]}
            desktopNavigationCollapsed={collapsed}
            desktopNavigationExpandedGroups={expandedGroups}
            darkMode={false}
            setDarkMode={() => undefined}
            upcomingEvent={null}
            hasRecentNews={false}
            hasOngoingRaid={false}
            hasUnconsumedCoupons={hasUnconsumedCoupons}
            hasUnreadFeedbackReplies={false}
            unreadNotificationCount={0}
            menuBadgeOverrides={{}}
            nowCard={{ now: "2026-12-22T03:00:00.000Z", event: { status: "success", data: null }, raid: { status: "success", data: null } }}
            displayTimeZone="Asia/Seoul"
            siteBanner={null}
            onDismissSiteBanner={() => undefined}
            siteLanguageSettled={false}
          />
        ),
      },
    ],
    { initialEntries: [pathname] },
  );

  return renderToStaticMarkup(<RouterProvider router={router} />);
}

const cardOf = (over: Partial<NavigationNowCard>): NavigationNowCard => ({
  now: "2026-12-22T03:00:00.000Z",
  event: { status: "success", data: null },
  raid: { status: "success", data: null },
  ...over,
});

const sampleEvent: NavigationNowEvent = {
  uid: "event-1",
  name: "우리는 오컬트 연구회!\n~학원의 불가사의와 고대 주문~",
  imageUrl: null,
  imageBlurhash: null,
  contentType: "event",
  runType: "first",
  startAt: "2026-12-20T03:00:00.000Z",
  endAt: "2026-12-24T03:00:00.000Z",
  ongoing: true,
};

const sampleRaid = {
  raidType: "elimination",
  seasonIndex: 37,
  bossUid: "binah",
  bossName: null,
  startAt: "2026-12-29T03:00:00.000Z",
  endAt: "2027-01-05T03:00:00.000Z",
  ongoing: false,
} as const;

function renderWithCard(nowCard: NavigationNowCard, collapsed = false): string {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: (
          <NavigationBar
            currentUsername={null}
            isAdmin={false}
            canUseChat={false}
            canUseTimelineExtractor={false}
            currentProfileStudentId={null}
            favoriteNavigationIds={[]}
            mobileNavigationIds={["feed", "students"]}
            desktopNavigationCollapsed={collapsed}
            darkMode={false}
            setDarkMode={() => undefined}
            upcomingEvent={null}
            hasRecentNews={false}
            hasOngoingRaid={false}
            hasUnconsumedCoupons={false}
            hasUnreadFeedbackReplies={false}
            unreadNotificationCount={0}
            menuBadgeOverrides={{}}
            nowCard={nowCard}
            displayTimeZone="Asia/Seoul"
            siteBanner={null}
            onDismissSiteBanner={() => undefined}
            siteLanguageSettled={false}
          />
        ),
      },
    ],
    { initialEntries: ["/"] },
  );
  return renderToStaticMarkup(<RouterProvider router={router} />);
}

describe("desktop navigation now card", () => {
  it("shows the event and the next raid season above Home, one link each, and marks only what is ongoing", () => {
    const html = renderWithCard(
      cardOf({ event: { status: "success", data: sampleEvent }, raid: { status: "success", data: { ...sampleRaid } } }),
    );
    const expandedNav = html.match(/<nav aria-label="데스크톱 주요 메뉴"[\s\S]*?<\/nav>/)?.[0] ?? "";

    expect(expandedNav.indexOf("<article")).toBeGreaterThanOrEqual(0);
    expect(expandedNav.indexOf("<article")).toBeLessThan(expandedNav.indexOf('aria-label="홈"'));
    expect(expandedNav).toContain('href="/events/event-1"');
    // The line break of the stored name parts the title from the subtitle.
    expect(expandedNav).toContain(">우리는 오컬트 연구회!<");
    expect(expandedNav).toContain(">~학원의 불가사의와 고대 주문~<");
    expect(expandedNav).toContain(">이벤트<");
    expect(expandedNav).not.toContain("이벤트 · ");
    expect(expandedNav).toContain("2일 남음");
    expect(expandedNav).toContain('href="/raids/grand-assault/37"');
    expect(expandedNav).toContain("대결전 #37");
    expect(expandedNav).toContain("7일 후 시작");

    const [eventPart, raidPart] = expandedNav.match(/<article[\s\S]*?<\/article>/g) ?? [];
    expect(eventPart?.match(/<a /g)).toHaveLength(1);
    expect(raidPart?.match(/<a /g)).toHaveLength(1);
    expect(eventPart).toContain("bg-v2-live");
    expect(raidPart).not.toContain("bg-v2-live");
  });

  it("keeps a failed source visible as a failure and leaves an empty part out", () => {
    const failed = renderWithCard(cardOf({ event: { status: "error" } }));
    expect(failed).toContain("일정을 불러오지 못했어요");

    const bothFailed = renderWithCard(cardOf({ event: { status: "error" }, raid: { status: "error" } }));
    expect(bothFailed.match(/일정을 불러오지 못했어요/g)?.length).toBe(1);

    const empty = renderWithCard(cardOf({}));
    expect(empty).not.toContain("일정을 불러오지 못했어요");
    expect(empty).not.toContain("<article");
  });

  it("leaves the card out of the collapsed rail", () => {
    const html = renderWithCard(
      cardOf({ event: { status: "success", data: sampleEvent }, raid: { status: "success", data: { ...sampleRaid } } }),
    );
    const rail = html.slice(html.indexOf('data-navigation-variant="rail"'));

    expect(rail).toContain('aria-label="홈"');
    expect(rail).not.toContain('href="/events/event-1"');
    expect(rail).not.toContain('href="/raids/grand-assault/37"');
  });
});

describe("desktop navigation two-column menus", () => {
  it("renders the two columns after the one-column menus in reading order, without icons or right-hand labels", () => {
    const html = renderNavigation("/");
    const expandedNav = html.match(/<nav aria-label="데스크톱 주요 메뉴"[\s\S]*?<\/nav>/)?.[0] ?? "";
    const game = expandedNav.slice(
      expandedNav.indexOf('id="desktop-navigation-group-game"'),
      expandedNav.indexOf('id="desktop-navigation-group-planner"'),
    );

    expect(game).toContain("grid-cols-[5.25rem_minmax(0,1fr)]");
    const order = ["미래시", "총력전 / 대결전", "학생부", "이벤트", "상품 / 패키지", "쿠폰", "스토리", "가구 도감"].map((name) =>
      game.indexOf(`aria-label="${name}"`),
    );
    expect(order.every((index) => index >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // The group order of the desktop menu.
    const groupIds = [...expandedNav.matchAll(/aria-controls="desktop-navigation-group-(\w+)"/g)].map((match) => match[1]);
    expect(groupIds).toEqual(["game", "planner", "personal", "ai", "community", "news"]);
  });
});

function renderProfileRootNavigation(pathname: string): string {
  function NavigationLayout() {
    return (
      <>
        <NavigationBar
          currentUsername="hellodhlyn"
          isAdmin={false}
          canUseChat={false}
          canUseTimelineExtractor={false}
          currentProfileStudentId={null}
          favoriteNavigationIds={[]}
          mobileNavigationIds={["feed", "students"]}
          desktopNavigationCollapsed={false}
          desktopNavigationExpandedGroups={undefined}
          darkMode={false}
          setDarkMode={() => undefined}
          upcomingEvent={null}
          hasRecentNews={false}
          hasOngoingRaid={false}
          hasUnconsumedCoupons={false}
          hasUnreadFeedbackReplies={false}
          unreadNotificationCount={0}
          menuBadgeOverrides={{}}
          nowCard={{ now: "2026-12-22T03:00:00.000Z", event: { status: "success", data: null }, raid: { status: "success", data: null } }}
          displayTimeZone="Asia/Seoul"
          siteBanner={null}
          onDismissSiteBanner={() => undefined}
          siteLanguageSettled={false}
        />
        <Outlet />
      </>
    );
  }

  function MatchPathnameProbe() {
    const matches = useMatches();
    return <output data-last-match-pathname={matches[matches.length - 1]?.pathname} />;
  }

  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <NavigationLayout />,
        children: [{ path: ":username", children: [{ index: true, element: <MatchPathnameProbe /> }] }],
      },
    ],
    { initialEntries: [pathname] },
  );

  return renderToStaticMarkup(<RouterProvider router={router} />);
}

describe("desktop navigation shell rendering", () => {
  it("renders the shared expanded and rail structures from the new catalog", () => {
    const html = renderNavigation("/students");

    expect(html).toContain('data-desktop-navigation-mode="auto"');
    // `100vh` is taller than the visible page in Safari and puts the account row below the screen.
    const shellClass = html.match(/class="(mllg-navigation-shell[^"]*)"/)?.[1].split(" ");
    expect(shellClass).toContain("h-full");
    expect(shellClass).not.toContain("h-screen");
    expect(html).toContain('data-navigation-variant="expanded"');
    expect(html).toContain('data-navigation-variant="rail"');
    expect(html).toContain("게임 정보");
    expect(html).toContain("플래너·계산기");
    expect(html).toContain('aria-current="page"');
    expect(html).not.toContain("플래너 & 계산기");
    expect(html).not.toContain("컨텐츠");
  });

  it("renders an explicit saved collapsed preference into the first server render", () => {
    const html = renderNavigation("/students", true);

    expect(html).toContain('data-desktop-navigation-mode="collapsed"');
  });

  it("hides the native scrollbar on the expanded desktop menu", () => {
    const html = renderNavigation("/students");
    const expandedNav = html.match(/<nav aria-label="데스크톱 주요 메뉴"[\s\S]*?<\/nav>/)?.[0] ?? "";

    expect(expandedNav).toContain('class="no-scrollbar h-full min-h-0 overflow-y-auto px-3 py-2"');
    expect(expandedNav).not.toContain("navigation-scrollbar");
  });

  it("starts all collapsible groups expanded and excludes favorites from group controls", () => {
    const html = renderNavigation("/@sensei/students", false, "sensei");

    expect(html).not.toContain('id="desktop-navigation-group-favorites"');
    expect(html).not.toContain('aria-controls="desktop-navigation-group-favorites"');
    expect(html).toContain('aria-expanded="true" aria-controls="desktop-navigation-group-game"');
    expect(html).toContain('aria-expanded="true" aria-controls="desktop-navigation-group-planner"');
    expect(html).toContain('aria-expanded="true" aria-controls="desktop-navigation-group-community"');
    expect(html).toContain('aria-expanded="true" aria-controls="desktop-navigation-group-personal"');
    expect(html).toContain('aria-expanded="true" aria-controls="desktop-navigation-group-news"');
    expect(html).not.toContain('id="desktop-navigation-group-game" hidden');
  });

  it("omits the empty favorites group so Game info follows Home with section spacing", () => {
    const html = renderNavigation("/students");
    const expandedNav = html.match(/<nav aria-label="데스크톱 주요 메뉴"[\s\S]*?<\/nav>/)?.[0] ?? "";
    const homeIndex = expandedNav.indexOf('aria-label="홈"');
    const favoritesGroupIndex = expandedNav.indexOf('<ul aria-label="즐겨찾기"');
    const gameGroupIndex = expandedNav.indexOf('aria-controls="desktop-navigation-group-game"');

    expect(homeIndex).toBeGreaterThanOrEqual(0);
    expect(favoritesGroupIndex).toBe(-1);
    expect(gameGroupIndex).toBeGreaterThan(homeIndex);
    expect(expandedNav).not.toContain("☆를 눌러 즐겨찾기에 추가");
    expect(expandedNav).toContain('<section class="mt-3"><button type="button" class="flex min-h-6');
  });

  it("places the guide directly after Home in the expanded menu and the rail", () => {
    const html = renderNavigation("/guide", false, null, false, undefined, ["students"]);
    const expandedNav = html.match(/<nav aria-label="데스크톱 주요 메뉴"[\s\S]*?<\/nav>/)?.[0] ?? "";
    const railNav = html.slice(html.indexOf('data-navigation-variant="rail"'));

    const expandedHome = expandedNav.indexOf('aria-label="홈"');
    const expandedGuide = expandedNav.indexOf('aria-label="가이드"');
    const expandedFavorites = expandedNav.indexOf('<ul aria-label="즐겨찾기"');
    expect(expandedHome).toBeGreaterThanOrEqual(0);
    expect(expandedGuide).toBeGreaterThan(expandedHome);
    expect(expandedFavorites).toBeGreaterThan(expandedGuide);

    const railHome = railNav.indexOf('href="/"');
    const railGuide = railNav.indexOf('href="/guide"');
    const railFavorites = railNav.indexOf("즐겨찾기");
    expect(railHome).toBeGreaterThanOrEqual(0);
    expect(railGuide).toBeGreaterThan(railHome);
    expect(railFavorites).toBeGreaterThan(railGuide);
    expect(railNav).toContain(">가이드<");
  });

  it("renders saved favorites as normal menu rows under Home in saved order", () => {
    const html = renderNavigation("/students", false, null, true, undefined, ["students", "coupons"]);
    const expandedNav = html.match(/<nav aria-label="데스크톱 주요 메뉴"[\s\S]*?<\/nav>/)?.[0] ?? "";
    const homeIndex = expandedNav.indexOf('aria-label="홈"');
    const favoritesGroupIndex = expandedNav.indexOf('<ul aria-label="즐겨찾기"');
    const firstFavoriteIndex = expandedNav.indexOf('aria-label="학생부"');
    const secondFavoriteIndex = expandedNav.indexOf('href="/coupons"');

    expect(homeIndex).toBeGreaterThanOrEqual(0);
    expect(homeIndex).toBeLessThan(favoritesGroupIndex);
    expect(favoritesGroupIndex).toBeLessThan(firstFavoriteIndex);
    expect(firstFavoriteIndex).toBeLessThan(secondFavoriteIndex);
    expect(expandedNav).toContain('aria-label="학생부 즐겨찾기에서 제거" aria-pressed="true"');
    expect(expandedNav).toContain('aria-label="쿠폰, 확인할 내 정보 있음"');
    expect(expandedNav).not.toContain("☆를 눌러 즐겨찾기에 추가");
  });

  it("keeps a favorited route active in its catalog group but inactive in favorites", () => {
    const html = renderNavigation("/students", false, null, false, undefined, ["students"]);
    const expandedNav = html.match(/<nav aria-label="데스크톱 주요 메뉴"[\s\S]*?<\/nav>/)?.[0] ?? "";
    const studentRows = [...expandedNav.matchAll(/<a\b[^>]*href="\/students"[^>]*>/g)].map(([anchor]) => anchor);

    expect(studentRows).toHaveLength(2);
    expect(studentRows[0]).not.toContain('aria-current="page"');
    expect(studentRows[1]).toContain('aria-current="page"');
  });

  it("keeps the exact favorites-empty copy and row classes in the rail flyout", () => {
    const html = renderToStaticMarkup(<NavigationFavoriteEmptyHint />);

    expect(html).toBe('<p class="px-v2-row-x py-v2-row-y text-xs text-v2-fg-secondary">☆를 눌러 즐겨찾기에 추가</p>');
  });

  it("respects saved collapse choices for non-favorites groups", () => {
    const html = renderNavigation("/@sensei/students", false, "sensei", false, {
      game: false,
      community: false,
    });

    expect(html).toContain('aria-expanded="false" aria-controls="desktop-navigation-group-game"');
    expect(html).toContain('aria-expanded="false" aria-controls="desktop-navigation-group-community"');
    expect(html).toContain('aria-expanded="true" aria-controls="desktop-navigation-group-planner"');
    expect(html).not.toMatch(/<button[^>]*aria-controls="desktop-navigation-group-favorites"/);
  });

  it("uses the specified compact expanded-menu spacing and rail pitch", () => {
    const html = renderNavigation("/@sensei/students", true, "sensei");

    expect(html).toContain('class="mt-3"');
    expect(html).toContain("min-h-6.5 min-w-0 items-center rounded-md text-xs v2-interaction-transition px-2");
    expect(html).toContain("min-h-6 w-full items-center gap-2 rounded-md px-2 text-left text-xs");
    expect(html).toContain('class="space-y-0.5"');
    expect(html).toContain("gap-1.5 overflow-y-auto px-1.5 py-2");
    expect(html).toContain("min-h-12 w-full flex-col items-center");
  });

  it("uses compact text only for the named expanded navigation elements", () => {
    const html = renderNavigation("/@sensei/students", false, "sensei");
    const desktopSearchInput = html.match(/<input type="search"[^>]*aria-label="전역 검색"[^>]*>/)?.[0];

    expect(html).toContain("text-xs v2-interaction-transition px-2");
    expect(html).toContain("px-2 text-left text-xs font-semibold");
    expect(desktopSearchInput).toContain("text-xs");
    expect(desktopSearchInput).toContain("placeholder:text-v2-fg-tertiary");
  });

  it("uses the rectangular brand mark in the rail while leaving the expanded logo intact", () => {
    const html = renderNavigation("/students", true);

    expect(html).toContain('src="/assets/mollulog-rectangle-light.png"');
    expect(html).toContain('class="h-7 w-14 object-contain"');
    expect(html).toContain('src="/assets/mollulog-full-light.png"');
  });

  it("renders auto-mode toggle controls with first-paint states for each CSS-selected variant", () => {
    const html = renderNavigation("/students");
    const expandedToggleStart = html.indexOf('data-navigation-toggle-variant="expanded"');
    const railToggleStart = html.indexOf('data-navigation-toggle-variant="rail"');
    const expandedToggle = html.slice(html.lastIndexOf("<button", expandedToggleStart), html.indexOf("</button>", expandedToggleStart));
    const railToggle = html.slice(html.lastIndexOf("<button", railToggleStart), html.indexOf("</button>", railToggleStart));

    expect(expandedToggle).toContain('aria-expanded="true"');
    expect(expandedToggle).toContain('title="메뉴 접기"');
    expect(railToggle).toContain('aria-expanded="false"');
    expect(railToggle).toContain('title="메뉴 펼치기"');
  });

  it("announces a collapsed sidebar group's account-dot summary", () => {
    const html = renderNavigation("/students", false, "sensei", true, { game: false });
    const groupButton = html.match(/<button[^>]*aria-controls="desktop-navigation-group-game"[^>]*>[\s\S]*?<\/button>/)?.[0] ?? "";

    expect(groupButton).toContain('<span class="sr-only">, 확인할 내 정보 있음</span>');
    expect(groupButton).toContain('data-navigation-dot="account"');
  });

  it("anchors the active rail group's account-dot summary to the icon corner", () => {
    const html = renderNavigation("/students", true, null, true);

    expect(html).toContain('aria-label="게임 정보, 확인할 내 정보 있음"');
    expect(html).toContain('class="relative flex size-5 items-center justify-center"');
    expect(html).toContain(
      'class="size-1.5 rounded-full bg-v2-account-dot absolute -top-0.5 -right-0.5" data-navigation-dot="account"',
    );
  });

  it("renders signed-in personal navigation and the account/notification triggers", () => {
    const html = renderNavigation("/@sensei/students", false, "sensei");

    expect(html).toContain("나의 데이터");
    expect(html).toContain('aria-label="계정 sensei"');
    expect(html).toContain("읽지 않은 알림 0개");
    expect(html).toContain('aria-label="알림, 읽지 않은 알림 0개, 열기"');
  });

  it.each(["/@hellodhlyn", "/@hellodhlyn/"])(
    "activates only the personal profile row for the profile index match produced by %s",
    (pathname) => {
      const html = renderProfileRootNavigation(pathname);
      const matchedPathname = html.match(/data-last-match-pathname="([^"]+)"/)?.[1];
      const accountTriggers = [...html.matchAll(/<button(?=[^>]*aria-label="계정 hellodhlyn")[^>]*>/g)].map(
        ([trigger]) => trigger,
      );
      const activeProfileRows = [...html.matchAll(/<a(?=[^>]*href="\/@hellodhlyn")(?=[^>]*aria-current="page")[^>]*aria-label="프로필"[^>]*>/g)];
      const activeRailGroupNames = [...html.matchAll(/<button(?=[^>]*bg-v2-nav-active font-semibold text-v2-fg)(?=[^>]*aria-label="([^"]+)")[^>]*>/g)].map(
        ([, accessibleName]) => accessibleName,
      );

      expect(matchedPathname).toBe("/@hellodhlyn/");
      expect(accountTriggers).toHaveLength(2);
      expect(accountTriggers.every((trigger) => !trigger.includes("bg-v2-nav-active text-v2-fg"))).toBe(true);
      expect(activeProfileRows).toHaveLength(1);
      expect(activeRailGroupNames).toEqual(["나의 데이터"]);
      expect(html).toContain('aria-label="프로필"');
    },
  );
});