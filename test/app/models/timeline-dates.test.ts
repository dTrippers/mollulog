import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import {
  getPostgresAllTimelineContentsMeta,
  getPostgresTimelineContent,
  getPostgresTimelineContentsByContentTypes,
  getPostgresTimelineContentsByContentUids,
} from "~/db/postgres/timeline-contents";
import type { TimelineContent } from "~/domain/timeline-content";
import { runQuery } from "~/lib/baql";
import { getLogger } from "~/lib/observability.server";
import { getEventContentsList } from "~/models/event-content";
import { getHomeJointFiringDrills } from "~/models/home-overview";
import { getMainStories } from "~/models/main-story";
import { loadKoreanRaidSeasons } from "~/models/raid-season.server";
import { getAllHistoricalRecruitmentGroupsOrThrow } from "~/models/recruitment";
import { getRecruitmentGroupTimelineContents, readRecruitmentGroupPageIndex } from "~/models/recruitment-pages.server";
import { getAllRaidRows } from "~/models/timeline-content.server";
import {
  applyTimelineDateRule,
  getDatedRecruitmentGroupTimelineContents,
  getHomeMainStoryContent,
  getTimelineContent,
  getTimelineContentDatesByContentUid,
  getTimelineContents,
  getTimelineContentsByContentTypes,
} from "~/models/timeline-dates.server";

jest.mock("~/db/postgres/timeline-contents", () => ({
  getPostgresAllTimelineContentsMeta: jest.fn(),
  getPostgresTimelineContent: jest.fn(),
  getPostgresTimelineContentsByContentTypes: jest.fn(),
  getPostgresTimelineContentsByContentUids: jest.fn(),
}));
jest.mock("~/lib/baql", () => ({ runQuery: jest.fn() }));
jest.mock("~/lib/cache", () => ({
  cacheKey: (...parts: unknown[]) => parts.join("::"),
  fetchLazySourceCached: jest.fn((_env: unknown, _key: string, loader: () => Promise<unknown>) => loader()),
  ROUTE_CACHE_FRESH_TTL: 600,
}));
const warn = jest.fn();
jest.mock("~/lib/observability.server", () => ({ getLogger: jest.fn(() => ({ warn })) }));
jest.mock("~/models/event-content", () => ({ getEventContentsList: jest.fn() }));
jest.mock("~/models/home-overview", () => ({ getHomeJointFiringDrills: jest.fn() }));
jest.mock("~/models/main-story", () => ({ getMainStories: jest.fn() }));
jest.mock("~/models/raid-season.server", () => ({ loadKoreanRaidSeasons: jest.fn() }));
jest.mock("~/models/recruitment", () => ({ getAllHistoricalRecruitmentGroupsOrThrow: jest.fn() }));
jest.mock("~/models/recruitment-pages.server", () => ({
  readRecruitmentGroupPageIndex: jest.fn(),
  getRecruitmentGroupTimelineContents: jest.fn(),
}));
jest.mock("~/models/timeline-content.server", () => ({ getAllRaidRows: jest.fn() }));

const env = {} as Env;
const NOW = "2026-12-01T00:00:00.000Z";

function row(overrides: Partial<TimelineContent> & Pick<TimelineContent, "uid">): TimelineContent {
  return {
    name: overrides.uid,
    nameI18n: { ko: overrides.uid },
    contentType: "event",
    runType: "first",
    contentUid: null,
    recruitmentGroupUid: null,
    startAt: "2026-11-01T02:00:00.000Z",
    endAt: "2026-11-15T02:00:00.000Z",
    rewardExchangeEndAt: null,
    endless: false,
    confirmed: false,
    occurrence: null,
    imageUrl: null,
    imageBlurhash: null,
    videos: [],
    tags: [],
    isSpoiler: false,
    earnablePyroxene: null,
    shopContentUid: null,
    recruitmentStudentUids: [],
    featuredUntil: null,
    syncedAt: null,
    ...overrides,
  } as TimelineContent;
}

function event(uid: string, schedules: { region: string; runType: string; startAt: string; endAt: string | null }[]) {
  return { uid, schedules };
}

function serveEvents(events: ReturnType<typeof event>[]) {
  jest.mocked(getEventContentsList).mockResolvedValue(events as never);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("applyTimelineDateRule", () => {
  it("gives a row BAQL's GL dates, keeps the own dates of a row that points at no BAQL content, and reads only the lists of the types it holds", async () => {
    serveEvents([
      event("event-1", [
        { region: "jp", runType: "first", startAt: "2026-06-01T02:00:00Z", endAt: "2026-06-15T02:00:00Z" },
        { region: "gl", runType: "first", startAt: "2026-12-02T02:00:00Z", endAt: "2026-12-16T02:00:00Z" },
      ]),
    ]);
    const linked = row({ uid: "linked", contentUid: "event-1" });
    const own = row({ uid: "own", contentUid: null, confirmed: true });

    const [linkedDated, ownDated] = await applyTimelineDateRule(env, [linked, own]);

    expect(linkedDated).toMatchObject({
      uid: "linked",
      startAt: "2026-12-02T02:00:00.000Z",
      endAt: "2026-12-16T02:00:00.000Z",
      confirmed: true,
    });
    expect(ownDated).toMatchObject({ uid: "own", startAt: own.startAt, endAt: own.endAt, confirmed: true });
    expect(getEventContentsList).toHaveBeenCalledWith(env, false);
    for (const reader of [
      getMainStories,
      getHomeJointFiringDrills,
      getAllHistoricalRecruitmentGroupsOrThrow,
      readRecruitmentGroupPageIndex,
      loadKoreanRaidSeasons,
      getAllRaidRows,
      runQuery,
    ]) {
      expect(reader).not.toHaveBeenCalled();
    }
    expect(warn).not.toHaveBeenCalled();
  });

  it("shows a row whose content has no GL record as an unconfirmed forecast with its own dates", async () => {
    serveEvents([
      event("event-1", [
        { region: "jp", runType: "first", startAt: "2026-06-01T02:00:00Z", endAt: "2026-06-15T02:00:00Z" },
      ]),
    ]);
    const forecast = row({ uid: "forecast", contentUid: "event-1", confirmed: true });

    const [dated] = await applyTimelineDateRule(env, [forecast]);

    expect(dated).toMatchObject({ startAt: forecast.startAt, endAt: forecast.endAt, confirmed: false });
    expect(warn).not.toHaveBeenCalled();
  });

  it("keeps the stored dates of a row the rule cannot resolve, unconfirmed, and logs it", async () => {
    serveEvents([]);
    const missing = row({ uid: "missing", contentUid: "event-404", confirmed: true });

    const [dated] = await applyTimelineDateRule(env, [missing]);

    expect(dated).toMatchObject({ startAt: missing.startAt, endAt: missing.endAt, confirmed: false });
    expect(getLogger).toHaveBeenCalledWith(env, undefined, { module: "timeline-dates" });
    expect(warn).toHaveBeenCalledWith(expect.any(String), { rowUids: ["missing"] });
  });

  it("fails the read when a list fails, rather than show its rows as forecasts", async () => {
    jest.mocked(getEventContentsList).mockRejectedValue(new Error("BAQL is down"));

    await expect(applyTimelineDateRule(env, [row({ uid: "linked", contentUid: "event-1" })])).rejects.toThrow(
      "BAQL is down",
    );
  });

  it("reads the mini story and gl campaign lists from BAQL", async () => {
    jest.mocked(runQuery).mockImplementation((async (_query: unknown, variables: Record<string, unknown>) =>
      variables.region === "gl"
        ? {
            data: {
              campaigns: [
                { uid: "campaign-1", region: "gl", startAt: "2026-12-03T02:00:00Z", endAt: "2026-12-10T02:00:00Z" },
              ],
            },
          }
        : {
            data: {
              miniStories: [{ uid: "mini-1", schedules: [{ region: "gl", releasedAt: "2026-12-04T02:00:00Z" }] }],
            },
          }) as never);
    const campaign = row({ uid: "campaign", contentType: "campaign", contentUid: "campaign-1" });
    const miniStory = row({
      uid: "mini",
      contentType: "mini_story",
      contentUid: "mini-1",
      startAt: "2026-11-20T02:00:00.000Z",
      endAt: "2026-11-27T02:00:00.000Z",
    });

    const [campaignDated, miniDated] = await applyTimelineDateRule(env, [campaign, miniStory]);

    expect(campaignDated).toMatchObject({
      startAt: "2026-12-03T02:00:00.000Z",
      endAt: "2026-12-10T02:00:00.000Z",
      confirmed: true,
    });
    // A release has no end of its own: the row's end moves with the GL start.
    expect(miniDated).toMatchObject({
      startAt: "2026-12-04T02:00:00.000Z",
      endAt: "2026-12-11T02:00:00.000Z",
      confirmed: true,
    });
    expect(runQuery).toHaveBeenCalledTimes(2);
    expect(runQuery).toHaveBeenCalledWith(expect.anything(), { region: "gl" });
  });

  it("confirms a pickup by the groups of its forecast period once a GL banner names it", async () => {
    jest
      .mocked(getAllHistoricalRecruitmentGroupsOrThrow)
      .mockResolvedValue([
        { uid: "group-gl", startAt: "2026-12-09T02:00:00Z", endAt: "2026-12-16T02:00:00Z" },
      ] as never);
    jest.mocked(readRecruitmentGroupPageIndex).mockResolvedValue({
      rows: [
        { kind: "forecastPeriod", id: 7, timelineContentUid: "pickup" },
        { kind: "forecastPeriod", id: 8, timelineContentUid: "pickup-forecast" },
      ],
      periods: [
        { kind: "resolved", row: { id: 7 }, confirmedGroupUids: ["group-gl"] },
        { kind: "resolved", row: { id: 8 }, confirmedGroupUids: [] },
      ],
      groupPages: new Map(),
    } as never);
    const pickup = row({ uid: "pickup", contentType: "pickup", confirmed: false });
    const forecast = row({ uid: "pickup-forecast", contentType: "pickup", confirmed: true });
    const ownPickup = row({ uid: "pickup-own", contentType: "pickup", confirmed: true });

    const [confirmed, stillForecast, own] = await applyTimelineDateRule(env, [pickup, forecast, ownPickup], {
      forceRefresh: true,
    });

    expect(confirmed).toMatchObject({
      startAt: "2026-12-09T02:00:00.000Z",
      endAt: "2026-12-16T02:00:00.000Z",
      confirmed: true,
    });
    expect(stillForecast).toMatchObject({ startAt: forecast.startAt, confirmed: false });
    expect(own).toMatchObject({ startAt: ownPickup.startAt, confirmed: true });
    expect(getAllHistoricalRecruitmentGroupsOrThrow).toHaveBeenCalledWith(env, true);
    expect(readRecruitmentGroupPageIndex).toHaveBeenCalledWith(env, { forceRefresh: true, ctx: undefined });
  });

  it("reads no list for no rows", async () => {
    await expect(applyTimelineDateRule(env, [])).resolves.toEqual([]);
    expect(getEventContentsList).not.toHaveBeenCalled();
  });
});

describe("period readers", () => {
  // Stored dates that differ from BAQL's: the period is applied to BAQL's.
  const endedByBaql = row({
    uid: "ended-by-baql",
    contentUid: "event-ended",
    startAt: "2026-12-10T02:00:00.000Z",
    endAt: "2026-12-20T02:00:00.000Z",
  });
  const runningByBaql = row({
    uid: "running-by-baql",
    contentUid: "event-running",
    startAt: "2026-11-01T02:00:00.000Z",
    endAt: "2026-11-10T02:00:00.000Z",
  });
  const own = row({ uid: "own", startAt: "2026-11-25T02:00:00.000Z", endAt: null });

  beforeEach(() => {
    serveEvents([
      event("event-ended", [
        { region: "gl", runType: "first", startAt: "2026-11-01T02:00:00Z", endAt: "2026-11-15T02:00:00Z" },
      ]),
      event("event-running", [
        { region: "gl", runType: "first", startAt: "2026-11-28T02:00:00Z", endAt: "2026-12-12T02:00:00Z" },
      ]),
    ]);
  });

  it("selects the rows of a period by their dates by the rule, in start order", async () => {
    jest.mocked(getPostgresTimelineContentsByContentTypes).mockResolvedValue([endedByBaql, runningByBaql, own]);

    const contents = await getTimelineContentsByContentTypes(env, ["event"], { endAtOrAfter: NOW });

    expect(contents.map((content) => [content.uid, content.startAt])).toEqual([
      ["own", "2026-11-25T02:00:00.000Z"],
      ["running-by-baql", "2026-11-28T02:00:00.000Z"],
    ]);
    expect(getPostgresTimelineContentsByContentTypes).toHaveBeenCalledWith(env, ["event"], { ctx: undefined });
  });

  it("reads every row for the rows not ended at now", async () => {
    jest.mocked(getPostgresAllTimelineContentsMeta).mockResolvedValue([runningByBaql, endedByBaql]);

    const contents = await getTimelineContents(env, NOW);

    expect(contents.map((content) => content.uid)).toEqual(["running-by-baql"]);
  });

  it("gives the main story row that started last by its date by the rule", async () => {
    jest.mocked(getMainStories).mockResolvedValue([
      {
        chapters: [
          {
            parts: [
              { uid: "part-1", schedules: [{ region: "gl", releasedAt: "2026-11-20T02:00:00Z" }] },
              { uid: "part-2", schedules: [{ region: "jp", releasedAt: "2026-05-20T02:00:00Z" }] },
            ],
          },
        ],
      },
    ] as never);
    jest.mocked(getPostgresTimelineContentsByContentTypes).mockResolvedValue([
      // Stored after part-2's row, but released before it by BAQL's record.
      row({
        uid: "story-1",
        contentType: "main_story",
        contentUid: "part-1",
        startAt: "2026-11-29T02:00:00.000Z",
        endAt: null,
      }),
      row({
        uid: "story-2",
        contentType: "main_story",
        contentUid: "part-2",
        startAt: "2026-11-25T02:00:00.000Z",
        endAt: null,
      }),
      row({
        uid: "story-3",
        contentType: "main_story",
        contentUid: "part-2",
        startAt: "2026-12-25T02:00:00.000Z",
        endAt: null,
      }),
    ]);

    await expect(getHomeMainStoryContent(env, NOW)).resolves.toMatchObject({ uid: "story-2" });
  });

  it("gives one row with its dates by the rule, or null", async () => {
    jest.mocked(getPostgresTimelineContent).mockResolvedValueOnce(runningByBaql).mockResolvedValueOnce(null);

    await expect(getTimelineContent(env, "running-by-baql")).resolves.toMatchObject({
      startAt: "2026-11-28T02:00:00.000Z",
      confirmed: true,
    });
    await expect(getTimelineContent(env, "absent")).resolves.toBeNull();
  });

  it("gives the period of a content uid's rows by their dates by the rule, without an end when one has none", async () => {
    jest
      .mocked(getPostgresTimelineContentsByContentUids)
      .mockResolvedValueOnce([
        { ...runningByBaql, uid: "running-a" },
        row({
          uid: "running-b",
          contentUid: null,
          startAt: "2026-11-20T02:00:00.000Z",
          endAt: "2026-12-01T02:00:00.000Z",
        }),
      ])
      .mockResolvedValueOnce([
        { ...runningByBaql, uid: "running-a" },
        { ...own, uid: "open" },
      ])
      .mockResolvedValueOnce([]);

    await expect(getTimelineContentDatesByContentUid(env, "event-running")).resolves.toEqual({
      startAt: "2026-11-20T02:00:00.000Z",
      endAt: "2026-12-12T02:00:00.000Z",
    });
    await expect(getTimelineContentDatesByContentUid(env, "event-running")).resolves.toEqual({
      startAt: "2026-11-25T02:00:00.000Z",
      endAt: null,
    });
    await expect(getTimelineContentDatesByContentUid(env, "absent")).resolves.toBeNull();
  });

  it("gives a group's pages their dates by the rule, in start order by those dates", async () => {
    jest.mocked(getRecruitmentGroupTimelineContents).mockResolvedValue(
      new Map([
        ["group-a", [runningByBaql, own]],
        ["group-b", [own]],
      ]),
    );

    const contents = await getDatedRecruitmentGroupTimelineContents(env, ["group-a", "group-b"]);

    // By stored dates "running-by-baql" (11-01) comes first; by BAQL's it starts on 11-28, after "own".
    expect(
      [...contents].map(([groupUid, pages]) => [
        groupUid,
        pages.map((page) => [page.uid, page.startAt, page.confirmed]),
      ]),
    ).toEqual([
      [
        "group-a",
        [
          ["own", "2026-11-25T02:00:00.000Z", false],
          ["running-by-baql", "2026-11-28T02:00:00.000Z", true],
        ],
      ],
      ["group-b", [["own", "2026-11-25T02:00:00.000Z", false]]],
    ]);
    expect(getRecruitmentGroupTimelineContents).toHaveBeenCalledWith(env, ["group-a", "group-b"], {
      ctx: undefined,
      forceRefresh: undefined,
      index: undefined,
    });
  });
});
