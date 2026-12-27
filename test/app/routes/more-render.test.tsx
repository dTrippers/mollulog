import { beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("react-router", () => {
  const actual = jest.requireActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: jest.fn(),
    useOutletContext: jest.fn(),
    useSubmit: jest.fn(),
    useRevalidator: jest.fn(() => ({ revalidate: jest.fn(), state: "idle" })),
  };
});
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/views/more", () => ({ getMoreViewData: jest.fn() }));

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, useLoaderData, useOutletContext, useSubmit } from "react-router";
import { SiteLanguageProvider } from "~/contexts/SiteLanguageContext";
import type { SiteLanguage } from "~/lib/site-language";
import type { NavigationBarContents } from "~/views/navigation";
import type { MoreAccount, MoreSummary } from "~/views/more";
import MoreIndexPage from "~/routes/more._index";

const mockUseLoaderData = useLoaderData as unknown as jest.Mock;
const mockUseOutletContext = useOutletContext as unknown as jest.Mock;
const mockUseSubmit = useSubmit as unknown as jest.Mock;

const navigationBarContents: NavigationBarContents = {
  upcomingEvent: null,
  hasRecentNews: false,
  hasOngoingRaid: false,
  hasActiveCoupons: false,
  hasUnconsumedCoupons: false,
  hasUnreadFeedbackReplies: false,
  unreadNotificationCount: 0,
  canUseChat: false,
  canUseTimelineExtractor: false,
  menuBadgeOverrides: {},
  nowCard: { now: "2026-12-22T03:00:00.000Z", event: { status: "success", data: null }, raid: { status: "success", data: null } },
};

const account: MoreAccount = { username: "sensei", profileStudentId: null };

function createSummary(): MoreSummary {
  return {
    recruitedStudentCount: 1,
    pickupHistoryCount: 2,
    availableCouponCount: 0,
    pyroxene: null,
    relationship: { savedCount: 0, targetStudentCount: 0, targetStudents: [] },
  };
}

function renderMore(
  data: { account: MoreAccount | null; summary: MoreSummary | null },
  contents: Partial<NavigationBarContents> = {},
  language: SiteLanguage = "ko",
): string {
  mockUseLoaderData.mockReturnValue(data);
  mockUseOutletContext.mockReturnValue({
    currentUsername: data.account?.username ?? null,
    isAdmin: false,
    mobileNavigationIds: ["feed", "students"],
    setMobileNavigationIds: jest.fn(),
    navigationBarContents: { ...navigationBarContents, ...contents },
  });
  mockUseSubmit.mockReturnValue(jest.fn());

  const page = createElement(SiteLanguageProvider, { value: language }, createElement(MoreIndexPage));
  return renderToStaticMarkup(createElement(MemoryRouter, null, page));
}

// The first link whose opening tag has every given attribute fragment, in any order. It fails the test when none does,
// so a negative assertion on its content cannot pass on an empty match.
function findLink(markup: string, ...fragments: string[]): string {
  const link = [...markup.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)]
    .map(([match]) => match)
    .find((match) => {
      const openingTag = match.slice(0, match.indexOf(">") + 1);
      return fragments.every((fragment) => openingTag.includes(fragment));
    });
  if (!link) throw new Error(`No link with ${fragments.join(" ")}`);
  return link;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("MoreIndexPage SSR rendering", () => {
  it("puts the coupon account dot on the coupon tile and not on the coupon menu", () => {
    const markup = renderMore({ account, summary: { ...createSummary(), availableCouponCount: 3 } });
    const couponTile = findLink(markup, 'href="/coupons"', 'class="flex min-w-0 flex-col');
    const couponMenu = findLink(markup, 'href="/coupons"', 'title="쿠폰"');

    expect(couponTile).toContain("쿠폰");
    expect(couponTile).toContain("개 사용 가능");
    expect(couponTile).toContain('data-navigation-dot="account"');
    expect(couponTile).toContain('<span class="sr-only">, 확인할 내 정보 있음</span>');
    expect(couponMenu).not.toContain("data-navigation-dot");
  });

  it.each([
    { account: null, summary: null },
    { account, summary: createSummary() },
  ])("renders the /more page without throwing for %o", (data) => {
    const markup = renderMore(data);

    expect(markup).toContain("모든 메뉴");
    // The display modes live in the navigation's settings popover.
    expect(markup).not.toContain("다크 모드");
    expect(markup).not.toContain("헤일로 모드");
    expect(markup).toContain("게임 정보");
    expect(markup).toContain('id="mobile-navigation-settings"');
    expect(markup.indexOf("플래너·계산기")).toBeLessThan(markup.indexOf("게임 정보"));
    if (data.account) {
      expect(markup).toContain("모집한 학생");
      expect(markup).toContain('href="/@sensei"');
      expect(markup).toContain('href="/signout"');
      expect(markup).toMatch(/<h2 id="more-account"[^>]*>계정<\/h2>/);
      expect(markup.indexOf("커뮤니티")).toBeLessThan(markup.indexOf("나의 데이터"));
    } else {
      expect(markup).toContain("로그인 후 이용해 보세요");
      expect(markup).not.toContain('href="/signout"');
      expect(markup).not.toContain("more-account");
      expect(markup).not.toContain("내 계획");
    }
  });

  it.each([
    { account: null, summary: null, above: "로그인 후 이용해 보세요" },
    { account, summary: createSummary(), above: "@sensei" },
  ])("puts the guide card right below the sign-in prompt or the account summary", ({ above, ...data }) => {
    const markup = renderMore(data);
    const guide = findLink(markup, 'href="/guide"');

    expect(guide).toContain(">가이드<");
    expect(guide).not.toContain("활용 가이드");
    expect(guide).toContain("게임 시스템을 이해하고, 필요한 몰루로그 기능을 바로 이용해 보세요");
    expect(markup.indexOf(above)).toBeLessThan(markup.indexOf('href="/guide"'));
    expect(markup.indexOf('href="/guide"')).toBeLessThan(markup.indexOf("모든 메뉴"));
    if (data.account) expect(markup.indexOf('href="/guide"')).toBeLessThan(markup.indexOf("내 계획"));
  });

  it("shows a failure in the account block, without zeros, when the summary fails", () => {
    const markup = renderMore({ account, summary: null });

    expect(markup).toContain("@sensei");
    expect(markup).toContain("내 정보를 불러오지 못했어요.");
    expect(markup).toContain("다시 시도");
    expect(findLink(markup, 'href="/@sensei/students"', 'class="flex min-w-0 flex-col')).not.toMatch(/명|>0</);
    expect(findLink(markup, 'href="/@sensei/pickups"', 'class="flex min-w-0 flex-col')).not.toMatch(/건|>0</);
    expect(markup).toContain("모든 메뉴");
    expect(markup).toContain('id="mobile-navigation-settings"');
  });

  it("keeps the coupon dot from the navigation state when the summary fails", () => {
    const markup = renderMore({ account, summary: null }, { hasUnconsumedCoupons: true });

    expect(findLink(markup, 'href="/coupons"', 'class="flex min-w-0 flex-col')).toContain('data-navigation-dot="account"');
  });

  it("renders a target-only relationship student without a current-rank badge", () => {
    const summary = createSummary();
    summary.relationship = {
      savedCount: 1,
      targetStudentCount: 1,
      targetStudents: [{ uid: "student-target-only", name: "무츠키(드레스)", currentLevel: null }],
    };

    const markup = renderMore({ account, summary });

    expect(markup).toContain('href="/utils/relationship?studentUid=student-target-only"');
    expect(markup).toContain('aria-label="무츠키(드레스)"');
    expect(markup).toContain("1명의 학생 관리 중");
    expect(markup).not.toContain("현재 인연 랭크");
  });

  it.each([
    [null, "현재 보유 재화를 입력해 주세요"],
    [{ nextStudents: [] }, "관심 학생 모집 일정이 없어요"],
    [{ nextStudents: [{ uid: "s", imageUid: "s", name: "학생" }], expectedPyroxene: null }, "계산할 수 없어요"],
    [{ nextStudents: [{ uid: "s", imageUid: "s", name: "학생" }], expectedPyroxene: 24800, expectedTicketTrialCount: 10 }, "24,800"],
    [{ nextStudents: [{ uid: "s", imageUid: "s", name: "학생" }], nextTimelineLabel: "진행중" }, "진행중"],
  ])("shows the upcoming recruitment state %o", (pyroxene, text) => {
    const summary = createSummary();
    summary.pyroxene = pyroxene
      ? {
          pyroxene: 12340,
          oneTimeTicket: 0,
          tenTimeTicket: 2,
          favoritedRecruitmentCount: pyroxene.nextStudents.length,
          nextTimelineLabel: null,
          expectedPyroxene: null,
          expectedTicketTrialCount: null,
          ...pyroxene,
        }
      : null;

    expect(renderMore({ account, summary })).toContain(text);
  });

  it.each([
    ["ko", "D-3", "D-3"],
    ["ko", "D-1", "D-1"],
    ["ko", "D-0", "D-0"],
    ["en", "D-3", "In 3 days"],
    ["en", "D-1", "Within 24 hours"],
    ["en", "D-0", "Today"],
  ] as const)("labels the %s schedule badge of %s as %s", (language, nextTimelineLabel, text) => {
    const summary = createSummary();
    summary.pyroxene = {
      pyroxene: 12340,
      oneTimeTicket: 0,
      tenTimeTicket: 0,
      favoritedRecruitmentCount: 0,
      nextStudents: [],
      nextTimelineLabel,
      expectedPyroxene: null,
      expectedTicketTrialCount: null,
    };

    expect(renderMore({ account, summary }, {}, language)).toContain(`>${text}<`);
  });

  it("shows a pickup student who is not in the catalog yet with the unlisted image and its name", () => {
    const summary = createSummary();
    summary.pyroxene = {
      pyroxene: 12340,
      oneTimeTicket: 0,
      tenTimeTicket: 2,
      favoritedRecruitmentCount: 1,
      nextTimelineLabel: null,
      expectedPyroxene: 26480,
      expectedTicketTrialCount: 20,
      nextStudents: [{ uid: "pickup-key", imageUid: null, name: "마나미" }],
    };

    const markup = renderMore({ account, summary });

    const portrait = markup.match(/<img[^>]*alt="마나미"[^>]*>/)?.[0];
    expect(portrait).toContain('src="https://assets.mollulog.net/assets/images/students/-1"');
    expect(markup).not.toContain("pickup-key");
  });

  it("keeps each expected amount's number and unit together", () => {
    const summary = createSummary();
    summary.pyroxene = {
      pyroxene: 12340,
      oneTimeTicket: 0,
      tenTimeTicket: 2,
      favoritedRecruitmentCount: 1,
      nextTimelineLabel: null,
      expectedPyroxene: 26480,
      expectedTicketTrialCount: 20,
      nextStudents: [{ uid: "s", imageUid: "s", name: "학생" }],
    };

    const markup = renderMore({ account, summary });

    expect(markup).toMatch(
      /<span class="whitespace-nowrap"><span[^>]*>티켓 <\/span><span[^>]*>20<\/span><span[^>]*>회<\/span><\/span>/,
    );
  });

  it("keeps a menu's label and dot in its accessible name while the label is hidden on mobile", () => {
    const markup = renderMore({ account, summary: createSummary() }, { hasOngoingRaid: true, hasRecentNews: true });

    expect(findLink(markup, 'href="/raids"')).toContain('aria-label="총력전 / 대결전, 진행중"');
    expect(findLink(markup, 'href="/news"')).toContain('aria-label="업데이트 소식, 새 소식 있음"');
  });

  it("shows an operator badge override on the guide card on /more", () => {
    const markup = renderMore(
      { account: null, summary: null },
      {
        menuBadgeOverrides: {
          guide: { menuId: "guide", labelMode: "custom", label: "NEW", redDotMode: "show" },
        },
      },
    );
    const guideCard = findLink(markup, 'href="/guide"');

    expect(guideCard).toContain(">가이드<");
    expect(guideCard).toContain("NEW");
    expect(guideCard).toContain('data-navigation-dot="attention"');
    expect(guideCard).toContain('<span class="sr-only">, 새 항목 있음</span>');
  });
});
