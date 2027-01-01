import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetActiveSensei = jest.fn<(env: Env, request: Request) => Promise<{ id: number } | null>>();
const mockGetStudentDetailData = jest.fn<(env: Env, uid: string) => Promise<unknown>>();
const mockGetRecruitedStudents = jest.fn<(env: Env, senseiId: number) => Promise<unknown[]>>();
const mockGetStudentRelationshipStoryRows = jest.fn<(uid: string, read: unknown) => Promise<unknown>>();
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
const mockReadStudentRecruitmentPages = jest.fn<
  (
    env: Env,
    studentUid: string,
    groupUids: readonly string[],
    options: { ctx?: unknown },
  ) => Promise<Array<{ timelineContentUid: string; pickup: boolean }>>
>(async () => []);
const mockGetTimelineContentsByUids = jest.fn<
  (env: Env, uids: string[], options: { ctx?: unknown }) => Promise<unknown[]>
>(async () => []);
const mockGetStudentRecruitmentGroupUids = jest.fn<(env: Env, studentUid: string) => Promise<string[]>>(async () => []);
const mockGetStudentSkillStepMaterials =
  jest.fn<(env: Env, studentUid: string, exSkillMaxLevel: number | null) => Promise<unknown>>();
const mockGetStudentDeepCounsel = jest.fn<(uid: string, language: string, read: unknown) => Promise<unknown>>();
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
const mockGetEventContentsList = jest.fn<(env: Env) => Promise<unknown[]>>(async () => []);

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: mockGetActiveSensei,
}));

jest.mock("~/models/student", () => ({
  getStudentDetailData: mockGetStudentDetailData,
  getStudentRelationshipStoryRows: mockGetStudentRelationshipStoryRows,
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
  readStudentRecruitmentPages: mockReadStudentRecruitmentPages,
}));

jest.mock("~/models/recruitment", () => ({
  getStudentRecruitmentGroupUids: mockGetStudentRecruitmentGroupUids,
}));

jest.mock("~/views/student-detail-content.server", () => ({
  getStudentDetailContent: mockGetStudentDetailContent,
}));

jest.mock("~/models/event-content", () => ({
  getEventContentsList: mockGetEventContentsList,
}));

jest.mock("~/models/growth-resource", () => ({
  getStudentSkillStepMaterials: mockGetStudentSkillStepMaterials,
}));

jest.mock("~/models/student-deep-counsel", () => ({ getStudentDeepCounsel: mockGetStudentDeepCounsel }));

const mockGetTranslatedStudentDetailTexts = jest.fn<() => Promise<unknown>>();
jest.mock("~/models/student-translation.server", () => ({
  getTranslatedStudentDetailTexts: mockGetTranslatedStudentDetailTexts,
  getTranslatedStudentRelationshipStoryRows: jest.fn(async () => []),
}));

const mockLoadTranslatedResourceNaming =
  jest.fn<
    (env: Env, language: string, onError: (error: unknown) => void) => Promise<(resource: { uid: string }) => unknown>
  >();
jest.mock("~/views/planner-names", () => ({ loadTranslatedResourceNaming: mockLoadTranslatedResourceNaming }));

const mockContentNamer = jest.fn<() => Promise<(row: unknown) => string[]>>();
jest.mock("~/models/content-namer", () => ({
  createNameReader: () => ({ namer: mockContentNamer }),
}));

const mockLoadRaidBossNaming = jest.fn<(onError: (error: unknown) => void) => void>();
jest.mock("~/views/raid-names", () => ({
  loadRaidBossNamingOrUnavailable: async (_env: Env, _language: string, onError: (error: unknown) => void) => {
    mockLoadRaidBossNaming(onError);
    return (raid: unknown) => raid;
  },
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
      skills: [],
      studentVariant: { primaryStudent: { uid: "student-a" } },
      character: { studentVariants: [{ primaryStudent: { uid: "student-a" } }] },
    },
  });
  mockGetStudentRelationshipStoryRows.mockResolvedValue([]);
  mockGetRecruitedStudents.mockResolvedValue([]);
  mockGetRelationshipLevels.mockResolvedValue([]);
  mockGetStudentStateWriteMode.mockResolvedValue("legacy");
  mockGetAllRaidSchedules.mockResolvedValue([]);
  mockGetStudentGradingsByStudentWithUsers.mockResolvedValue([]);
  mockGetTagCountsByStudent.mockResolvedValue([]);
  mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([]);
  mockGetRowsListingStudent.mockResolvedValue([]);
  mockGetStudentSkillStepMaterials.mockResolvedValue({});
  mockGetStudentDeepCounsel.mockResolvedValue(null);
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
        skills: [],
        studentVariant: {
          primaryStudent: { uid: "form-1" },
        },
        character: { studentVariants: [{ primaryStudent: { uid: "form-1" } }] },
      },
    });
    mockGetStudentRecruitmentGroupUids.mockResolvedValueOnce(["group-1"]);
    mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValueOnce([
      {
        uid: "pickup-1",
        name: "픽업",
        startAt: "2026-10-13T02:00:00.000Z",
        endAt: "2026-10-27T02:00:00.000Z",
        imageUrl: null,
        recruitmentGroupUid: "group-1",
        recruitmentGroupStudentUids: ["form-1"],
      },
    ]);

    const result = await loader({
      params: { id: "form-2" },
      context: { cloudflare: { env, ctx: undefined } },
      request: new Request("https://mollulog.test/students/form-2"),
    } as never);

    expect(mockGetStudentRecruitmentGroupUids).toHaveBeenCalledWith(env, "form-1");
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
  // 케이 (10135): a student of a GL banner of 5th-fes, and listed by MolluLog's row 71 of 5-5th-fes.
  const contents = [
    {
      uid: "5th-fes",
      name: "페스 모집",
      startAt: "2026-06-09T02:00:00.000Z",
      endAt: "2026-06-16T02:00:00.000Z",
      imageUrl: null,
      recruitmentGroupUid: "5th-fes",
      recruitmentGroupStudentUids: null,
    },
    {
      uid: "5-5th-fes",
      name: "페스 모집",
      startAt: "2026-11-24T02:00:00.000Z",
      endAt: "2026-12-01T02:00:00.000Z",
      imageUrl: null,
      recruitmentGroupUid: "5-5th-fes",
      recruitmentGroupStudentUids: null,
    },
  ];

  beforeEach(() => {
    mockGetStudentDetailData.mockResolvedValue({
      studentCatalog: {},
      student: {
        uid: "10135",
        name: "케이",
        released: true,
        skills: [],
        studentVariant: { primaryStudent: { uid: "10135" } },
        character: { studentVariants: [{ primaryStudent: { uid: "10135" } }] },
      },
    });
    mockGetStudentRecruitmentGroupUids.mockResolvedValue(["5th-fes"]);
  });

  it("lists the pages of the student's GL banner groups and of the rows that list it", async () => {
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
    // Featured by its GL banner on 5th-fes, only listed as 픽업 외 모집 가능 on 5-5th-fes.
    expect(result.recruitments.map(({ uid, pickup }) => [uid, pickup])).toEqual([
      ["5th-fes", true],
      ["5-5th-fes", false],
    ]);
  });

  it("lists only the pages of the student's GL banner groups when no row lists the student", async () => {
    mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValueOnce([contents[0]]);

    const result = await loader(createLoaderArgs());

    expect(mockGetTimelineContentsByRecruitmentGroupUids).toHaveBeenCalledWith(env, ["5th-fes"], { ctx: undefined });
    expect(result.recruitments.map(({ uid }) => uid)).toEqual(["5th-fes"]);
  });

  it("lists the pages of forecast periods and handed-out runs", async () => {
    const forecastPage = {
      uid: "art-on-strings",
      name: "예정 이벤트",
      startAt: "2027-03-09T02:00:00.000Z",
      endAt: "2027-03-23T02:00:00.000Z",
      imageUrl: null,
      contentType: "event",
      recruitmentGroupUid: null,
      recruitmentGroupStudentUids: null,
    };
    mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValueOnce([contents[0]]);
    mockReadStudentRecruitmentPages.mockResolvedValueOnce([{ timelineContentUid: "art-on-strings", pickup: true }]);
    mockGetTimelineContentsByUids.mockResolvedValueOnce([forecastPage]);

    const result = await loader(createLoaderArgs());

    expect(mockReadStudentRecruitmentPages).toHaveBeenCalledWith(env, "10135", ["5th-fes"], { ctx: undefined });
    expect(mockGetTimelineContentsByRecruitmentGroupUids).toHaveBeenCalledWith(env, ["5th-fes"], { ctx: undefined });
    expect(mockGetTimelineContentsByUids).toHaveBeenCalledWith(env, ["art-on-strings"], { ctx: undefined });
    expect(result.recruitments.map(({ uid }) => uid)).toEqual(["5th-fes", "art-on-strings"]);
    // The forecast page features the student, and its content type picks the icon of a row without an image.
    expect(result.recruitments[1]).toEqual(
      expect.objectContaining({ uid: "art-on-strings", pickup: true, contentType: "event" }),
    );
  });

  it("passes whether each page is endless, so 모집 일정 does not read an endless page's timeline end as its end", async () => {
    // 호시노 "아카이브 모집" (archive-pickup-1) is endless, with a timeline end of 2025-09-30.
    const archive = {
      ...contents[0],
      uid: "archive-pickup-1",
      name: "아카이브 모집",
      startAt: "2025-09-23T02:00:00.000Z",
      endAt: "2025-09-30T02:00:00.000Z",
      endless: true,
    };
    mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValueOnce([{ ...contents[0], endless: false }, archive]);

    const result = await loader(createLoaderArgs());

    expect(result.recruitments).toEqual([
      expect.objectContaining({ uid: "5th-fes", until: "2026-06-16T02:00:00.000Z", endless: false }),
      expect.objectContaining({ uid: "archive-pickup-1", until: "2025-09-30T02:00:00.000Z", endless: true }),
    ]);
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
    mockGetRowsListingStudent.mockRejectedValueOnce(new Error("database unavailable"));

    await expect(loader(createLoaderArgs())).rejects.toThrow("database unavailable");
  });
});

describe("student detail loader 인연 스토리", () => {
  function withStudent(released: boolean) {
    mockGetStudentDetailData.mockResolvedValueOnce({
      studentCatalog: {},
      student: {
        uid: "student-a",
        released,
        skills: [],
        studentVariant: { primaryStudent: { uid: "student-a" } },
        character: { studentVariants: [{ primaryStudent: { uid: "student-a" } }] },
      },
    });
  }
  const row = (uid: string, episode: number, title: string | null) => ({
    uid,
    episode,
    favorRank: episode * 5,
    pyroxeneAmount: 40,
    memoryLobby: false,
    title,
  });

  it("returns the JP episodes in BAQL's order", async () => {
    withStudent(true);
    mockGetStudentRelationshipStoryRows.mockResolvedValueOnce([row("jp-1", 1, "첫 화"), row("jp-2", 2, "둘째 화")]);

    const result = await loader(createLoaderArgs());

    expect(mockGetStudentRelationshipStoryRows).toHaveBeenCalledWith("student-a", expect.any(Function));
    expect(result.relationshipStoriesStatus).toBe("available");
    expect(result.relationshipStories).toEqual([
      { uid: "jp-1", episode: 1, title: "첫 화", favorRank: 5, pyroxeneAmount: 40, memoryLobby: false },
      { uid: "jp-2", episode: 2, title: "둘째 화", favorRank: 10, pyroxeneAmount: 40, memoryLobby: false },
    ]);
  });

  it("lists the episodes of a student not released on the Korean server the same way, with no mark", async () => {
    withStudent(false);
    mockGetStudentRelationshipStoryRows.mockResolvedValueOnce([row("jp-1", 1, "첫 화")]);

    const result = await loader(createLoaderArgs());

    expect(result.relationshipStoriesStatus).toBe("available");
    expect(result.relationshipStories).toEqual([
      { uid: "jp-1", episode: 1, title: "첫 화", favorRank: 5, pyroxeneAmount: 40, memoryLobby: false },
    ]);
  });

  it.each([
    [
      "a GraphQL error",
      () => Promise.reject(new Error("Field 'relationshipStories' doesn't exist on type 'StudentVariant'")),
    ],
    ["a transport failure", () => Promise.reject(new TypeError("fetch failed"))],
    ["a timeout", () => Promise.reject(new DOMException("The operation timed out.", "TimeoutError"))],
    ["no student where StudentDetail returned one", () => Promise.resolve(null)],
    ["an episode without a Korean title", () => Promise.resolve([row("jp-1", 1, null)])],
    ["an episode with a blank Korean title", () => Promise.resolve([row("jp-1", 1, " ")])],
  ])("keeps the page and marks only the stories failed on %s", async (_, read) => {
    withStudent(true);
    mockGetStudentRelationshipStoryRows.mockImplementationOnce(read);

    const result = await loader(createLoaderArgs());

    expect(result.relationshipStoriesStatus).toBe("failed");
    expect(result.relationshipStories).toBeNull();
    expect(result.student.uid).toBe("student-a");
    expect(logger.error).toHaveBeenCalledWith("Failed to load student relationship stories", expect.anything());
  });

  it("reports the stories available with their list when the read succeeds", async () => {
    withStudent(true);

    const result = await loader(createLoaderArgs());

    expect(result.relationshipStoriesStatus).toBe("available");
    expect(result.relationshipStories).toEqual([]);
  });

  it("starts the page's other reads while the story read is still pending", async () => {
    withStudent(true);
    let resolveStories: (value: unknown) => void = () => {};
    mockGetStudentRelationshipStoryRows.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStories = resolve;
        }),
    );

    const pending = loader(createLoaderArgs());
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));

    expect(mockGetStudentDetailContent).toHaveBeenCalled();
    expect(mockGetStudentGradingsByStudentWithUsers).toHaveBeenCalled();
    expect(mockGetTagCountsByStudent).toHaveBeenCalled();

    resolveStories([]);
    await expect(pending).resolves.toMatchObject({ relationshipStoriesStatus: "available", relationshipStories: [] });
  });

  it("returns 404 without an unhandled rejection when the story read fails before an absent student resolves", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on("unhandledRejection", onUnhandled);
    try {
      let resolveDetail: (value: unknown) => void = () => {};
      mockGetStudentDetailData.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveDetail = resolve;
          }),
      );
      mockGetStudentRelationshipStoryRows.mockRejectedValueOnce(new Error("story read failed"));

      const pending = loader(createLoaderArgs());
      // Let the story read reject while StudentDetail is still pending.
      await new Promise((resolve) => setImmediate(resolve));
      resolveDetail({ studentCatalog: {}, student: null });

      await expect(pending).rejects.toMatchObject({
        data: { error: { code: "student.not_found" } },
        init: { status: 404 },
      });
      await new Promise((resolve) => setImmediate(resolve));
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});

describe("student detail loader skill materials", () => {
  const step = { uid: "9999", type: "item", rarity: 4, subCategory: "book_item", amount: 1, name: "비의서" };

  it("reads the page student's level-up materials, for every visitor", async () => {
    mockGetActiveSensei.mockResolvedValue(null);
    mockGetStudentSkillStepMaterials.mockResolvedValueOnce({ normal10: [step] });

    const result = await loader(createLoaderArgs());

    expect(mockGetStudentSkillStepMaterials).toHaveBeenCalledWith(env, "student-a", null);
    expect(result.skillStepMaterials).toEqual({ status: "available", steps: { normal10: [step] } });
  });

  it("keeps the page and marks only the materials failed when they cannot be read", async () => {
    mockGetStudentSkillStepMaterials.mockRejectedValueOnce(new TypeError("fetch failed"));

    const result = await loader(createLoaderArgs());

    expect(result.skillStepMaterials).toEqual({ status: "failed" });
    expect(result.student.uid).toBe("student-a");
    expect(result.relationshipStoriesStatus).toBe("available");
    expect(logger.error).toHaveBeenCalledWith("Failed to load student skill materials", expect.any(TypeError));
  });
});

describe("student detail loader deep counsel", () => {
  const deepCounsel = { steps: [{ step: 1, modifiers: [], cost: [] }] };

  it("reads the page student's tree in the language of the page, for every visitor", async () => {
    mockGetActiveSensei.mockResolvedValue(null);
    mockGetStudentDeepCounsel.mockResolvedValueOnce(deepCounsel);

    const result = await loader(createLoaderArgs());

    expect(mockGetStudentDeepCounsel).toHaveBeenCalledWith("student-a", "ko", expect.any(Function));
    expect(result.deepCounsel).toEqual({ status: "available", deepCounsel });
  });

  it("marks a student without a tree as having no data, not as failed", async () => {
    mockGetStudentDeepCounsel.mockResolvedValueOnce(null);

    const result = await loader(createLoaderArgs());

    expect(result.deepCounsel).toEqual({ status: "none" });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("keeps the page and marks only the section failed when the tree cannot be read", async () => {
    mockGetStudentDeepCounsel.mockRejectedValueOnce(
      new Error("Field 'deepCounsel' doesn't exist on type 'StudentCatalogData'"),
    );

    const result = await loader(createLoaderArgs());

    expect(result.deepCounsel).toEqual({ status: "failed" });
    expect(result.student.uid).toBe("student-a");
    expect(result.skillStepMaterials).toEqual({ status: "available", steps: {} });
    expect(result.relationshipStoriesStatus).toBe("available");
    expect(logger.error).toHaveBeenCalledWith("Failed to load student deep counsel", expect.any(Error));
  });
});

describe("student detail loader on the English site", () => {
  const translatedArgs = {
    params: { id: "student-a" },
    context: { cloudflare: { env, ctx: undefined } },
    request: new Request("https://mollulog.test/en/students/student-a"),
  } as never;

  beforeEach(() => {
    mockGetStudentDetailData.mockResolvedValue({
      studentCatalog: null,
      student: {
        uid: "student-a",
        name: "학생",
        released: true,
        skills: [],
        studentVariant: { primaryStudent: { uid: "student-a" } },
        character: { studentVariants: [{ primaryStudent: { uid: "student-a" } }] },
      },
    });
    mockGetTranslatedStudentDetailTexts.mockResolvedValue({
      name: "Student",
      equipmentNames: new Map(),
      skills: new Map(),
    });
    mockContentNamer.mockResolvedValue(() => ["Pick-Up Recruitment"]);
    mockLoadTranslatedResourceNaming.mockResolvedValue(({ uid }) => ({ name: `Item ${uid}`, searchNames: [] }));
    mockGetStudentRecruitmentGroupUids.mockResolvedValueOnce(["group-1"]);
    mockGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "pickup-1",
        name: "픽업",
        startAt: "2026-10-13T02:00:00.000Z",
        endAt: "2026-10-27T02:00:00.000Z",
        imageUrl: null,
        recruitmentGroupUid: "group-1",
        recruitmentGroupStudentUids: ["student-a"],
      },
    ]);
  });

  it("reads the tree with the English names", async () => {
    await loader(translatedArgs);

    expect(mockGetStudentDeepCounsel).toHaveBeenCalledWith("student-a", "en", expect.any(Function));
  });

  it("names the student and the recruitments in English", async () => {
    const result = await loader(translatedArgs);

    expect(result.student.name).toBe("Student");
    expect(result.recruitments).toMatchObject([{ uid: "pickup-1", nameSegments: ["Pick-Up Recruitment"] }]);
    expect(result.namesUnavailable).toBe(false);
  });

  it("names the skill materials in English, marking a name in another language", async () => {
    const step = { type: "item", rarity: 4, subCategory: "book_item", amount: 1, name: "비의서" };
    mockGetStudentSkillStepMaterials.mockResolvedValueOnce({
      normal10: [
        { ...step, uid: "9999" },
        { ...step, uid: "1" },
      ],
    });
    mockLoadTranslatedResourceNaming.mockResolvedValue(({ uid }) =>
      uid === "1"
        ? { name: "秘伝", nameLanguage: "ja", searchNames: [] }
        : { name: "Secret Tech Notes", searchNames: [] },
    );

    expect((await loader(translatedArgs)).skillStepMaterials).toEqual({
      status: "available",
      steps: {
        normal10: [
          { ...step, uid: "9999", name: "Secret Tech Notes" },
          { ...step, uid: "1", name: "秘伝", nameLanguage: "ja" },
        ],
      },
    });
  });

  it("says that names are missing when the item names cannot be read", async () => {
    mockLoadTranslatedResourceNaming.mockImplementationOnce(async (_env, _language, onError) => {
      onError(new Error("BAQL unavailable"));
      return () => ({ name: "Name unavailable" });
    });

    expect((await loader(translatedArgs)).namesUnavailable).toBe(true);
  });

  it("says that names are missing when the recruitment names cannot be read", async () => {
    mockContentNamer.mockRejectedValue(new Error("BAQL unavailable"));

    expect((await loader(translatedArgs)).namesUnavailable).toBe(true);
  });

  it("says that names are missing when the boss names cannot be read", async () => {
    mockLoadRaidBossNaming.mockImplementationOnce((onError) => onError(new Error("BAQL unavailable")));

    expect((await loader(translatedArgs)).namesUnavailable).toBe(true);
  });
});
