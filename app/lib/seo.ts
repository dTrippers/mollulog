import type { MetaDescriptor } from "react-router";
import {
  DEFAULT_SITE_LANGUAGE,
  localizedPath,
  type SiteLanguage,
  siteLanguagesOf,
  withoutTrailingSlash,
} from "./site-language";

export const SITE_NAME = "몰루로그";
export const SITE_NAMES: Record<SiteLanguage, string> = { ko: SITE_NAME, en: "MolluLog", ja: "MolluLog" };
const OPEN_GRAPH_LOCALES: Record<SiteLanguage, string> = { ko: "ko_KR", en: "en_US", ja: "ja_JP" };
export const SITE_TAGLINE = "블루 아카이브의 미래시, 컨텐츠, 통계 정보 및 유틸리티 모음.";
export const HOME_TITLE = "몰루로그 - 블루 아카이브 미래시/컨텐츠 및 유틸 모음";
export const HOME_DESCRIPTION =
  "블루 아카이브의 컨텐츠 정보를 확인하고, 각종 유틸리티를 활용하여 다양한 계획을 관리해보세요.";

const SITE_URL = "https://mollulog.net";

export const DEFAULT_OPEN_GRAPH_IMAGE_URL = `${SITE_URL}/mollulog-og-261121.png`;

/**
 * Returns a self-referencing canonical `<link>` meta descriptor for the given pathname.
 *
 * Query strings are intentionally dropped so URL variants (filters, tracking params,
 * pagination) collapse onto a single canonical URL. This resolves Google Search
 * Console's "Duplicate without user-selected canonical" by explicitly declaring the
 * preferred URL for each page.
 */
export function canonicalLink(pathname: string, language?: SiteLanguage): MetaDescriptor {
  return { tagName: "link", rel: "canonical", href: canonicalUrl(pathname, language) };
}

export type LanguageAlternate = { hrefLang: string; href: string };

/**
 * The same screen in every language it exists in, itself included, for search engines. A screen in one language has
 * none. `x-default` is the page for a reader of no site language, which is the English one.
 */
export function languageAlternates(pathname: string): LanguageAlternate[] {
  const languages = siteLanguagesOf(pathname);
  if (languages.length < 2) return [];
  return [
    ...languages.map((language) => ({ hrefLang: language, href: canonicalUrl(pathname, language) })),
    { hrefLang: "x-default", href: canonicalUrl(pathname, "en") },
  ];
}

/** The canonical link of a page that can exist in several languages, with its language alternates. */
export function localizedPageLinks(pathname: string, language: SiteLanguage): MetaDescriptor[] {
  return [
    canonicalLink(pathname, language),
    ...languageAlternates(pathname).map((alternate) => ({ tagName: "link", rel: "alternate", ...alternate })),
  ];
}

/**
 * The site language for a route's `meta`, read from what the root loader returned for the request. Without root data,
 * as when the root loader itself failed, there is no page to describe and the default language stands.
 */
export function metaSiteLanguage(
  matches: readonly ({ id: string; loaderData?: unknown } | undefined)[],
): SiteLanguage {
  const rootData = matches.find((match) => match?.id === "root")?.loaderData as { language?: SiteLanguage } | undefined;
  return rootData?.language ?? DEFAULT_SITE_LANGUAGE;
}

export type SocialMetaOptions = {
  /** The card title, without the trailing site name; `og:site_name` carries it. */
  title: string;
  /** Leave it out for a page without a description of its own. */
  description?: string;
  /** The page's own path. It becomes `og:url`, so pass the same path as the canonical link. */
  pathname: string;
  type?: "website" | "article";
  /** The language of the page. Leave it out on a screen that only exists in Korean. */
  language?: SiteLanguage;
};

/**
 * Open Graph and X (Twitter) card tags for a page, except the image.
 *
 * X reads `twitter:*` first and falls back to Open Graph, and Open Graph tags must use `property`. A page without a
 * title here shows no title on X or in other link previews. The image comes from the root layout's default, or from
 * the route itself when it sets `handle.ownsOpenGraphImage`.
 */
export function socialMeta({
  title,
  description,
  pathname,
  type = "website",
  language = DEFAULT_SITE_LANGUAGE,
}: SocialMetaOptions): MetaDescriptor[] {
  const descriptors: MetaDescriptor[] = [
    { property: "og:type", content: type },
    { property: "og:site_name", content: SITE_NAMES[language] },
    { property: "og:locale", content: OPEN_GRAPH_LOCALES[language] },
    { property: "og:title", content: title },
    { property: "og:url", content: canonicalUrl(pathname, language) },
    { name: "twitter:title", content: title },
  ];
  if (description) {
    descriptors.push(
      { property: "og:description", content: description },
      { name: "twitter:description", content: description },
    );
  }
  return descriptors;
}

/** The absolute address of a site path, which carries no language prefix, in a language. */
export function canonicalUrl(pathname: string, language: SiteLanguage = DEFAULT_SITE_LANGUAGE): string {
  return `${SITE_URL}${localizedPath(withoutTrailingSlash(pathname), language)}`;
}
