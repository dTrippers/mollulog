import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getPostgresConfirmedRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } from "~/models/recruitment";
import { getRecruitmentGroupTimelineContents } from "~/models/recruitment-pages.server";
import {
  deleteRecruitmentResult,
  getRecruitmentResultComments,
  getRecruitmentResults,
} from "~/models/recruitment-result.server";
import { getSenseiByUsername } from "~/models/sensei";
import { getAllStudentsMap } from "~/models/student";
import { getTimelineContentsByRecruitmentGroupUids } from "~/models/timeline-content.server";
import { action, loader } from "../../../app/routes/$username.pickups._index";
import { baqlPoolOnlyRecruitment, confirmedRowsFor, poolStudent } from "../../helpers/non-pickup-students";

jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({
  getPostgresConfirmedRecruitmentGroupRows: jest.fn(),
  getPostgresRecruitmentGroupRows: jest.fn(async () => []),
}));

beforeEach(() => {
  jest.mocked(getPostgresConfirmedRecruitmentGroupRows).mockImplementation(confirmedRowsFor([]));
});

jest.mock("~/components/features/layout", () => ({
  ErrorPage: jest.fn(() => null),
  Page: jest.fn(({ children }: { children?: unknown }) => children ?? null),
  ServerErrorPage: jest.fn(() => null),
}));

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: jest.fn(),
}));

jest.mock("~/models/recruitment-result.server", () => ({
  getRecruitmentResults: jest.fn(),
  getRecruitmentResultComments: jest.fn(),
  deleteRecruitmentResult: jest.fn(),
}));

jest.mock("~/models/sensei", () => ({
  getSenseiByUsername: jest.fn(),
  isSenseiProfileVisibleTo: jest.fn(() => true),
}));

jest.mock("~/models/student", () => ({
  getAllStudentsMap: jest.fn(),
}));

jest.mock("~/models/recruitment-pages.server", () => {
  const actual = jest.requireActual<typeof import("~/models/recruitment-pages.server")>(
    "~/models/recruitment-pages.server",
  );
  return { ...actual, getRecruitmentGroupTimelineContents: jest.fn(actual.getRecruitmentGroupTimelineContents) };
});

jest.mock("~/models/timeline-dates.server", () => ({
  ...jest.requireActual<typeof import("~/models/timeline-dates.server")>("~/models/timeline-dates.server"),
  // The rule's dates are tested with `timeline-dates.server`; here a group's pages keep the dates they are read with.
  getDatedRecruitmentGroupTimelineContents: jest.fn((...args: unknown[]) =>
    (
      jest.requireMock("~/models/recruitment-pages.server") as {
        getRecruitmentGroupTimelineContents: (...args: unknown[]) => unknown;
      }
    ).getRecruitmentGroupTimelineContents(...args),
  ),
}));

jest.mock("~/models/timeline-content.server", () => ({
  ...jest.requireActual<typeof import("~/models/timeline-content.server")>("~/models/timeline-content.server"),
  getTimelineContentsByRecruitmentGroupUids: jest.fn(),
}));

jest.mock("~/models/forecast-release-dates.server", () => ({
  getForecastReleaseDates: jest.fn(async () => new Map()),
  getKoreanRecruitmentPoolStudents: (...args: unknown[]) =>
    (
      jest.requireMock("~/models/recruitment") as { getRecruitmentPoolStudents: (...args: unknown[]) => unknown }
    ).getRecruitmentPoolStudents(...args),
  koreanReleaseAt: (releaseAt: string | null) => releaseAt,
}));
jest.mock("~/models/recruitment", () => ({
  getRecruitmentGroupsByUids: jest.fn(),
  getRecruitmentPoolStudents: jest.fn(),
}));

const mockedGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockedGetRecruitmentResultComments = getRecruitmentResultComments as jest.MockedFunction<
  typeof getRecruitmentResultComments
>;
const mockedGetRecruitmentResults = getRecruitmentResults as jest.MockedFunction<typeof getRecruitmentResults>;
const mockedDeleteRecruitmentResult = deleteRecruitmentResult as jest.MockedFunction<typeof deleteRecruitmentResult>;
const mockedGetSenseiByUsername = getSenseiByUsername as jest.MockedFunction<typeof getSenseiByUsername>;
const mockedGetAllStudentsMap = getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>;
const mockedGetTimelineContentsByRecruitmentGroupUids =
  getTimelineContentsByRecruitmentGroupUids as jest.MockedFunction<typeof getTimelineContentsByRecruitmentGroupUids>;
const mockedGetRecruitmentGroupsByUids = getRecruitmentGroupsByUids as unknown as jest.MockedFunction<
  (...args: unknown[]) => Promise<unknown[]>
>;
const mockedGetRecruitmentPoolStudents = getRecruitmentPoolStudents as unknown as jest.MockedFunction<
  (...args: unknown[]) => Promise<unknown[]>
>;

const env = {
  KV_CACHE: {
    get: jest.fn(async () => null),
  },
  HYPERDRIVE: { connectionString: "postgres://test" },
} as unknown as Env;

function createLoaderArgs() {
  return {
    context: { cloudflare: { env } },
    request: new Request("https://mollulog.net/@sensei/pickups"),
    params: { username: "@sensei" },
  };
}

function createActionArgs(request: Request) {
  return {
    context: { cloudflare: { env } },
    request,
    params: { username: "@sensei" },
  };
}

beforeEach(() => {
  mockedGetRecruitmentPoolStudents.mockResolvedValue([]);
  mockedGetRecruitmentResultComments.mockResolvedValue(new Map());
});

afterEach(() => {
  jest.clearAllMocks();
});

describe("pickup history index loader", () => {
  it("uses timeline content names from PostgreSQL-backed models", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-1",
        userId: 1,
        recruitmentGroupUid: "hidden-heritage-rerun",
        contentUid: "content-hidden-heritage-rerun",
        completedAt: "2025-03-04T02:00:00.000Z",
        recruitedStudents: [{ studentUid: "101", tier: 3, pickup: true }],
        exchangedStudents: [],
        trial: 10,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2025-03-04T02:00:00.000Z",
        updatedAt: "2025-03-04T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({
      "101": {
        uid: "101",
        name: "히나",
        initialTier: 3,
      },
    } as unknown as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "hidden-heritage-rerun",
        recruitmentType: "usual",
        recruitments: [{ pickup: true, student: { uid: "101" } }],
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-hidden-heritage-rerun",
        name: "숨겨진 유산을 찾아서 ~트리니티 과외 활동~",
        recruitmentGroupUid: "hidden-heritage-rerun",
        startAt: "2025-03-04T02:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader(createLoaderArgs() as never);

    expect(mockedGetRecruitmentGroupsByUids).toHaveBeenCalledWith(env, ["hidden-heritage-rerun"]);
    expect(result.recruitmentHistories[0].event.events).toEqual([
      { uid: "content-hidden-heritage-rerun", name: "숨겨진 유산을 찾아서 ~트리니티 과외 활동~" },
    ]);
  });

  it("shows a record of a group a GL banner confirms from a forecast period under that period's page", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue(null);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-1",
        userId: 1,
        recruitmentGroupUid: "period-confirmed-group",
        contentUid: null,
        completedAt: "2026-12-10T02:00:00.000Z",
        recruitedStudents: [{ studentUid: "101", tier: 3, pickup: true }],
        exchangedStudents: [],
        trial: 10,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2026-12-10T02:00:00.000Z",
        updatedAt: "2026-12-10T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({
      "101": { uid: "101", name: "히나", initialTier: 3 },
    } as unknown as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "period-confirmed-group",
        recruitmentType: "usual",
        recruitments: [{ pickup: true, student: { uid: "101" } }],
      },
    ]);
    // The page names no group in `recruitment_group_uid`; only its forecast period shows the group.
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([]);
    jest.mocked(getRecruitmentGroupTimelineContents).mockResolvedValueOnce(
      new Map([
        [
          "period-confirmed-group",
          [
            {
              uid: "period-page",
              name: "예정 이벤트",
              recruitmentGroupUid: null,
              startAt: "2026-12-08T02:00:00.000Z",
            },
          ],
        ],
      ]) as never,
    );

    const result = await loader(createLoaderArgs() as never);

    expect(result.recruitmentHistories[0].event.events).toEqual([{ uid: "period-page", name: "예정 이벤트" }]);
  });

  it.each([
    { contentUid: null, shopContentUid: "854", logoContentUid: "854" },
    { contentUid: "854", shopContentUid: "854", logoContentUid: "854" },
    { contentUid: "2-ex-3-1", shopContentUid: "863", logoContentUid: "2-ex-3-1" },
  ])("shows the logo of content_uid $contentUid / shop_content_uid $shopContentUid as $logoContentUid", async ({
    contentUid,
    shopContentUid,
    logoContentUid,
  }) => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue(null);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-1",
        userId: 1,
        recruitmentGroupUid: "group-854",
        contentUid: "steel-continent-malkuth",
        completedAt: "2026-06-10T02:00:00.000Z",
        recruitedStudents: [],
        exchangedStudents: [],
        trial: 10,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2026-06-10T02:00:00.000Z",
        updatedAt: "2026-06-10T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({});
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      { uid: "group-854", recruitmentType: "usual", recruitments: [] },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "steel-continent-malkuth",
        name: "강철의 대륙 말쿠트",
        recruitmentGroupUid: "group-854",
        startAt: "2026-06-09T02:00:00.000Z",
        contentUid,
        shopContentUid,
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader(createLoaderArgs() as never);

    expect(result.recruitmentHistories[0].event.logoContentUid).toBe(logoContentUid);
  });

  it("lists every event sharing a recruitment group instead of dropping all but one", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-shared",
        userId: 1,
        recruitmentGroupUid: "shared-group",
        contentUid: null,
        completedAt: "2026-11-10T02:00:00.000Z",
        recruitedStudents: [{ studentUid: "a", tier: 3, pickup: true }],
        exchangedStudents: [],
        trial: 10,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2026-11-10T02:00:00.000Z",
        updatedAt: "2026-11-10T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({
      a: { uid: "a", name: "학생A", initialTier: 3 },
    } as unknown as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "shared-group",
        recruitmentType: "usual",
        recruitments: [{ pickup: true, student: { uid: "a" } }],
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "event-b",
        name: "이벤트B",
        recruitmentGroupUid: "shared-group",
        startAt: "2026-11-12T02:00:00.000Z",
      },
      {
        uid: "event-a",
        name: "이벤트A",
        recruitmentGroupUid: "shared-group",
        startAt: "2026-11-10T02:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader(createLoaderArgs() as never);

    expect(result.recruitmentHistories[0].event.events).toEqual([
      { uid: "event-a", name: "이벤트A" },
      { uid: "event-b", name: "이벤트B" },
    ]);
  });

  it("uses the student's initial tier for pickup history display", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-1",
        userId: 1,
        recruitmentGroupUid: "hidden-heritage-rerun",
        contentUid: "content-hidden-heritage-rerun",
        completedAt: "2025-03-04T02:00:00.000Z",
        recruitedStudents: [{ studentUid: "101", tier: 5, pickup: true }],
        exchangedStudents: [],
        trial: 10,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2025-03-04T02:00:00.000Z",
        updatedAt: "2025-03-04T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({
      "101": {
        uid: "101",
        name: "히나",
        initialTier: 3,
      },
    } as unknown as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "hidden-heritage-rerun",
        recruitmentType: "usual",
        recruitments: [{ pickup: true, student: { uid: "101" } }],
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-hidden-heritage-rerun",
        name: "숨겨진 유산을 찾아서 ~트리니티 과외 활동~",
        recruitmentGroupUid: "hidden-heritage-rerun",
        startAt: "2025-03-04T02:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader(createLoaderArgs() as never);

    expect(mockedGetAllStudentsMap).toHaveBeenCalledWith(env, true);
    expect(result.recruitmentHistories[0].recruitedStudents).toEqual([
      {
        uid: "101",
        name: "히나",
        tier: 3,
        pickup: true,
      },
    ]);
  });

  it("keeps explicit zero-tier3 recruitment results out of acquired counts", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-zero-tier3",
        userId: 1,
        recruitmentGroupUid: "decagrammaton-armed",
        contentUid: "content-decagrammaton-armed",
        completedAt: "2026-05-26T02:00:00.000Z",
        recruitedStudents: [],
        exchangedStudents: [],
        trial: 100,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2026-05-26T02:00:00.000Z",
        updatedAt: "2026-05-26T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({
      "101": {
        uid: "101",
        name: "히나",
        initialTier: 3,
      },
    } as unknown as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "decagrammaton-armed",
        recruitmentType: "usual",
        recruitments: [{ pickup: true, student: { uid: "101", name: "히나", initialTier: 3 } }],
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-decagrammaton-armed",
        name: "데카그라마톤 무장",
        recruitmentGroupUid: "decagrammaton-armed",
        startAt: "2026-05-26T02:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader(createLoaderArgs() as never);

    expect(result.recruitmentStats).toMatchObject({
      trial: 100,
      tier3Count: 0,
      tier3DrawCount: 0,
      pickupCount: 0,
      pickupDrawCount: 0,
    });
    expect(result.recruitmentHistories[0].recruitedStudents).toEqual([]);
  });

  it("counts explicit tier3 results even when the student list is omitted", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-tier3-count-only",
        userId: 1,
        recruitmentGroupUid: "decagrammaton-armed",
        contentUid: "content-decagrammaton-armed",
        completedAt: "2026-05-26T02:00:00.000Z",
        recruitedStudents: [],
        exchangedStudents: [],
        tier3Count: 4,
        trial: 100,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2026-05-26T02:00:00.000Z",
        updatedAt: "2026-05-26T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({} as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "decagrammaton-armed",
        recruitmentType: "usual",
        recruitments: [],
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-decagrammaton-armed",
        name: "데카그라마톤 무장",
        recruitmentGroupUid: "decagrammaton-armed",
        startAt: "2026-05-26T02:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader(createLoaderArgs() as never);

    expect(result.recruitmentStats).toMatchObject({
      trial: 100,
      tier3Count: 4,
      tier3DrawCount: 4,
      pickupCount: 0,
    });
    expect(result.recruitmentHistories[0]).toMatchObject({
      recruitedStudents: [],
      stats: { tier3Count: 4 },
    });
  });

  it("resolves stored recruited students from the recruitment pool when the student catalog has no matching row", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-1",
        userId: 1,
        recruitmentGroupUid: "hidden-heritage-rerun",
        contentUid: "content-hidden-heritage-rerun",
        completedAt: "2025-03-04T02:00:00.000Z",
        recruitedStudents: [{ studentUid: "101", tier: 3, pickup: true }],
        exchangedStudents: [],
        trial: 10,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2025-03-04T02:00:00.000Z",
        updatedAt: "2025-03-04T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({} as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentPoolStudents.mockResolvedValue([
      {
        uid: "101",
        name: "히나",
        initialTier: 3,
      },
    ]);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "hidden-heritage-rerun",
        recruitmentType: "usual",
        recruitments: [],
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-hidden-heritage-rerun",
        name: "숨겨진 유산을 찾아서 ~트리니티 과외 활동~",
        recruitmentGroupUid: "hidden-heritage-rerun",
        startAt: "2025-03-04T02:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader(createLoaderArgs() as never);

    expect(result.recruitmentStats).toMatchObject({
      tier3Count: 1,
      pickupCount: 1,
    });
    expect(result.recruitmentHistories[0].recruitedStudents).toEqual([
      {
        uid: "101",
        name: "히나",
        tier: 3,
        pickup: true,
      },
    ]);
  });

  it("reports a record whose recruited student cannot be resolved as unavailable instead of failing the page", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-1",
        userId: 1,
        recruitmentGroupUid: "hidden-heritage-rerun",
        contentUid: "content-hidden-heritage-rerun",
        completedAt: "2025-03-04T02:00:00.000Z",
        recruitedStudents: [{ studentUid: "missing-student", tier: 3, pickup: false }],
        exchangedStudents: [],
        trial: 10,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2025-03-04T02:00:00.000Z",
        updatedAt: "2025-03-04T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({} as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "hidden-heritage-rerun",
        recruitmentType: "usual",
        recruitments: [],
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-hidden-heritage-rerun",
        name: "숨겨진 유산을 찾아서 ~트리니티 과외 활동~",
        recruitmentGroupUid: "hidden-heritage-rerun",
        startAt: "2025-03-04T02:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader(createLoaderArgs() as never);

    expect(result).toMatchObject({
      recruitmentHistories: [],
      unavailableRecords: [{ uid: "history-1", since: "2025-03-04T02:00:00.000Z" }],
      recruitmentStats: { trial: 0, tier3Count: 0 },
    });
  });

  it("reports a record without a timeline content row as unavailable instead of failing the page", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-1",
        userId: 1,
        recruitmentGroupUid: "missing-recruitment-group",
        contentUid: null,
        completedAt: "2025-03-04T02:00:00.000Z",
        recruitedStudents: [],
        exchangedStudents: [],
        trial: null,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2025-03-04T02:00:00.000Z",
        updatedAt: "2025-03-04T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({} as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([]);

    const result = await loader(createLoaderArgs() as never);

    expect(result).toMatchObject({
      recruitmentHistories: [],
      unavailableRecords: [{ uid: "history-1", since: "2025-03-04T02:00:00.000Z" }],
    });
  });

  it("excludes histories with missing trial from rate denominators", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-with-trial",
        userId: 1,
        recruitmentGroupUid: "known-trial-group",
        contentUid: "content-known-trial-group",
        completedAt: "2025-03-04T02:00:00.000Z",
        recruitedStudents: [{ studentUid: "101", tier: 3, pickup: true }],
        exchangedStudents: [],
        trial: 100,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2025-03-04T02:00:00.000Z",
        updatedAt: "2025-03-04T02:00:00.000Z",
      },
      {
        uid: "history-missing-trial",
        userId: 1,
        recruitmentGroupUid: "missing-trial-group",
        contentUid: "content-missing-trial-group",
        completedAt: "2025-03-11T02:00:00.000Z",
        recruitedStudents: [{ studentUid: "102", tier: 3, pickup: true }],
        exchangedStudents: [],
        trial: null,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2025-03-11T02:00:00.000Z",
        updatedAt: "2025-03-11T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({
      "101": {
        uid: "101",
        name: "히나",
        initialTier: 3,
      },
      "102": {
        uid: "102",
        name: "아루",
        initialTier: 3,
      },
    } as unknown as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "known-trial-group",
        recruitmentType: "usual",
        recruitments: [{ pickup: true, student: { uid: "101" } }],
      },
      {
        uid: "missing-trial-group",
        recruitmentType: "usual",
        recruitments: [{ pickup: true, student: { uid: "102" } }],
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-known-trial-group",
        name: "총 횟수 입력됨",
        recruitmentGroupUid: "known-trial-group",
        startAt: "2025-03-04T02:00:00.000Z",
      },
      {
        uid: "content-missing-trial-group",
        name: "총 횟수 미입력",
        recruitmentGroupUid: "missing-trial-group",
        startAt: "2025-03-11T02:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader(createLoaderArgs() as never);

    expect(result.recruitmentStats).toMatchObject({
      trial: 100,
      tier3Count: 2,
      tier3RateCount: 1,
      pickupCount: 2,
      pickupRateCount: 1,
      missingTrialCount: 1,
    });
    expect(result.recruitmentHistories.find((history) => history.uid === "history-missing-trial")?.trial).toBeNull();
  });

  it("excludes exchanged students from acquired counts and recruitment rates", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "history-1",
        userId: 1,
        recruitmentGroupUid: "armed-rio-group",
        contentUid: "content-armed-rio-group",
        completedAt: "2026-05-26T02:00:00.000Z",
        recruitedStudents: [{ studentUid: "himari-armed", tier: 3, pickup: true }],
        exchangedStudents: [{ studentUid: "rio-armed", tier: 3, pickup: true }],
        trial: 200,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2026-05-26T02:00:00.000Z",
        updatedAt: "2026-05-26T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({
      "himari-armed": {
        uid: "himari-armed",
        name: "히마리(무장)",
        initialTier: 3,
      },
      "rio-armed": {
        uid: "rio-armed",
        name: "리오(무장)",
        initialTier: 3,
      },
    } as unknown as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "armed-rio-group",
        recruitmentType: "usual",
        recruitments: [
          { pickup: true, student: { uid: "himari-armed" } },
          { pickup: true, student: { uid: "rio-armed" } },
        ],
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-armed-rio-group",
        name: "1부 Ex. 데카그라마톤 편",
        recruitmentGroupUid: "armed-rio-group",
        startAt: "2026-05-26T02:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader(createLoaderArgs() as never);

    expect(result.recruitmentStats).toMatchObject({
      trial: 200,
      tier3Count: 1,
      tier3RateCount: 1,
      pickupCount: 1,
      pickupRateCount: 1,
    });
    expect(result.recruitmentHistories[0].exchangedStudents).toEqual([
      {
        uid: "rio-armed",
        name: "리오(무장)",
        tier: 3,
        pickup: true,
      },
    ]);
  });

  it("uses shared counting rules for given pickups, stored tier drift, and exchanged students", async () => {
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 3211,
      uid: "sensei-3211",
      username: "MiddleNymph20",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue({
      id: 3211,
      uid: "sensei-3211",
      username: "MiddleNymph20",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "meJlgf16",
        userId: 3211,
        recruitmentGroupUid: "main-story-decagrammaton-3-2",
        contentUid: "main-story-decagrammaton-3-2",
        completedAt: "2026-06-08T02:15:41.690Z",
        recruitedStudents: [
          { studentUid: "20054", tier: 3, pickup: false },
          { studentUid: "10070", tier: 3, pickup: false },
          { studentUid: "10127", tier: 3, pickup: false },
          { studentUid: "10035", tier: 3, pickup: false },
          { studentUid: "10121", tier: 3, pickup: false },
          { studentUid: "10036", tier: 3, pickup: false },
          { studentUid: "20039", tier: 3, pickup: false },
          { studentUid: "16019", tier: 3, pickup: true },
        ],
        exchangedStudents: [{ studentUid: "10133", tier: 3, pickup: true }],
        trial: 200,
        rawResult: null,
        commentPostUid: "1AE4Yp1K",
        createdAt: "2026-06-08T02:15:41.690Z",
        updatedAt: "2026-06-08T02:15:41.690Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({
      "10035": { uid: "10035", name: "우이", initialTier: 3 },
      "10036": { uid: "10036", name: "히나타", initialTier: 3 },
      "10070": { uid: "10070", name: "미나", initialTier: 3 },
      "10121": { uid: "10121", name: "유카리(수영복)", initialTier: 3 },
      "10127": { uid: "10127", name: "미요", initialTier: 3 },
      "10133": { uid: "10133", name: "리오(무장)", initialTier: 3 },
      "16019": { uid: "16019", name: "토키(무장)", initialTier: 1 },
      "20039": { uid: "20039", name: "키사키", initialTier: 3 },
      "20054": { uid: "20054", name: "히마리(무장)", initialTier: 3 },
    } as unknown as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "main-story-decagrammaton-3-2",
        recruitmentType: "usual",
        recruitments: [
          {
            pickup: true,
            recruitmentType: "limited",
            student: { uid: "10133", name: "리오(무장)", initialTier: 3 },
          },
          {
            pickup: true,
            recruitmentType: "limited",
            student: { uid: "20054", name: "히마리(무장)", initialTier: 3 },
          },
          {
            pickup: true,
            recruitmentType: "given",
            student: { uid: "16019", name: "토키(무장)", initialTier: 1 },
          },
        ],
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "main-story-decagrammaton-3-2",
        name: "1부 Ex. 데카그라마톤 편",
        recruitmentGroupUid: "main-story-decagrammaton-3-2",
        startAt: "2026-05-27T02:00:00.000Z",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader({
      ...createLoaderArgs(),
      request: new Request("https://mollulog.net/@MiddleNymph20/pickups"),
      params: { username: "@MiddleNymph20" },
    } as never);

    expect(result.recruitmentStats).toMatchObject({
      trial: 200,
      tier3Count: 7,
      tier3RateCount: 7,
      pickupCount: 1,
      pickupRateCount: 1,
    });
    expect(result.recruitmentHistories[0].recruitedStudents.find((student) => student.uid === "16019")).toMatchObject({
      tier: 1,
      pickup: false,
    });
  });
});

describe("pickup history index loader 픽업 외 모집 가능 students", () => {
  function arrange(withBaqlRows: boolean, listedUid: string) {
    const sensei = { id: 1, uid: "sensei-1", username: "sensei" };
    mockedGetSenseiByUsername.mockResolvedValue(sensei as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedGetActiveSensei.mockResolvedValue(sensei as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResults.mockResolvedValue([
      {
        uid: "result-1",
        userId: 1,
        recruitmentGroupUid: "fes-group",
        contentUid: "fes-event",
        completedAt: "2026-11-18T02:00:00.000Z",
        // The record stored the listed student as featured: the group's list decides, not the stored flag.
        recruitedStudents: [
          { studentUid: "a", tier: 3, pickup: true },
          { studentUid: "k", tier: 3, pickup: true },
        ],
        exchangedStudents: [],
        trial: 200,
        rawResult: null,
        commentPostUid: null,
        createdAt: "2026-11-18T02:00:00.000Z",
        updatedAt: "2026-11-18T02:00:00.000Z",
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({
      a: { uid: "a", name: "에이", initialTier: 3 },
      k: { uid: "k", name: "케이", initialTier: 3 },
    } as unknown as Awaited<ReturnType<typeof getAllStudentsMap>>);
    const since = "2026-11-17T02:00:00.000Z";
    const until = "2026-11-24T02:00:00.000Z";
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "fes-group",
        recruitmentType: "fes",
        startAt: since,
        endAt: until,
        recruitments: [
          { pickup: true, recruitmentType: "fes", student: { uid: "a", name: "에이", initialTier: 3 } },
          ...(withBaqlRows ? [baqlPoolOnlyRecruitment("k", since, until)] : []),
        ],
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      { uid: "fes-event", name: "페스", recruitmentGroupUid: "fes-group", startAt: since },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);
    jest
      .mocked(getPostgresConfirmedRecruitmentGroupRows)
      .mockImplementation(confirmedRowsFor(["fes-event"], { "fes-event:fes-group": [listedUid] }));
    mockedGetRecruitmentPoolStudents.mockResolvedValue([poolStudent("k")]);
  }

  it.each([
    ["present", true],
    ["absent", false],
  ])("counts a listed student as not featured, with BAQL's pool-only rows %s", async (_label, withBaqlRows) => {
    arrange(withBaqlRows, "k");

    const result = await loader(createLoaderArgs() as never);

    expect(result.recruitmentStats).toMatchObject({ tier3Count: 2, pickupCount: 1 });
    expect(result.recruitmentHistories[0].recruitedStudents.map((student) => [student.uid, student.pickup])).toEqual([
      ["a", true],
      ["k", false],
    ]);
  });

  it("fails when a list names a student BAQL does not have", async () => {
    arrange(false, "x");

    await expect(loader(createLoaderArgs() as never)).rejects.toThrow(
      "non-pickup student x of recruitment group fes-group is not a BAQL student",
    );
  });
});

describe("pickup history index action", () => {
  it("deletes the requested pickup history for the route owner", async () => {
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);

    const formData = new FormData();
    formData.set("uid", "history-1");
    const result = await action(
      createActionArgs(
        new Request("https://mollulog.net/@sensei/pickups?index", {
          method: "DELETE",
          body: formData,
        }),
      ) as never,
    );

    expect(mockedDeleteRecruitmentResult).toHaveBeenCalledWith(env, 1, "history-1");
    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(302);
    expect((result as Response).headers.get("Location")).toBe("/@sensei/pickups");
  });

  it("rejects deletion when uid is missing", async () => {
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);

    await expect(
      action(
        createActionArgs(
          new Request("https://mollulog.net/@sensei/pickups?index", {
            method: "DELETE",
            body: new FormData(),
          }),
        ) as never,
      ),
    ).rejects.toMatchObject({
      type: "DataWithResponseInit",
      data: {
        error: {
          code: "pickup_history.uid_missing",
        },
      },
      init: { status: 400 },
    });
    expect(mockedDeleteRecruitmentResult).not.toHaveBeenCalled();
  });

  it("returns an in-place failure for the record when deletion throws", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetSenseiByUsername.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getSenseiByUsername>>);
    mockedDeleteRecruitmentResult.mockRejectedValueOnce(new Error("db down"));

    const formData = new FormData();
    formData.set("uid", "history-1");
    const result = await action(
      createActionArgs(
        new Request("https://mollulog.net/@sensei/pickups?index", { method: "DELETE", body: formData }),
      ) as never,
    );

    expect(result).toMatchObject({
      type: "DataWithResponseInit",
      data: { error: "pickup_history.delete_failed", uid: "history-1" },
      init: { status: 500 },
    });
    consoleError.mockRestore();
  });
});
