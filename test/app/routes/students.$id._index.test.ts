import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetActiveSensei = jest.fn<(env: Env, request: Request) => Promise<{ id: number } | null>>();
const mockGetStudentDetailData = jest.fn<(env: Env, uid: string) => Promise<unknown>>();
const mockGetRecruitedStudents = jest.fn<(env: Env, senseiId: number) => Promise<unknown[]>>();
const mockGetRelationshipLevels =
  jest.fn<(env: Env, senseiId: number, studentIds: readonly string[]) => Promise<unknown[]>>();
const mockGetStudentStateWriteMode = jest.fn<(env: Env) => Promise<"legacy" | "nullable">>();
const mockGetAllRaidSchedules = jest.fn<(env: Env) => Promise<unknown[]>>();
const mockGetStudentGradingsByStudentWithUsers =
  jest.fn<(env: Env, studentUid: string, includeTags: boolean, viewerUserId?: number) => Promise<unknown[]>>();
const mockGetTagCountsByStudent = jest.fn<(env: Env, studentUid: string) => Promise<unknown[]>>();
const mockGetTimelineContentsByRecruitmentGroupUids =
  jest.fn<(env: Env, recruitmentGroupUids: string[], options: { ctx?: unknown }) => Promise<unknown[]>>();
const mockGetStudentDetailContent =
  jest.fn<
    (
      env: Env,
      studentUid: string,
      options: { ctx?: unknown },
    ) => Promise<{
      publishedSummary: { summary: string; publishedAt: string } | null;
      publishedSummaryError: unknown | null;
      knowledgeEntries: Array<{ title: string; aliases: string[]; body: string }>;
      knowledgeLookupStatus: "available" | "failed";
      knowledgeLookupError: unknown | null;
    }>
  >();
const mockGetRowsListingStudent =
  jest.fn<
    (
      env: Env,
      studentUid: string,
      options: { ctx?: unknown },
    ) => Promise<
      Array<{
        id: number;
        timelineContentUid: string;
        recruitmentGroupUid: string;
        nonPickupStudentUids: string[] | null;
      }>
    >
  >();
const mockReadStudentRecruitmentPageUids = jest.fn<
  (env: Env, studentUid: string, groupUids: readonly string[], options: { ctx?: unknown }) => Promise<string[]>
>(async () => []);
const mockGetTimelineContentsByUids = jest.fn<
  (env: Env, uids: string[], options: { ctx?: unknown }) => Promise<unknown[]>
>(async () => []);
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
const mockGetEventContentsList = jest.fn<(env: Env) => Promise<unknown[]>>(async () => []);

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: mockGetActiveSensei,
}));

jest.mock("~/models/student", () => ({
  getStudentDetailData: mockGetStudentDetailData,
}));

jest.mock("~/models/recruited-student", () => ({
  getRecruitedStudents: mockGetRecruitedStudents,
}));

jest.mock("~/models/relationship-level", () => ({
  getRelationshipLevels: mockGetRelationshipLevels,
  getStudentStateWriteMode: mockGetStudentStateWriteMode,
}));

jest.mock("~/models/raid", () => ({
  getAllRaidSchedules: mockGetAllRaidSchedules,
}));

jest.mock("~/models/student-grading.server", () => ({
  getStudentGradingsByStudentWithUsers: mockGetStudentGradingsByStudentWithUsers,
}));

jest.mock("~/models/student-grading-tag.server", () => ({
  getTagCountsByStudent: mockGetTagCountsByStudent,
}));

jest.mock("~/models/timeline-content.server", () => ({
  getTimelineContentsByRecruitmentGroupUids: mockGetTimelineContentsByRecruitmentGroupUids,
  getTimelineContentsByUids: mockGetTimelineContentsByUids,
  // No raid row has a forecast season, so the Korean-server season list is BAQL's gl list.
  getAllRaidRows: jest.fn(async () => []),
}));

jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({
  getPostgresConfirmedRecruitmentGroupRowsListingStudent: mockGetRowsListingStudent,
}));

jest.mock("~/models/recruitment-pages.server", () => ({
  readStudentRecruitmentPageUids: mockReadStudentRecruitmentPageUids,
}));

jest.mock("~/views/student-detail-content.server", () => ({
  getStudentDetailContent: mockGetStudentDetailContent,
}));

jest.mock("~/models/event-content", () => ({
  getEventContentsList: mockGetEventContentsList,
}));

jest.mock("~/lib/observability.server", () => ({
  getLogger: () => logger,
}));

import { loader } from "~/routes/students.$id._index";

const env = {} as Env;

function createLoaderArgs() {
  return {
    params: { id: "student-a" },
    context: { cloudflare: { env, ctx: undefined } },
    request: new Request("https://mollulog.test/students/student-a"),
  } as never;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetActiveSensei.mockResolvedValue({ id: 1 });
  mockGetStudentDetailData.mockResolvedValue({
    studentCatalog: {},
    student: {
      uid: "student-a",
      released: true,
      studentVariant: { primaryStudent: { uid: "student-a", recruitments: [] } },
      character: { studentVariants: [{ primaryStudent: { uid: "student-a" } }] },
    },
  });
  mockGetRecruitedStudents.mockResolvedValue([]);
  mockGetRelationshipLevels.mockResolvedValue([]);
  mockGetStudentStateWriteMode.mockResolvedValue("legacy");
  mockGetAllRaidSchedules.mockResolvedValue([]);
  mockGetStudentGradingsByStudentWithUsers.mockResolvedValue([]);
  mockGetTagCountsByStudent.mockResolvedValue([]);
  mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([]);
  mockGetRowsListingStudent.mockResolvedValue([]);
  mockGetStudentDetailContent.mockResolvedValue({
    publishedSummary: null,
    publishedSummaryError: null,
    knowledgeEntries: [],
    knowledgeLookupStatus: "available",
    knowledgeLookupError: null,
  });
});

describe("student detail loader for a multiclass form", () => {
  it("reads recruitments and gradings of the primary form on a non-primary form page", async () => {
    mockGetStudentDetailData.mockResolvedValueOnce({
      studentCatalog: {},
      student: {
        uid: "form-2",
        name: "폼 2",
        released: true,
        studentVariant: {
          primaryStudent: {
            uid: "form-1",
            recruitments: [{ pickup: true, recruitmentType: "usual", recruitmentGroup: { uid: "group-1" } }],
          },
        },
        character: { studentVariants: [{ primaryStudent: { uid: "form-1" } }] },
      },
    });
    mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValueOnce([
      {
        uid: "pickup-1",
        name: "픽업",
        startAt: "2026-10-13T02:00:00.000Z",
        endAt: "2026-10-27T02:00:00.000Z",
        imageUrl: null,
        recruitmentGroupUid: "group-1",
        recruitmentStudentUids: ["form-1"],
      },
    ]);

    const result = await loader({
      params: { id: "form-2" },
      context: { cloudflare: { env, ctx: undefined } },
      request: new Request("https://mollulog.test/students/form-2"),
    } as never);

    expect(mockGetTimelineContentsByRecruitmentGroupUids).toHaveBeenCalledWith(env, ["group-1"], { ctx: undefined });
    expect(result.recruitments.map(({ uid }) => uid)).toEqual(["pickup-1"]);
    expect(mockGetTagCountsByStudent).toHaveBeenCalledWith(env, "form-1");
    expect(mockGetStudentGradingsByStudentWithUsers).toHaveBeenCalledWith(env, "form-1", true, 1);
  });
});

describe("student detail loader published summary", () => {
  it("preserves an unset relationship rank as null in the detail loader state", async () => {
    mockGetRelationshipLevels.mockResolvedValueOnce([
      { studentId: "student-a", currentLevel: null, currentExp: null, targetLevel: null, items: {} },
    ] as never);

    const result = await loader(createLoaderArgs());

    expect(result.myRelationshipLevels).toEqual({ "student-a": null });
  });

  it("logs the read failure and omits the AI summary instead of failing the loader", async () => {
    const failure = new Error("Hyperdrive unavailable");
    mockGetStudentDetailContent.mockResolvedValueOnce({
      publishedSummary: null,
      publishedSummaryError: failure,
      knowledgeEntries: [],
      knowledgeLookupStatus: "available",
      knowledgeLookupError: null,
    });

    const result = await loader(createLoaderArgs());

    expect(result.publishedSummary).toBeNull();
    expect(logger.error).toHaveBeenCalledWith(
      "Failed to load published student summary",
      failure,
      expect.objectContaining({ studentUid: "student-a" }),
    );
  });

  it("omits the AI summary when no revision is published", async () => {
    mockGetStudentDetailContent.mockResolvedValueOnce({
      publishedSummary: null,
      publishedSummaryError: null,
      knowledgeEntries: [],
      knowledgeLookupStatus: "available",
      knowledgeLookupError: null,
    });

    const result = await loader(createLoaderArgs());

    expect(result.publishedSummary).toBeNull();
    expect(result.knowledgeLookupStatus).toBe("available");
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("passes the published summary through to the loader data", async () => {
    const published = {
      summary: "게릴라 유닛 운영이 뛰어난 학생이에요",
      publishedAt: "2026-09-18T09:00:00.000Z",
    };
    const knowledgeEntries = [{ title: "공포", aliases: ["공포"], body: "행동을 막는 상태 효과예요." }];
    mockGetStudentDetailContent.mockResolvedValueOnce({
      publishedSummary: published,
      publishedSummaryError: null,
      knowledgeEntries,
      knowledgeLookupStatus: "available",
      knowledgeLookupError: null,
    });

    const result = await loader(createLoaderArgs());

    expect(result.publishedSummary).toEqual(published);
    expect(result.knowledgeEntries).toEqual(knowledgeEntries);
    expect(mockGetStudentDetailContent).toHaveBeenCalledWith(env, "student-a", { ctx: undefined });
  });

  it("keeps the page and student text while exposing a distinct glossary read failure", async () => {
    const failure = new Error("database details stay server-side");
    mockGetStudentDetailContent.mockResolvedValueOnce({
      publishedSummary: null,
      publishedSummaryError: null,
      knowledgeEntries: [],
      knowledgeLookupStatus: "failed",
      knowledgeLookupError: failure,
    });

    const result = await loader(createLoaderArgs());

    expect(result.student.uid).toBe("student-a");
    expect(result.knowledgeEntries).toEqual([]);
    expect(result.knowledgeLookupStatus).toBe("failed");
    expect(JSON.stringify(result)).not.toContain("database details stay server-side");
    expect(logger.error).toHaveBeenCalledWith(
      "Failed to load published knowledge terms",
      failure,
      expect.objectContaining({ studentUid: "student-a" }),
    );
  });
});

describe("student detail loader 모집 일정 of a 픽업 외 모집 가능 student", () => {
  // 케이 (10135) as BAQL lists it on 2026-11-30: featured by 5th-fes, and a pool-only recruitment of 5-5th-fes, whose
  // MolluLog row 71 lists 케이.
  const featured = { pickup: true, recruitmentType: "fes", recruitmentGroup: { uid: "5th-fes" } };
  const baqlPoolOnly = { pickup: false, recruitmentType: "fes", recruitmentGroup: { uid: "5-5th-fes" } };
  const contents = [
    {
      uid: "5th-fes",
      name: "페스 모집",
      startAt: "2026-06-09T02:00:00.000Z",
      endAt: "2026-06-16T02:00:00.000Z",
      imageUrl: null,
      recruitmentGroupUid: "5th-fes",
      recruitmentStudentUids: null,
    },
    {
      uid: "5-5th-fes",
      name: "페스 모집",
      startAt: "2026-11-24T02:00:00.000Z",
      endAt: "2026-12-01T02:00:00.000Z",
      imageUrl: null,
      recruitmentGroupUid: "5-5th-fes",
      recruitmentStudentUids: null,
    },
  ];

  function student(recruitments: unknown[]) {
    return {
      studentCatalog: {},
      student: {
        uid: "10135",
        name: "케이",
        released: true,
        studentVariant: { primaryStudent: { uid: "10135", recruitments } },
        character: { studentVariants: [{ primaryStudent: { uid: "10135" } }] },
      },
    };
  }

  it.each([
    ["present", [featured, baqlPoolOnly]],
    ["absent", [featured]],
  ])("lists the content whose row lists the student, and no other pool-only group (BAQL's row %s)", async (_, recruitments) => {
    mockGetStudentDetailData.mockResolvedValueOnce(student(recruitments));
    mockGetRowsListingStudent.mockResolvedValueOnce([
      { id: 71, timelineContentUid: "5-5th-fes", recruitmentGroupUid: "5-5th-fes", nonPickupStudentUids: ["10135"] },
    ]);
    mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValueOnce(contents);

    const result = await loader(createLoaderArgs());

    expect(mockGetRowsListingStudent).toHaveBeenCalledWith(env, "10135", { ctx: undefined });
    expect(mockGetTimelineContentsByRecruitmentGroupUids).toHaveBeenCalledWith(env, ["5th-fes", "5-5th-fes"], {
      ctx: undefined,
    });
    expect(result.recruitments.map(({ uid }) => uid)).toEqual(["5th-fes", "5-5th-fes"]);
  });

  it("does not list a group from BAQL's pool-only row when no row lists the student", async () => {
    mockGetStudentDetailData.mockResolvedValueOnce(student([featured, baqlPoolOnly]));
    mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValueOnce([contents[0]]);

    const result = await loader(createLoaderArgs());

    expect(mockGetTimelineContentsByRecruitmentGroupUids).toHaveBeenCalledWith(env, ["5th-fes"], { ctx: undefined });
    expect(result.recruitments.map(({ uid }) => uid)).toEqual(["5th-fes"]);
  });

  it("lists the pages of forecast periods and handed-out runs, and leaves BAQL's given recruitments out", async () => {
    const given = { pickup: true, recruitmentType: "given", recruitmentGroup: { uid: "given-group" } };
    const forecastPage = {
      uid: "art-on-strings",
      name: "예정 이벤트",
      startAt: "2027-03-09T02:00:00.000Z",
      endAt: "2027-03-23T02:00:00.000Z",
      imageUrl: null,
      recruitmentGroupUid: null,
      recruitmentStudentUids: null,
    };
    mockGetStudentDetailData.mockResolvedValueOnce(student([featured, given]));
    mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValueOnce([contents[0]]);
    mockReadStudentRecruitmentPageUids.mockResolvedValueOnce(["art-on-strings"]);
    mockGetTimelineContentsByUids.mockResolvedValueOnce([forecastPage]);

    const result = await loader(createLoaderArgs());

    expect(mockReadStudentRecruitmentPageUids).toHaveBeenCalledWith(env, "10135", ["5th-fes"], { ctx: undefined });
    expect(mockGetTimelineContentsByRecruitmentGroupUids).toHaveBeenCalledWith(env, ["5th-fes"], { ctx: undefined });
    expect(mockGetTimelineContentsByUids).toHaveBeenCalledWith(env, ["art-on-strings"], { ctx: undefined });
    expect(result.recruitments.map(({ uid }) => uid)).toEqual(["5th-fes", "art-on-strings"]);
  });

  it("shows a page that points at BAQL content with the rule's dates, not the stored ones", async () => {
    // The stored row was entered as a forecast; BAQL's GL schedule of the run opens 90 minutes later and ends a day later.
    const linked = {
      ...contents[0],
      uid: "5th-fes-event",
      contentType: "event",
      contentUid: "860",
      runType: "first",
      endless: false,
      confirmed: false,
    };
    mockGetStudentDetailData.mockResolvedValueOnce(student([featured]));
    mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValueOnce([linked]);
    mockGetEventContentsList.mockResolvedValueOnce([
      {
        uid: "860",
        schedules: [
          { region: "jp", runType: "first", startAt: "2025-12-09T03:00:00.000Z", endAt: "2025-12-23T03:00:00.000Z" },
          { region: "gl", runType: "first", startAt: "2026-06-09T03:30:00.000Z", endAt: "2026-06-17T03:00:00.000Z" },
        ],
      },
    ]);

    const result = await loader(createLoaderArgs());

    expect(mockGetEventContentsList).toHaveBeenCalledTimes(1);
    expect(result.recruitments).toEqual([
      expect.objectContaining({
        uid: "5th-fes-event",
        since: "2026-06-09T03:30:00.000Z",
        until: "2026-06-17T03:00:00.000Z",
      }),
    ]);
  });

  it("fails the page when the rows cannot be read", async () => {
    mockGetStudentDetailData.mockResolvedValueOnce(student([featured]));
    mockGetRowsListingStudent.mockRejectedValueOnce(new Error("database unavailable"));

    await expect(loader(createLoaderArgs())).rejects.toThrow("database unavailable");
  });
});
