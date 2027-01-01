import { describe, expect, it, jest } from "@jest/globals";
import type { EntryContext, ServerBuild } from "react-router";

// The seasons BAQL has: an allied season comes without defense type sets, as BAQL returns every allied season, and so
// does grand assault 40, a JP season created from a notice before the client import gives its battles.
const SEASON_WITHOUT_BATTLES = { raidType: "elimination", seasonIndex: 40 };

function seasonOf(raidType: string, seasonIndex: number) {
  const withoutBattles =
    raidType === "allied" ||
    (raidType === SEASON_WITHOUT_BATTLES.raidType && seasonIndex === SEASON_WITHOUT_BATTLES.seasonIndex);
  return {
    uid: `gl_${raidType}_${seasonIndex}`,
    raidType,
    seasonIndex,
    terrain: "outdoor",
    raidBoss: { uid: "boss", name: "boss", nameJa: "boss" },
    jpSchedule: { uid: `jp_${raidType}_${seasonIndex}`, seasonIndex },
    defenseTypeSets: withoutBattles
      ? []
      : [{ difficulty: "torment", defenseTypes: ["heavy"], primaryDefenseType: "heavy" }],
  };
}

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: async () => null }));
jest.mock("~/models/student", () => ({
  ...(jest.requireActual("~/models/student") as object),
  getAllStudentsMap: async () => ({}),
  getStudentForms: async () => [],
}));
jest.mock("~/views/raid", () => ({
  loadRaidSeasonPage: async (_env: unknown, _request: Request, raidTypeParam: string, seasonIndex: number) => {
    const { raidTypeFromParam } = jest.requireActual<typeof import("~/domain/raid")>("~/domain/raid");
    const season = seasonOf(raidTypeFromParam(raidTypeParam), seasonIndex);
    return { currentRaid: season, allRaids: [season], signedIn: false };
  },
}));
jest.mock("~/models/raid-season.server", () => ({
  getKoreanRaidScheduleByTypeAndSeason: async (_env: unknown, raidType: string, seasonIndex: number) =>
    seasonOf(raidType, seasonIndex),
  getKoreanRaidScheduleByUid: async () => null,
}));
jest.mock("~/models/raid-videos", () => ({
  ...(jest.requireActual("~/models/raid-videos") as object),
  getVideoDateRange: async () => null,
}));

import { createRequestHandler } from "react-router";

import * as raidTypeLayout from "~/routes/raids.$raidType";
import * as seasonPage from "~/routes/raids.$raidType.$seasonIndex";
import * as seasonIndexPage from "~/routes/raids.$raidType.$seasonIndex._index";
import * as comparePage from "~/routes/raids.$raidType.$seasonIndex.compare";
import * as ranksPage from "~/routes/raids.$raidType.$seasonIndex.ranks";
import * as statisticsPage from "~/routes/raids.$raidType.$seasonIndex.statistics";
import * as timelinesPage from "~/routes/raids.$raidType.$seasonIndex.timelines";
import * as videosPage from "~/routes/raids.$raidType.$seasonIndex.videos";

// No request in this test may reach BAQL or the ranks API.
globalThis.fetch = (async () => {
  throw new Error("Unexpected network request in a test");
}) as typeof fetch;

const LAYOUT = "routes/raids.$raidType";
const SEASON = "routes/raids.$raidType.$seasonIndex";
const INDEX = "routes/raids.$raidType.$seasonIndex._index";
const COMPARE = "routes/raids.$raidType.$seasonIndex.compare";
const RANKS = "routes/raids.$raidType.$seasonIndex.ranks";
const STATISTICS = "routes/raids.$raidType.$seasonIndex.statistics";
const TIMELINES = "routes/raids.$raidType.$seasonIndex.timelines";
const VIDEOS = "routes/raids.$raidType.$seasonIndex.videos";

// The raid routes as the app's flat routes register them, under a root without a loader.
const routeEntries = [
  { id: "root", path: "", module: { default: () => null } },
  { id: LAYOUT, parentId: "root", path: "raids/:raidType", module: raidTypeLayout },
  { id: SEASON, parentId: LAYOUT, path: ":seasonIndex", module: seasonPage },
  { id: INDEX, parentId: SEASON, index: true, module: seasonIndexPage },
  { id: COMPARE, parentId: SEASON, path: "compare", module: comparePage },
  { id: RANKS, parentId: SEASON, path: "ranks", module: ranksPage },
  { id: STATISTICS, parentId: SEASON, path: "statistics", module: statisticsPage },
  { id: TIMELINES, parentId: SEASON, path: "timelines", module: timelinesPage },
  { id: VIDEOS, parentId: SEASON, path: "videos", module: videosPage },
];

let lastDocumentErrors: Record<string, unknown> | null = null;

const build = {
  entry: {
    module: {
      default: (_request: Request, status: number, headers: Headers, context: EntryContext) => {
        lastDocumentErrors = context.staticHandlerContext.errors;
        return new Response(null, { status, headers });
      },
    },
  },
  routes: Object.fromEntries(routeEntries.map((route) => [route.id, route])),
  assets: {
    entry: { module: "/entry.client.js", imports: [] },
    routes: Object.fromEntries(
      routeEntries.map((route) => [
        route.id,
        {
          id: route.id,
          parentId: route.parentId,
          path: route.path,
          index: route.index,
          module: `/${route.id}.js`,
          hasLoader: "loader" in route.module,
          hasAction: false,
          hasClientAction: false,
          hasClientLoader: false,
          hasClientMiddleware: false,
          hasErrorBoundary: "ErrorBoundary" in route.module,
        },
      ]),
    ),
    url: "/manifest.js",
    version: "test",
  },
  publicPath: "/",
  assetsBuildDirectory: "build/client",
  future: {},
  ssr: true,
  isSpaMode: false,
  prerender: [],
  routeDiscovery: { mode: "lazy", manifestPath: "/__manifest" },
} as unknown as ServerBuild;

const handler = createRequestHandler(build, "production");
const loadContext = { cloudflare: { env: {}, ctx: { waitUntil: () => {} } } };

async function request(path: string) {
  lastDocumentErrors = null;
  const response = await handler(new Request(`https://mollulog.net${path}`), loadContext as never);
  return { status: response.status, location: response.headers.get("Location"), body: await response.text() };
}

function routesParam(...ids: string[]) {
  return `_routes=${encodeURIComponent(ids.join(","))}`;
}

describe("raid season request handling", () => {
  // An allied season has no page: every path below its season URL answers the raid-not-found 404.
  it.each([
    "/raids/allied/21",
    "/raids/allied/21/statistics",
    "/raids/allied/21/timelines",
    "/raids/allied/21/ranks",
    "/raids/allied/21/compare",
    "/raids/allied/21/videos",
  ])("answers the document request %s with the raid-not-found 404", async (path) => {
    const response = await request(path);
    expect(response.status).toBe(404);
    expect(JSON.stringify(lastDocumentErrors)).toContain("raid.not_found");
  });

  it.each([
    "/raids/allied/21.data",
    "/raids/allied/21/statistics.data",
    "/raids/allied/21/timelines.data",
    `/raids/allied/21.data?${routesParam(INDEX)}`,
    `/raids/allied/21/ranks.data?${routesParam(RANKS)}`,
    `/raids/allied/21/compare.data?${routesParam(COMPARE)}`,
    `/raids/allied/21/statistics.data?${routesParam(STATISTICS)}`,
    `/raids/allied/21/timelines.data?${routesParam(TIMELINES)}`,
    `/raids/allied/21/videos.data?${routesParam(VIDEOS)}`,
    `/raids/allied/21.data?${routesParam(SEASON)}`,
  ])("answers the data request %s with the raid-not-found 404", async (path) => {
    const response = await request(path);
    expect(response.status).toBe(404);
    expect(response.body).toContain("raid.not_found");
  });

  it.each([
    ["/raids/total-assault/80/statistics?x=1", "/raids/total-assault/80?x=1", ""],
    ["/en/raids/total-assault/80/statistics?x=1", "/en/raids/total-assault/80?x=1", "/en"],
  ])("sends the old statistics address %s to %s", async (path, location, basename) => {
    const respond = basename ? createRequestHandler({ ...build, basename }, "production") : handler;
    const response = await respond(new Request(`https://mollulog.net${path}`), loadContext as never);
    expect(response.headers.get("Location")).toBe(location);
  });

  it("keeps a supported season working", async () => {
    await expect(request("/raids/total-assault/80")).resolves.toMatchObject({ status: 200 });
    expect(lastDocumentErrors).toBeNull();
    await expect(request("/raids/unlimit/29")).resolves.toMatchObject({ status: 200 });
    expect(lastDocumentErrors).toBeNull();
    await expect(request("/raids/total-assault/80/statistics")).resolves.toMatchObject({
      status: 302,
      location: "/raids/total-assault/80",
    });
    const ranks = await request(`/raids/total-assault/80/ranks.data?${routesParam(RANKS)}`);
    expect(ranks.status).toBe(200);
    expect(ranks.body).toContain("allStudents");
  });

  // Every request in this test that reached the ranks API would fail, so a fetched season would answer 500.
  it("answers the videos tab of a season without defense type sets without fetching its videos", async () => {
    const videos = await request(`/raids/grand-assault/40/videos.data?${routesParam(VIDEOS)}`);
    expect(videos.status).toBe(200);
    expect(videos.body).toContain("allStudents");
    await expect(request("/raids/grand-assault/40/videos")).resolves.toMatchObject({ status: 200 });
    expect(lastDocumentErrors).toBeNull();
  });
});
