import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, jest } from "@jest/globals";
import type { MetaDescriptor } from "react-router";
import { getGuideCarryOverRows, getGuideRateGroups } from "~/domain/recruitment-guide";
import { formatEpisodeRange, formatMainStoryChapterTitle, formatStoryVolumeTitle } from "~/domain/story";
import {
  SITE_LANGUAGES,
  type SiteLanguage,
  TRANSLATED_LANGUAGES,
  TRANSLATED_SITE_PATHS,
  type TranslatedLanguage,
} from "~/lib/site-language";
import { boxGachaMessages, cardGameMessages } from "~/locales/event-shop-messages";
import { meta as homeMeta } from "~/routes/_index";
import { meta as profileMeta } from "~/routes/$username._index";
import { meta as friendsMeta } from "~/routes/$username.friends";
import { meta as favoritesMeta } from "~/routes/$username.futures";
import { meta as pickupsMeta } from "~/routes/$username.pickups._index";
import { meta as raidRecordsMeta } from "~/routes/$username.raids._index";
import { meta as recruitedStudentsMeta } from "~/routes/$username.students";
import { meta as pickupEditorMeta } from "~/routes/$username_.pickups.edit.$id";
import { meta as raidRecordMeta } from "~/routes/$username_.raids.$id";
import { meta as raidRecordEditMeta } from "~/routes/$username_.raids.$id_.edit";
import { meta as raidRecordNewMeta } from "~/routes/$username_.raids.new";
import { meta as raidRecordTableMeta } from "~/routes/$username_.raids.table";
import { applicationInputErrors } from "~/routes/developers._components/developer-messages";
import { meta as developersMeta } from "~/routes/developers._index";
import { meta as developerApplicationsMeta } from "~/routes/developers.applications._index";
import { meta as developerApplicationDetailMeta } from "~/routes/developers.applications.$uid";
import { meta as developerApplicationNewMeta } from "~/routes/developers.applications.new";
import { meta as developerDocsMeta } from "~/routes/developers.docs";
import { meta as developerKeysMeta } from "~/routes/developers.keys";
import { meta as eventsMeta } from "~/routes/events._index";
import { eventScreenMeta } from "~/routes/events.$uid._components/event-screen-meta";
import { meta as simulatorMeta } from "~/routes/events.$uid.recruitment-simulator";
import { meta as furnitureMeta } from "~/routes/furniture";
import { meta as futuresMeta } from "~/routes/futures";
import { getGuideStages } from "~/routes/guide._components/guide-content";
import { getRecruitmentGuideQuestions } from "~/routes/guide._components/recruitment-guide-content";
import { meta as guideMeta } from "~/routes/guide._index";
import { meta as recruitmentGuideMeta } from "~/routes/guide.recruitment";
import { meta as moreMeta } from "~/routes/more._index";
import { meta as plannerMeta } from "~/routes/planner";
import { meta as plannerImportMeta } from "~/routes/planner_.import";
import { meta as raidPortalMeta } from "~/routes/raids._index";
import { meta as raidSeasonMeta } from "~/routes/raids.$raidType.$seasonIndex";
import { meta as storyGroupMeta } from "~/routes/story.group";
import { meta as storyMainMeta } from "~/routes/story.main";
import { meta as storyMiniMeta } from "~/routes/story.mini";
import { meta as studentMeta } from "~/routes/students.$id";
import { meta as studentStatisticsMeta } from "~/routes/students.$id.statistics";
import { meta as unauthorizedMeta } from "~/routes/unauthorized";
import { meta as apPlannerMeta } from "~/routes/utils.ap";
import { meta as eventShopMeta } from "~/routes/utils.event-shop";
import { meta as growthMeta } from "~/routes/utils.growth";
import { meta as pyroxeneMeta } from "~/routes/utils.pyroxene";
import { meta as raidScoreMeta } from "~/routes/utils.raidscore";
import { meta as relationshipMeta } from "~/routes/utils.relationship";
import { meta as farmingMeta } from "~/routes/utils.resources.farming";
import { meta as inventoryMeta } from "~/routes/utils.resources.inventory";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
// The event pages read their English names through the database models, which these descriptions never do.
jest.mock("~/views/event-detail-translation", () => ({}));

const HANGUL = /[가-힣]/;

// The account screens are titled, not indexed; account-screens-english.test.ts and oauth.authorize-ui.test.tsx cover them.
const ACCOUNT_SCREENS = [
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
  "/oauth/authorize",
  "/data-history",
];

// The card game's guide writes its parts from the facts of the event.
const GUIDE_FACTS = {
  entryName: "Ticket",
  entryQuantity: 1,
  strikerName: "Striker",
  deck: [{ name: "Card", copies: 2 }],
  floorCount: 3,
  stagesPerFloor: 3,
  lastStageLabel: "3-3",
  perkCount: 2,
  perkTotalCost: 10,
  perkCurrencyName: "Coin",
  studentGrowthName: "Striker",
  shopCurrencyName: "Token",
};

// Most message functions take numbers or names; a few take a list, a name and a list, or the facts of an event.
const ARGUMENTS: unknown[][] = [[2, 3, 4], [[2, 3], 3, 4], ["Item", [{ flip: 1, quantity: 2 }]], [GUIDE_FACTS]];

function call(message: (...args: unknown[]) => unknown): unknown {
  let failure: unknown;
  for (const args of ARGUMENTS) {
    try {
      return message(...args);
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

// Every text of a message tree, with its functions called.
function texts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "function") return texts(call(value as (...args: unknown[]) => unknown));
  if (value && typeof value === "object") return Object.values(value).flatMap(texts);
  return [];
}

const SCREEN_META: Record<string, (args: never) => unknown> = {
  "/utils/raidscore": raidScoreMeta,
  "/utils/event-shop": eventShopMeta,
  "/utils/growth/students": growthMeta,
  "/utils/resources/inventory": inventoryMeta,
  "/utils/resources/farming": farmingMeta,
  "/utils/relationship": relationshipMeta,
  "/more": moreMeta,
  "/unauthorized": unauthorizedMeta,
  "/guide": guideMeta,
  "/guide/recruitment": recruitmentGuideMeta,
  "/furniture": furnitureMeta,
  "/story/main": storyMainMeta,
  "/story/mini": storyMiniMeta,
  "/story/group": storyGroupMeta,
  "/raids": raidPortalMeta,
  "/futures": futuresMeta,
  "/events": eventsMeta,
  "/": homeMeta,
  "/planner": plannerMeta,
  "/planner/import": plannerImportMeta,
  "/utils/pyroxene": pyroxeneMeta,
  "/utils/ap": apPlannerMeta,
  "/developers": developersMeta,
  "/developers/docs": developerDocsMeta,
  "/developers/keys": developerKeysMeta,
  "/developers/applications": developerApplicationsMeta,
  "/developers/applications/new": developerApplicationNewMeta,
  "/developers/applications/:uid": developerApplicationDetailMeta,
};

// A user's pages are not indexed, so they describe themselves for sharing only.
const USER_SCREEN_META: Record<string, (args: never) => unknown> = {
  "/@:username": profileMeta,
  "/@:username/friends": friendsMeta,
  "/@:username/futures": favoritesMeta,
  "/@:username/students": recruitedStudentsMeta,
};

// The season screens of the list are patterns, and all of them take the description of their layout.
const RAID_SEASON_PATTERN = "/raids/:raidType/:seasonIndex";
// The student screens too: the layout describes the overview, and the statistics screen describes itself.
const STUDENT_PATTERN = "/students/:id";

// A user's record screens are left out of search engines in every language, so they have no canonical address.
const RECORD_SCREEN = /^\/@:username\/(pickups|raids)(\/|$)/;
const RECORD_SCREEN_META: Record<string, (args: never) => unknown> = {
  "/@:username/pickups": pickupsMeta,
  "/@:username/pickups/edit/:id": pickupEditorMeta,
  "/@:username/raids": raidRecordsMeta,
  "/@:username/raids/new": raidRecordNewMeta,
  "/@:username/raids/table": raidRecordTableMeta,
  "/@:username/raids/:id": raidRecordMeta,
  "/@:username/raids/:id/edit": raidRecordEditMeta,
};

// The home is the one screen whose translated address has no path after the language.
const translatedAddress = (pathname: string, language: TranslatedLanguage) =>
  `https://mollulog.net/${language}${pathname === "/" ? "" : pathname}`;

function metaOf(pathname: string, language: SiteLanguage): MetaDescriptor[] {
  const args = { location: { pathname }, matches: [{ id: "root", loaderData: { language } }] };
  return SCREEN_META[pathname](args as never) as MetaDescriptor[];
}

describe("translated screens", () => {
  it("covers every screen of the translated list but the student directory", () => {
    // The event pages describe the event they are about; events-meta.test.ts and the simulator's case below cover them.
    const covered = TRANSLATED_SITE_PATHS.filter(
      (path) =>
        path !== "/students" &&
        !ACCOUNT_SCREENS.includes(path) &&
        !path.startsWith(RAID_SEASON_PATTERN) &&
        !path.startsWith("/events/:uid") &&
        !path.startsWith("/@:username") &&
        !path.startsWith(STUDENT_PATTERN),
    );
    expect(Object.keys(SCREEN_META).sort()).toEqual(covered.sort());
    expect(Object.keys(USER_SCREEN_META).sort()).toEqual(
      TRANSLATED_SITE_PATHS.filter((path) => path.startsWith("/@:username") && !RECORD_SCREEN.test(path)).sort(),
    );
  });

  it.each(Object.keys(USER_SCREEN_META))("describes %s for sharing only, in each language", (pattern) => {
    const pathname = pattern.replace(":username", "teacher");
    const meta = (language: SiteLanguage) =>
      USER_SCREEN_META[pattern]({
        params: { username: "@teacher" },
        location: { pathname },
        matches: [{ id: "root", loaderData: { language } }],
      } as never) as MetaDescriptor[];

    for (const language of TRANSLATED_LANGUAGES) expect(JSON.stringify(meta(language))).not.toMatch(HANGUL);
    expect(meta("en")).toContainEqual(expect.objectContaining({ title: expect.stringContaining("@teacher - ") }));
    expect(meta("ko")).toContainEqual(expect.objectContaining({ title: expect.stringContaining("| 몰루로그") }));
    for (const language of SITE_LANGUAGES) {
      expect(meta(language)).not.toContainEqual(expect.objectContaining({ rel: "canonical" }));
      expect(meta(language)).not.toContainEqual(expect.objectContaining({ rel: "alternate" }));
    }
  });

  it.each(
    TRANSLATED_SITE_PATHS.filter((path) => path.startsWith(RAID_SEASON_PATTERN)),
  )("describes %s in each language, with its own canonical address", (pattern) => {
    const pathname = pattern.replace(":raidType", "total-assault").replace(":seasonIndex", "80");
    const meta = (language: SiteLanguage) =>
      raidSeasonMeta({
        data: {
          currentRaid: {
            raidType: "total_assault",
            seasonIndex: 80,
            startAt: "2026-05-13T02:00:00.000Z",
            endAt: "2026-05-19T18:59:59.000Z",
            raidBoss: { uid: "binah", name: { ko: "비나", en: "Binah", ja: "ビナー" }[language] },
          },
        },
        location: { pathname },
        matches: [{ id: "root", loaderData: { language } }],
      } as never) as MetaDescriptor[];
    for (const language of TRANSLATED_LANGUAGES) expect(JSON.stringify(meta(language))).not.toMatch(HANGUL);
    for (const [language, address] of [
      ["en", `https://mollulog.net/en${pathname}`],
      ["ja", `https://mollulog.net/ja${pathname}`],
      ["ko", `https://mollulog.net${pathname}`],
    ] as const) {
      expect(meta(language)).toContainEqual(expect.objectContaining({ rel: "canonical", href: address }));
      expect(meta(language)).toContainEqual(expect.objectContaining({ rel: "alternate", hrefLang: "en" }));
    }
  });

  it.each(
    TRANSLATED_SITE_PATHS.filter((path) => path.startsWith(STUDENT_PATTERN)),
  )("describes %s in each language, with its own canonical address", (pattern) => {
    const pathname = pattern.replace(":id", "10131");
    const student = { uid: "10131", name: "미카(수영복)", familyName: "미소노" };
    const translatedNames = { en: "Mika (Swimsuit)", ja: "ミカ（水着）" };
    const meta = (language: SiteLanguage) => {
      const matches = [{ id: "root", loaderData: { language } }];
      const data =
        pattern === STUDENT_PATTERN
          ? { student, translation: language === "ko" ? null : { name: translatedNames[language] } }
          : {
              primaryStudentUid: "10131",
              studentMeta: language === "ko" ? student : { name: translatedNames[language], familyName: null },
            };
      const describe = pattern === STUDENT_PATTERN ? studentMeta : studentStatisticsMeta;
      return describe({ data, location: { pathname }, matches } as never) as MetaDescriptor[];
    };
    for (const language of TRANSLATED_LANGUAGES) expect(JSON.stringify(meta(language))).not.toMatch(HANGUL);
    for (const language of TRANSLATED_LANGUAGES) {
      expect(JSON.stringify(meta(language))).toContain(translatedNames[language]);
    }
    for (const [language, address] of [
      ["en", `https://mollulog.net/en${pathname}`],
      ["ja", `https://mollulog.net/ja${pathname}`],
      ["ko", `https://mollulog.net${pathname}`],
    ] as const) {
      expect(meta(language)).toContainEqual(expect.objectContaining({ rel: "canonical", href: address }));
      expect(meta(language)).toContainEqual(expect.objectContaining({ rel: "alternate", hrefLang: "en" }));
    }
  });

  it("describes the recruitment simulator of an event in each language, with its own canonical address", () => {
    const pathname = "/events/summer-event/recruitment-simulator";
    const meta = (language: SiteLanguage) =>
      simulatorMeta({
        loaderData: { eventName: { ko: "여름 이벤트", en: "Summer Event", ja: "夏のイベント" }[language] },
        location: { pathname },
        matches: [{ id: "root", loaderData: { language } }],
      } as never) as MetaDescriptor[];

    expect(meta("en")).toContainEqual({ title: "Summer Event - Recruitment Simulator | MolluLog" });
    for (const language of TRANSLATED_LANGUAGES) expect(JSON.stringify(meta(language))).not.toMatch(HANGUL);
    expect(meta("ko")).toContainEqual({ title: "여름 이벤트 - 모집 시뮬레이션 | 몰루로그" });
    for (const [language, address] of [
      ["en", `https://mollulog.net/en${pathname}`],
      ["ja", `https://mollulog.net/ja${pathname}`],
      ["ko", `https://mollulog.net${pathname}`],
    ] as const) {
      expect(meta(language)).toContainEqual(expect.objectContaining({ rel: "canonical", href: address }));
    }
  });

  it("titles the shop and minigame screens of an event in each language", () => {
    const pathname = "/events/summer-event/shop";
    const meta = (language: SiteLanguage, nameSegments: { value: string; language?: "ko" | "ja" }[]) =>
      eventScreenMeta({
        matches: [
          { id: "root", loaderData: { language } },
          { id: "routes/events.$uid", loaderData: { translation: { nameSegments, events: [], unavailable: false } } },
        ],
        pathname,
        koreanEventName: "여름 이벤트",
        titles: { ko: "상점 계산기", en: "Shop Calculator", ja: "ショップ計算機" },
      });

    const translation = meta("en", [{ value: "Summer Event" }]);
    expect(translation).toContainEqual({ title: "Summer Event - Shop Calculator | MolluLog" });
    expect(translation).toContainEqual(
      expect.objectContaining({ rel: "canonical", href: `https://mollulog.net/en${pathname}` }),
    );
    expect(JSON.stringify(translation)).not.toMatch(HANGUL);
    // A name that only exists in Korean stays out of the title.
    expect(meta("en", [{ value: "여름 이벤트", language: "ko" }])).toContainEqual({
      title: "Shop Calculator | MolluLog",
    });
    expect(meta("ko", [])).toContainEqual({ title: "여름 이벤트 - 상점 계산기 | 몰루로그" });
  });

  // The sign-in notice is an error page and the data import is a private screen: each has a title only, so neither has an
  // address to describe.
  const titleOnly = [
    "/unauthorized",
    "/planner/import",
    "/developers/keys",
    "/developers/applications",
    "/developers/applications/new",
    "/developers/applications/:uid",
  ];
  // The public developer screens have a link preview but no canonical address, in Korean as in English.
  const previewOnly = ["/developers", "/developers/docs"];
  const indexed = Object.keys(SCREEN_META).filter((path) => ![...titleOnly, ...previewOnly].includes(path));

  it.each(previewOnly)("describes the link preview of %s in each language", (pathname) => {
    for (const [language, address] of [
      ["en", `https://mollulog.net/en${pathname}`],
      ["ja", `https://mollulog.net/ja${pathname}`],
      ["ko", `https://mollulog.net${pathname}`],
    ] as const) {
      expect(metaOf(pathname, language)).toContainEqual({ property: "og:url", content: address });
      expect(metaOf(pathname, language)).not.toContainEqual(expect.objectContaining({ rel: "canonical" }));
    }
    for (const language of TRANSLATED_LANGUAGES) {
      expect(JSON.stringify(metaOf(pathname, language))).not.toMatch(HANGUL);
    }
  });

  it.each([
    ["/developers/keys", "API Keys", "API 키"],
    ["/developers/applications", "Applications", "애플리케이션"],
    ["/developers/applications/new", "New Application", "새 애플리케이션"],
    ["/developers/applications/:uid", "Application", "애플리케이션"],
  ])("titles %s in each language", (pathname, translation, korean) => {
    expect(metaOf(pathname, "en")).toEqual([{ title: `${translation} | MolluLog` }]);
    expect(metaOf(pathname, "ko")).toEqual([{ title: `${korean} | 몰루로그` }]);
    expect(JSON.stringify(metaOf(pathname, "ja"))).not.toMatch(HANGUL);
  });

  it("titles the sign-in notice in each language", () => {
    for (const language of TRANSLATED_LANGUAGES) {
      expect(JSON.stringify(metaOf("/unauthorized", language))).not.toMatch(HANGUL);
    }
    // The Korean page keeps the title of the site, as before.
    expect(metaOf("/unauthorized", "ko")).toEqual([]);
  });

  it("titles the planner data import in each language", () => {
    expect(metaOf("/planner/import", "en")).toEqual([{ title: "Import Data | MolluLog" }]);
    expect(metaOf("/planner/import", "ko")).toEqual([{ title: "데이터 가져오기 | 몰루로그" }]);
  });

  it.each(indexed)("describes %s in each language, with its own canonical address", (pathname) => {
    const translations = TRANSLATED_LANGUAGES.map((language) => {
      const translation = metaOf(pathname, language);
      expect(JSON.stringify(translation)).not.toMatch(HANGUL);
      expect(translation).toContainEqual(
        expect.objectContaining({ rel: "canonical", href: translatedAddress(pathname, language) }),
      );
      return translation;
    });
    const korean = metaOf(pathname, "ko");
    expect(korean).toContainEqual(
      expect.objectContaining({ rel: "canonical", href: `https://mollulog.net${pathname}` }),
    );
    for (const meta of [...translations, korean]) {
      for (const hrefLang of SITE_LANGUAGES) {
        expect(meta).toContainEqual(expect.objectContaining({ rel: "alternate", hrefLang }));
      }
    }
  });

  it("covers every record screen of a user", () => {
    expect(Object.keys(RECORD_SCREEN_META).sort()).toEqual(
      TRANSLATED_SITE_PATHS.filter((path) => RECORD_SCREEN.test(path)).sort(),
    );
  });

  it.each(Object.keys(RECORD_SCREEN_META))("titles %s in each language, with no canonical address", (pattern) => {
    const meta = (language: SiteLanguage) =>
      RECORD_SCREEN_META[pattern]({
        params: { username: "@sensei" },
        location: { pathname: pattern.replace(":username", "sensei").replace(":id", "some-record") },
        matches: [{ id: "root", loaderData: { language } }],
      } as never) as MetaDescriptor[];
    for (const language of TRANSLATED_LANGUAGES) expect(JSON.stringify(meta(language))).not.toMatch(HANGUL);
    for (const language of TRANSLATED_LANGUAGES) expect(JSON.stringify(meta(language))).toContain("| MolluLog");
    expect(JSON.stringify(meta("ko"))).toContain("| 몰루로그");
    for (const language of SITE_LANGUAGES) {
      expect(meta(language)).not.toContainEqual(expect.objectContaining({ rel: "canonical" }));
    }
  });

  it.each(TRANSLATED_LANGUAGES)("writes no Korean in the messages of %s", (language) => {
    const directory = join(process.cwd(), "messages", language);
    const files = readdirSync(directory);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const groups = JSON.parse(readFileSync(join(directory, file), "utf8"), (key, value) =>
        // "@key" is a note for translators.
        key.startsWith("@") ? undefined : value,
      );
      for (const text of texts(groups)) expect(text).not.toMatch(HANGUL);
    }
    // The guide of the card game takes the facts of the event, so its text stays in code.
    for (const messages of [boxGachaMessages[language], cardGameMessages[language], applicationInputErrors[language]]) {
      for (const text of texts(messages)) expect(text).not.toMatch(HANGUL);
    }
    for (const content of [
      getGuideStages("sensei", language),
      getRecruitmentGuideQuestions(language),
      getGuideRateGroups("pickup", language),
      getGuideRateGroups("fes", language),
    ]) {
      for (const text of texts(content)) expect(text).not.toMatch(HANGUL);
    }
    // The carry-over example takes its student names from the loader; its own labels are in the language.
    for (const row of getGuideCarryOverRows(language)) {
      for (const next of row.next) expect(next.label).not.toMatch(HANGUL);
    }
  });

  it("writes story numbers in English and keeps a Japanese name apart from them", () => {
    expect(formatEpisodeRange(1, 20, "en")).toBe("Ep. 1–20");
    expect(formatEpisodeRange(1, 1, "en")).toBe("Ep. 1");
    expect(formatMainStoryChapterTitle({ chapterNumber: 2, name: "Retromania" }, "en")).toBe("Chapter 2 Retromania");
    expect(formatMainStoryChapterTitle({ chapterNumber: 2, name: null }, "en")).toBe("Chapter 2");
    expect(formatStoryVolumeTitle({ label: "Vol.1", name: { value: "対策委員会編", language: "ja" } })).toEqual({
      prefix: "Vol.1",
      name: { value: "対策委員会編", language: "ja" },
    });
    expect(formatEpisodeRange(1, 20)).toBe("1~20화");
  });

  it("writes story numbers in Japanese", () => {
    expect(formatEpisodeRange(1, 20, "ja")).toBe("第1〜20話");
    expect(formatEpisodeRange(1, 1, "ja")).toBe("第1話");
    expect(formatMainStoryChapterTitle({ chapterNumber: 2, name: "レトロ・マニア" }, "ja")).toBe(
      "第2章 レトロ・マニア",
    );
  });
});
