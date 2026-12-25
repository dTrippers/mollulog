import type { ReactNode } from "react";
import type { MetaArgs } from "react-router";
import { useUntranslatedPage } from "~/contexts/SiteLanguageContext";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { isSitePathReady, withoutTrailingSlash } from "~/lib/site-language";
import { navigationMenuMessages } from "./navigation/navigation-menu-messages";

const menus = navigationMenuMessages.en.menus;

// The English titles of the menu screens and the signed-in screens, for as long as their content is Korean. The heading of
// the page and the title of the browser tab both come from here. A heading is replaced only when it is the Korean one
// written here, so a name from the data, such as a furniture theme on the same path, stays as it is. The heading of a
// user's screens is the username, so those entries only name the tab. `screenKey` gives the key of a path.
const ENGLISH_TITLES: Readonly<Record<string, { ko: string; en: string }>> = {
  "/": { ko: "진행 중인 컨텐츠", en: "Ongoing Content" },
  "/guide": { ko: "가이드", en: menus.guide.name },
  "/guide/recruitment": { ko: "모집", en: menus.recruitmentGuide.name },
  "/ai/recruit": { ko: "모집 추천 (β)", en: menus.recruitRecommendation.name },
  "/chat": { ko: "AI 챗봇", en: menus.aiQuestion.name },
  "/community": { ko: "피드", en: menus.communityFeed.name },
  "/futures": { ko: "미래시", en: menus.futures.name },
  "/events": { ko: "이벤트", en: menus.events.name },
  "/raids": { ko: "총력전·대결전", en: menus.raids.name },
  "/story/main": { ko: "메인 스토리", en: "Main Story" },
  "/story/mini": { ko: "미니 스토리", en: "Mini Story" },
  "/story/group": { ko: "그룹 스토리", en: "Group Story" },
  "/furniture": { ko: "가구 도감", en: menus.furnitureCatalog.name },
  "/products/recruit-tickets": { ko: "상품 / 패키지", en: menus.products.name },
  "/coupons": { ko: "쿠폰", en: menus.coupons.name },
  "/planner": { ko: "통합 플래너", en: menus.integratedPlanner.name },
  "/utils/pyroxene": { ko: "청휘석 플래너", en: menus.pyroxenePlanner.name },
  "/utils/ap": { ko: "AP 플래너", en: menus.apPlanner.name },
  "/utils/growth/students": { ko: "학생 성장 플래너", en: menus.studentGrowthPlanner.name },
  "/utils/resources/inventory": { ko: "재화 플래너", en: menus.resourcePlanner.name },
  "/utils/resources/farming": { ko: "파밍 계산기", en: menus.farmingCalculator.name },
  "/utils/event-shop": { ko: "이벤트 상점 계산기", en: menus.eventShopCalculator.name },
  "/utils/relationship": { ko: "인연 랭크 계산기", en: menus.relationshipCalculator.name },
  "/utils/raidscore": { ko: "총력전 점수 계산기", en: menus.raidScoreCalculator.name },
  "/scanner/resource": { ko: "게임 화면 인식기", en: "Game Screen Scanner" },
  "/scanner/student": { ko: "게임 화면 인식기", en: "Game Screen Scanner" },
  "/developers": { ko: "몰루로그 개발자 센터", en: "MolluLog Developer Center" },
  "/data-history": { ko: "데이터 변경 이력", en: "Data Change History" },
  "/connect/import": { ko: "데이터 가져오기", en: "Import Data" },
  "/connect/import/:draftUid": { ko: "가져온 데이터 검토", en: "Review Imported Data" },
  "/connect/export": { ko: "데이터 내보내기", en: "Export Data" },
  "/planner/import": { ko: "데이터 가져오기", en: "Import Data" },
  "/timelines/new": { ko: "공략/타임라인 작성", en: "New Strategy / Timeline" },
  "/timelines": { ko: "공략/택틱 영상", en: menus.communityTimelines.name },
  "/news": { ko: "업데이트 소식", en: menus.news.name },
  "/contact": { ko: "제안/문의", en: menus.contact.name },
  "/edit": { ko: "프로필 관리", en: menus.editProfile.name },
  "/edit/connected-apps": { ko: "연결된 애플리케이션", en: "Connected Applications" },
  "/edit/passkey": { ko: "Passkey 관리", en: "Manage Passkeys" },
  "/edit/leave": { ko: "회원 탈퇴", en: "Delete Account" },
  "/unauthorized": { ko: "로그인 후 이용해주세요.", en: "Please sign in to continue" },
  "/notifications": { ko: "알림 설정", en: menus.notifications.name },
  "/more": { ko: "더보기", en: menus.more.name },
  "/@username": { ko: "프로필", en: menus.profile.name },
  "/@username/students": { ko: "학생부", en: menus.myStudents.name },
  "/@username/pickups": { ko: "모집 기록", en: menus.pickupHistory.name },
  "/@username/pickups/edit/:id": { ko: "모집 기록", en: menus.pickupHistory.name },
  "/@username/raids": { ko: "총력전·대결전 기록", en: menus.raidRecords.name },
  "/@username/raids/new": { ko: "기록 추가", en: "Add Record" },
  "/@username/raids/table": { ko: "표로 입력", en: "Enter in a Table" },
  "/@username/raids/:id/edit": { ko: "기록 수정", en: "Edit Record" },
};

/** The key of a screen above: its site path with the parts that vary replaced. */
function screenKey(sitePath: string): string {
  return withoutTrailingSlash(sitePath)
    .replace(/^\/(?:@|%40)[^/]+/i, "/@username")
    .replace(/^(\/@username\/pickups\/edit)\/[^/]+$/, "$1/:id")
    .replace(/^(\/@username\/raids)\/[^/]+\/edit$/, "$1/:id/edit")
    .replace(/^(\/connect\/import)\/[^/]+$/, "$1/:draftUid")
    .replace(/^(\/edit\/passkey)\/[^/]+$/, "$1")
    // Every screen of the developer center has the center's name as its heading.
    .replace(/^(\/developers)\/.+$/, "$1");
}

/** The title to show for a page: its English one while only the title exists in English, and `title` otherwise. */
export function usePageTitle(title: ReactNode): ReactNode {
  const page = useUntranslatedPage();
  if (!page) return title;
  const known = ENGLISH_TITLES[screenKey(page.sitePath)];
  return known && known.ko === title ? <span lang="en">{known.en}</span> : title;
}

/** A page title that is part of a larger heading. */
export function PageTitleText({ children }: { children: string }) {
  return usePageTitle(children);
}

/**
 * The browser tab's title of a page, for its `meta`: `koreanTitle`, or the English title of the page's heading while only
 * the title exists in English. `subject` is what the title is about when the heading does not say it, such as a username.
 * Give `socialMeta` and the canonical link the Korean values, because they describe the Korean page.
 */
export function pageDocumentTitle(
  koreanTitle: string,
  { location, matches }: Pick<MetaArgs, "location" | "matches">,
  subject?: string,
): string {
  const language = metaSiteLanguage(matches);
  if (isSitePathReady(location.pathname, language)) return koreanTitle;
  const known = ENGLISH_TITLES[screenKey(location.pathname)];
  if (!known) return koreanTitle;
  const title = subject ? `${subject} - ${known.en}` : known.en;
  return title.startsWith(SITE_NAMES.en) ? title : `${title} | ${SITE_NAMES.en}`;
}
