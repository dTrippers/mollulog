/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { describe, expect, it, jest } from "@jest/globals";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router";
import type { RaidSchedule } from "~/models/raid";
import { JP_TOTAL_ASSAULT_94, raidDetail } from "../../helpers/raid-season-fixtures";

// shittim creates a JP raid schedule from a notice without its battles (decision 4g), so BAQL gives the season no
// defense type sets until the client data fills them. A forecast season reaches its page by its Korean season number.

jest.mock("react-router", () => {
  const actual = jest.requireActual<typeof import("react-router")>("react-router");
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  return {
    ...actual,
    useLoaderData: jest.fn(() => mockData),
    // The season screen draws the guide links from the outlet context; the stand-in shows them as links.
    Outlet: ({ context }: { context: { timelinesUrl: string; youtubeSearchUrl: string | null } }) =>
      createElement(
        "div",
        { "data-outlet": "" },
        createElement("a", { href: context.timelinesUrl }, "공략/택틱 영상"),
        context.youtubeSearchUrl ? createElement("a", { href: context.youtubeSearchUrl }, "YouTube 검색") : null,
      ),
  };
});
jest.mock("~/views/raid", () => ({ loadRaidSeasonPage: jest.fn() }));
jest.mock("~/models/raid-videos", () => ({
  ...jest.requireActual<typeof import("~/models/raid-videos")>("~/models/raid-videos"),
  getVideoDateRange: jest.fn(),
}));
jest.mock("~/routes/futures._components/use-futures-navigation", () => ({
  useFutureDetailReturn: () => ({ navigationState: null, verifiedFutureReturn: false, returnToFutures: jest.fn() }),
}));

import RaidPage from "~/routes/raids.$raidType.$seasonIndex";

/** The forecast season #91 as `getKoreanRaidScheduleByTypeAndSeason` gives it. */
function forecastSeason(defenseTypeSets: (typeof JP_TOTAL_ASSAULT_94)["defenseTypeSets"]): RaidSchedule {
  return {
    ...raidDetail({ ...JP_TOTAL_ASSAULT_94, defenseTypeSets }),
    region: "gl",
    seasonIndex: 91,
    startAt: "2027-02-23T02:00:00.000Z",
    endAt: "2027-03-01T19:00:00.000Z",
    jpSchedule: { uid: "jp_total_assault_94", seasonIndex: 94, startAt: "2026-11-04T02:00:00.000Z" },
  } as RaidSchedule;
}

let mockData: Record<string, unknown>;

function render(season: RaidSchedule, search = ""): string {
  mockData = {
    currentRaid: season,
    currentOrClosestRaid: null,
    allRaids: [season],
    signedIn: false,
    youtubeSearchDateRange: { from: "2026-11-04", to: "2026-11-12" },
  };
  return renderToStaticMarkup(
    <StaticRouter location={`/raids/total-assault/91${search}`}>
      <RaidPage />
    </StaticRouter>,
  );
}

describe("raid season page of a season without defense types", () => {
  it("renders with the season's not-ready state in place of its tabs, a timelines link without a defense type and no YouTube search", () => {
    const html = render(forecastSeason([]), "?defenseType=light");

    expect(html).toContain("총력전 정보를 준비 중이에요");
    expect(html).not.toContain("data-outlet");
    expect(html).not.toContain("YouTube 검색");
    expect(html).toContain('href="/timelines?bossUid=nightmare_train&amp;terrain=indoor"');
  });

  it("renders the tabs, the YouTube search and the defense type in the timelines link once the season has defense types", () => {
    const html = render(forecastSeason([{ difficulty: "lunatic", defenseTypes: ["light"] }]));

    expect(html).toContain("data-outlet");
    expect(html).not.toContain("준비 중이에요");
    expect(html).toContain("YouTube 검색");
    expect(html).toContain('href="/timelines?bossUid=nightmare_train&amp;terrain=indoor&amp;defenseType=light"');
  });
});

describe("raid season page title", () => {
  it("names the boss before the raid type, and leaves out a boss without a name", () => {
    const season = forecastSeason([]);
    const nameless = { ...season, raidBoss: { ...season.raidBoss, name: null } } as unknown as RaidSchedule;

    expect(render(season)).toContain(`>${season.raidBoss.name} 총력전 정보<`);
    expect(render(nameless)).toContain(">총력전 정보<");
  });
});
