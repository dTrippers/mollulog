/** @jest-environment jsdom */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetStudentDetailData = jest.fn<(env: Env, uid: string) => Promise<unknown>>();
const mockGetRecruitedStudents = jest.fn<() => Promise<unknown[]>>();
const mockGetRelationshipLevels = jest.fn<() => Promise<unknown[]>>();
const mockAction = jest.fn<() => Promise<unknown>>();
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: async () => ({ id: 1 }) }));
jest.mock("~/models/student", () => ({
  getStudentDetailData: mockGetStudentDetailData,
  getStudentRelationshipStoryRows: async () => [],
}));
jest.mock("~/models/recruited-student", () => ({ getRecruitedStudents: () => mockGetRecruitedStudents() }));
jest.mock("~/models/relationship-level", () => ({
  getRelationshipLevels: () => mockGetRelationshipLevels(),
  getStudentStateWriteMode: async () => "nullable",
}));
jest.mock("~/models/raid-season.server", () => ({ getNumberedKoreanRaidSchedules: async () => [] }));
jest.mock("~/models/student-grading.server", () => ({ getStudentGradingsByStudentWithUsers: async () => [] }));
jest.mock("~/models/student-grading-tag.server", () => ({ getTagCountsByStudent: async () => [] }));
jest.mock("~/models/timeline-content.server", () => ({
  getTimelineContentsByRecruitmentGroupUids: async () => [],
  getTimelineContentsByUids: async () => [],
}));
jest.mock("~/models/timeline-dates.server", () => ({ applyTimelineDateRule: async (_env: Env, rows: unknown[]) => rows }));
jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({
  getPostgresConfirmedRecruitmentGroupRowsListingStudent: async () => [],
}));
jest.mock("~/models/recruitment-pages.server", () => ({ readStudentRecruitmentPages: async () => [] }));
jest.mock("~/models/recruitment", () => ({ getStudentRecruitmentGroupUids: async () => [] }));
jest.mock("~/lib/ranks/stats", () => ({ fetchRaidStatisticsByStudent: async () => [] }));
jest.mock("~/views/crawler-statistics", () => ({ loadCrawlerStudentStatistics: async () => null }));
jest.mock("~/views/student-detail-content.server", () => ({
  getStudentDetailContent: async () => ({
    publishedSummary: null,
    publishedSummaryError: null,
    knowledgeEntries: [],
    knowledgeLookupStatus: "available",
    knowledgeLookupError: null,
  }),
}));
jest.mock("~/models/growth-resource", () => ({ getStudentSkillStepMaterials: async () => ({}) }));
jest.mock("~/models/student-deep-counsel", () => ({ getStudentDeepCounsel: async () => null }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => logger }));

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createStudentGrowthDraftStorageKey, serializeStudentGrowthDraft } from "~/domain/student-growth-draft";
import StudentDetail, { loader } from "~/routes/students.$id._index";
import { catalog, savedState, student } from "./student-basic-info-fixture";

// Stats at every level, so the page can show any saved 레벨.
const levelCatalog = {
  ...catalog,
  statLevelInterpolations: Array.from({ length: 100 }, (_, index) => ({
    level: index + 1,
    ratios: [{ growthType: "STANDARD", value: (index + 1) / 100 }],
  })),
};

afterEach(() => {
  cleanup();
  localStorage.clear();
});

beforeEach(() => {
  jest.clearAllMocks();
  mockGetStudentDetailData.mockResolvedValue({
    studentCatalog: levelCatalog,
    student: { ...student, schaleDbId: null, released: true, releaseAt: null },
  });
  mockAction.mockResolvedValue({ ok: true });
});

/** What the database holds: the student's 레벨 (when recruited) and 인연 랭크, as the route's loader reads them. */
function store(saved: { level?: number; bond: number | null }) {
  mockGetRecruitedStudents.mockResolvedValue(saved.level === undefined ? [] : [{ studentUid: "student", level: saved.level }]);
  mockGetRelationshipLevels.mockResolvedValue(
    saved.bond === null ? [] : [{ studentId: "student", currentLevel: saved.bond }],
  );
}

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

async function openGrowthEditor() {
  fireEvent.click(await screen.findByRole("button", { name: "성장도 편집" }));
}

function fieldValue(label: string): string {
  return (screen.getByLabelText(label) as HTMLInputElement).value;
}

describe("the student page's 성장도 against the saved state", () => {
  it("follows a 인연 랭크 saved elsewhere once a save on this page reloads it", async () => {
    store({ level: 80, bond: 5 });
    renderPage();
    await openGrowthEditor();
    expect(fieldValue("인연 랭크")).toBe("5");
    fireEvent.change(screen.getByLabelText("레벨"), { target: { value: "85" } });

    // The rank is saved in another tab (the 인연 랭크 계산기) while this page stays open; this page saves its 레벨.
    store({ level: 85, bond: 20 });
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: "내 프로필에 반영" })[0]);
    });

    await waitFor(() => expect(fieldValue("인연 랭크")).toBe("20"));
    expect(fieldValue("레벨")).toBe("85");
    expect(mockAction).toHaveBeenCalledTimes(1);
  });

  it("keeps a value Sensei changed when the page reloads a different saved value", async () => {
    store({ level: 80, bond: 5 });
    const router = renderPage();
    await openGrowthEditor();
    fireEvent.change(screen.getByLabelText("인연 랭크"), { target: { value: "10" } });

    store({ level: 85, bond: 20 });
    await act(async () => {
      await router.revalidate();
    });

    expect(fieldValue("인연 랭크")).toBe("10");
    // The field Sensei did not change follows the reloaded value.
    expect(fieldValue("레벨")).toBe("85");
  });

  it("follows later saved values again for a field once its change is saved", async () => {
    store({ level: 80, bond: 5 });
    const router = renderPage();
    await openGrowthEditor();
    fireEvent.change(screen.getByLabelText("인연 랭크"), { target: { value: "10" } });

    // The save stores 10; the reload after it reads it back.
    store({ level: 80, bond: 10 });
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: "내 프로필에 반영" })[0]);
    });
    await waitFor(() => expect(mockAction).toHaveBeenCalledTimes(1));

    store({ level: 80, bond: 30 });
    await act(async () => {
      await router.revalidate();
    });

    expect(fieldValue("인연 랭크")).toBe("30");
  });

  it("restores a draft without letting its empty 인연 랭크 hide the saved rank", async () => {
    // Not recruited, so the page restores the growth draft; the rank was saved in the calculator after the draft.
    store({ bond: 7 });
    localStorage.setItem(
      createStudentGrowthDraftStorageKey(1, "student"),
      serializeStudentGrowthDraft({ ...savedState, bond: null, level: 60 }),
    );
    renderPage();
    await openGrowthEditor();

    await waitFor(() => expect(fieldValue("레벨")).toBe("60"));
    expect(fieldValue("인연 랭크")).toBe("7");
  });

  it("restores a 인연 랭크 the draft holds over the saved rank", async () => {
    store({ bond: 7 });
    localStorage.setItem(
      createStudentGrowthDraftStorageKey(1, "student"),
      serializeStudentGrowthDraft({ ...savedState, bond: 12 }),
    );
    renderPage();
    await openGrowthEditor();

    await waitFor(() => expect(fieldValue("인연 랭크")).toBe("12"));
  });
});
