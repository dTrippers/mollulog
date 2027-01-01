/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { filterStudentByName } from "~/filters/student";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { createMemoryRouter, createRoutesStub, Outlet, RouterProvider } from "react-router";
import { matchesStudentName } from "~/components/v2/features/relationship/RelationshipStudentPicker";
import { V2Page } from "~/components/v2/layout";
import { SiteLanguageProvider } from "~/contexts/SiteLanguageContext";
import { aggregateGrowthResourceRequirements } from "~/domain/growth-resource";
import { ResourceTypeEnum } from "~/graphql/graphql";
import FarmingRecommendationPanel from "~/routes/utils.growth.farming._components/FarmingRecommendationPanel";
import GrowthTable from "~/routes/utils.growth._components/GrowthTable";
import type { GrowthStudent } from "~/routes/utils.growth._components/types";
import RelationshipUtil from "~/routes/utils.relationship";
import {
  createResourceInventoryFilterState,
  matchesResourceName,
} from "~/routes/utils.resources._components/ResourceInventoryFilterPanel";
import ResourceInventoryPage from "~/routes/utils.resources.inventory";
import { getTranslatedItemCatalogNames } from "~/models/item-catalog";
import { loadTranslatedResourceNaming } from "~/views/planner-names";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: jest.fn() }));
jest.mock("~/lib/google-analytics-events.client", () => ({
  trackGoogleAnalyticsEvent: jest.fn(),
  trackGoogleAnalyticsEventOncePerPage: jest.fn(),
}));
jest.mock("~/models/relationship-level", () => ({
  getStudentStateWriteMode: jest.fn(),
  getRelationshipLevels: jest.fn(),
  removeRelationshipLevel: jest.fn(),
  upsertRelationshipLevel: jest.fn(),
}));
jest.mock("~/models/resource", () => ({ COMMON_FAVORITE_ITEM_UIDS: [], getAllStudentsFavoriteItems: jest.fn() }));
jest.mock("~/models/student", () => ({ getAllStudents: jest.fn() }));
jest.mock("~/models/user-resource-inventory", () => ({ getUserResourceInventoryMap: jest.fn() }));
jest.mock("~/models/item-catalog", () => ({
  ...jest.requireActual<typeof import("~/models/item-catalog")>("~/models/item-catalog"),
  getTranslatedItemCatalogNames: jest.fn(async () => ({
    "item:4030": { name: "Beginner Tactical Training Blu-ray (Trinity)", japaneseName: "初級BD" },
    "item:150048": { name: "帽子の万能設計図", japaneseName: "帽子の万能設計図" },
  })),
}));

// The growth, resource and relationship screens as an English page draws them.

const HANGUL = /[가-힣]/;

/** Every text and attribute a visitor reads or hears, apart from what is marked as Korean. */
function visibleText(root: HTMLElement): string {
  const copy = root.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  const attributes = [...copy.querySelectorAll("*")].flatMap((element) =>
    ["aria-label", "title", "placeholder", "alt", "aria-valuetext"].map((name) => element.getAttribute(name) ?? ""),
  );
  return [copy.textContent, ...attributes].join("\n");
}

const translation = (node: ReactNode) => <SiteLanguageProvider value="en">{node}</SiteLanguageProvider>;

beforeEach(() => {
  installLayoutTestEnv();
  localStorage.clear();
});

afterEach(cleanup);

describe("English planner screens", () => {
  it("writes the resource planner in English", async () => {
    const resources = [
      {
        uid: "4030",
        name: "Beginner Tactical Training Blu-ray (Trinity)",
        rarity: 1,
        type: ResourceTypeEnum.Item,
        category: "material",
        subCategory: "book_item",
      },
    ];
    const Stub = createRoutesStub([
      {
        path: "/utils/resources",
        Component: () => (
          <Outlet
            context={{
              managedStudents: [
                {
                  uid: "10001",
                  name: "Aru",
                  targetSkillEx: 3,
                  resourceRequirements: {
                    items: [
                      {
                        uid: "4030",
                        amount: 10,
                        type: ResourceTypeEnum.Item,
                        rarity: 1,
                        name: "Beginner Tactical Training Blu-ray (Trinity)",
                        subCategory: "book_item",
                        source: "skill",
                      },
                    ],
                    characterExp: 0,
                    equipmentExp: 0,
                    weaponExp: { a: 0, b: 0, c: 0, none: 0 },
                    credit: 0,
                    skillUnavailable: false,
                  },
                },
              ],
              availableStudents: [],
              resourceInventoryFilter: createResourceInventoryFilterState(),
              setResourceInventoryFilter: jest.fn(),
            }}
          />
        ),
        children: [
          {
            path: "inventory",
            loader: () => ({
              resources,
              ownedQuantities: { "4030": 4 },
              relationshipGiftRequirements: aggregateGrowthResourceRequirements([]),
              relationshipGiftRequirementsByStudent: {},
            }),
            Component: ResourceInventoryPage,
          },
        ],
      },
    ]);
    const { container } = render(translation(<Stub initialEntries={["/utils/resources/inventory"]} />));

    expect(await screen.findByRole("heading", { level: 1, name: "Resource Planner" })).toBeTruthy();
    expect(screen.getByLabelText("Owned quantity of Beginner Tactical Training Blu-ray (Trinity)")).toBeTruthy();
    expect(screen.getByText("6 short")).toBeTruthy();
    expect(visibleText(container)).not.toMatch(HANGUL);
  });

  it("writes the growth planner in English", async () => {
    const student: GrowthStudent = {
      uid: "10001",
      name: "Aru",
      order: 1,
      plannerCreatedAt: null,
      plannerPosition: null,
      isRecruited: true,
      released: true,
      hasGear: true,
      equipments: ["hat", "gloves", "shoes"],
      tier: 3,
      initialTier: 3,
      relationshipCurrentLevel: null,
      relationshipTargetLevel: null,
      level: 1,
      exSkillMaxLevel: 5,
      skillEx: 1,
      skillNormal: null,
      skillEnhanced: null,
      skillSub: null,
      equip1: null,
      equip2: null,
      equip3: null,
      equipSpecial: null,
      weaponLevel: null,
      abilityHp: null,
      abilityAtk: null,
      abilityHeal: null,
      targetLevel: 37,
      targetWeaponLevel: null,
      targetAbilityHp: null,
      targetAbilityAtk: null,
      targetAbilityHeal: null,
      targetSkillEx: null,
      targetSkillNormal: null,
      targetSkillEnhanced: null,
      targetSkillSub: null,
      targetEquip1: null,
      targetEquip2: null,
      targetEquip3: null,
      targetEquipSpecial: null,
      targetTier: null,
      resourceRequirements: null,
    };
    const router = createMemoryRouter(
      [
        {
          path: "/utils/growth/students",
          element: (
            <V2Page width="full">
              <GrowthTable
                students={[student]}
                availableStudents={[]}
                onStudentUpdate={() => {}}
                writeMode="nullable"
                stacked={false}
                sortOrder="planner-newest"
                sortOrderStored
                onPositionsChange={() => {}}
              />
            </V2Page>
          ),
        },
      ],
      { initialEntries: ["/utils/growth/students"] },
    );
    const { container } = render(translation(<RouterProvider router={router} />));

    await screen.findAllByText("Aru");
    expect(visibleText(container)).not.toMatch(HANGUL);
    router.dispose();
  });

  it("writes the farming recommendations in English, with the stage and equipment names it is given", () => {
    const stage = {
      uid: "1-1",
      name: "한국어 스테이지",
      stageNumber: "1",
      area: "3",
      difficulty: 0,
      apCost: 10,
      rewards: [{ uid: "1", rewardType: "equipment", probability: 0.5 }],
    };
    const props = {
      managedStudentCount: 1,
      farmingNeeded: { "1": 5 },
      farmingRequirements: [{ uid: "1", required: 5, owned: 0, needed: 5 }],
      stages: [stage],
      showNormal: true,
      showHard: true,
      prioritizeHighTier: false,
    };
    const router = createMemoryRouter([
      {
        path: "/",
        element: (
          <FarmingRecommendationPanel
            {...props}
            stageNames={{ "1-1": "Abydos Desert" }}
            equipmentNames={{ "1": { name: "Hat Blueprint" } }}
          />
        ),
      },
    ]);
    const { container } = render(translation(<RouterProvider router={router} />));

    expect(screen.getByRole("heading", { name: "Recommended Stages" })).toBeTruthy();
    expect(visibleText(container)).not.toMatch(HANGUL);
    router.dispose();
  });

  it("writes the relationship rank calculator in English", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/utils/relationship",
          Component: RelationshipUtil,
          HydrateFallback: () => null,
          loader: () => ({
            students: [
              {
                uid: "10001",
                name: "Aru",
                order: 0,
                currentLevel: 20,
                currentExp: null,
                targetLevel: 50,
                items: {},
                hasSavedState: true,
              },
            ],
            allStudentsFavoriteItems: Promise.resolve({ status: "ready" as const, items: [] }),
            writeMode: "legacy" as const,
            isAuthenticated: true,
            ownedQuantities: {},
          }),
        },
      ],
      { initialEntries: ["/utils/relationship?studentUid=10001"] },
    );
    global.fetch = jest.fn<typeof fetch>(
      async () => ({ ok: true, json: async () => ({ uid: "10001", name: "Aru", favoriteItems: [] }) }) as Response,
    );
    const { container } = render(translation(<RouterProvider router={router} />));

    await screen.findByRole("region", { name: "Relationship Rank" });
    expect(visibleText(container)).not.toMatch(HANGUL);
    router.dispose();
  });

  it("finds students and resources by their English, Japanese and Korean names", () => {
    const students = [{ name: "Shiroko", altNames: ["シロコ", "시로코"] }];
    for (const keyword of ["shiro", "シロ", "시로", "시ㄹ"]) {
      expect(filterStudentByName(keyword, students, undefined, "en")).toHaveLength(1);
    }
    const student = { name: "Aru", searchNames: ["アル", "아루"] };
    for (const query of ["ar", "アル", "아루"]) expect(matchesStudentName(student, query)).toBe(true);
    expect(matchesStudentName(student, "mika")).toBe(false);

    const resource = { uid: "1", type: ResourceTypeEnum.Item, rarity: 1, name: "Cookie", searchNames: ["쿠키"] };
    for (const query of ["cook", "쿠키"]) expect(matchesResourceName(resource, query)).toBe(true);
    expect(matchesResourceName(resource, "cake")).toBe(false);
  });

  it("marks a Japanese name carried as English, and keeps the Korean name for search only", async () => {
    const naming = await loadTranslatedResourceNaming({} as Env, "en", () => {});

    expect(naming({ uid: "4030", type: "item", name: "트리니티 기초 기술 노트" })).toEqual({
      name: "Beginner Tactical Training Blu-ray (Trinity)",
      searchNames: ["初級BD", "트리니티 기초 기술 노트"],
    });
    expect(naming({ uid: "150048", type: "item", name: "모자 만능 설계도" })).toEqual({
      name: "帽子の万能設計図",
      nameLanguage: "ja",
      searchNames: ["모자 만능 설계도"],
    });
    expect(naming({ uid: "9", type: "item", name: "이름 없는 재화" })).toEqual({
      name: "Name unavailable",
      searchNames: ["이름 없는 재화"],
    });
  });

  it("reports a failed name read and shows no Korean in its place", async () => {
    const failure = new Error("unavailable");
    jest.mocked(getTranslatedItemCatalogNames).mockRejectedValueOnce(failure);
    const onError = jest.fn();
    const naming = await loadTranslatedResourceNaming({} as Env, "en", onError);

    expect(onError).toHaveBeenCalledWith(failure);
    expect(naming({ uid: "4030", type: "item", name: "트리니티 기초 기술 노트" }).name).toBe("Name unavailable");
  });
});
