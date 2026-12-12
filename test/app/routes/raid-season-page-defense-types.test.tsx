import { describe, expect, it, jest } from "@jest/globals";
import { renderToStaticMarkup } from "react-dom/server";
import type { RaidSchedule } from "~/models/raid";
import { JP_TOTAL_ASSAULT_94, raidDetail } from "../../helpers/raid-season-fixtures";

// shittim creates a JP raid schedule from a notice without its battles (decision 4g), so BAQL gives the season no
// defense type sets until the client data fills them. A forecast season reaches its page by its Korean season number.

let mockSearch = "";

jest.mock("react-router", () => {
  const actual = jest.requireActual<typeof import("react-router")>("react-router");
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  return {
    ...actual,
    useLoaderData: jest.fn(() => mockData),
    useLocation: jest.fn(() => ({ pathname: "/raids/total-assault/91", state: null })),
    useNavigate: jest.fn(() => jest.fn()),
    useSearchParams: jest.fn(() => [new URLSearchParams(mockSearch), jest.fn()]),
    Outlet: () => createElement("div", { "data-outlet": "" }, "season tab"),
    Link: ({ to, children }: { to: string; children: import("react").ReactNode }) =>
      createElement("a", { href: to }, children),
  };
});
jest.mock("~/components/features/layout", () => {
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  type Link = { title: string; to: string };
  type Screen = { text: string; link: string };
  return {
    createPageErrorBoundary: () => () => null,
    Page: ({ children, links, screens }: { children: import("react").ReactNode; links?: Link[]; screens: Screen[] }) =>
      createElement(
        "div",
        null,
        ...(links ?? []).map((link) => createElement("a", { key: link.title, "data-link": link.title, href: link.to })),
        ...screens.map((screen) => createElement("a", { key: screen.text, "data-screen": screen.text, href: screen.link })),
        children,
      ),
  };
});
jest.mock("~/components/features/raids", () => ({ RaidSelector: () => null }));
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
  mockSearch = search;
  mockData = {
    currentRaid: season,
    currentOrClosestRaid: null,
    allRaids: [season],
    signedIn: false,
    youtubeSearchDateRange: { from: "2026-11-04", to: "2026-11-12" },
  };
  return renderToStaticMarkup(<RaidPage />);
}

describe("raid season page of a season without defense types", () => {
  it("renders with the season's not-ready state in place of its tabs, a timelines link without a defense type and no YouTube search", () => {
    const html = render(forecastSeason([]), "?defenseType=light");

    expect(html).toContain("총력전 정보를 준비중이에요");
    expect(html).not.toContain("data-outlet");
    expect(html).not.toContain('data-link="YouTube에서 영상 검색"');
    expect(html).toContain('data-screen="공략/택틱 영상" href="/timelines?bossUid=nightmare_train&amp;terrain=indoor"');
  });

  it("renders the tabs, the YouTube search and the defense type in the timelines link once the season has defense types", () => {
    const html = render(forecastSeason([{ difficulty: "lunatic", defenseTypes: ["light"] }]));

    expect(html).toContain("data-outlet");
    expect(html).not.toContain("준비중이에요");
    expect(html).toContain('data-link="YouTube에서 영상 검색"');
    expect(html).toContain(
      'data-screen="공략/택틱 영상" href="/timelines?bossUid=nightmare_train&amp;terrain=indoor&amp;defenseType=light"',
    );
  });
});
