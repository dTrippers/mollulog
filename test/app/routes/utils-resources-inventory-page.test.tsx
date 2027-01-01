/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub, Outlet } from "react-router";
import { aggregateGrowthResourceRequirements, type StudentGrowthResourceRequirements } from "~/domain/growth-resource";
import { ResourceTypeEnum } from "~/graphql/graphql";
import { createResourceInventoryFilterState } from "~/routes/utils.resources._components/ResourceInventoryFilterPanel";
import ResourceInventoryPage, { meta } from "~/routes/utils.resources.inventory";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: jest.fn() }));
jest.mock("~/lib/google-analytics-events.client", () => ({ trackGoogleAnalyticsEvent: jest.fn() }));

// The screen's state branches, rendered through the route with stubbed loader and action data.

const resources = [
  { uid: "4030", name: "트리니티 기초 기술 노트", rarity: 1, type: ResourceTypeEnum.Item, category: "material", subCategory: "book_item" },
  { uid: "10001", name: "아루의 엘레프", rarity: 1, type: ResourceTypeEnum.Item, category: "secret_stone", subCategory: null },
  { uid: "5000", name: "엘리그마 선물", rarity: 2, type: ResourceTypeEnum.Item, category: "favor", subCategory: null },
];

function requirements(
  items: Array<{ uid: string; amount: number }>,
  { skillUnavailable = false }: { skillUnavailable?: boolean } = {},
): StudentGrowthResourceRequirements {
  return {
    items: items.map(({ uid, amount }) => ({
      uid,
      amount,
      type: ResourceTypeEnum.Item,
      rarity: 1,
      name: "트리니티 기초 기술 노트",
      subCategory: "book_item",
      source: "skill" as const,
    })),
    characterExp: 0,
    equipmentExp: 0,
    weaponExp: { a: 0, b: 0, c: 0, none: 0 },
    credit: 0,
    skillUnavailable,
  };
}

type Student = { uid: string; name: string; resourceRequirements: StudentGrowthResourceRequirements | null } & Record<
  string,
  unknown
>;

function renderPage({
  students,
  owned = {},
  gifts = {},
  action = () => ({ saved: true, savedAt: Date.now() }),
  beforeLoad,
  filter = createResourceInventoryFilterState(),
}: {
  students: Student[];
  owned?: Record<string, number>;
  gifts?: Record<string, StudentGrowthResourceRequirements>;
  action?: () => unknown;
  /** Awaited before each load, to hold a revalidation open. */
  beforeLoad?: () => Promise<void>;
  filter?: ReturnType<typeof createResourceInventoryFilterState>;
}) {
  const Stub = createRoutesStub([
    {
      path: "/utils/resources",
      Component: () => (
        <Outlet
          context={{
            managedStudents: students,
            availableStudents: [{ uid: "20001", name: "히나", altNames: [] }],
            resourceInventoryFilter: filter,
            setResourceInventoryFilter: jest.fn(),
          }}
        />
      ),
      children: [
        {
          path: "inventory",
          loader: async () => {
            await beforeLoad?.();
            return {
            resources,
            ownedQuantities: owned,
            relationshipGiftRequirements: aggregateGrowthResourceRequirements(Object.values(gifts)),
            relationshipGiftRequirementsByStudent: gifts,
            };
          },
          action,
          Component: ResourceInventoryPage,
        },
      ],
    },
  ]);
  return render(<Stub initialEntries={["/utils/resources/inventory"]} />);
}

const withGoal = (overrides: Partial<Student> = {}): Student => ({
  uid: "10001",
  name: "아루",
  targetSkillEx: 3,
  resourceRequirements: requirements([{ uid: "4030", amount: 10 }]),
  ...overrides,
});

beforeEach(() => {
  installLayoutTestEnv();
  localStorage.clear();
});

describe("resource inventory page states", () => {
  it("tells screen readers when a search or filter is on, as the dot shows", async () => {
    const { unmount } = renderPage({ students: [withGoal()] });
    expect(await screen.findByRole("button", { name: "검색 및 필터" })).toBeTruthy();
    unmount();

    renderPage({ students: [withGoal()], filter: { ...createResourceInventoryFilterState(), shortageOnly: true } });
    expect(await screen.findByRole("button", { name: "검색 및 필터 (적용 중)" })).toBeTruthy();
  });

  it("renders the page shell with the filter panel and the related screens, farming first", async () => {
    renderPage({ students: [withGoal()] });

    expect(await screen.findByRole("heading", { level: 1, name: "재화 플래너" })).toBeTruthy();
    expect(screen.getByText("각 재화의 보유·필요 수량을 관리해요")).toBeTruthy();
    expect(screen.getAllByText("검색 및 필터").length).toBeGreaterThan(0);
    const links = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"))
      .filter((href) => href === "/utils/resources/farming" || href === "/scanner/resource" || href === "/utils/growth/students");
    expect([...new Set(links)]).toEqual(["/utils/resources/farming", "/scanner/resource", "/utils/growth/students"]);
    expect(meta({ location: { pathname: "/utils/resources/inventory" }, matches: [] } as never)).toContainEqual({ title: "재화 플래너 | 몰루로그" });
  });

  it("shows owned quantities without requirements and asks for goals when no student has one", async () => {
    renderPage({
      students: [{ uid: "10001", name: "아루", targetSkillEx: null, resourceRequirements: requirements([]) }],
      owned: { "4030": 7 },
    });

    expect(await screen.findByRole("heading", { name: "기술 노트" })).toBeTruthy();
    expect(screen.getByLabelText("트리니티 기초 기술 노트 보유 수량")).toBeTruthy();
    expect(screen.queryByText(/개 부족/)).toBeNull();
    expect(screen.queryByText(/종 부족/)).toBeNull();
    expect(screen.queryByText(/일부 학생의 필요량을 계산하지 못해/)).toBeNull();
  });

  it("says a section needs nothing, not to set goals, when a goal exists elsewhere", async () => {
    renderPage({ students: [withGoal({ resourceRequirements: requirements([]) })] });

    await screen.findByRole("heading", { name: "엘레프" });
    expect(screen.getAllByText("여기에는 성장 목표에 필요한 재화가 없어요").length).toBeGreaterThan(0);
    expect(screen.queryByText("학생들의 성장 목표를 선택하여 필요 재화량을 계산해보세요")).toBeNull();
  });

  it("shows the shortage and the section's 종 부족 for a computed requirement", async () => {
    renderPage({ students: [withGoal()], owned: { "4030": 4 } });

    expect(await screen.findByText("6개 부족")).toBeTruthy();
    expect(screen.getByText("1종 부족")).toBeTruthy();
  });

  it("warns once and marks the skill sections when part of a requirement could not be calculated", async () => {
    renderPage({
      students: [withGoal({ resourceRequirements: requirements([], { skillUnavailable: true }) })],
    });

    await screen.findByRole("heading", { name: "기술 노트" });
    expect(screen.getAllByText("일부 학생의 필요량을 계산하지 못해, 필요 수량이 실제보다 적을 수 있어요.")).toHaveLength(
      1,
    );
    expect(screen.getAllByText("필요량이 빠졌을 수 있어요").length).toBeGreaterThan(0);
    // Nothing on the screen claims that nothing is short, and no requirement reads as 0.
    expect(screen.queryByText("부족한 재화가 없어요")).toBeNull();
    expect(screen.queryByText(/필요 0/)).toBeNull();
  });

  it("keeps the shortage view of a skill section from saying nothing is short while a requirement is missing", async () => {
    localStorage.setItem("mollulog::resources::inventory-category-modes", JSON.stringify({ 3: "shortage" }));
    renderPage({
      students: [withGoal({ resourceRequirements: requirements([], { skillUnavailable: true }) })],
    });

    expect(await screen.findByText("계산된 필요량으로는 부족한 재화가 없어요")).toBeTruthy();
    expect(screen.queryByText("부족한 재화가 없어요")).toBeNull();
  });

  it("shows one neutral message in the save bar when saving fails, and offers to save again", async () => {
    renderPage({
      students: [withGoal()],
      action: () => ({ error: "보유 재화를 저장하지 못했어요. 잠시 후 다시 시도해 주세요." }),
    });

    const input = await screen.findByLabelText("트리니티 기초 기술 노트 보유 수량");
    fireEvent.change(input, { target: { value: "12" } });
    expect(await screen.findByText("변경 사항이 있습니다")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "저장" }));
    });

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("보유 재화를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    expect(screen.getByRole("button", { name: "다시 저장" })).toBeTruthy();
  });

  it("closes the save bar and shows the saved notice after a save", async () => {
    renderPage({ students: [withGoal()] });

    const input = await screen.findByLabelText("트리니티 기초 기술 노트 보유 수량");
    fireEvent.change(input, { target: { value: "12" } });
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "저장" }));
    });

    await waitFor(() => expect(screen.queryByText("변경 사항이 있습니다")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("12개 여유")).toBeNull();
    expect(screen.getByText("2개 여유")).toBeTruthy();
  });

  it("still shows the saved notice when the reload after a save outlasts the notice", async () => {
    let loads = 0;
    let releaseReload: () => void = () => {};
    const reloadHeld = new Promise<void>((resolve) => {
      releaseReload = resolve;
    });
    renderPage({
      students: [withGoal()],
      beforeLoad: () => (loads++ === 0 ? Promise.resolve() : reloadHeld),
    });

    const input = await screen.findByLabelText("트리니티 기초 기술 노트 보유 수량");
    fireEvent.change(input, { target: { value: "12" } });
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "저장" }));
    });
    await waitFor(() => expect(loads).toBe(2));
    // Longer than the notice lasts, with the save bar still up.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2600));
    });
    expect(screen.queryByText("저장됨")).toBeNull();

    await act(async () => {
      releaseReload();
    });
    await waitFor(() => expect(screen.queryByText("변경 사항이 있습니다")).toBeNull());
    expect(await screen.findByText("저장됨")).toBeTruthy();
  }, 10000);
});
