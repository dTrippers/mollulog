import { describe, expect, it, jest } from "@jest/globals";
import type { LoaderFunctionArgs } from "react-router";

const raidRows = [
  { uid: "raid-total-assault", contentType: "raid", endAt: null },
  { uid: "raid-elimination", contentType: "raid", endAt: null },
  { uid: "raid-unlimit", contentType: "raid", endAt: null },
  { uid: "raid-allied", contentType: "raid", endAt: null },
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
jest.mock("~/models/student", () => ({ getAllStudents: async () => [] }));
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

  it("lists each language of a screen that has several, with all of them as alternates", async () => {
    const xml = await sitemapXml();
    const entries = xml.match(/<url>[\s\S]*?<\/url>/g) ?? [];
    const alternates = [
      '<xhtml:link rel="alternate" hreflang="ko" href="https://mollulog.net/students"/>',
      '<xhtml:link rel="alternate" hreflang="en" href="https://mollulog.net/en/students"/>',
      '<xhtml:link rel="alternate" hreflang="x-default" href="https://mollulog.net/en/students"/>',
    ];

    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    for (const address of ["https://mollulog.net/students", "https://mollulog.net/en/students"]) {
      const entry = entries.find((candidate) => candidate.includes(`<loc>${address}</loc>`));
      for (const alternate of alternates) expect(entry).toContain(alternate);
    }
    // Every other screen exists in Korean only.
    expect(entries.filter((entry) => entry.includes("xhtml:link"))).toHaveLength(2);
    expect(entries.filter((entry) => entry.includes("<loc>https://mollulog.net/en"))).toHaveLength(1);
  });

  it("lists the guide and its recruitment topic", async () => {
    const locations = await sitemapLocations();
    expect(locations).toEqual(
      expect.arrayContaining(["https://mollulog.net/guide", "https://mollulog.net/guide/recruitment"]),
    );
  });

  it("dates the guide pages by their last change, not by the day of the request", async () => {
    const xml = await sitemapXml();
    for (const path of ["/guide", "/guide/recruitment"]) {
      expect(xml).toContain(`<loc>https://mollulog.net${path}</loc>\n  <lastmod>${GUIDE_CONTENT_UPDATED_ON}</lastmod>`);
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
