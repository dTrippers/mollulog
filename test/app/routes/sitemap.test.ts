import { describe, expect, it, jest } from "@jest/globals";
import type { LoaderFunctionArgs } from "react-router";

const raidRows = [
  { uid: "raid-total-assault", contentType: "raid", endAt: null },
  { uid: "raid-elimination", contentType: "raid", endAt: null },
  { uid: "raid-unlimit", contentType: "raid", endAt: null },
  { uid: "raid-allied", contentType: "raid", endAt: null },
  { uid: "summer-event", contentType: "event", endAt: null },
];
const seasonPages = new Map([
  ["raid-total-assault", { raidType: "total_assault", seasonIndex: 80 }],
  ["raid-elimination", { raidType: "elimination", seasonIndex: 36 }],
  ["raid-unlimit", { raidType: "unlimit", seasonIndex: 29 }],
  ["raid-allied", { raidType: "allied", seasonIndex: 21 }],
]);

jest.mock("~/models/timeline-content.server", () => ({ getAllTimelineContentsMeta: async () => raidRows }));
jest.mock("~/models/timeline-dates.server", () => ({
  applyTimelineDateRule: async (_env: unknown, rows: unknown) => rows,
}));
jest.mock("~/models/student", () => ({ getAllStudents: async () => [{ uid: "10000" }] }));
jest.mock("~/models/raid-season.server", () => ({ getRaidRowSeasonPages: async () => seasonPages }));

import { GUIDE_CONTENT_UPDATED_ON } from "~/domain/recruitment-guide";
import { loader } from "~/routes/[sitemap.xml]";

async function sitemapXml() {
  const response = await loader({
    request: new Request("https://mollulog.net/sitemap.xml"),
    params: {},
    context: { cloudflare: { env: {}, ctx: {} } },
  } as unknown as LoaderFunctionArgs);
  return response.text();
}

async function sitemapLocations() {
  const xml = await sitemapXml();
  return Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (match) => match[1]);
}

describe("sitemap loader", () => {
  it("lists the season pages of total assault, grand assault, and unlimit raid rows", async () => {
    const locations = await sitemapLocations();
    expect(locations).toEqual(
      expect.arrayContaining([
        "https://mollulog.net/raids/total-assault/80",
        "https://mollulog.net/raids/grand-assault/36",
        "https://mollulog.net/raids/unlimit/29",
      ]),
    );
  });

  it("lists the raid overview in both languages, each with the other as its alternate", async () => {
    const entries = (await sitemapXml()).match(/<url>[\s\S]*?<\/url>/g) ?? [];
    for (const address of ["https://mollulog.net/raids", "https://mollulog.net/en/raids"]) {
      const entry = entries.find((candidate) => candidate.includes(`<loc>${address}</loc>`));
      expect(entry).toContain('hreflang="ko" href="https://mollulog.net/raids"/>');
      expect(entry).toContain('hreflang="en" href="https://mollulog.net/en/raids"/>');
      expect(entry).toContain('hreflang="x-default" href="https://mollulog.net/en/raids"/>');
    }
  });

  it("lists each language of a screen that has several, with all of them as alternates", async () => {
    const xml = await sitemapXml();
    const entries = xml.match(/<url>[\s\S]*?<\/url>/g) ?? [];
    const alternates = [
      '<xhtml:link rel="alternate" hreflang="ko" href="https://mollulog.net/students"/>',
      '<xhtml:link rel="alternate" hreflang="en" href="https://mollulog.net/en/students"/>',
      '<xhtml:link rel="alternate" hreflang="ja" href="https://mollulog.net/ja/students"/>',
      '<xhtml:link rel="alternate" hreflang="x-default" href="https://mollulog.net/en/students"/>',
    ];

    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    for (const address of alternates.slice(0, 3).map((link) => /href="([^"]+)"/.exec(link)?.[1])) {
      const entry = entries.find((candidate) => candidate.includes(`<loc>${address}</loc>`));
      for (const alternate of alternates) expect(entry).toContain(alternate);
    }
    // The screens of the sitemap that are translated; every other one is Korean only.
    const translation = [
      "/more",
      "/guide",
      "/guide/recruitment",
      "/utils/raidscore",
      "/utils/relationship",
      "/students",
      "/students/10000",
      "/furniture",
      "/story/main",
      "/story/mini",
      "/story/group",
      "/futures",
      "/events",
      "/events/summer-event",
      "/raids",
      "/raids/total-assault/80",
      "/raids/grand-assault/36",
      "/raids/unlimit/29",
      "/utils/pyroxene",
    ];
    expect(entries.filter((entry) => entry.includes("xhtml:link"))).toHaveLength(translation.length * 3);
    const locations = await sitemapLocations();
    for (const language of ["en", "ja"]) {
      const prefix = `https://mollulog.net/${language}`;
      expect(locations.filter((location) => location.startsWith(`${prefix}/`)).sort()).toEqual(
        translation.map((path) => `${prefix}${path}`).sort(),
      );
    }
  });

  it("lists the guide and its recruitment topic", async () => {
    const locations = await sitemapLocations();
    expect(locations).toEqual(
      expect.arrayContaining(["https://mollulog.net/guide", "https://mollulog.net/guide/recruitment"]),
    );
  });

  it("dates the guide pages by their last change, not by the day of the request", async () => {
    const entries = (await sitemapXml()).match(/<url>[\s\S]*?<\/url>/g) ?? [];
    for (const path of ["/guide", "/guide/recruitment", "/en/guide", "/en/guide/recruitment"]) {
      const entry = entries.find((candidate) => candidate.includes(`<loc>https://mollulog.net${path}</loc>`));
      expect(entry).toContain(`<lastmod>${GUIDE_CONTENT_UPDATED_ON}</lastmod>`);
    }
  });

  it("lists the three story screens and not the old main story path", async () => {
    const locations = await sitemapLocations();
    expect(locations).toEqual(
      expect.arrayContaining([
        "https://mollulog.net/story/main",
        "https://mollulog.net/story/mini",
        "https://mollulog.net/story/group",
      ]),
    );
    expect(locations).not.toContain("https://mollulog.net/mainstory");
  });

  // An allied season has no season page, so the sitemap must not send crawlers to its 404.
  it("leaves allied raid rows out", async () => {
    const locations = await sitemapLocations();
    expect(locations.filter((location) => location.includes("/raids/allied/"))).toEqual([]);
  });
});
