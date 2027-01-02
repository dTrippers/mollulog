import { isJapaneseSiteOpen } from "./japanese-site";

export const SITE_LANGUAGES = ["ko", "en", "ja"] as const;
export type SiteLanguage = (typeof SITE_LANGUAGES)[number];

export const DEFAULT_SITE_LANGUAGE = "ko" satisfies SiteLanguage;

/** A language the Korean site is translated into. */
export type TranslatedLanguage = Exclude<SiteLanguage, typeof DEFAULT_SITE_LANGUAGE>;

export const TRANSLATED_LANGUAGES: readonly TranslatedLanguage[] = SITE_LANGUAGES.filter(isTranslatedLanguage);

export function isTranslatedLanguage(language: SiteLanguage): language is TranslatedLanguage {
  return language !== DEFAULT_SITE_LANGUAGE;
}

/** The languages a visitor can choose. */
export function openSiteLanguages(): SiteLanguage[] {
  return SITE_LANGUAGES.filter((language) => language !== "ja" || isJapaneseSiteOpen());
}

export function isSiteLanguage(value: string): value is SiteLanguage {
  return SITE_LANGUAGES.includes(value as SiteLanguage);
}

/**
 * The site language for a language tag of a browser, such as `ko-KR`: the site's own where it has one, and English for
 * a reader of any other language.
 */
export function siteLanguageOfTag(tag: string): SiteLanguage {
  const language = tag.toLowerCase().split("-")[0];
  return openSiteLanguages().find((siteLanguage) => siteLanguage === language) ?? "en";
}

/** The locale each language writes its numbers in. */
export const NUMBER_LOCALES: Record<SiteLanguage, string> = { ko: "ko-KR", en: "en-US", ja: "ja-JP" };

/** The address prefix of each language, which is also the router's basename for it. */
const LANGUAGE_BASENAMES: Record<SiteLanguage, string> = { ko: "/", en: "/en", ja: "/ja" };

/**
 * The screens that are translated, as site paths. This is the only list: the notice on a page that is still
 * in Korean, indexing, language alternates and the sitemap all follow it. Add a path here once every text on its screen
 * has every language. A `:name` segment stands for any one segment, so a page with parameters is listed once.
 */
export const TRANSLATED_SITE_PATHS: readonly string[] = [
  "/students",
  "/utils/raidscore",
  "/more",
  "/unauthorized",
  "/guide",
  "/guide/recruitment",
  "/furniture",
  "/story/main",
  "/story/mini",
  "/story/group",
  "/futures",
  "/events",
  "/events/:uid",
  "/events/:uid/recruitment-simulator",
  "/events/:uid/missions",
  "/events/:uid/shop",
  "/events/:uid/shop/card-flip",
  "/events/:uid/shop/card-game",
  "/events/:uid/shop/janken",
  "/events/:uid/road-puzzle",
  "/events/:uid/treasure-hunt",
  "/utils/event-shop",
  "/",
  "/raids",
  "/raids/:raidType/:seasonIndex",
  "/raids/:raidType/:seasonIndex/ranks",
  "/raids/:raidType/:seasonIndex/students",
  "/raids/:raidType/:seasonIndex/combos",
  "/raids/:raidType/:seasonIndex/compare",
  "/raids/:raidType/:seasonIndex/videos",
  "/students/:id",
  "/students/:id/statistics",
  "/utils/growth/students",
  "/utils/resources/inventory",
  "/utils/resources/farming",
  "/utils/relationship",
  "/planner",
  "/planner/import",
  "/utils/pyroxene",
  "/utils/ap",
  // A user's pages. The username follows the at sign in the same segment.
  "/@:username",
  "/@:username/friends",
  "/@:username/futures",
  "/@:username/students",
  "/register",
  "/edit",
  "/edit/connected-apps",
  "/edit/passkey",
  "/edit/passkey/:uid",
  "/edit/leave",
  "/notifications",
  "/contact",
  "/contact/:uid",
  "/connect/import",
  "/connect/import/:draftUid",
  "/connect/export",
  "/data-history",
  "/@:username/pickups",
  "/@:username/pickups/edit/:id",
  "/@:username/raids",
  "/@:username/raids/new",
  "/@:username/raids/table",
  "/@:username/raids/:id",
  "/@:username/raids/:id/edit",
  "/oauth/authorize",
  "/developers",
  "/developers/docs",
  "/developers/keys",
  "/developers/applications",
  "/developers/applications/new",
  "/developers/applications/:uid",
];

/** Screens of their own whose address a parameter of the list above would also match. */
const UNTRANSLATED_SITE_PATHS: ReadonlySet<string> = new Set(["/students/gradings"]);

// The list holds path segments and parameter names only, so nothing in it needs escaping.
const translatedSitePath = new RegExp(`^(?:${TRANSLATED_SITE_PATHS.join("|").replace(/:[^/|]+/g, "[^/]+")})$`);

export type SiteAddress = {
  language: SiteLanguage;
  /** The path without the language prefix, as the router and the route modules know it. */
  sitePath: string;
};

export function siteBasename(language: SiteLanguage): string {
  return LANGUAGE_BASENAMES[language];
}

/** Reads the path of a request or of `window.location`. Only `/en` and paths under `/en/` are English, and so on. */
export function parseSiteAddress(pathname: string): SiteAddress {
  for (const language of SITE_LANGUAGES) {
    const basename = LANGUAGE_BASENAMES[language];
    if (language === DEFAULT_SITE_LANGUAGE) continue;
    if (pathname === basename) return { language, sitePath: "/" };
    if (pathname.startsWith(`${basename}/`)) return { language, sitePath: pathname.slice(basename.length) };
  }
  return { language: DEFAULT_SITE_LANGUAGE, sitePath: pathname };
}

/** The address of a site path in a language. The path may carry a search string or a hash. */
export function localizedPath(sitePath: string, language: SiteLanguage): string {
  const basename = LANGUAGE_BASENAMES[language];
  if (basename === "/") return sitePath;
  // The home page has no slash after the prefix, whatever follows it.
  return /^\/(?:[?#]|$)/.test(sitePath) ? `${basename}${sitePath.slice(1)}` : `${basename}${sitePath}`;
}

/** Whether the screen at a site path exists in the language. Every screen exists in Korean. */
export function isSitePathReady(sitePath: string, language: SiteLanguage): boolean {
  if (language === DEFAULT_SITE_LANGUAGE) return true;
  // A browser may send the at sign of a user's address encoded.
  const path = withoutTrailingSlash(sitePath).replace(/^\/%40/i, "/@");
  return translatedSitePath.test(path) && !UNTRANSLATED_SITE_PATHS.has(path);
}

/**
 * The address to share for the page at an address of the site. A page that only exists in Korean is shared at its Korean
 * address, because search engines do not index the other one.
 */
export function shareableAddress(href: string): string {
  const url = new URL(href);
  const { language, sitePath } = parseSiteAddress(url.pathname);
  if (isSitePathReady(sitePath, language)) return href;
  url.pathname = sitePath;
  return url.toString();
}

const SITE_LINK = /(<a\b[^>]*?\shref=")(https:\/\/mollulog\.net(?=[/"?#]))?([^"]*)"/g;

/** Puts the links of stored, sanitized HTML that lead to pages of the site under the language of the page they are on. */
export function localizeSiteLinks(html: string, language: SiteLanguage): string {
  if (language === DEFAULT_SITE_LANGUAGE) return html;
  return html.replace(SITE_LINK, (link, start: string, origin: string | undefined, path: string) => {
    if (!origin && !/^\/(?!\/)/.test(path)) return link;
    const [, pathname, rest] = /^([^?#]*)(.*)$/s.exec(path) ?? [link, path, ""];
    // A file and an address that names its language stay as they are.
    if (/\.[a-z0-9]+$/i.test(pathname) || parseSiteAddress(pathname).language !== DEFAULT_SITE_LANGUAGE) return link;
    return `${start}${origin ?? ""}${localizedPath(pathname || "/", language)}${rest}"`;
  });
}

/** The languages a visitor can open a screen in, in the order its alternates are listed. */
export function siteLanguagesOf(sitePath: string): SiteLanguage[] {
  return openSiteLanguages().filter((language) => isSitePathReady(sitePath, language));
}

export function withoutTrailingSlash(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}
