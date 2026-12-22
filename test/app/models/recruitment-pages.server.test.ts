import type { ForecastPeriodRow } from "@dtrippers/mollulog-sdk";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { DocumentNode } from "graphql";
import { getPostgresRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { unresolvedFeaturedNameKey } from "~/domain/recruitment-identity";
import { RecruitmentTypeEnum } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { fetchLazySourceCached, ROUTE_CACHE_FRESH_TTL } from "~/lib/cache";
import { getEventContentsList } from "~/models/event-content";
import {
  getAllHistoricalRecruitmentGroups,
  getAllHistoricalRecruitmentGroupsOrThrow,
  getRecruitmentPoolStudents,
} from "~/models/recruitment";
import {
  getRecruitmentGroupTimelineContents,
  MissingConfirmedRecruitmentGroupError,
  pagePrimaryRecruitmentPeriod,
  pageRecruitmentGroupUids,
  pageRecruitmentList,
  pageSimulationAvailable,
  pageSimulationPeriod,
  readForecastReleaseDates,
  readPageRecruitments,
  readPageSimulationAvailabilities,
  readPageSimulationAvailability,
  readRecruitmentGroupPageIndex,
  readShownRecruitmentGroups,
  readStudentRecruitmentPages,
  UnresolvedForecastPeriodError,
} from "~/models/recruitment-pages.server";
import {
  getAllEventScheduleRows,
  getEventScheduleRows,
  getMainStoryScheduleRows,
  getTimelineContentsByUids,
} from "~/models/timeline-content.server";
import { recruitmentRowsFor } from "../../helpers/recruitment-pages";

jest.mock("~/lib/cache", () => ({
  ...jest.requireActual<typeof import("~/lib/cache")>("~/lib/cache"),
  fetchSourceCached: jest.fn((_env: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
  fetchLazySourceCached: jest.fn((_env: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
}));
jest.mock("~/lib/baql", () => ({ runQuery: jest.fn() }));
jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({ getPostgresRecruitmentGroupRows: jest.fn() }));
jest.mock("~/models/event-content", () => ({ getEventContentsList: jest.fn() }));
jest.mock("~/models/main-story.server", () => ({ getKoreanMainStories: jest.fn(async () => []) }));
jest.mock("~/models/recruitment", () => ({
  getAllHistoricalRecruitmentGroups: jest.fn(async () => []),
  getAllHistoricalRecruitmentGroupsOrThrow: jest.fn(async () => []),
  getRecruitmentPoolStudents: jest.fn(async () => []),
  warmRecruitmentCache: jest.fn(),
}));
jest.mock("~/models/timeline-content.server", () => ({
  getAllEventScheduleRows: jest.fn(),
  getEventScheduleRows: jest.fn(),
  getMainStoryScheduleRows: jest.fn(async () => []),
  getTimelineContentsByUids: jest.fn(),
}));

const env = {} as Env;
const START = "2027-03-09T02:00:00.000Z";
const END = "2027-03-23T02:00:00.000Z";

// The forecast page of BAQL event 870 (its first run is not yet in BAQL's gl schedules), with forecast period row 40
// naming JP banners jp_51040 (마코토(수영복)) and jp_51041 (사츠키(수영복)), and listing 10155 as "픽업 외 모집 가능".
const page = {
  uid: "art-on-strings",
  name: "예정 이벤트",
  contentType: "event",
  contentUid: "870",
  runType: "first",
  startAt: START,
  endAt: END,
  recruitmentGroupUid: null,
  recruitmentGroupStudentUids: null,
} as never;
const eventRow = {
  uid: "art-on-strings",
  contentType: "event",
  runType: "first",
  contentUid: "870",
  shopContentUid: null,
  startAt: START,
  endAt: END,
  endless: false,
};
const period: ForecastPeriodRow = {
  kind: "forecastPeriod",
  id: 40,
  timelineContentUid: "art-on-strings",
  startAt: START,
  endAt: END,
  jpRecruitmentBannerUids: ["jp_51040", "jp_51041"],
  nonPickupStudentUids: ["10155"],
};

function student(uid: string, name: string) {
  return {
    uid,
    name,
    attackType: "explosive",
    defenseType: "light",
    role: "striker",
    schaleDbId: null,
    initialTier: 3,
    releaseAt: null,
    archiveAt: null,
  };
}
const jpBanners: {
  uid: string;
  recruitmentType: string;
  featuredStudentNames: string[];
  students: unknown[];
}[] = [
  {
    uid: "jp_51040",
    recruitmentType: "limited",
    featuredStudentNames: [],
    students: [{ studentUid: "10146", pickup: true, rerun: false, student: student("10146", "마코토(수영복)") }],
  },
  {
    uid: "jp_51041",
    recruitmentType: "limited",
    featuredStudentNames: [],
    students: [{ studentUid: "10147", pickup: true, rerun: false, student: student("10147", "사츠키(수영복)") }],
  },
];
const handedOutRow = {
  region: "jp",
  contentType: "event_content",
  contentUid: "870",
  runType: "first",
  studentUid: "16020",
  student: student("16020", "배포 학생"),
};
const poolStudent = { ...student("10155", "목록 학생"), recruitments: [] };

let glBanners: unknown[];
let banners: typeof jpBanners;
let jpRunStudents: unknown[];
const requests: string[] = [];

function operationName(document: DocumentNode): string {
  const definition = document.definitions[0];
  return definition.kind === "OperationDefinition" ? (definition.name?.value ?? "") : "";
}

beforeEach(() => {
  jest.clearAllMocks();
  requests.length = 0;
  glBanners = [];
  banners = jpBanners;
  jpRunStudents = [handedOutRow];
  jest.mocked(getPostgresRecruitmentGroupRows).mockImplementation(recruitmentRowsFor([], {}, [period]));
  jest.mocked(getEventContentsList).mockResolvedValue([
    {
      uid: "870",
      name: "예정 이벤트",
      schedules: [{ region: "jp", runType: "first", startAt: "2026-07-01T02:00:00.000Z", endAt: null }],
    },
  ] as never);
  jest.mocked(getEventScheduleRows).mockResolvedValue([eventRow]);
  jest.mocked(getAllEventScheduleRows).mockResolvedValue([eventRow]);
  jest.mocked(getMainStoryScheduleRows).mockResolvedValue([]);
  jest.mocked(getTimelineContentsByUids).mockResolvedValue([page]);
  jest.mocked(getRecruitmentPoolStudents).mockResolvedValue([poolStudent] as never);
  jest.mocked(getAllHistoricalRecruitmentGroupsOrThrow).mockResolvedValue([]);
  jest.mocked(runQuery).mockImplementation((async (document: DocumentNode, variables: Record<string, unknown>) => {
    const name = operationName(document);
    requests.push(name);
    if (name === "GlRecruitmentBanners") return { data: { recruitmentBanners: glBanners } };
    if (name === "ForecastJpRecruitmentBanners") {
      return {
        data: { recruitmentBanners: banners.filter((banner) => (variables.uids as string[]).includes(banner.uid)) },
      };
    }
    if (name === "PageContentRunStudents") {
      return { data: { contentRunStudents: variables.region === "jp" ? jpRunStudents : [] } };
    }
    throw new Error(`unexpected BAQL operation ${name}`);
  }) as never);
});

describe("readPageRecruitments", () => {
  it("shows a forecast period's JP banners and list with its dates, and the students its forecast run hands out in jp", async () => {
    const pages = await readPageRecruitments(env, [page], new Map());
    const shown = pages.get("art-on-strings");

    expect(shown?.periods).toEqual([
      {
        kind: "forecast",
        rowId: 40,
        period: { startAt: START, endAt: END, recruitmentType: "limited" },
        recruitments: [
          expect.objectContaining({
            student: expect.objectContaining({ uid: "10146" }),
            pickup: true,
            rerun: false,
            recruitmentType: "limited",
            since: START,
            until: END,
          }),
          expect.objectContaining({
            student: expect.objectContaining({ uid: "10147" }),
            pickup: true,
            rerun: false,
            recruitmentType: "limited",
          }),
          expect.objectContaining({
            student: expect.objectContaining({ uid: "10155" }),
            pickup: false,
            rerun: true,
            recruitmentType: "limited",
          }),
        ],
      },
    ]);
    expect(shown?.handedOut).toEqual([
      expect.objectContaining({
        recruitmentType: "given",
        pickup: true,
        since: START,
        until: END,
        student: expect.objectContaining({ uid: "16020" }),
      }),
    ]);
    expect(pagePrimaryRecruitmentPeriod(shown)).toEqual({ startAt: START, endAt: END, recruitmentType: "limited" });
    // A forecast takes no record: no BAQL group.
    expect(
      pageRecruitmentList(shown, null).map(({ student, recruitmentGroupUid }) => [student?.uid, recruitmentGroupUid]),
    ).toEqual([
      ["10146", null],
      ["10147", null],
      ["10155", null],
      ["16020", null],
    ]);
    expect(getAllHistoricalRecruitmentGroupsOrThrow).not.toHaveBeenCalled();
    // No scheduled job warms the JP banners or the handed-out students, so both stay as fresh as a route cache.
    const lazyKeys = jest
      .mocked(fetchLazySourceCached)
      .mock.calls.filter((call) => call[3] === ROUTE_CACHE_FRESH_TTL)
      .map((call) => call[1].split(":").slice(0, 3).join(":"));
    expect(lazyKeys).toEqual(
      expect.arrayContaining([
        expect.stringContaining("recruitment-banner"),
        expect.stringContaining("content-run-student"),
      ]),
    );
  });

  it("shows the group a GL banner confirms from the period with the period's list, and keeps the rest a forecast", async () => {
    glBanners = [{ uid: "gl_1", jpBanner: { uid: "jp_51041" }, recruitmentGroup: { uid: "summer-limited" } }];
    jest.mocked(getAllHistoricalRecruitmentGroupsOrThrow).mockResolvedValue([
      {
        uid: "summer-limited",
        recruitmentType: "limited",
        startAt: "2027-03-10T02:00:00.000Z",
        endAt: "2027-03-24T02:00:00.000Z",
        recruitments: [
          {
            recruitmentType: "limited",
            pickup: true,
            rerun: false,
            since: "2027-03-10T02:00:00.000Z",
            until: "2027-03-24T02:00:00.000Z",
            studentName: "사츠키(수영복)",
            student: student("10147", "사츠키(수영복)"),
          },
        ],
      },
    ] as never);

    const shown = (await readPageRecruitments(env, [page], new Map())).get("art-on-strings");

    expect(shown?.periods.map((item) => (item.kind === "group" ? item.group.uid : `forecast ${item.rowId}`))).toEqual([
      "summer-limited",
      "forecast 40",
    ]);
    const [group, forecast] = shown?.periods ?? [];
    expect(
      group?.kind === "group" && group.group.recruitments.map(({ student: s, pickup }) => [s?.uid, pickup]),
    ).toEqual([
      ["10147", true],
      ["10155", false],
    ]);
    expect(forecast?.kind === "forecast" && forecast.recruitments.map(({ student: s }) => s?.uid)).toEqual(["10146"]);
    // Handed-out students take the first period's dates, and the group for a record.
    expect(shown?.handedOut).toEqual([
      expect.objectContaining({ since: "2027-03-10T02:00:00.000Z", until: "2027-03-24T02:00:00.000Z" }),
    ]);
    expect(pageRecruitmentList(shown, null).at(-1)?.recruitmentGroupUid).toBe("summer-limited");
  });

  it("shows the featured students a forecast JP banner names only by name after its students, before the period's list", async () => {
    // jp_51040 is mixed (a student and a name); jp_51041 names its students only by name.
    banners = [
      { ...jpBanners[0], featuredStudentNames: ["シミコ(マジカル)"] },
      { ...jpBanners[1], featuredStudentNames: ["A", "B"], students: [] },
    ];

    const shown = (await readPageRecruitments(env, [page], new Map())).get("art-on-strings");
    const [forecast] = shown?.periods ?? [];

    expect(forecast?.kind === "forecast" && forecast.period).toEqual({
      startAt: START,
      endAt: END,
      recruitmentType: "limited",
    });
    expect(forecast?.kind === "forecast" && forecast.recruitments).toEqual([
      expect.objectContaining({ student: expect.objectContaining({ uid: "10146" }), rerun: false }),
      {
        recruitmentType: "limited",
        pickup: true,
        rerun: false,
        since: START,
        until: END,
        studentName: "シミコ(マジカル)",
        student: null,
        nameKey: unresolvedFeaturedNameKey("jp_51040", 0, "シミコ(マジカル)"),
      },
      expect.objectContaining({ studentName: "A", student: null, rerun: false, pickup: true }),
      expect.objectContaining({ studentName: "B", student: null, rerun: false, pickup: true }),
      expect.objectContaining({ student: expect.objectContaining({ uid: "10155" }), pickup: false }),
    ]);
    // A forecast takes no record, and a page's student limit leaves a name out (it names no student uid).
    expect(pageRecruitmentList(shown, null).map(({ studentName }) => studentName)).toEqual([
      "마코토(수영복)",
      "シミコ(マジカル)",
      "A",
      "B",
      "목록 학생",
      "배포 학생",
    ]);
    // The forecast part's list is the period's own, so the page's student limit does not apply to it.
    expect(pageRecruitmentList(shown, ["10146"]).map(({ studentName }) => studentName)).toEqual([
      "마코토(수영복)",
      "シミコ(マジカル)",
      "A",
      "B",
      "목록 학생",
      "배포 학생",
    ]);
  });

  it("shows only the names of the period's banners that are still a forecast", async () => {
    banners = [
      { ...jpBanners[0], featuredStudentNames: ["シミコ(マジカル)"] },
      { ...jpBanners[1], featuredStudentNames: ["A"], students: [] },
    ];
    glBanners = [{ uid: "gl_1", jpBanner: { uid: "jp_51041" }, recruitmentGroup: { uid: "summer-limited" } }];
    jest.mocked(getAllHistoricalRecruitmentGroupsOrThrow).mockResolvedValue([
      {
        uid: "summer-limited",
        recruitmentType: "limited",
        startAt: START,
        endAt: END,
        recruitments: [
          {
            recruitmentType: "limited",
            pickup: true,
            rerun: false,
            since: START,
            until: END,
            studentName: "A",
            student: null,
            nameKey: unresolvedFeaturedNameKey("gl_1", 0, "A"),
          },
        ],
      },
    ] as never);

    const shown = (await readPageRecruitments(env, [page], new Map())).get("art-on-strings");
    const [group, forecast] = shown?.periods ?? [];

    // The confirmed group's own GL banner gives its name; the forecast part keeps the other banner's.
    expect(group?.kind === "group" && group.group.recruitments.map(({ studentName }) => studentName)).toEqual([
      "A",
      "목록 학생",
    ]);
    expect(forecast?.kind === "forecast" && forecast.recruitments.map(({ studentName }) => studentName)).toEqual([
      "마코토(수영복)",
      "シミコ(マジカル)",
    ]);
    // A group's student limit leaves its name out.
    expect(pageRecruitmentList(shown, ["10146"]).map(({ studentName }) => studentName)).toEqual([
      "목록 학생",
      "마코토(수영복)",
      "シミコ(マジカル)",
      "배포 학생",
    ]);
  });

  it("fails on a confirmed group that BAQL's group list lacks", async () => {
    glBanners = [{ uid: "gl_1", jpBanner: { uid: "jp_51041" }, recruitmentGroup: { uid: "summer-limited" } }];

    await expect(readPageRecruitments(env, [page], new Map())).rejects.toBeInstanceOf(
      MissingConfirmedRecruitmentGroupError,
    );
  });

  it("fails on a period that names a JP banner BAQL does not have", async () => {
    banners = [jpBanners[0]];

    await expect(readPageRecruitments(env, [page], new Map())).rejects.toBeInstanceOf(UnresolvedForecastPeriodError);
  });

  it("shows the group of the page's confirmed link row, with the row's list", async () => {
    jest
      .mocked(getPostgresRecruitmentGroupRows)
      .mockImplementation(recruitmentRowsFor([["art-on-strings", "group-a"]], { "art-on-strings:group-a": ["10155"] }));
    const group = { uid: "group-a", recruitmentType: "usual", startAt: START, endAt: END, recruitments: [] };

    const shown = (await readPageRecruitments(env, [page], new Map([["group-a", group as never]]))).get(
      "art-on-strings",
    );

    expect(shown?.periods.map((item) => (item.kind === "group" ? item.group.uid : `forecast ${item.rowId}`))).toEqual([
      "group-a",
    ]);
    expect(
      shown?.periods[0]?.kind === "group" && shown.periods[0].group.recruitments.map(({ student: s }) => s?.uid),
    ).toEqual(["10155"]);
  });

  it("reads no BAQL banner while no row is a forecast period, and hands the run's students out on a page without one", async () => {
    jest.mocked(getPostgresRecruitmentGroupRows).mockImplementation(recruitmentRowsFor([]));

    const shown = (await readPageRecruitments(env, [page], new Map())).get("art-on-strings");

    expect(shown?.periods).toEqual([]);
    // Without a period, the run's own dates.
    expect(shown?.handedOut).toEqual([
      expect.objectContaining({ since: START, until: END, student: expect.objectContaining({ uid: "16020" }) }),
    ]);
    expect(requests).toEqual(["PageContentRunStudents"]);
  });

  it("shows a handed-out student as 복각 on a rerun or permanent page and as 신규 on a first page", async () => {
    // The rerun and permanent pages of event 870, forecast runs of their own (BAQL has their JP schedules only).
    const rerunPage = { ...(page as object), uid: "art-on-strings-rerun", runType: "rerun" } as never;
    const permanentPage = { ...(page as object), uid: "art-on-strings-permanent", runType: "permanent" } as never;
    jest
      .mocked(getEventScheduleRows)
      .mockResolvedValue([
        eventRow,
        { ...eventRow, uid: "art-on-strings-rerun", runType: "rerun" },
        { ...eventRow, uid: "art-on-strings-permanent", runType: "permanent" },
      ]);
    jest.mocked(getEventContentsList).mockResolvedValue([
      {
        uid: "870",
        name: "예정 이벤트",
        schedules: [
          { region: "jp", runType: "first", startAt: "2026-07-01T02:00:00.000Z", endAt: null },
          { region: "jp", runType: "rerun", startAt: "2027-01-01T02:00:00.000Z", endAt: null },
          { region: "jp", runType: "permanent", startAt: "2027-06-01T02:00:00.000Z", endAt: null },
        ],
      },
    ] as never);
    jpRunStudents = [handedOutRow, { ...handedOutRow, runType: "rerun" }, { ...handedOutRow, runType: "permanent" }];

    const pages = await readPageRecruitments(env, [page, rerunPage, permanentPage], new Map());

    expect(
      ["art-on-strings", "art-on-strings-rerun", "art-on-strings-permanent"].map((uid) =>
        pages.get(uid)?.handedOut.map(({ student: s, rerun }) => [s?.uid, rerun]),
      ),
    ).toEqual([[["16020", false]], [["16020", true]], [["16020", true]]]);
  });

  it("reads the handed-out students in gl once BAQL has the run's Korean schedule", async () => {
    jest.mocked(getPostgresRecruitmentGroupRows).mockImplementation(recruitmentRowsFor([]));
    jest
      .mocked(getEventContentsList)
      .mockResolvedValue([
        { uid: "870", name: "이벤트", schedules: [{ region: "gl", runType: "first", startAt: START, endAt: END }] },
      ] as never);

    const shown = (await readPageRecruitments(env, [page], new Map())).get("art-on-strings");

    expect(jest.mocked(runQuery).mock.calls.map(([, variables]) => (variables as { region?: string }).region)).toEqual([
      "gl",
    ]);
    expect(shown?.handedOut).toEqual([]);
  });
});

describe("readStudentRecruitmentPages", () => {
  const page = (pickup: boolean) => [{ timelineContentUid: "art-on-strings", pickup }];

  it.each([
    ["a forecast featured student, as pickup", "10146", true],
    ["a student the forecast period lists as 픽업 외 모집 가능, as not pickup", "10155", false],
    ["a student the forecast run hands out (배포), as not pickup", "16020", false],
  ])("finds the forecast page of %s", async (_label, studentUid, pickup) => {
    await expect(readStudentRecruitmentPages(env, studentUid, [])).resolves.toEqual(page(pickup));
  });

  it("finds the forecast page of a select-banner candidate as pickup", async () => {
    // A candidate of a select JP banner (BAQL pickup false) is a pickup, as the event page shows it with the featured.
    banners = [
      {
        uid: "jp_51040",
        recruitmentType: "archive",
        featuredStudentNames: [],
        students: [{ studentUid: "10005", pickup: false, rerun: true, student: student("10005", "호시노") }],
      },
      jpBanners[1],
    ];

    await expect(readStudentRecruitmentPages(env, "10005", [])).resolves.toEqual(page(true));
  });

  it("finds the page of a period that a GL banner confirms into one of the student's groups, as pickup", async () => {
    glBanners = [{ uid: "gl_1", jpBanner: { uid: "jp_51041" }, recruitmentGroup: { uid: "summer-limited" } }];
    jest
      .mocked(getAllHistoricalRecruitmentGroupsOrThrow)
      .mockResolvedValue([
        { uid: "summer-limited", recruitmentType: "limited", startAt: START, endAt: END, recruitments: [] },
      ] as never);

    await expect(readStudentRecruitmentPages(env, "10147", ["summer-limited"])).resolves.toEqual(page(true));
  });

  it("finds the page that lists the student after a GL banner confirms every banner of the period, as not pickup", async () => {
    // The list then goes with the confirmed group (sdk), and the page has no forecast part left.
    glBanners = [
      { uid: "gl_1", jpBanner: { uid: "jp_51040" }, recruitmentGroup: { uid: "summer-limited" } },
      { uid: "gl_2", jpBanner: { uid: "jp_51041" }, recruitmentGroup: { uid: "summer-limited" } },
    ];
    jest
      .mocked(getAllHistoricalRecruitmentGroupsOrThrow)
      .mockResolvedValue([
        { uid: "summer-limited", recruitmentType: "limited", startAt: START, endAt: END, recruitments: [] },
      ] as never);

    await expect(readStudentRecruitmentPages(env, "10155", [])).resolves.toEqual(page(false));
  });

  it("finds the page whose confirmed run hands the student out (배포) as not pickup", async () => {
    // BAQL has the run's Korean schedule, so its handed-out students are read in gl.
    jest.mocked(getPostgresRecruitmentGroupRows).mockImplementation(recruitmentRowsFor([]));
    jest
      .mocked(getEventContentsList)
      .mockResolvedValue([
        { uid: "870", name: "이벤트", schedules: [{ region: "gl", runType: "first", startAt: START, endAt: END }] },
      ] as never);
    jest
      .mocked(runQuery)
      .mockResolvedValue({ data: { contentRunStudents: [{ ...handedOutRow, region: "gl" }] } } as never);

    await expect(readStudentRecruitmentPages(env, "16020", [])).resolves.toEqual(page(false));
  });

  it("returns a page with two roles once, as pickup when any role is", async () => {
    // 10146 is featured by the forecast banner and also handed out by the page's run.
    jpRunStudents = [
      handedOutRow,
      { ...handedOutRow, studentUid: "10146", student: student("10146", "마코토(수영복)") },
    ];

    await expect(readStudentRecruitmentPages(env, "10146", [])).resolves.toEqual(page(true));
  });

  it("finds no page for another student", async () => {
    await expect(readStudentRecruitmentPages(env, "10001", [])).resolves.toEqual([]);
  });
});

describe("readForecastReleaseDates", () => {
  it("dates the featured and handed-out students of forecasts, not the listed ones", async () => {
    const dates = await readForecastReleaseDates(env);

    expect(Object.fromEntries(dates)).toEqual({ "10146": START, "10147": START, "16020": START });
  });
});

describe("the pages of a BAQL group (C1 A)", () => {
  const linked = { uid: "linked-page", startAt: "2027-03-01T02:00:00.000Z" };

  beforeEach(() => {
    // GL banner gl_1 confirms JP banner jp_51041 of the page's period.
    glBanners = [{ uid: "gl_1", jpBanner: { uid: "jp_51041" }, recruitmentGroup: { uid: "summer-limited" } }];
  });

  it("gives a page the group of its confirmed link row, then the groups GL banners confirm from its periods", async () => {
    expect(pageRecruitmentGroupUids(await readRecruitmentGroupPageIndex(env), page)).toEqual(["summer-limited"]);

    jest
      .mocked(getPostgresRecruitmentGroupRows)
      .mockImplementation(recruitmentRowsFor([["art-on-strings", "older"]], {}, [period]));
    const index = await readRecruitmentGroupPageIndex(env);
    expect(pageRecruitmentGroupUids(index, page)).toEqual(["older", "summer-limited"]);
    expect(pageRecruitmentGroupUids(index, { uid: "other" })).toEqual([]);
  });

  it("gives a group the pages of its confirmed link rows and of the periods it confirms", async () => {
    jest
      .mocked(getPostgresRecruitmentGroupRows)
      .mockImplementation(recruitmentRowsFor([["linked-page", "summer-limited"]], {}, [period]));
    jest.mocked(getTimelineContentsByUids).mockResolvedValue([linked, page] as never);

    const contents = await getRecruitmentGroupTimelineContents(env, ["summer-limited", "unknown"]);

    expect([...contents.keys()]).toEqual(["summer-limited"]);
    expect(contents.get("summer-limited")?.map((content) => content.uid)).toEqual(["linked-page", "art-on-strings"]);
    expect(getTimelineContentsByUids).toHaveBeenCalledWith(env, ["linked-page", "art-on-strings"], { ctx: undefined });
  });

  it("finds a group the pages of its confirmed periods alone", async () => {
    const contents = await getRecruitmentGroupTimelineContents(env, ["summer-limited"]);

    expect(contents.get("summer-limited")?.map((content) => content.uid)).toEqual(["art-on-strings"]);
  });

  it("runs the simulator on a page whose period a group confirms, or whose forecast part has a type", async () => {
    expect(pageSimulationAvailable(await readRecruitmentGroupPageIndex(env), page)).toBe(true);

    glBanners = [];
    expect(pageSimulationAvailable(await readRecruitmentGroupPageIndex(env), page)).toBe(true);

    banners = jpBanners.map((banner, index) => ({ ...banner, recruitmentType: index === 0 ? "archive" : "encore" }));
    const untyped = await readRecruitmentGroupPageIndex(env);
    expect(pageSimulationAvailable(untyped, page)).toBe(false);
    expect(pageSimulationAvailable(untyped, { uid: "other" })).toBe(false);

    jest
      .mocked(getPostgresRecruitmentGroupRows)
      .mockImplementation(recruitmentRowsFor([["art-on-strings", "named"]], {}, [period]));
    expect(pageSimulationAvailable(await readRecruitmentGroupPageIndex(env), page)).toBe(true);
  });

  it("does not offer the simulator on a period with a featured student named only by name", async () => {
    // The page's period: the group gl_1 confirms, with a name.
    jest.mocked(getAllHistoricalRecruitmentGroups).mockResolvedValue([
      {
        uid: "summer-limited",
        recruitmentType: "limited",
        startAt: START,
        endAt: END,
        recruitments: [{ recruitmentType: "limited", pickup: true, rerun: false, studentName: "A", student: null }],
      },
    ] as never);
    await expect(readPageSimulationAvailability(env, page)).resolves.toBe("unresolved-students");

    jest.mocked(getAllHistoricalRecruitmentGroups).mockResolvedValue([
      {
        uid: "summer-limited",
        recruitmentType: "limited",
        startAt: START,
        endAt: END,
        recruitments: [
          { recruitmentType: "limited", pickup: true, rerun: false, studentName: "x", student: student("1", "x") },
        ],
      },
    ] as never);
    await expect(readPageSimulationAvailability(env, page)).resolves.toBe("available");

    // The forecast part: a name on a forecast banner, not on a confirmed one.
    glBanners = [];
    await expect(readPageSimulationAvailability(env, page)).resolves.toBe("available");
    banners = [jpBanners[0], { ...jpBanners[1], featuredStudentNames: ["A"] }];
    await expect(readPageSimulationAvailability(env, page)).resolves.toBe("unresolved-students");
  });

  it("reads the availability of several contents with one read of BAQL's groups", async () => {
    jest.mocked(getAllHistoricalRecruitmentGroups).mockClear();
    jest.mocked(getAllHistoricalRecruitmentGroups).mockResolvedValue([
      {
        uid: "summer-limited",
        recruitmentType: "limited",
        startAt: START,
        endAt: END,
        recruitments: [{ recruitmentType: "limited", pickup: true, rerun: false, studentName: "A", student: null }],
      },
    ] as never);

    const availabilities = await readPageSimulationAvailabilities(env, [page, { uid: "other-1" }, { uid: "other-2" }]);

    expect([...availabilities]).toEqual([
      ["art-on-strings", "unresolved-students"],
      ["other-1", "none"],
      ["other-2", "none"],
    ]);
    expect(getAllHistoricalRecruitmentGroups).toHaveBeenCalledTimes(1);
  });

  it("does not read BAQL's groups when the index alone decides every content", async () => {
    jest.mocked(getAllHistoricalRecruitmentGroups).mockClear();

    const availabilities = await readPageSimulationAvailabilities(env, [{ uid: "other-1" }, { uid: "other-2" }]);

    expect([...availabilities.values()]).toEqual(["none", "none"]);
    expect(getAllHistoricalRecruitmentGroups).not.toHaveBeenCalled();
  });

  it("takes the simulator's period from the page's first period when it can run", () => {
    const forecast = (recruitmentType?: RecruitmentTypeEnum) => ({
      kind: "forecast" as const,
      rowId: 40,
      period: { startAt: START, endAt: END, ...(recruitmentType ? { recruitmentType } : {}) },
      recruitments: [],
    });
    expect(
      pageSimulationPeriod({
        timelineContentUid: "p",
        periods: [forecast(RecruitmentTypeEnum.Limited)],
        handedOut: [],
      }),
    ).toEqual(forecast(RecruitmentTypeEnum.Limited));
    expect(pageSimulationPeriod({ timelineContentUid: "p", periods: [forecast()], handedOut: [] })).toBeNull();
    expect(pageSimulationPeriod({ timelineContentUid: "p", periods: [], handedOut: [] })).toBeNull();
    expect(pageSimulationPeriod(undefined)).toBeNull();
  });
});

describe("readShownRecruitmentGroups", () => {
  it("hands a page's students out once, with its earliest forecast period", async () => {
    const later = {
      ...period,
      id: 41,
      startAt: "2027-03-23T02:00:00.000Z",
      jpRecruitmentBannerUids: ["jp_51041"],
      nonPickupStudentUids: null,
    };
    jest
      .mocked(getPostgresRecruitmentGroupRows)
      .mockImplementation(recruitmentRowsFor([], {}, [later, { ...period, jpRecruitmentBannerUids: ["jp_51040"] }]));

    const { forecasts } = await readShownRecruitmentGroups(env, []);

    expect(forecasts.map(({ rowId, recruitments }) => [rowId, recruitments.map(({ student: s }) => s?.uid)])).toEqual([
      [40, ["10146", "10155", "16020"]],
      [41, ["10147"]],
    ]);
  });

  it("hands a page's students out once, with the first of the groups GL banners confirm from its periods", async () => {
    const second = { ...period, id: 41, jpRecruitmentBannerUids: ["jp_51041"], nonPickupStudentUids: null };
    jest
      .mocked(getPostgresRecruitmentGroupRows)
      .mockImplementation(recruitmentRowsFor([], {}, [{ ...period, jpRecruitmentBannerUids: ["jp_51040"] }, second]));
    glBanners = [
      { uid: "gl_1", jpBanner: { uid: "jp_51040" }, recruitmentGroup: { uid: "first-group" } },
      { uid: "gl_2", jpBanner: { uid: "jp_51041" }, recruitmentGroup: { uid: "second-group" } },
    ];
    const group = (uid: string) => ({ uid, recruitmentType: "limited", startAt: START, endAt: END, recruitments: [] });
    jest
      .mocked(getAllHistoricalRecruitmentGroupsOrThrow)
      .mockResolvedValue([group("first-group"), group("second-group")] as never);

    const { groups, forecasts } = await readShownRecruitmentGroups(env, [
      group("first-group"),
      group("second-group"),
    ] as never);

    expect(groups.map(({ group: shown }) => [shown.uid, shown.recruitments.map(({ student: s }) => s?.uid)])).toEqual([
      ["first-group", ["10155", "16020"]],
      ["second-group", []],
    ]);
    expect(forecasts).toEqual([]);
  });

  it("lists a forecast period with its page's handed-out students while the page shows no BAQL group", async () => {
    const { groups, forecasts } = await readShownRecruitmentGroups(env, []);

    expect(groups).toEqual([]);
    expect(forecasts).toEqual([
      {
        rowId: 40,
        timelineContentUid: "art-on-strings",
        period: { startAt: START, endAt: END, recruitmentType: "limited" },
        recruitments: [
          expect.objectContaining({ student: expect.objectContaining({ uid: "10146" }) }),
          expect.objectContaining({ student: expect.objectContaining({ uid: "10147" }) }),
          expect.objectContaining({ student: expect.objectContaining({ uid: "10155" }) }),
          expect.objectContaining({ recruitmentType: "given", student: expect.objectContaining({ uid: "16020" }) }),
        ],
      },
    ]);
  });
});
