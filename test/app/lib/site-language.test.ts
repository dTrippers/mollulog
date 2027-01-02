import { describe, expect, it } from "@jest/globals";
import {
  isSitePathReady,
  localizedPath,
  localizeSiteLinks,
  parseSiteAddress,
  shareableAddress,
  siteBasename,
  siteLanguageOfTag,
  siteLanguagesOf,
  TRANSLATED_SITE_PATHS,
} from "~/lib/site-language";

describe("site language of an address", () => {
  it.each([
    ["/", "ko", "/"],
    ["/students", "ko", "/students"],
    ["/en", "en", "/"],
    ["/en/", "en", "/"],
    ["/en/students", "en", "/students"],
    ["/en/students/10000", "en", "/students/10000"],
    ["/en/students.data", "en", "/students.data"],
    // Only the whole first segment is the language.
    ["/translation", "ko", "/translation"],
    ["/en.data", "ko", "/en.data"],
    ["/EN/students", "ko", "/EN/students"],
    ["/students/en", "ko", "/students/en"],
    ["/@en", "ko", "/@en"],
    ["/ja", "ja", "/"],
    ["/ja/students/10000", "ja", "/students/10000"],
    ["/japan", "ko", "/japan"],
  ] as const)("reads %s as %s %s", (pathname, language, sitePath) => {
    expect(parseSiteAddress(pathname)).toEqual({ language, sitePath });
  });

  it("writes the address of a site path in each language", () => {
    expect(localizedPath("/students", "ko")).toBe("/students");
    expect(localizedPath("/students", "en")).toBe("/en/students");
    expect(localizedPath("/", "ko")).toBe("/");
    expect(localizedPath("/", "en")).toBe("/en");
    expect(localizedPath("/students?sort=name#list", "en")).toBe("/en/students?sort=name#list");
    expect(localizedPath("/?account=left", "en")).toBe("/en?account=left");
    expect(siteBasename("ko")).toBe("/");
    expect(siteBasename("en")).toBe("/en");
    expect(localizedPath("/", "ja")).toBe("/ja");
    expect(localizedPath("/students?sort=name", "ja")).toBe("/ja/students?sort=name");
  });

  it("reads back every address it writes", () => {
    for (const sitePath of ["/", "/students", "/raids/total-assault/80"]) {
      for (const language of ["ko", "en", "ja"] as const) {
        expect(parseSiteAddress(localizedPath(sitePath, language))).toEqual({ language, sitePath });
      }
    }
  });
});

describe("screens that are translated", () => {
  it("lists the screens translated so far", () => {
    expect(TRANSLATED_SITE_PATHS).toEqual([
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
    ]);
  });

  it("matches a parameter with exactly one path segment", () => {
    for (const path of [
      "/raids/total-assault/80",
      "/raids/grand-assault/37/",
      "/raids/total-assault/80/ranks",
      "/raids/total-assault/80/videos",
    ]) {
      expect(isSitePathReady(path, "en")).toBe(true);
    }
    for (const path of [
      "/raids/total-assault",
      "/raids/total-assault//ranks",
      "/raids/total-assault/80/nothing",
      "/raids/total-assault/80/ranks/1",
      "/raids-next",
      "/x/raids",
    ]) {
      expect(isSitePathReady(path, "en")).toBe(false);
    }
  });

  it("matches the record screens of a user and no other page of theirs", () => {
    for (const path of [
      "/@sensei/pickups",
      "/@sensei/pickups/",
      "/%40sensei/pickups",
      "/@sensei/pickups/edit/new",
      "/@sensei/pickups/edit/some-record",
      "/@sensei/raids",
      "/@sensei/raids/new",
      "/@sensei/raids/table",
      "/@sensei/raids/some-record",
      "/@sensei/raids/some-record/edit",
    ]) {
      expect(isSitePathReady(path, "en")).toBe(true);
    }
    for (const path of [
      "/@/pickups",
      "/pickups",
      "/x/@sensei/raids",
      "/@sensei/pickups/edit",
      "/@sensei/pickups/some-record",
      "/@sensei/raids/some-record/edit/more",
      "/@sensei/raids-next",
    ]) {
      expect(isSitePathReady(path, "en")).toBe(false);
    }
  });

  it("matches the exact screen, with or without a trailing slash", () => {
    expect(isSitePathReady("/students", "en")).toBe(true);
    expect(isSitePathReady("/students/", "en")).toBe(true);
    expect(isSitePathReady("/students/10000", "en")).toBe(true);
    expect(isSitePathReady("/students/10000/statistics", "en")).toBe(true);
    expect(isSitePathReady("/students/10000/gradings", "en")).toBe(false);
    expect(isSitePathReady("/students/10000/grade", "en")).toBe(false);
    // The list of all reviews has the shape of a student's page and is not one.
    expect(isSitePathReady("/students/gradings", "en")).toBe(false);
    expect(isSitePathReady("/", "en")).toBe(true);
    expect(isSitePathReady("/community", "en")).toBe(false);
    expect(siteLanguagesOf("/students")).toEqual(["ko", "en", "ja"]);
    expect(siteLanguagesOf("/students/10000")).toEqual(["ko", "en", "ja"]);
    expect(siteLanguagesOf("/students/gradings")).toEqual(["ko"]);
  });

  it("matches a user's pages by the segment that starts with an at sign", () => {
    for (const path of [
      "/@teacher",
      "/@teacher/",
      "/%40teacher",
      "/@teacher/friends",
      "/@teacher/futures",
      "/@teacher/students",
    ]) {
      expect(isSitePathReady(path, "en")).toBe(true);
    }
    for (const path of [
      "/@",
      "/teacher",
      "/@teacher/timelines",
      "/@teacher/students/10000",
      "/x/@teacher",
      "/%40/friends",
    ]) {
      expect(isSitePathReady(path, "en")).toBe(false);
    }
  });

  it("has every screen in Korean", () => {
    expect(isSitePathReady("/timelines", "ko")).toBe(true);
    expect(isSitePathReady("/", "ko")).toBe(true);
  });
});

describe("the language of a browser", () => {
  it.each([
    ["ko-KR", "ko"],
    ["ja", "ja"],
    ["ja-JP", "ja"],
    ["en-GB", "en"],
    ["zh-TW", "en"],
  ] as const)("reads %s as %s", (tag, language) => {
    expect(siteLanguageOfTag(tag)).toBe(language);
  });
});

describe("the address to share", () => {
  it.each([
    ["https://mollulog.net/en/timelines?type=elimination#list", "https://mollulog.net/timelines?type=elimination#list"],
    ["https://mollulog.net/en", "https://mollulog.net/en"],
    ["https://mollulog.net/en/community", "https://mollulog.net/community"],
    ["https://mollulog.net/en/students?q=a", "https://mollulog.net/en/students?q=a"],
    ["https://mollulog.net/raids", "https://mollulog.net/raids"],
  ])("shares %s as %s", (href, shared) => {
    expect(shareableAddress(href)).toBe(shared);
  });
});

describe("links of stored content", () => {
  const link = (href: string) => `<a href="${href}">글</a>`;

  it.each([
    ["/raids", "/en/raids"],
    ["/", "/en"],
    ["/events/e1?tab=shop#top", "/en/events/e1?tab=shop#top"],
    ["https://mollulog.net/news", "https://mollulog.net/en/news"],
    ["https://mollulog.net", "https://mollulog.net/en"],
  ])("moves %s to %s", (href, localized) => {
    expect(localizeSiteLinks(link(href), "en")).toBe(link(localized));
    expect(localizeSiteLinks(link(href), "ko")).toBe(link(href));
  });

  it.each([
    "/en/students",
    "/llms.txt",
    "#top",
    "raids",
    "//evil.example/raids",
    "https://mollulog.net.evil.example/raids",
    "https://example.com/raids",
    "mailto:a@example.com",
  ])("leaves %s alone", (href) => {
    expect(localizeSiteLinks(link(href), "en")).toBe(link(href));
  });

  it("moves a link to the Japanese site", () => {
    expect(localizeSiteLinks(link("/raids"), "ja")).toBe(link("/ja/raids"));
    expect(localizeSiteLinks(link("/ja/raids"), "en")).toBe(link("/ja/raids"));
  });

  it("changes links only", () => {
    const html = '<p>/raids <img src="/a"> <a title="x" href="/raids">글</a></p>';
    expect(localizeSiteLinks(html, "en")).toBe('<p>/raids <img src="/a"> <a title="x" href="/en/raids">글</a></p>');
  });
});
