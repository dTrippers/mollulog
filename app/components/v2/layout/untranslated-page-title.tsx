import type { ReactNode } from "react";
import type { MetaArgs } from "react-router";
import { useUntranslatedPage } from "~/contexts/SiteLanguageContext";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { isSitePathReady, type SiteLanguage, withoutTrailingSlash } from "~/lib/site-language";
import { messages as navigationMenuMessages } from "~/messages/layout/navigation-menu";

const menusInEnglish = navigationMenuMessages.en.menus;
const menusInJapanese = navigationMenuMessages.ja.menus;

// The translated titles of the menu screens and the signed-in screens, for as long as their content is Korean. The heading of
// the page and the title of the browser tab both come from here. A heading is replaced only when it is the Korean one
// written here, so a name from the data, such as a furniture theme on the same path, stays as it is.
const TRANSLATED_TITLES: Readonly<Record<string, Record<SiteLanguage, string>>> = {
  "/ai/recruit": { ko: "모집 추천 (β)", en: menusInEnglish.recruitRecommendation.name, ja: menusInJapanese.recruitRecommendation.name },
  "/chat": { ko: "AI 챗봇", en: menusInEnglish.aiQuestion.name, ja: menusInJapanese.aiQuestion.name },
  "/timeline-extractor": {
    ko: "택틱 타임라인 추출기",
    en: menusInEnglish.timelineExtractor.name,
    ja: menusInJapanese.timelineExtractor.name,
  },
  "/community": { ko: "피드", en: menusInEnglish.communityFeed.name, ja: menusInJapanese.communityFeed.name },
  "/products/recruit-tickets": { ko: "상품 / 패키지", en: menusInEnglish.products.name, ja: menusInJapanese.products.name },
  "/coupons": { ko: "쿠폰", en: menusInEnglish.coupons.name, ja: menusInJapanese.coupons.name },
  "/scanner/resource": { ko: "게임 화면 인식기", en: "Game Screen Scanner", ja: "ゲーム画面スキャン" },
  "/scanner/student": { ko: "게임 화면 인식기", en: "Game Screen Scanner", ja: "ゲーム画面スキャン" },
  "/timelines/new": { ko: "공략/타임라인 작성", en: "New Strategy / Timeline", ja: "攻略・タイムライン投稿" },
  "/timelines": { ko: "공략/택틱 영상", en: menusInEnglish.communityTimelines.name, ja: menusInJapanese.communityTimelines.name },
  "/news": { ko: "업데이트 소식", en: menusInEnglish.news.name, ja: menusInJapanese.news.name },
};

// The page of one extracted video has the extractor's heading.
function titlePath(sitePath: string): string {
  return withoutTrailingSlash(sitePath).replace(/^\/timeline-extractor\/[^/]+$/, "/timeline-extractor");
}

/** The title to show for a page: its translated one while only the title is translated, and `title` otherwise. */
export function usePageTitle(title: ReactNode): ReactNode {
  const page = useUntranslatedPage();
  if (!page) return title;
  const known = TRANSLATED_TITLES[titlePath(page.sitePath)];
  return known && known.ko === title ? <span lang={page.addressLanguage}>{known[page.addressLanguage]}</span> : title;
}

/** A page title that is part of a larger heading. */
export function PageTitleText({ children }: { children: string }) {
  return usePageTitle(children);
}

/**
 * The browser tab's title of a page, for its `meta`: `koreanTitle`, or the translated title of the page's heading while only
 * the title is translated. Give `socialMeta` and the canonical link the Korean values, because they describe the Korean page.
 */
export function pageDocumentTitle(
  koreanTitle: string,
  { location, matches }: Pick<MetaArgs, "location" | "matches">,
): string {
  const language = metaSiteLanguage(matches);
  if (isSitePathReady(location.pathname, language)) return koreanTitle;
  const known = TRANSLATED_TITLES[titlePath(location.pathname)];
  if (!known) return koreanTitle;
  return `${known[language]} | ${SITE_NAMES[language]}`;
}
