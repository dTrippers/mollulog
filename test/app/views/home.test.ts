import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { BaqlJointFiringDrill, HomeCampaign } from "~/domain/home-content";
import { Defense, Terrain } from "~/graphql/graphql";
import { fetchRouteCached } from "~/lib/cache";
import { getHomeCampaigns, getHomeJointFiringDrills } from "~/models/home-overview";
import { getHomeMainStoryContent, getTimelineContentsByContentTypes } from "~/models/timeline-dates.server";
import { getHomeOverviewSources } from "~/views/home";

const mockLogger = { error: jest.fn(), warn: jest.fn() };

jest.mock("~/lib/cache", () => ({
  cacheKey: (category: string, domain: string, version: number, query: string) =>
    `${category}::${domain}::v${version}::${query}`,
  cacheQuery: (params: Record<string, string | number | boolean | null | undefined>) =>
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== null)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${String(value)}`)
      .join("::") || "all",
  fetchRouteCached: jest.fn(),
}));

jest.mock("~/lib/observability.server", () => ({ getLogger: jest.fn(() => mockLogger) }));
jest.mock("~/models/home-overview", () => ({
  getHomeCampaigns: jest.fn(),
  getHomeJointFiringDrills: jest.fn(),
}));
jest.mock("~/models/timeline-content.server", () => ({
  findEventsForRecruitmentStudent: jest.fn(),
  groupTimelineContentsByRecruitmentGroupUid: jest.fn(),
}));
jest.mock("~/models/timeline-dates.server", () => ({
  getHomeMainStoryContent: jest.fn(),
  getTimelineContentsByContentTypes: jest.fn(),
}));

const mockedGetHomeCampaigns = getHomeCampaigns as jest.MockedFunction<typeof getHomeCampaigns>;
const mockedGetHomeJointFiringDrills = getHomeJointFiringDrills as jest.MockedFunction<typeof getHomeJointFiringDrills>;
const mockedGetHomeMainStoryContent = getHomeMainStoryContent as jest.MockedFunction<typeof getHomeMainStoryContent>;
const mockedFetchRouteCached = fetchRouteCached as jest.MockedFunction<typeof fetchRouteCached>;
const env = {} as Env;
const ctx = {} as ExecutionContext;

beforeEach(() => {
  jest.mocked(getTimelineContentsByContentTypes).mockResolvedValue([]);
});

afterEach(() => {
  jest.clearAllMocks();
});

describe("getHomeOverviewSources", () => {
  it("keeps the drill source successful and logs a row that names no BAQL drill", async () => {
    const drills: BaqlJointFiringDrill[] = [
      {
        uid: "55",
        season: 55,
        drillType: "shooting",
        terrain: Terrain.Outdoor,
        defenseType: Defense.Elastic,
        schedules: [{ region: "gl", startAt: "2099-01-05T02:00:00.000Z", endAt: "2099-01-12T02:00:00.000Z" }],
      },
    ];
    const unlinked = {
      uid: "jfd-57",
      contentUid: null,
      startAt: "2099-02-02T02:00:00.000Z",
      endAt: "2099-02-09T02:00:00.000Z",
      nameI18n: { ko: "57차: 방어시험" },
    };
    mockedGetHomeCampaigns.mockResolvedValue([]);
    mockedGetHomeJointFiringDrills.mockResolvedValue(drills);
    mockedGetHomeMainStoryContent.mockResolvedValue(null);
    jest.mocked(getTimelineContentsByContentTypes).mockResolvedValue([unlinked] as never);

    const sources = await getHomeOverviewSources(env);

    expect(sources.jointFiringDrills).toEqual({
      status: "success",
      data: [
        expect.objectContaining({ season: 55 }),
        { unlinked: true, schedules: [{ startAt: unlinked.startAt, endAt: unlinked.endAt, row: unlinked }] },
      ],
    });
    expect(mockLogger.warn).toHaveBeenCalledWith("Home joint firing drill row names no BAQL drill", {
      rowUid: "jfd-57",
      contentUid: null,
    });
    expect(mockLogger.error).not.toHaveBeenCalled();
  });

  it("isolates a campaign source failure while keeping the other new sources available", async () => {
    const drills: BaqlJointFiringDrill[] = [];
    const story = null;
    mockedGetHomeCampaigns.mockRejectedValue(new Error("BAQL unavailable"));
    mockedGetHomeJointFiringDrills.mockResolvedValue(drills);
    mockedGetHomeMainStoryContent.mockResolvedValue(story);

    await expect(getHomeOverviewSources(env)).resolves.toEqual({
      campaigns: { status: "error" },
      jointFiringDrills: { status: "success", data: drills },
      mainStoryContent: { status: "success", data: story },
    });
    expect(mockLogger.error).toHaveBeenCalledWith("Failed to load home campaigns", expect.any(Error));
    expect(mockedFetchRouteCached).not.toHaveBeenCalled();
  });

  it("isolates each new source failure and leaves successful sources available", async () => {
    const campaigns = [
      {
        uid: "campaign-1",
        category: ["schedule"],
        multiplier: 2,
        startAt: "2026-09-25T00:00:00.000Z",
        endAt: "2026-09-29T00:00:00.000Z",
      },
    ];
    const story = {
      uid: "story-1",
      name: "메인 스토리",
      startAt: "2026-09-15T00:00:00.000Z",
      endAt: "2026-09-29T00:00:00.000Z",
      imageUrl: null,
    };
    mockedGetHomeCampaigns.mockResolvedValue(campaigns);
    mockedGetHomeJointFiringDrills.mockRejectedValue(new Error("BAQL unavailable"));
    mockedGetHomeMainStoryContent.mockResolvedValue(story as never);

    await expect(getHomeOverviewSources(env, false, ctx)).resolves.toEqual({
      campaigns: { status: "success", data: campaigns },
      jointFiringDrills: { status: "error" },
      mainStoryContent: { status: "success", data: story },
    });
    expect(mockLogger.error).toHaveBeenCalledWith("Failed to load home joint firing drills", expect.any(Error));
    expect(mockedGetHomeCampaigns).toHaveBeenCalledWith(env, false);
    expect(mockedGetHomeJointFiringDrills).toHaveBeenCalledWith(env, false);
    expect(mockedGetHomeMainStoryContent).toHaveBeenCalledWith(env, expect.any(String), { forceRefresh: false, ctx });
    expect(mockedFetchRouteCached).not.toHaveBeenCalled();
  });

  it("reports a failed main story source independently from other home overview sources", async () => {
    const campaigns: HomeCampaign[] = [];
    const drills: BaqlJointFiringDrill[] = [];
    mockedGetHomeCampaigns.mockResolvedValue(campaigns);
    mockedGetHomeJointFiringDrills.mockResolvedValue(drills);
    mockedGetHomeMainStoryContent.mockRejectedValue(new Error("PostgreSQL unavailable"));

    await expect(getHomeOverviewSources(env)).resolves.toEqual({
      campaigns: { status: "success", data: campaigns },
      jointFiringDrills: { status: "success", data: drills },
      mainStoryContent: { status: "error" },
    });
    expect(mockLogger.error).toHaveBeenCalledWith("Failed to load home main story contents", expect.any(Error));
    expect(mockedFetchRouteCached).not.toHaveBeenCalled();
  });
});
