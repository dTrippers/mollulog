import { describe, expect, it, jest } from "@jest/globals";
import { NAVIGATION_ICONS } from "~/components/v2/layout/navigation/navigation-icons";
import {
  arrangeDesktopGroupItems,
  DESKTOP_NAVIGATION_GROUP_ORDER,
  DESKTOP_PRIMARY_MENU_LIMIT,
  getAccountNavigationActions,
  getDesktopNavigation,
  getMobileNavigationItems,
  getMobileNavigationOptions,
  getMoreNavigationSections,
  getNavigationCatalog,
  getNavigationFavoriteItems,
  getNavigationGroupBadgeSummary,
  getNavigationGroups,
  getSearchableMenuItems,
  isAccountNavigationActive,
  NAVIGATION_GROUPS,
  type NavigationItem,
} from "~/components/v2/layout/navigation/navigation-menu";
import { getAvailableNavigationFavorites } from "~/domain/navigation-favorites";
import { NAVIGATION_MENU_IDS, resolveMenuBadgeOverrides } from "~/domain/navigation-menu-badges";

// Its menu is hidden for now; timeline-extractor-closed.test.ts covers that.
jest.mock("~/domain/timeline-extractor-entries", () => ({ TIMELINE_EXTRACTOR_ENTRIES_OPEN: true }));

const guestOptions = {
  pathname: "/",
  upcomingEvent: null,
  hasOngoingRaid: false,
  hasUnconsumedCoupons: false,
  isSignedIn: false,
};

const signedInOptions = {
  ...guestOptions,
  isSignedIn: true,
  currentUsername: "sensei",
};
const adminOptions = { ...signedInOptions, isAdmin: true };

describe("global navigation catalog", () => {
  it("keeps the account trigger inactive on the owner's profile root but active on account routes", () => {
    expect(isAccountNavigationActive("/@sensei", "sensei")).toBe(false);
    expect(isAccountNavigationActive("/@sensei/", "sensei")).toBe(false);
    expect(isAccountNavigationActive("/@sensei/friends", "sensei")).toBe(false);
    expect(isAccountNavigationActive("/edit", "sensei")).toBe(true);
    expect(isAccountNavigationActive("/notifications", "sensei")).toBe(true);
    expect(isAccountNavigationActive("/@sensei/students", "sensei")).toBe(false);
    expect(isAccountNavigationActive("/@other/", "sensei")).toBe(false);
    expect(isAccountNavigationActive("/@me", "sensei")).toBe(false);
    expect(isAccountNavigationActive("/@me/friends", "sensei")).toBe(false);
  });

  it("defines the stable admin badge IDs once in the catalog", () => {
    const menuEntries = getNavigationCatalog(signedInOptions).flatMap(({ menuId, name }) =>
      menuId ? ([[menuId, name]] as const) : [],
    );
    const catalogIds = menuEntries.map(([menuId]) => menuId).sort();
    const namesById = Object.fromEntries(menuEntries);

    expect(catalogIds).toEqual([...NAVIGATION_MENU_IDS].sort());
    expect(namesById).toMatchObject({
      "integrated-planner": "통합 플래너",
      "ai-question": "AI 챗봇",
      "timeline-extractor": "택틱 타임라인 추출기",
      "ap-planner": "AP 플래너",
      "resource-planner": "재화 플래너",
      "farming-calculator": "파밍 계산기",
      profile: "프로필",
      "my-students": "모집한 학생",
    });
  });

  it("adds the integrated planner while preserving detailed planner entries", () => {
    const items = getNavigationCatalog(guestOptions);

    expect(items.find((item) => item.to === "/planner")).toMatchObject({
      menuId: "integrated-planner",
      name: "통합 플래너",
      favoriteId: "integrated-planner",
      mobileNavigationId: "integrated-planner",
      OutlineIcon: NAVIGATION_ICONS["integrated-planner"].OutlineIcon,
    });
    expect(items.map((item) => item.to)).toEqual(
      expect.arrayContaining(["/planner", "/utils/pyroxene", "/utils/event-shop"]),
    );
  });

  it("groups recruit recommendations and the chatbot under Arona Intelligence", () => {
    const catalog = getNavigationCatalog({ ...guestOptions, pathname: "/ai/recruit" });
    const aiItems = catalog.filter(({ group }) => group === "ai");

    expect(aiItems.map(({ menuId }) => menuId)).toEqual([
      "recruit-recommendation",
      "ai-question",
      "timeline-extractor",
    ]);
    expect(aiItems[0]).toMatchObject({
      to: "/ai/recruit",
      name: "모집 추천 (β)",
      favoriteId: "recruit-recommendation",
      mobileNavigationId: "recruit-recommendation",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      isActive: true,
    });
    expect(aiItems[0].requiresSignIn).toBeUndefined();
    expect(aiItems[0].requiresAdmin).toBeUndefined();
    const recruitActive = (pathname: string) =>
      getNavigationCatalog({ ...guestOptions, pathname }).find(({ menuId }) => menuId === "recruit-recommendation")
        ?.isActive;
    expect(recruitActive("/ai")).toBe(true);
    expect(recruitActive("/aibot")).toBe(false);
    expect(recruitActive("/chat")).toBe(false);
    expect(getDesktopNavigation(guestOptions).groups.find(({ id }) => id === "ai")?.name).toBe("Arona Intelligence");
  });

  it("shows the chatbot as coming soon and opens it only for accounts with access", () => {
    for (const options of [guestOptions, signedInOptions, adminOptions]) {
      const desktopChat = getDesktopNavigation(options)
        .groups.flatMap(({ items }) => items)
        .find(({ to }) => to === "/chat");
      const moreChat = getMoreNavigationSections(options)
        .flatMap(({ items }) => items)
        .find(({ to }) => to === "/chat");
      expect(desktopChat).toMatchObject({ name: "AI 챗봇", disabled: true, badgeLabel: "준비중" });
      expect(moreChat).toMatchObject({ disabled: true, badgeLabel: "준비중" });
      expect(
        getSearchableMenuItems({
          currentUsername: options.isSignedIn ? "sensei" : null,
          isSignedIn: options.isSignedIn,
        }).some(({ to }) => to === "/chat"),
      ).toBe(false);
    }

    const openChat = getDesktopNavigation({ ...signedInOptions, canUseChat: true })
      .groups.flatMap(({ items }) => items)
      .find(({ to }) => to === "/chat");
    expect(openChat).toMatchObject({ name: "AI 챗봇", disabled: false, badgeLabel: undefined });
    expect(openChat?.OutlineIcon).not.toBe(
      getNavigationCatalog(guestOptions).find(({ menuId }) => menuId === "recruit-recommendation")?.OutlineIcon,
    );
    expect(getSearchableMenuItems({ currentUsername: "sensei", canUseChat: true })).toContainEqual(
      expect.objectContaining({ id: "ai-question", to: "/chat" }),
    );
    expect(getMobileNavigationItems(guestOptions)).not.toContainEqual(
      expect.objectContaining({ menuId: "ai-question" }),
    );
  });

  it("offers the timeline extractor as the chatbot is offered, only to accounts with access", () => {
    const find = (options: Parameters<typeof getDesktopNavigation>[0]) =>
      getDesktopNavigation(options)
        .groups.flatMap(({ items }) => items)
        .find(({ to }) => to === "/timeline-extractor");
    for (const options of [guestOptions, signedInOptions, adminOptions, { ...signedInOptions, canUseChat: true }]) {
      expect(find(options)).toMatchObject({ name: "택틱 타임라인 추출기", disabled: true, badgeLabel: "준비중" });
    }
    const open = find({ ...signedInOptions, canUseTimelineExtractor: true });
    expect(open).toMatchObject({ disabled: false, badgeLabel: undefined });
    expect(
      getNavigationCatalog({ ...guestOptions, pathname: "/timeline-extractor/abc" }).find(
        ({ menuId }) => menuId === "timeline-extractor",
      )?.isActive,
    ).toBe(true);

    const searchable = (canUseTimelineExtractor: boolean) =>
      getSearchableMenuItems({ currentUsername: "sensei", canUseTimelineExtractor }).some(
        ({ to }) => to === "/timeline-extractor",
      );
    expect(searchable(false)).toBe(false);
    expect(searchable(true)).toBe(true);
  });

  it("exposes the public API screens in the personal group and marks nested pages active", () => {
    const items = getNavigationCatalog({ ...guestOptions, pathname: "/developers/docs" });
    const api = items.find(({ to }) => to === "/developers");

    expect(api).toMatchObject({
      menuId: "mollulog-api",
      name: "개발자 센터",
      group: "personal",
      surfaces: ["desktop", "more", "search"],
      isActive: true,
    });
    expect(api?.requiresSignIn).toBeUndefined();
    expect(getSearchableMenuItems()).toContainEqual(
      expect.objectContaining({ id: "mollulog-api", name: "개발자 센터", to: "/developers" }),
    );
  });

  it("shows a signed-out visitor only the developer center in the personal group", () => {
    const guestPersonal = getDesktopNavigation(guestOptions).groups.find(({ id }) => id === "personal");
    expect(guestPersonal?.items.map(({ name }) => name)).toEqual(["개발자 센터"]);
    const guestMorePersonal = getMoreNavigationSections(guestOptions).find(({ id }) => id === "personal");
    expect(guestMorePersonal?.items.map(({ name }) => name)).toEqual(["개발자 센터"]);

    const signedInPersonal = getDesktopNavigation(signedInOptions).groups.find(({ id }) => id === "personal");
    expect(signedInPersonal?.items.map(({ name }) => name).at(-1)).toBe("개발자 센터");
    expect(getAccountNavigationActions(signedInOptions).some(({ to }) => to === "/developers")).toBe(false);
  });

  it("exposes AP planner as a favoritable sibling utility", () => {
    const planner = getNavigationCatalog(guestOptions).find((item) => item.to === "/utils/ap");

    expect(planner).toMatchObject({ menuId: "ap-planner", name: "AP 플래너", favoriteId: "ap-planner" });
  });

  it("applies the API menu badge saved by admin to the more navigation", () => {
    const { overrides, warnings } = resolveMenuBadgeOverrides([
      { menuId: "mollulog-api", labelMode: "custom", label: "베타", redDotMode: "show", startsAt: null, endsAt: null },
    ]);
    expect(warnings).toEqual([]);
    const options = { ...guestOptions, menuBadgeOverrides: overrides };
    const more = getMoreNavigationSections(options).find(({ id }) => id === "personal");
    expect(more?.items.find(({ to }) => to === "/developers")).toMatchObject({
      menuId: "mollulog-api",
      name: "개발자 센터",
      badgeLabel: "베타",
      dot: "attention",
    });
    expect(getNavigationCatalog(guestOptions).find(({ to }) => to === "/developers")).toMatchObject({
      badgeLabel: undefined,
      dot: undefined,
    });
  });

  it.each(["/planner", "/planner/import"])("activates the integrated planner at %s", (pathname) => {
    const planner = getDesktopNavigation({ ...guestOptions, pathname }).groups.find(({ id }) => id === "planner");

    expect(planner?.items.find((item) => item.name === "통합 플래너")).toMatchObject({
      to: "/planner",
      isActive: true,
    });
  });

  it("puts the guide right below home, outside the groups, and keeps it searchable", () => {
    for (const options of [guestOptions, signedInOptions]) {
      const desktop = getDesktopNavigation(options);
      expect(desktop.guideItem).toMatchObject({
        menuId: "guide",
        to: "/guide",
        name: "가이드",
        isActive: false,
      });
      expect(desktop.groups.flatMap(({ items }) => items).some(({ menuId }) => menuId === "guide")).toBe(false);
    }
    expect(getDesktopNavigation({ ...guestOptions, pathname: "/guide" }).guideItem.isActive).toBe(true);
    expect(getDesktopNavigation({ ...guestOptions, pathname: "/guide/" }).guideItem.isActive).toBe(true);
    expect(getDesktopNavigation({ ...guestOptions, pathname: "/guide/recruitment" }).guideItem.isActive).toBe(true);
    expect(getDesktopNavigation({ ...guestOptions, pathname: "/guide/recruitment/" }).guideItem.isActive).toBe(true);
    expect(getDesktopNavigation({ ...guestOptions, pathname: "/guides" }).guideItem.isActive).toBe(false);
    expect(
      getSearchableMenuItems()
        .slice(0, 2)
        .map(({ id, to }) => [id, to]),
    ).toEqual([
      ["home", "/"],
      ["guide", "/guide"],
    ]);
    expect(
      getMoreNavigationSections(guestOptions)
        .flatMap(({ items }) => items)
        .some(({ to }) => to === "/guide"),
    ).toBe(false);
  });

  it("uses the approved desktop group names and order", () => {
    const desktop = getDesktopNavigation(guestOptions);

    // A signed-out visitor sees 나의 데이터 with the developer center alone; every other item in it needs a sign-in.
    expect(desktop.groups.map(({ name }) => name)).toEqual([
      "게임 정보",
      "플래너·계산기",
      "나의 데이터",
      "Arona Intelligence",
      "커뮤니티",
      "소식·도움말",
    ]);
    expect(desktop.groups.map(({ id }) => id)).toEqual(["game", "planner", "personal", "ai", "community", "news"]);
    expect(desktop.groups.map(({ id }) => id)).toEqual([...DESKTOP_NAVIGATION_GROUP_ORDER]);
    expect(desktop.groups.flatMap(({ name }) => [name])).not.toEqual(
      expect.arrayContaining(["컨텐츠", "플래너 & 계산기", "게임 외 정보", "내 정보", "서비스"]),
    );

    const signedIn = getDesktopNavigation(signedInOptions);
    expect(signedIn.groups.map(({ name }) => name)).toEqual([
      "게임 정보",
      "플래너·계산기",
      "나의 데이터",
      "Arona Intelligence",
      "커뮤니티",
      "소식·도움말",
    ]);
    expect(signedIn.groups.find(({ id }) => id === "personal")?.items.map(({ to }) => to)).toEqual([
      "/@sensei",
      "/@sensei/students",
      "/@sensei/pickups",
      "/@sensei/raids",
      "/scanner",
      "/developers",
    ]);
    expect(signedIn.groups.find(({ id }) => id === "community")?.items.map(({ to }) => to)).toEqual([
      "/timelines",
      "/community",
    ]);
  });

  it("keeps every existing game and planner destination in its new group", () => {
    const desktop = getDesktopNavigation(guestOptions);
    const itemsByGroup = Object.fromEntries(desktop.groups.map(({ id, items }) => [id, items.map(({ to }) => to)]));

    expect(itemsByGroup.game).toEqual([
      "/futures",
      "/raids",
      "/students",
      "/events",
      "/products/recruit-tickets",
      "/coupons",
      "/story/main",
      "/furniture",
    ]);
    expect(itemsByGroup.planner).toEqual([
      "/utils/pyroxene",
      "/utils/resources/inventory",
      "/utils/growth/students",
      "/utils/event-shop",
      "/utils/relationship",
      "/planner",
      "/utils/ap",
      "/utils/resources/farming",
      "/utils/raidscore",
    ]);
    expect(itemsByGroup.ai).toEqual(["/ai/recruit", "/chat", "/timeline-extractor"]);
    expect(itemsByGroup.community).toEqual(["/timelines", "/community"]);
    expect(itemsByGroup.personal).toEqual(["/developers"]);
    expect(itemsByGroup.news).toEqual(["/news", "/contact"]);
  });

  it("keeps the mobile bottom navigation at home, futures, two saved choices, and more", () => {
    const items = getMobileNavigationItems({
      pathname: "/more",
      upcomingEvent: null,
      currentUsername: "sensei",
      mobileNavigationIds: ["feed", "students"],
    });

    expect(items.map(({ to }) => to)).toEqual(["/", "/futures", "/community", "/students", "/more"]);
    expect(items.filter(({ isActive }) => isActive).map(({ name }) => name)).toEqual(["더보기"]);
  });

  it("keeps all supported mobile pin IDs and their compact labels", () => {
    const options = getMobileNavigationOptions(guestOptions);

    expect(options.map(({ mobileNavigationId }) => mobileNavigationId)).toEqual([
      "feed",
      "students",
      "events",
      "raids",
      "main-story",
      "furniture-catalog",
      "integrated-planner",
      "pyroxene-planner",
      "student-growth-planner",
      "resource-planner",
      "farming-calculator",
      "event-shop-calculator",
      "relationship-calculator",
      "strategy-timeline",
      "raid-score-calculator",
      "recruit-recommendation",
    ]);
    expect(options.map(({ name }) => name)).toEqual([
      "피드",
      "학생부",
      "이벤트",
      "총력전",
      "스토리",
      "가구 도감",
      "통합 플래너",
      "청휘석 플래너",
      "성장 플래너",
      "재화 플래너",
      "파밍 계산기",
      "상점 계산기",
      "인연 계산기",
      "공략",
      "점수 계산기",
      "모집 추천 (β)",
    ]);
  });

  it("projects the More groups with the chatbot as coming soon to accounts without access", () => {
    const guestSections = getMoreNavigationSections(guestOptions);
    const signedInSections = getMoreNavigationSections(signedInOptions);
    const chatSections = getMoreNavigationSections({ ...signedInOptions, canUseChat: true });

    expect(guestSections.map(({ name }) => name)).toEqual([
      "게임 정보",
      "플래너·계산기",
      "Arona Intelligence",
      "커뮤니티",
      "나의 데이터",
      "소식·도움말",
    ]);
    expect(guestSections.find(({ id }) => id === "game")?.items.map(({ name }) => name)).toEqual([
      "이벤트",
      "총력전 / 대결전",
      "학생부",
      "스토리",
      "가구 도감",
      "상품 / 패키지",
      "쿠폰",
    ]);
    expect(guestSections.find(({ id }) => id === "ai")?.items.map(({ to, disabled }) => [to, disabled])).toEqual([
      ["/ai/recruit", undefined],
      ["/chat", true],
      ["/timeline-extractor", true],
    ]);
    expect(signedInSections.find(({ id }) => id === "ai")?.items.at(-2)).toMatchObject({ to: "/chat", disabled: true });
    expect(chatSections.find(({ id }) => id === "ai")?.items.at(-2)).toMatchObject({ to: "/chat", disabled: false });
    expect(signedInSections.map(({ name }) => name)).toEqual([
      "게임 정보",
      "플래너·계산기",
      "Arona Intelligence",
      "커뮤니티",
      "나의 데이터",
      "소식·도움말",
      "계정",
    ]);
    expect(signedInSections.find(({ id }) => id === "personal")?.items.map(({ name }) => name)).toEqual([
      "프로필",
      "모집한 학생",
      "모집 기록",
      "총력전·대결전 기록",
      "화면 인식·데이터 연동",
      "개발자 센터",
    ]);
    expect(signedInSections.find(({ id }) => id === "community")?.items.map(({ name }) => name)).toEqual([
      "피드",
      "공략/택틱 영상",
    ]);
    expect(signedInSections.find(({ id }) => id === "settings")?.items.map(({ name }) => name)).toEqual([
      "프로필 편집",
      "알림 설정",
    ]);
  });

  it.each([
    "/scanner",
    "/scanner/resource",
    "/scanner/student",
    "/connect/import",
    "/connect/export",
    "/data-history",
  ])("activates the single screen recognition and data connection entry at %s", (pathname) => {
    const catalog = getNavigationCatalog({ ...signedInOptions, pathname });
    expect(catalog.find(({ menuId }) => menuId === "screen-scanner")).toMatchObject({
      to: "/scanner",
      name: "화면 인식·데이터 연동",
      group: "personal",
      isActive: true,
      requiresSignIn: true,
    });
    expect(catalog.some(({ menuId }) => (menuId as string) === "external-data")).toBe(false);
  });

  it.each(["/story/main", "/story/mini", "/story/group"])("activates the one story entry at %s", (pathname) => {
    const catalog = getNavigationCatalog({ ...guestOptions, pathname });
    expect(catalog.find(({ menuId }) => menuId === "main-story")).toMatchObject({
      to: "/story/main",
      name: "스토리",
      isActive: true,
    });
  });

  it("does not activate the story entry on a lookalike path", () => {
    const catalog = getNavigationCatalog({ ...guestOptions, pathname: "/stories" });
    expect(catalog.find(({ menuId }) => menuId === "main-story")?.isActive).toBe(false);
  });

  it("does not activate the entry on unrelated or lookalike paths", () => {
    for (const pathname of ["/scanners", "/connection", "/data-history-x", "/@sensei", "/developers"]) {
      const catalog = getNavigationCatalog({ ...signedInOptions, pathname });
      expect(catalog.find(({ menuId }) => menuId === "screen-scanner")?.isActive).toBe(false);
    }
  });

  it("removes the favorite students menu from the catalog", () => {
    const catalog = getNavigationCatalog(signedInOptions);
    expect(catalog.some(({ menuId }) => menuId === ("favorite-students" as never))).toBe(false);
    expect(catalog.some(({ to }) => to === "/@sensei/futures")).toBe(false);
  });

  it("resolves saved IDs for moved account entries and merges the former scanner and import favorites", () => {
    const items = getAvailableNavigationFavorites(
      ["profile", "notifications", "connect-import", "scanner-resource", "news", "contact"],
      getNavigationFavoriteItems(signedInOptions),
    );

    expect(items.map(({ favoriteId, name, to }) => [favoriteId, name, to])).toEqual([
      ["profile", "프로필", "/@sensei"],
      ["notifications", "알림 설정", "/notifications"],
      ["connect-import", "화면 인식·데이터 연동", "/scanner"],
      ["news", "업데이트 소식", "/news"],
      ["contact", "제안/문의", "/contact"],
    ]);
  });

  it("respects sign-in requirements in shared search and adds personal routes only for a signed-in user", () => {
    const guestItems = getSearchableMenuItems();
    const signedInItems = getSearchableMenuItems({ currentUsername: "sensei" });
    const chatItems = getSearchableMenuItems({ currentUsername: "sensei", canUseChat: true });

    expect(guestItems.some(({ requiresSignIn }) => requiresSignIn)).toBe(false);
    expect(guestItems.some(({ to }) => to === "/chat")).toBe(false);
    expect(signedInItems.some(({ to }) => to === "/chat")).toBe(false);
    expect(chatItems).toContainEqual(expect.objectContaining({ id: "ai-question", to: "/chat" }));
    expect(guestItems).toContainEqual(expect.objectContaining({ id: "recruit-recommendation", to: "/ai/recruit" }));
    expect(guestItems.some(({ to }) => to === "/unauthorized")).toBe(false);
    expect(guestItems).toEqual(expect.arrayContaining([expect.objectContaining({ name: "이벤트", to: "/events" })]));
    expect(signedInItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "profile", name: "프로필", to: "/@sensei" }),
        expect.objectContaining({ id: "my-students", name: "모집한 학생", to: "/@sensei/students" }),
        expect.objectContaining({ id: "mollulog-api", name: "개발자 센터", to: "/developers" }),
        expect.objectContaining({ id: "farming-calculator", name: "파밍 계산기", to: "/utils/resources/farming" }),
        expect.objectContaining({ id: "screen-scanner", name: "화면 인식·데이터 연동", to: "/scanner" }),
        expect.objectContaining({ id: "notifications", name: "알림 설정", to: "/notifications" }),
      ]),
    );
    expect(signedInItems.map(({ id }) => id).indexOf("community-timelines")).toBeLessThan(
      signedInItems.map(({ id }) => id).indexOf("profile"),
    );
    expect(signedInItems.map(({ id }) => id).indexOf("profile")).toBeLessThan(
      signedInItems.map(({ id }) => id).indexOf("news"),
    );
  });

  it("keeps saved planner favorites on the inventory page and activates farming separately", () => {
    const options = getNavigationFavoriteItems(signedInOptions);
    const resourceFavorite = getAvailableNavigationFavorites(["resource-planner"], options);
    const inventoryItem = getNavigationCatalog({
      ...signedInOptions,
      pathname: "/utils/resources/inventory",
    }).find(({ menuId }) => menuId === "resource-planner");
    const farmingItem = getNavigationCatalog({
      ...signedInOptions,
      pathname: "/utils/resources/farming",
    }).find(({ menuId }) => menuId === "farming-calculator");

    expect(resourceFavorite.map(({ name, to }) => [name, to])).toEqual([["재화 플래너", "/utils/resources/inventory"]]);
    expect(inventoryItem?.isActive).toBe(true);
    expect(farmingItem?.isActive).toBe(true);
    expect(
      getNavigationCatalog({ ...signedInOptions, pathname: "/utils/resources/farming" }).find(
        ({ menuId }) => menuId === "resource-planner",
      )?.isActive,
    ).toBe(false);
  });

  it("activates the products menu on every products page and nowhere else", () => {
    const isActive = (pathname: string) =>
      getNavigationCatalog({ ...guestOptions, pathname }).find(({ menuId }) => menuId === "products")?.isActive;
    expect(isActive("/products")).toBe(true);
    expect(isActive("/products/recruit-tickets")).toBe(true);
    expect(isActive("/productsx")).toBe(false);
    expect(isActive("/coupons")).toBe(false);
  });

  it("activates the profile menu only on the signed-in owner's root, including a trailing slash", () => {
    for (const pathname of ["/@sensei", "/@sensei/"]) {
      const profile = getNavigationCatalog({ ...signedInOptions, pathname }).find(({ menuId }) => menuId === "profile");
      expect(profile?.isActive).toBe(true);
    }
    expect(
      getNavigationCatalog({ ...signedInOptions, pathname: "/@other" }).find(({ menuId }) => menuId === "profile")
        ?.isActive,
    ).toBe(false);
    expect(
      getNavigationCatalog({ ...signedInOptions, pathname: "/@sensei/students" }).find(
        ({ menuId }) => menuId === "profile",
      )?.isActive,
    ).toBe(false);
  });

  it("keeps automatic states while applying manual label and dot modes independently", () => {
    const catalog = getNavigationCatalog({
      ...signedInOptions,
      hasOngoingRaid: true,
      hasUnconsumedCoupons: true,
      hasRecentNews: true,
      hasUnreadFeedbackReplies: true,
      menuBadgeOverrides: {
        "integrated-planner": {
          menuId: "integrated-planner",
          labelMode: "custom",
          label: "새 달력",
          redDotMode: "show",
        },
        "ap-planner": { menuId: "ap-planner", labelMode: "custom", label: "새 기능", redDotMode: "show" },
        raids: { menuId: "raids", labelMode: "custom", label: "새 시즌", redDotMode: "hidden" },
        coupons: { menuId: "coupons", labelMode: "auto", label: null, redDotMode: "hidden" },
        news: { menuId: "news", labelMode: "hidden", label: null, redDotMode: "show" },
      },
    });
    const itemById = new Map(catalog.flatMap((item) => (item.menuId ? [[item.menuId, item] as const] : [])));

    expect(itemById.get("integrated-planner")).toMatchObject({ badgeLabel: "새 달력", dot: "attention" });
    expect(itemById.get("ap-planner")).toMatchObject({ badgeLabel: "새 기능", dot: "attention" });
    expect(itemById.get("raids")).toMatchObject({ badgeLabel: "새 시즌", dot: undefined });
    // The operator's red-dot "hidden" never hides the user's own account dot.
    expect(itemById.get("coupons")).toMatchObject({ badgeLabel: undefined, dot: "account" });
    expect(itemById.get("news")).toMatchObject({ badgeLabel: undefined, dot: "attention" });
    expect(itemById.get("contact")).toMatchObject({ dot: "account" });
    expect(catalog.find(({ to }) => to === "/notifications")?.dot).toBeUndefined();
  });

  it("does not keep the retired hard-coded labels or notification dot", () => {
    const catalog = getNavigationCatalog({ ...signedInOptions, hasRecentNews: false, hasUnreadFeedbackReplies: false });

    expect(catalog.some(({ badgeLabel }) => badgeLabel === "v1.2" || badgeLabel === "베타")).toBe(false);
    expect(catalog.find(({ to }) => to === "/notifications")?.dot).toBeUndefined();
    expect(catalog.find(({ to }) => to === "/utils/pyroxene")?.badgeLabel).toBeUndefined();
    expect(catalog.find(({ to }) => to === "/raids")?.badgeLabel).toBeUndefined();
  });

  it("marks coupons and contact replies as account dots and recent news as an attention dot", () => {
    const catalog = getNavigationCatalog({
      ...signedInOptions,
      hasUnconsumedCoupons: true,
      hasRecentNews: true,
      hasUnreadFeedbackReplies: true,
    });
    const dotByMenuId = new Map(catalog.flatMap((item) => (item.menuId ? [[item.menuId, item.dot] as const] : [])));

    expect(dotByMenuId.get("coupons")).toBe("account");
    expect(dotByMenuId.get("contact")).toBe("account");
    expect(dotByMenuId.get("news")).toBe("attention");
  });

  it("summarizes a group with mixed dots as an attention dot", () => {
    const catalog = getNavigationCatalog({ ...signedInOptions, hasRecentNews: true, hasUnreadFeedbackReplies: true });
    const newsGroup = catalog.filter((item) => item.group === "news");
    const accountOnly = catalog.filter((item) => item.menuId === "contact" || item.menuId === "coupons");

    expect(getNavigationGroupBadgeSummary(newsGroup)).toBe("attention");
    expect(getNavigationGroupBadgeSummary(accountOnly)).toBe("account");
    expect(getNavigationGroupBadgeSummary(catalog.filter((item) => item.menuId === "home"))).toBeUndefined();
  });

  it("keeps the automatic raid label and no guest-planner label", () => {
    const activeRaid = getDesktopNavigation({ ...guestOptions, hasOngoingRaid: true });
    const raidItem = activeRaid.groups.find(({ id }) => id === "game")?.items.find(({ to }) => to === "/raids");
    const guestPlanner = getDesktopNavigation(guestOptions)
      .groups.find(({ id }) => id === "planner")
      ?.items.find(({ to }) => to === "/utils/pyroxene");

    expect(raidItem?.badgeLabel).toBe("진행중");
    expect(guestPlanner?.badgeLabel).toBeUndefined();
  });
});

describe("desktop menu layout", () => {
  const nameOf = (item: NavigationItem) => item.name;

  it("puts one column of main menus above two columns in a group of seven or more", () => {
    const desktop = getDesktopNavigation(guestOptions);
    const game = desktop.groups.find(({ id }) => id === "game");
    const planner = desktop.groups.find(({ id }) => id === "planner");

    expect(game?.items.slice(0, game.primaryCount).map(nameOf)).toEqual([
      "미래시",
      "총력전 / 대결전",
      "학생부",
      "이벤트",
    ]);
    expect(game?.items.slice(game.primaryCount).map(nameOf)).toEqual(["상품 / 패키지", "쿠폰", "스토리", "가구 도감"]);
    expect(planner?.items.slice(0, planner.primaryCount).map(nameOf)).toEqual([
      "청휘석 플래너",
      "재화 플래너",
      "학생 성장 플래너",
      "이벤트 상점 계산기",
      "인연 랭크 계산기",
    ]);
    expect(planner?.items.slice(planner.primaryCount).map(nameOf)).toEqual([
      "통합 플래너",
      "AP 플래너",
      "파밍 계산기",
      "총력전 점수 계산기",
    ]);
    expect(planner?.primaryCount).toBeLessThanOrEqual(DESKTOP_PRIMARY_MENU_LIMIT);
  });

  it("keeps a group of six or fewer menus in one column, whatever the sign-in state", () => {
    for (const options of [guestOptions, signedInOptions, adminOptions]) {
      for (const group of getDesktopNavigation(options).groups) {
        if (group.items.length <= 6) expect(group.primaryCount).toBe(group.items.length);
      }
    }
    const signedInPersonal = getDesktopNavigation(signedInOptions).groups.find(({ id }) => id === "personal");
    expect(signedInPersonal?.items.map(nameOf)).toEqual([
      "프로필",
      "모집한 학생",
      "모집 기록",
      "총력전·대결전 기록",
      "화면 인식·데이터 연동",
      "개발자 센터",
    ]);
    expect(signedInPersonal?.primaryCount).toBe(6);
  });

  it("falls back to one column when sign-in or the menu set leaves a group with six or fewer menus", () => {
    const game = getDesktopNavigation(guestOptions).groups.find(({ id }) => id === "game");
    const sixOfGame = arrangeDesktopGroupItems("game", game?.items.slice(0, 6) ?? []);
    expect(sixOfGame.primaryCount).toBe(6);
    const sevenOfGame = arrangeDesktopGroupItems("game", game?.items.slice(0, 7) ?? []);
    expect(sevenOfGame.primaryCount).toBe(4);
  });

  it("still shows a menu that has no place, after the others", () => {
    const planner = getDesktopNavigation(guestOptions).groups.find(({ id }) => id === "planner");
    const extra = { ...(planner?.items[0] as NavigationItem), menuId: undefined, name: "새 메뉴", to: "/new" };
    const arranged = arrangeDesktopGroupItems("planner", [...(planner?.items ?? []), extra]);
    expect(arranged.items.at(-1)?.name).toBe("새 메뉴");
    expect(arranged.items).toHaveLength((planner?.items.length ?? 0) + 1);
    expect(arranged.primaryCount).toBe(5);

    const community = getDesktopNavigation(guestOptions).groups.find(({ id }) => id === "community");
    const small = arrangeDesktopGroupItems("community", [...(community?.items ?? []), extra]);
    expect(small.items.map(nameOf)).toEqual(["공략/택틱 영상", "피드", "새 메뉴"]);
    expect(small.primaryCount).toBe(3);
  });

  it("keeps the order and groups of /more, search and the mobile tabs as before", () => {
    const sections = getMoreNavigationSections(signedInOptions);
    expect(sections.map(({ id }) => id)).toEqual([
      "game",
      "planner",
      "ai",
      "community",
      "personal",
      "news",
      "settings",
    ]);
    expect(NAVIGATION_GROUPS.map(({ id }) => id)).toEqual(["game", "planner", "ai", "community", "personal", "news"]);
    expect(sections.find(({ id }) => id === "game")?.items.map(nameOf)).toEqual([
      "이벤트",
      "총력전 / 대결전",
      "학생부",
      "스토리",
      "가구 도감",
      "상품 / 패키지",
      "쿠폰",
    ]);
    expect(sections.find(({ id }) => id === "community")?.items.map(nameOf)).toEqual(["피드", "공략/택틱 영상"]);
    expect(
      getSearchableMenuItems({ currentUsername: "sensei" })
        .map(({ id }) => id)
        .slice(0, 5),
    ).toEqual(["home", "guide", "/guide/recruitment", "futures", "events"]);
  });
});

describe("English navigation", () => {
  const translatedOptions = { ...adminOptions, canUseChat: true, language: "en" } as const;

  it("keeps every menu with the same address and names all of them in English", () => {
    const korean = getNavigationCatalog({ ...translatedOptions, language: "ko" });
    const translation = getNavigationCatalog(translatedOptions);

    expect(translation.map(({ menuId, to, group }) => ({ menuId, to, group }))).toEqual(
      korean.map(({ menuId, to, group }) => ({ menuId, to, group })),
    );
    for (const { name, mobileLabel, railLabel, badgeLabel } of translation) {
      expect(name).toMatch(/\S/);
      expect([name, mobileLabel, railLabel, badgeLabel].join()).not.toMatch(/[가-힣]/);
    }
    for (const { name, shortName } of getNavigationGroups("en")) {
      expect(name + shortName).not.toMatch(/[가-힣]/);
    }
  });

  it("does not show a badge label an operator wrote in Korean", () => {
    const menuBadgeOverrides = {
      students: { menuId: "students", labelMode: "custom", label: "새 학생", redDotMode: "show" },
    } as const;
    const label = (language: "ko" | "en") =>
      getNavigationCatalog({ ...translatedOptions, menuBadgeOverrides, language }).find(
        ({ menuId }) => menuId === "students",
      )?.badgeLabel;

    expect(label("ko")).toBe("새 학생");
    expect(label("en")).toBeUndefined();
  });
});
