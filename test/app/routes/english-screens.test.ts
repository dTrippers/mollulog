import { describe, expect, it, jest } from "@jest/globals";
import type { MetaDescriptor } from "react-router";
import { getGuideCarryOverRows, getGuideRateGroups } from "~/domain/recruitment-guide";
import { formatEpisodeRange, formatMainStoryChapterTitle, formatStoryVolumeTitle } from "~/domain/story";
import { ENGLISH_SITE_PATHS } from "~/lib/site-language";
import { meta as homeMeta } from "~/routes/_index";
import { meta as eventsMeta } from "~/routes/events._index";
import { meta as furnitureMeta } from "~/routes/furniture";
import { furnitureMessages } from "~/routes/furniture._components/furniture-messages";
import { meta as futuresMeta } from "~/routes/futures";
import { getGuideStages } from "~/routes/guide._components/guide-content";
import { getRecruitmentGuideQuestions } from "~/routes/guide._components/recruitment-guide-content";
import { meta as guideMeta } from "~/routes/guide._index";
import { meta as recruitmentGuideMeta } from "~/routes/guide.recruitment";
import { meta as moreMeta } from "~/routes/more._index";
import { storyMessages } from "~/routes/story._components/story-messages";
import { meta as storyGroupMeta } from "~/routes/story.group";
import { meta as storyMainMeta } from "~/routes/story.main";
import { meta as storyMiniMeta } from "~/routes/story.mini";
import { meta as unauthorizedMeta } from "~/routes/unauthorized";
import { meta as raidScoreMeta } from "~/routes/utils.raidscore";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));

const HANGUL = /[가-힣]/;

// Every text of a message tree, with its functions called.
function texts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "function") return texts(value(2, 3, 4));
  if (value && typeof value === "object") return Object.values(value).flatMap(texts);
  return [];
}

const SCREEN_META: Record<string, (args: never) => unknown> = {
  "/utils/raidscore": raidScoreMeta,
  "/more": moreMeta,
  "/unauthorized": unauthorizedMeta,
  "/guide": guideMeta,
  "/guide/recruitment": recruitmentGuideMeta,
  "/furniture": furnitureMeta,
  "/story/main": storyMainMeta,
  "/story/mini": storyMiniMeta,
  "/story/group": storyGroupMeta,
  "/futures": futuresMeta,
  "/events": eventsMeta,
  "/": homeMeta,
};

// The home is the one screen whose English address has no path after the language.
const englishAddress = (pathname: string) => `https://mollulog.net/en${pathname === "/" ? "" : pathname}`;

function metaOf(pathname: string, language: "ko" | "en"): MetaDescriptor[] {
  const args = { location: { pathname }, matches: [{ id: "root", loaderData: { language } }] };
  return SCREEN_META[pathname](args as never) as MetaDescriptor[];
}

describe("English screens", () => {
  it("covers every screen of the English list but the student directory", () => {
    expect(Object.keys(SCREEN_META).sort()).toEqual(ENGLISH_SITE_PATHS.filter((path) => path !== "/students").sort());
  });

  // The sign-in notice is an error page with a title only, so it has no address to describe.
  const indexed = Object.keys(SCREEN_META).filter((path) => path !== "/unauthorized");

  it("titles the sign-in notice in each language", () => {
    expect(JSON.stringify(metaOf("/unauthorized", "en"))).not.toMatch(HANGUL);
    // The Korean page keeps the title of the site, as before.
    expect(metaOf("/unauthorized", "ko")).toEqual([]);
  });

  it.each(indexed)("describes %s in each language, with its own canonical address", (pathname) => {
    const english = metaOf(pathname, "en");
    expect(JSON.stringify(english)).not.toMatch(HANGUL);
    expect(english).toContainEqual(expect.objectContaining({ rel: "canonical", href: englishAddress(pathname) }));
    const korean = metaOf(pathname, "ko");
    expect(korean).toContainEqual(
      expect.objectContaining({ rel: "canonical", href: `https://mollulog.net${pathname}` }),
    );
    for (const meta of [english, korean]) {
      expect(meta).toContainEqual(expect.objectContaining({ rel: "alternate", hrefLang: "en" }));
      expect(meta).toContainEqual(expect.objectContaining({ rel: "alternate", hrefLang: "ko" }));
    }
  });

  it("writes no Korean in the English messages", () => {
    for (const messages of [storyMessages.en, furnitureMessages.en]) {
      for (const text of texts(messages)) expect(text).not.toMatch(HANGUL);
    }
    for (const content of [
      getGuideStages("sensei", "en"),
      getRecruitmentGuideQuestions("en"),
      getGuideRateGroups("pickup", "en"),
      getGuideRateGroups("fes", "en"),
    ]) {
      for (const text of texts(content)) expect(text).not.toMatch(HANGUL);
    }
    // The carry-over example takes its student names from the loader; its own labels are English.
    for (const row of getGuideCarryOverRows("en")) {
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
});
