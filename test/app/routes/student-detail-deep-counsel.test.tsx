/** @jest-environment jsdom */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetStudentDetailData = jest.fn<(env: Env, uid: string) => Promise<unknown>>();
const mockGetRecruitedStudents = jest.fn<() => Promise<unknown[]>>();
const mockGetStudentDeepCounsel = jest.fn<(uid: string, language: string, read: unknown) => Promise<unknown>>();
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
jest.mock("~/models/growth-resource", () => ({ getStudentSkillStepMaterials: async () => ({}) }));
jest.mock("~/models/student-deep-counsel", () => ({ getStudentDeepCounsel: mockGetStudentDeepCounsel }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => logger }));

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useRouteError } from "react-router";
// Shows why the page failed to render, so a test failure names its cause.
function ErrorProbe() {
  return <p>페이지 오류 {String(useRouteError())}</p>;
}
import type { StudentDeepCounsel } from "~/domain/student-deep-counsel";
import { ResourceTypeEnum, StudentCatalogStat, StudentCatalogStatModifierKind } from "~/graphql/graphql";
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

const { Base, Coefficient } = StudentCatalogStatModifierKind;

const note = { uid: "n1", resourceType: ResourceTypeEnum.Item, rarity: 1, name: "고민 쪽지" };
const credit = { uid: "1", resourceType: ResourceTypeEnum.Currency, rarity: null, name: "크레딧 포인트" };
const eleph = { uid: "10010", resourceType: ResourceTypeEnum.Item, rarity: 1, name: "시로코 엘레프" };

/**
 * 45 steps. Step n adds n 최대 체력 and costs n notes and n thousand credits. Step 2 also adds 0.29 % 공격력, step 4 10
 * 공격력, and step 15 4.86 % 시가전 지형전투력, so that a stat can start late and have both units.
 */
function tree(exSkillCost: StudentDeepCounsel["steps"][number]["cost"] | null = null): StudentDeepCounsel {
  const steps: StudentDeepCounsel["steps"] = Array.from({ length: 45 }, (_, index) => {
      const step = index + 1;
      const modifiers = [{ stat: StudentCatalogStat.MaxHp, kind: Base, value: step }];
      if (step === 2) modifiers.push({ stat: StudentCatalogStat.AttackPower, kind: Coefficient, value: 29 });
      if (step === 4) modifiers.push({ stat: StudentCatalogStat.AttackPower, kind: Base, value: 10 });
      if (step === 15) modifiers.push({ stat: StudentCatalogStat.AddStreetTerrainFactor, kind: Base, value: 486 });
      return {
        step,
        modifiers,
        cost: [
          { ...note, amount: step },
          { ...credit, amount: step * 1000 },
        ],
      };
    });
  if (exSkillCost) steps.push({ step: 46, modifiers: [], cost: exSkillCost, unlocksExSkill: true });
  return { steps };
}

function studentWithStats(uid: string) {
  return {
    ...student,
    uid,
    schaleDbId: null,
    released: true,
    releaseAt: null,
    catalog: {
      ...student.catalog,
      statProfile: {
        growthType: "STANDARD",
        levelStats: ["MAX_HP", "ATTACK_POWER", "DEFENSE_POWER", "HEAL_POWER"].map((stat) => ({
          stat,
          level1: 1_000,
          level100: 1_000,
        })),
        fixedStats: [],
      },
    },
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetStudentDetailData.mockImplementation(async (_env, uid) => ({
    studentCatalog: catalog,
    student: studentWithStats(uid),
  }));
  mockGetRecruitedStudents.mockResolvedValue([{ studentUid: "student", skillEx: 1, skillNormal: 1, skillEnhanced: 1, skillSub: 1 }]);
  mockGetStudentDeepCounsel.mockResolvedValue(tree());
});

function renderPage(path = "/students/student") {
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
        errorElement: <ErrorProbe />,
        HydrateFallback: () => null,
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const slider = () => screen.findByRole("slider", { name: "심층상담 단계" });
const setStep = async (step: number) =>
  fireEvent.change(await slider(), { target: { value: String(step) } });
const section = async () => {
  const heading = await screen.findByRole("heading", { name: "심층상담" });
  return heading.parentElement?.parentElement as HTMLElement;
};
/** The value of a stat of the 능력치 card at the top. */
function statsCardValue(name: string): string {
  const card = screen.getByRole("heading", { name: "능력치" }).parentElement?.parentElement as HTMLElement;
  return within(card).getByText(name, { selector: "dt" }).nextElementSibling?.textContent ?? "";
}
const cumulativeSwitch = (root: HTMLElement) => within(root).getByRole("switch", { name: "누적" });
const statNames = (root: HTMLElement) =>
  within(root)
    .getAllByText(/./, { selector: "dt" })
    .map((term) => term.textContent);
/** The value cell of a stat of the section. */
function totalCell(root: HTMLElement, name: string): HTMLElement {
  return within(root).getByText(name, { selector: "dt" }).nextElementSibling as HTMLElement;
}
const cardNames = (list: HTMLElement) =>
  within(list)
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label"));

describe("the 심층상담 section of the student page", () => {
  it("opens at step 0 with the first step, as a skill's materials do at level 1", async () => {
    renderPage();
    const root = await section();

    expect((await slider()).getAttribute("aria-valuetext")).toBe("0단계");
    expect(within(root).getByText("0 → 1단계")).toBeTruthy();
    expect(cumulativeSwitch(root).getAttribute("aria-checked")).toBe("false");
    expect(cardNames(within(root).getByRole("list", { name: "0 → 1단계 비용" }))).toEqual([
      "고민 쪽지 1개 이름 표시",
      "크레딧 포인트 1,000개 이름 표시",
    ]);
    expect(statNames(root)).toEqual(["최대 체력"]);
    expect(totalCell(root, "최대 체력").textContent).toBe("+1");
  });

  it("shows either the step into the chosen one or, with 누적, all from the start, never both", async () => {
    renderPage();
    const root = await section();

    await setStep(22);
    expect((await slider()).getAttribute("aria-valuetext")).toBe("22단계");
    expect(within(root).getAllByRole("list").map((list) => list.getAttribute("aria-label"))).toEqual(["21 → 22단계 비용"]);
    expect(totalCell(root, "최대 체력").textContent).toBe("+22");
    expect(statNames(root)).toEqual(["최대 체력"]);

    fireEvent.click(cumulativeSwitch(root));
    expect(within(root).getAllByRole("list").map((list) => list.getAttribute("aria-label"))).toEqual(["0 → 22단계 비용"]);
    expect(cardNames(within(root).getByRole("list", { name: "0 → 22단계 비용" }))).toEqual([
      "고민 쪽지 253개 이름 표시",
      "크레딧 포인트 253,000개 이름 표시",
    ]);
    expect(totalCell(root, "최대 체력").textContent).toBe("+253");
    expect(totalCell(root, "시가전 지형전투력").textContent).toBe("+4.86%");

    // 시가전 지형전투력 starts at step 15.
    await setStep(10);
    expect(statNames(root)).toEqual(["최대 체력", "공격력"]);
  });

  it("shows a percentage beside an amount as small secondary text, and alone as the value", async () => {
    renderPage();
    const root = await section();
    fireEvent.click(cumulativeSwitch(root));

    // Only the percentage has started: it is the value.
    await setStep(2);
    const attackAlone = totalCell(root, "공격력");
    expect(attackAlone.textContent).toBe("+0.29%");
    expect(attackAlone.querySelector("span")?.className).not.toContain("text-xs");

    // Both have started: the percentage steps back.
    await setStep(4);
    const spans = Array.from(totalCell(root, "공격력").querySelectorAll("span"));
    expect(spans.map((span) => span.textContent)).toEqual(["+10", "+0.29%"]);
    expect(spans[0].className).not.toContain("text-xs");
    expect(spans[1].className).toContain("text-xs");
    expect(spans[1].className).toContain("text-v2-fg-tertiary");
  });

  it("raises the 능력치 card with the chosen step and returns to its start at step 0", async () => {
    renderPage();
    await section();
    const before = Number(statsCardValue("최대 체력").replace(/,/g, ""));

    await setStep(22);
    expect(Number(statsCardValue("최대 체력").replace(/,/g, ""))).toBe(before + 253);

    await setStep(0);
    expect(Number(statsCardValue("최대 체력").replace(/,/g, ""))).toBe(before);
  });

  it("has the EX skill unlock as step 46 for a student that has it", async () => {
    mockGetStudentDeepCounsel.mockResolvedValue(tree([{ ...eleph, amount: 120 }, { ...credit, amount: 5_000_000 }]));
    renderPage();
    const root = await section();
    expect((await slider()).getAttribute("max")).toBe("46");

    await setStep(45);
    expect(statNames(root)).not.toContain("EX 스킬");

    await setStep(46);
    expect(within(root).getByText("45 → 46단계")).toBeTruthy();
    expect(cardNames(within(root).getByRole("list", { name: "45 → 46단계 비용" }))).toEqual([
      "시로코 엘레프 120개 이름 표시",
      "크레딧 포인트 5,000,000개 이름 표시",
    ]);
    expect(statNames(root)).toEqual(["EX 스킬"]);
    expect(totalCell(root, "EX 스킬").textContent).toBe("Lv.6");

    fireEvent.click(cumulativeSwitch(root));
    expect(statNames(root)).toEqual(["최대 체력", "공격력", "시가전 지형전투력", "EX 스킬"]);
    expect(cardNames(within(root).getByRole("list", { name: "0 → 46단계 비용" }))).toEqual([
      "시로코 엘레프 120개 이름 표시",
      "고민 쪽지 1,035개 이름 표시",
      "크레딧 포인트 6,035,000개 이름 표시",
    ]);
  });

  it("ends at step 45 for a student without the unlock", async () => {
    renderPage();
    const root = await section();
    expect((await slider()).getAttribute("max")).toBe("45");

    fireEvent.click(cumulativeSwitch(root));
    await setStep(45);
    expect(statNames(root)).not.toContain("EX 스킬");
  });

  it("keeps the step out of what a save sends and out of the growth draft", async () => {
    renderPage();
    await section();
    const save = () => screen.getAllByRole("button", { name: "내 프로필에 반영" })[0];
    await act(async () => {
      fireEvent.click(save());
    });
    await waitFor(() => expect(mockAction).toHaveBeenCalledTimes(1));

    await setStep(22);
    await act(async () => {
      fireEvent.click(save());
    });
    await waitFor(() => expect(mockAction).toHaveBeenCalledTimes(2));

    expect(mockAction.mock.calls[1][0]).toEqual(mockAction.mock.calls[0][0]);
    expect(JSON.stringify(mockAction.mock.calls[1][0])).not.toMatch(/deep|counsel|step/i);
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/22/);
  });

  it("starts at step 0 without 누적 again on another student", async () => {
    const router = renderPage();
    await section();
    await setStep(22);
    fireEvent.click(cumulativeSwitch(await section()));
    expect(((await slider()) as HTMLInputElement).value).toBe("22");

    await act(async () => {
      await router.navigate("/students/other");
    });
    await waitFor(() => expect(mockGetStudentDeepCounsel).toHaveBeenCalledWith("other", "ko", expect.any(Function)));

    await waitFor(async () => expect(((await slider()) as HTMLInputElement).value).toBe("0"));
    expect(cumulativeSwitch(await section()).getAttribute("aria-checked")).toBe("false");
    expect(statsCardValue("최대 체력")).toBe("1,000");
  });

  it("draws no section for a student without a tree", async () => {
    mockGetStudentDeepCounsel.mockResolvedValue(null);
    renderPage();

    await screen.findByRole("heading", { name: "능력치" });
    expect(screen.queryByRole("heading", { name: "심층상담" })).toBeNull();
    expect(screen.queryByRole("slider", { name: "심층상담 단계" })).toBeNull();
  });

  it("shows a failure notice in the section's place only, and the rest of the page keeps working", async () => {
    mockGetStudentDeepCounsel.mockRejectedValue(new Error("Field 'deepCounsel' doesn't exist"));
    renderPage();
    const root = await section();

    expect(within(root).getByRole("alert").textContent).toContain("심층상담 정보를 불러오지 못했어요.");
    expect(screen.queryByRole("slider", { name: "심층상담 단계" })).toBeNull();
    expect(statsCardValue("최대 체력")).toBe("1,000");
    expect(screen.getAllByRole("button", { name: "내 프로필에 반영" })[0]).toBeTruthy();
  });
});
