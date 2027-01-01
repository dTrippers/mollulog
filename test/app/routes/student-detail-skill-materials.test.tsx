/** @jest-environment jsdom */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetStudentDetailData = jest.fn<(env: Env, uid: string) => Promise<unknown>>();
const mockGetRecruitedStudents = jest.fn<() => Promise<unknown[]>>();
const mockGetStudentSkillStepMaterials = jest.fn<(env: Env, uid: string, exSkillMaxLevel: number | null) => Promise<unknown>>();
const mockAction = jest.fn<(body: unknown) => void>();
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: async () => ({ id: 1 }) }));
jest.mock("~/models/student", () => ({
  getStudentDetailData: mockGetStudentDetailData,
  getStudentRelationshipStoryRows: async () => [],
}));
jest.mock("~/models/recruited-student", () => ({ getRecruitedStudents: () => mockGetRecruitedStudents() }));
jest.mock("~/models/relationship-level", () => ({
  getRelationshipLevels: async () => [],
  getStudentStateWriteMode: async () => "legacy",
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
jest.mock("~/models/growth-resource", () => ({ getStudentSkillStepMaterials: mockGetStudentSkillStepMaterials }));
jest.mock("~/models/student-deep-counsel", () => ({ getStudentDeepCounsel: async () => null }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => logger }));

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import StudentDetail, { loader } from "~/routes/students.$id._index";
import { catalog, student } from "./student-basic-info-fixture";

// The Request stand-in of the layout polyfills drops the body, which the save test reads.
const StubRequest = globalThis.Request as unknown as new (input: string, init?: RequestInit) => object;
Object.assign(globalThis, {
  Request: class extends StubRequest {
    readonly body: RequestInit["body"];

    constructor(input: string, init?: RequestInit) {
      super(input, init);
      this.body = init?.body;
    }
  },
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const skill = (uid: string, skillType: string, name: string, maxLevel: number) => ({
  uid,
  skillType,
  name,
  iconUrl: null,
  maxLevel,
  additionalSkillUids: [],
  levels: Array.from({ length: maxLevel }, (_, index) => ({ level: index + 1, cost: null, statModifiers: [] })),
  description: { template: `${name}의 효과`, parameters: [] },
  selectableSkills: [],
});

const configuration = (minimumWeaponStar: number, passiveUid: string) => ({
  formIndex: 0,
  minimumWeaponStar,
  minimumGearTier: 0,
  selectExSkillActionSlot: null,
  slots: [
    { slot: "ex", skills: [{ position: 0, skillUid: "ex" }] },
    { slot: "public", skills: [{ position: 0, skillUid: "public" }] },
    { slot: "passive", skills: [{ position: 0, skillUid: passiveUid }] },
    { slot: "extra_passive", skills: [{ position: 0, skillUid: "sub" }] },
  ],
});

const weaponStage = (stage: number, learnSkillSlot: string | null) => ({
  stage,
  unlocked: true,
  maxLevel: 20 + stage * 10,
  learnSkillSlot,
  learnSkillPosition: learnSkillSlot ? 0 : null,
  modifiers: [],
});

/** A student with all four skill slots, whose 고유무기 stage `enhancedStage` (if any) enhances the 강화 스킬. */
function studentWithSkills({ uid = "student", enhancedStage = 2 as number | null } = {}) {
  return {
    ...student,
    uid,
    schaleDbId: null,
    released: true,
    releaseAt: null,
    catalog: {
      ...student.catalog,
      weapon: {
        ...student.catalog?.weapon,
        stages: [1, 2, 3, 4].map((stage) => weaponStage(stage, stage === enhancedStage ? "passive" : null)),
      },
      skillConfigurations: [configuration(0, "passive"), configuration(enhancedStage ?? 2, "passive-plus")],
    },
    skills: [
      skill("ex", "ex", "EX 테스트 스킬", 5),
      skill("public", "public", "기본 테스트 스킬", 10),
      skill("passive", "passive", "강화 테스트 스킬", 10),
      skill("passive-plus", "passive", "강화 테스트 스킬+", 10),
      skill("sub", "extra_passive", "서브 테스트 스킬", 10),
    ],
  };
}

const material = (uid: string, name: string, amount: number, subCategory = "artifact") => ({
  uid,
  type: "item",
  rarity: 2,
  subCategory,
  amount,
  name,
});
const steps = {
  ex2: [material("100", "디스크 조각", 19), material("3040", "기초 BD", 12, "cd_item")],
  ex3: [material("101", "파손된 디스크", 7)],
  normal2: [material("4040", "기초 노트", 5, "book_item")],
  normal3: [material("4040", "기초 노트", 8, "book_item")],
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGetStudentDetailData.mockImplementation(async (_env, uid) => ({
    studentCatalog: catalog,
    student: studentWithSkills({ uid }),
  }));
  mockGetRecruitedStudents.mockResolvedValue([
    { studentUid: "student", skillEx: 2, skillNormal: 3, skillEnhanced: 1, skillSub: 1 },
  ]);
  mockGetStudentSkillStepMaterials.mockResolvedValue(steps);
});

function renderPage() {
  const router = createMemoryRouter(
    [
      {
        path: "/students/:id",
        loader: (args) => loader({ ...args, context: { cloudflare: { env: {}, ctx: undefined } } } as never),
        action: async ({ request }) => {
          mockAction(JSON.parse(String(request.body)));
          return { ok: true };
        },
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

/** The skill row that shows `name`. */
async function skillRow(name: string): Promise<HTMLElement> {
  const nameElement = await screen.findByText(name, { selector: "strong" });
  const row = nameElement.closest<HTMLElement>("[data-skill-row]");
  if (!row) throw new Error(`no skill row for ${name}`);
  return row;
}

const materialsButton = (row: HTMLElement) => within(row).getByRole("button", { name: "재료" });
const cumulativeSwitch = (row: HTMLElement) => within(row).getByRole("switch", { name: "누적" });

function materialNames(row: HTMLElement): string[] {
  return within(row)
    .queryAllByRole("button", { name: / 이름 표시$/ })
    .map((button) => button.getAttribute("aria-label")?.replace(/ [\d,]+개 이름 표시$/, "") ?? "");
}

function setLevel(skillName: string, level: number) {
  fireEvent.change(screen.getByRole("slider", { name: new RegExp(`^${skillName} 레벨 `) }), {
    target: { value: String(level) },
  });
}

const previewButton = () => screen.queryByRole("button", { name: /^고유무기 \d성 강화$/ });
const plusBadge = (row: HTMLElement) => row.querySelector("[data-skill-plus]");

async function setTier(label: string) {
  fireEvent.click(await screen.findByRole("button", { name: "성장도 편집" }));
  fireEvent.click(await screen.findByRole("button", { name: /^신비 해방 / }));
  fireEvent.click(await screen.findByRole("button", { name: label }));
}

describe("the skill rows' 재료 on the student page", () => {
  it("keeps each panel closed until its row is opened", async () => {
    renderPage();

    const ex = await skillRow("EX 테스트 스킬");
    const publicRow = await skillRow("기본 테스트 스킬");
    expect(materialsButton(ex).getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("switch", { name: "누적" })).toBeNull();
    expect(materialNames(ex)).toEqual([]);

    fireEvent.click(materialsButton(ex));
    fireEvent.click(materialsButton(publicRow));
    expect(materialsButton(ex).getAttribute("aria-expanded")).toBe("true");
    expect(materialNames(ex)).toEqual(["기초 BD", "디스크 조각"]);
    expect(materialNames(publicRow)).toEqual(["기초 노트"]);

    fireEvent.click(materialsButton(ex));
    expect(materialNames(ex)).toEqual([]);
    expect(materialNames(publicRow)).toEqual(["기초 노트"]);
  });

  it("scrolls to a panel when its row is opened, and not when the level changes", async () => {
    const scrollIntoView = jest.fn();
    Object.assign(Element.prototype, { scrollIntoView });
    try {
      renderPage();
      const ex = await skillRow("EX 테스트 스킬");
      expect(scrollIntoView).not.toHaveBeenCalled();

      fireEvent.click(materialsButton(ex));
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "nearest" }));

      setLevel("EX 테스트 스킬", 3);
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    }
  });

  it("follows the slider, and shows the first level-up at level 1", async () => {
    renderPage();
    const ex = await skillRow("EX 테스트 스킬");
    fireEvent.click(materialsButton(ex));
    expect(within(ex).getByText("Lv.1 → 2")).toBeTruthy();

    setLevel("EX 테스트 스킬", 3);
    expect(within(ex).getByText("Lv.2 → 3")).toBeTruthy();
    expect(materialNames(ex)).toEqual(["파손된 디스크"]);

    setLevel("EX 테스트 스킬", 1);
    expect(within(ex).getByText("Lv.1 → 2")).toBeTruthy();
    expect(materialNames(ex)).toEqual(["기초 BD", "디스크 조각"]);
  });

  it("adds the level-ups from level 1 with 누적, for every row at once", async () => {
    renderPage();
    const ex = await skillRow("EX 테스트 스킬");
    const publicRow = await skillRow("기본 테스트 스킬");
    fireEvent.click(materialsButton(ex));
    fireEvent.click(materialsButton(publicRow));
    expect(within(publicRow).getByText("8")).toBeTruthy();

    fireEvent.click(cumulativeSwitch(ex));

    expect(cumulativeSwitch(publicRow).getAttribute("aria-checked")).toBe("true");
    expect(within(publicRow).getByText("Lv.1 → 3")).toBeTruthy();
    expect(within(publicRow).getByText("13")).toBeTruthy();
  });

  it("says the materials could not be read when a level-up in the range is missing", async () => {
    renderPage();
    const ex = await skillRow("EX 테스트 스킬");
    fireEvent.click(materialsButton(ex));
    fireEvent.click(cumulativeSwitch(ex));
    setLevel("EX 테스트 스킬", 4);

    expect(within(ex).getByText("재료를 불러오지 못했어요")).toBeTruthy();
    expect(materialNames(ex)).toEqual([]);
  });

  it("says the materials could not be read when the loader's read failed, at level 1 too", async () => {
    mockGetStudentSkillStepMaterials.mockRejectedValue(new TypeError("fetch failed"));
    renderPage();
    const ex = await skillRow("EX 테스트 스킬");
    const passive = await skillRow("강화 테스트 스킬");
    fireEvent.click(materialsButton(ex));
    fireEvent.click(materialsButton(passive));

    expect(within(ex).getByText("재료를 불러오지 못했어요")).toBeTruthy();
    expect(within(passive).getByText("재료를 불러오지 못했어요")).toBeTruthy();
  });

  it("starts closed again on another student", async () => {
    mockGetRecruitedStudents.mockResolvedValue([]);
    const router = renderPage();
    const ex = await skillRow("EX 테스트 스킬");
    fireEvent.click(materialsButton(ex));
    fireEvent.click(cumulativeSwitch(ex));
    fireEvent.click(previewButton() as HTMLElement);

    await act(async () => {
      await router.navigate("/students/other");
    });
    await waitFor(() => expect(mockGetStudentSkillStepMaterials).toHaveBeenCalledWith(expect.anything(), "other", 5));

    const otherEx = await skillRow("EX 테스트 스킬");
    expect(materialsButton(otherEx).getAttribute("aria-expanded")).toBe("false");
    expect(previewButton()?.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(materialsButton(otherEx));
    expect(cumulativeSwitch(otherEx).getAttribute("aria-checked")).toBe("false");
  });
});

describe("the 고유무기 2성 강화 on the student page", () => {
  it("shows the enhanced skill on the named row only, keeping the row, its open panel and focus", async () => {
    renderPage();
    const passive = await skillRow("강화 테스트 스킬");
    fireEvent.click(materialsButton(passive));
    const toggle = within(passive).getByRole("button", { name: "고유무기 2성 강화" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(plusBadge(passive)).toBeNull();
    for (const other of ["EX 테스트 스킬", "기본 테스트 스킬", "서브 테스트 스킬"]) {
      expect(within(await skillRow(other)).queryByText(/성 강화/)).toBeNull();
    }

    toggle.focus();
    fireEvent.click(toggle);

    expect(await skillRow("강화 테스트 스킬+")).toBe(passive);
    expect(within(passive).getByText("강화 테스트 스킬+의 효과")).toBeTruthy();
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(toggle);
    expect(plusBadge(passive)).not.toBeNull();
    expect(materialsButton(passive).getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(toggle);
    expect(await skillRow("강화 테스트 스킬")).toBe(passive);
    expect(plusBadge(passive)).toBeNull();
  });

  it("changes neither what a save sends nor the 성장도", async () => {
    renderPage();
    await skillRow("강화 테스트 스킬");
    const save = () => screen.getAllByRole("button", { name: "내 프로필에 반영" })[0];
    await act(async () => {
      fireEvent.click(save());
    });
    await waitFor(() => expect(mockAction).toHaveBeenCalledTimes(1));

    fireEvent.click(previewButton() as HTMLElement);
    await act(async () => {
      fireEvent.click(save());
    });
    await waitFor(() => expect(mockAction).toHaveBeenCalledTimes(2));

    expect(mockAction.mock.calls[1][0]).toEqual(mockAction.mock.calls[0][0]);
    expect(mockAction.mock.calls[1][0]).toMatchObject({ tier: 3 });
  });

  it("is a fixed mark, not a button, from the enhancing stage", async () => {
    renderPage();
    const passive = await skillRow("강화 테스트 스킬");
    fireEvent.click(materialsButton(passive));

    await setTier("고유무기 2");

    const enhanced = await skillRow("강화 테스트 스킬+");
    expect(enhanced).toBe(passive);
    expect(materialsButton(enhanced).getAttribute("aria-expanded")).toBe("true");
    expect(within(enhanced).getByText("2성 강화")).toBeTruthy();
    expect(previewButton()).toBeNull();
    expect(plusBadge(enhanced)).not.toBeNull();
  });

  it("follows the stage the data names", async () => {
    mockGetStudentDetailData.mockResolvedValue({ studentCatalog: catalog, student: studentWithSkills({ enhancedStage: 3 }) });
    renderPage();
    const passive = await skillRow("강화 테스트 스킬");

    fireEvent.click(within(passive).getByRole("button", { name: "고유무기 3성 강화" }));

    expect(await skillRow("강화 테스트 스킬+")).toBe(passive);
  });

  it("shows nothing when no stage enhances a skill", async () => {
    mockGetStudentDetailData.mockResolvedValue({
      studentCatalog: catalog,
      student: studentWithSkills({ enhancedStage: null }),
    });
    renderPage();

    await skillRow("강화 테스트 스킬");
    expect(screen.queryByText(/성 강화/)).toBeNull();
  });
});
