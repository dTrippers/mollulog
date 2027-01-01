/** @jest-environment jsdom */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetStudentDetailData = jest.fn<(env: Env, uid: string) => Promise<unknown>>();
const mockGetStudentRelationshipStoryRows = jest.fn<(uid: string) => Promise<unknown>>();
const mockAction = jest.fn<() => Promise<unknown>>();
const mockPublishedSummary = jest.fn<() => { summary: string } | null>(() => null);
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: async () => ({ id: 1 }) }));
jest.mock("~/models/student", () => ({
  getStudentDetailData: mockGetStudentDetailData,
  getStudentRelationshipStoryRows: mockGetStudentRelationshipStoryRows,
}));
jest.mock("~/models/recruited-student", () => ({
  getRecruitedStudents: async () => [{ studentUid: "student" }],
}));
jest.mock("~/models/relationship-level", () => ({
  getRelationshipLevels: async () => [{ studentId: "student", currentLevel: 5 }],
  getStudentStateWriteMode: async () => "legacy",
}));
jest.mock("~/models/raid-season.server", () => ({ getNumberedKoreanRaidSchedules: async () => [] }));
jest.mock("~/models/student-grading.server", () => ({ getStudentGradingsByStudentWithUsers: async () => [] }));
jest.mock("~/models/student-grading-tag.server", () => ({ getTagCountsByStudent: async () => [] }));
jest.mock("~/models/timeline-content.server", () => ({
  // One pickup of the student, so the page shows "모집 일정" after the stories.
  getTimelineContentsByRecruitmentGroupUids: async () => [
    {
      uid: "pickup-1",
      name: "픽업",
      startAt: "2026-10-13T02:00:00.000Z",
      endAt: "2026-10-27T02:00:00.000Z",
      imageUrl: null,
      recruitmentGroupUid: "group-1",
      recruitmentGroupStudentUids: ["student"],
    },
  ],
  getTimelineContentsByUids: async () => [],
}));
jest.mock("~/models/timeline-dates.server", () => ({ applyTimelineDateRule: async (_env: Env, rows: unknown[]) => rows }));
jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({
  getPostgresConfirmedRecruitmentGroupRowsListingStudent: async () => [],
}));
jest.mock("~/models/recruitment-pages.server", () => ({ readStudentRecruitmentPages: async () => [] }));
jest.mock("~/models/recruitment", () => ({ getStudentRecruitmentGroupUids: async () => ["group-1"] }));
jest.mock("~/lib/ranks/stats", () => ({ fetchRaidStatisticsByStudent: async () => [] }));
jest.mock("~/views/crawler-statistics", () => ({ loadCrawlerStudentStatistics: async () => null }));
jest.mock("~/views/student-detail-content.server", () => ({
  getStudentDetailContent: async () => ({
    publishedSummary: mockPublishedSummary(),
    publishedSummaryError: null,
    knowledgeEntries: [],
    knowledgeLookupStatus: "available",
    knowledgeLookupError: null,
  }),
}));
jest.mock("~/models/growth-resource", () => ({ getStudentSkillStepMaterials: async () => ({}) }));
jest.mock("~/models/student-deep-counsel", () => ({ getStudentDeepCounsel: async () => null }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => logger }));

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import StudentDetail, { loader } from "~/routes/students.$id._index";
import { catalog, student } from "./student-basic-info-fixture";

afterEach(cleanup);

beforeEach(() => {
  jest.clearAllMocks();
  mockGetStudentDetailData.mockResolvedValue({
    studentCatalog: catalog,
    student: { ...student, schaleDbId: null, released: true, releaseAt: null },
  });
  mockAction.mockResolvedValue({ ok: true });
  mockPublishedSummary.mockReturnValue(null);
});

const row = { uid: "jp-3", episode: 3, favorRank: 10, pyroxeneAmount: 0, memoryLobby: true, title: "셋째 화" };

// The route's own screen with its real loader (the saved 인연 랭크 is 5), so a save's revalidation runs it again.
function renderPage() {
  const router = createMemoryRouter(
    [
      {
        path: "/students/:id",
        loader: (args) => loader({ ...args, context: { cloudflare: { env: {}, ctx: undefined } } } as never),
        action: () => mockAction(),
        Component: StudentDetail,
        errorElement: <p>페이지 오류</p>,
        HydrateFallback: () => null,
      },
    ],
    { initialEntries: ["/students/student"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

function storyRow(title: string): HTMLElement {
  const element = screen.getByText(title).closest("li");
  if (!element) throw new Error(`no row for ${title}`);
  return element;
}

describe("the centre column's order", () => {
  /** The section headings and the AI 요약 card's heading, in document order. */
  function headingOrder(): string[] {
    return screen.getAllByRole("heading").map((heading) => heading.textContent ?? "");
  }

  it("puts 학생 평가 요약 after the in-game sections, 능력치 to 장비", async () => {
    mockGetStudentRelationshipStoryRows.mockResolvedValue([row]);
    renderPage();
    await screen.findByRole("heading", { name: "학생 평가 요약" });

    const headings = headingOrder();
    expect(headings.slice(headings.indexOf("스킬"), headings.indexOf("학생 평가 요약") + 1)).toEqual([
      "스킬",
      "고유무기",
      "장비",
      "학생 평가 요약",
    ]);
    expect(headings).toEqual([
      "능력치",
      "스킬",
      "고유무기",
      "장비",
      "학생 평가 요약",
      "역대 편성 통계",
      "인연 스토리",
      "모집 일정",
    ]);

    // The whole section moves: its heading, "전체 평가 보기" and the chart, after 장비.
    const gradingSection = screen.getByRole("heading", { level: 2, name: "학생 평가 요약" }).closest("section");
    if (!gradingSection) throw new Error("no 학생 평가 요약 section");
    expect(within(gradingSection).getByRole("link", { name: "전체 평가 보기" })).toBeTruthy();
    expect(within(gradingSection).getByText("아무도 평가를 남기지 않았어요")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "전체 평가 보기" })).toHaveLength(1);
    expect(screen.getAllByText("아무도 평가를 남기지 않았어요")).toHaveLength(1);
    const gear = screen.getByRole("heading", { level: 2, name: "장비" });
    expect(gear.compareDocumentPosition(gradingSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the AI 요약 card after 능력치 and before 스킬 when there is a published summary", async () => {
    mockPublishedSummary.mockReturnValue({ summary: "요약 본문" });
    mockGetStudentRelationshipStoryRows.mockResolvedValue([row]);
    renderPage();
    // A block of its own between the sections, so a heading of their level.
    await screen.findByRole("heading", { level: 2, name: "AI 요약" });

    const headings = headingOrder();
    const ai = headings.indexOf("AI 요약");
    expect(headings[ai + 1]).toBe("스킬");
    expect(headings.slice(ai + 1, headings.indexOf("학생 평가 요약") + 1)).toEqual([
      "스킬",
      "고유무기",
      "장비",
      "학생 평가 요약",
    ]);
    // The card is a block of the column, spaced as the sections are.
    expect(screen.getByRole("region", { name: "AI 요약" }).className.split(" ")).toContain("mt-6");
    expect(headings).toEqual([
      "능력치",
      "AI 요약",
      "스킬",
      "고유무기",
      "장비",
      "학생 평가 요약",
      "역대 편성 통계",
      "인연 스토리",
      "모집 일정",
    ]);
  });
});

describe("인연 스토리 on the student page", () => {
  it("sits after 역대 편성 통계 and before 모집 일정, outside the basic info", async () => {
    mockGetStudentRelationshipStoryRows.mockResolvedValue([row]);
    renderPage();
    await screen.findByText("셋째 화");

    const headings = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    const stories = headings.indexOf("인연 스토리");
    expect(stories).toBe(headings.indexOf("역대 편성 통계") + 1);
    expect(headings[stories + 1]).toBe("모집 일정");
    expect(headings.indexOf("장비")).toBeLessThan(headings.indexOf("역대 편성 통계"));
    expect(document.getElementById("student-basic-info")?.contains(screen.getByText("셋째 화"))).toBe(false);
  });

  it("follows a 인연 랭크 changed in 성장도 편집 before it is saved", async () => {
    mockGetStudentRelationshipStoryRows.mockResolvedValue([row]);
    renderPage();
    await screen.findByText("셋째 화");
    expect(within(storyRow("셋째 화")).getByText("인연 랭크 10 필요")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "성장도 편집" }));
    fireEvent.change(screen.getByLabelText("인연 랭크"), { target: { value: "10" } });

    await waitFor(() => expect(within(storyRow("셋째 화")).getByText("인연 랭크 10 달성")).toBeTruthy());
    expect(mockAction).not.toHaveBeenCalled();
  });

  it("keeps the save confirmation and fails only the section when the revalidated story read fails", async () => {
    mockGetStudentRelationshipStoryRows
      .mockResolvedValueOnce([row])
      .mockRejectedValueOnce(new Error("Field 'relationshipStories' doesn't exist on type 'StudentVariant'"));
    renderPage();
    expect(await screen.findByText("셋째 화")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "내 프로필에 반영" }));
    });

    expect(await screen.findByText("반영됨")).toBeTruthy();
    expect(await screen.findByText("인연 스토리를 불러오지 못했어요.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "인연 스토리" })).toBeTruthy();
    expect(screen.queryByText("셋째 화")).toBeNull();
    expect(screen.queryByText("페이지 오류")).toBeNull();
    expect(mockAction).toHaveBeenCalledTimes(1);
    expect(mockGetStudentRelationshipStoryRows).toHaveBeenCalledTimes(2);
  });

  it("uses the next student's own 인연 랭크 from the first render after moving to that student", async () => {
    // Student B has no saved rank (`getRelationshipLevels` returns only "student"); its one episode needs rank 9.
    const studentB = {
      ...student,
      uid: "student-b",
      studentVariant: { ...student.studentVariant, primaryStudent: { ...student.studentVariant.primaryStudent, uid: "student-b" } },
    };
    mockGetStudentDetailData.mockImplementation(async (_env, uid) => ({
      studentCatalog: catalog,
      student: { ...(uid === "student-b" ? studentB : student), schaleDbId: null, released: true, releaseAt: null },
    }));
    mockGetStudentRelationshipStoryRows.mockImplementation(async (uid) =>
      uid === "student-b" ? [{ ...row, uid: "jp-b1", episode: 1, favorRank: 9, title: "B의 첫째 화" }] : [row],
    );
    const router = renderPage();
    await screen.findByText("셋째 화");
    fireEvent.click(screen.getByRole("button", { name: "성장도 편집" }));
    fireEvent.change(screen.getByLabelText("인연 랭크"), { target: { value: "10" } });
    await waitFor(() => expect(within(storyRow("셋째 화")).getByText("인연 랭크 10 달성")).toBeTruthy());

    // Every text the page ever showed for B's episode, including texts replaced before this test reads the DOM.
    const seen: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.oldValue) seen.push(record.oldValue);
        for (const node of [...record.addedNodes, ...record.removedNodes]) seen.push(node.textContent ?? "");
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, characterDataOldValue: true });
    await act(async () => {
      await router.navigate("/students/student-b");
    });
    await screen.findByText("B의 첫째 화");
    observer.disconnect();

    expect(within(storyRow("B의 첫째 화")).getByText("인연 랭크 9")).toBeTruthy();
    expect(seen.some((text) => text.includes("인연 랭크 9 달성"))).toBe(false);
  });

  it("is not shown while the student's growth data is not ready", async () => {
    mockGetStudentDetailData.mockResolvedValue({
      studentCatalog: catalog,
      student: { ...student, catalog: null, schaleDbId: null, released: true, releaseAt: null },
    });
    mockGetStudentRelationshipStoryRows.mockResolvedValue([row]);
    renderPage();
    await screen.findByRole("heading", { name: "역대 편성 통계" });

    expect(screen.queryByRole("heading", { name: "인연 스토리" })).toBeNull();
    expect(screen.queryByText("셋째 화")).toBeNull();
  });

  it("leaves the section out when BAQL has no episodes", async () => {
    mockGetStudentRelationshipStoryRows.mockResolvedValue([]);
    renderPage();
    await screen.findByRole("heading", { name: "역대 편성 통계" });

    expect(screen.queryByRole("heading", { name: "인연 스토리" })).toBeNull();
  });
});
