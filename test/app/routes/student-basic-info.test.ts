import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { RecruitedStudentCurrentStateInput } from "~/models/recruited-student";

const mockGetActiveSensei = jest.fn<(env: Env, request: Request) => Promise<{ id: number } | null>>();
const mockGetStudentDetailData = jest.fn<(env: Env, uid: string) => Promise<unknown>>();
const mockGetRecruitedStudents = jest.fn<(env: Env, senseiId: number) => Promise<unknown[]>>();
const mockGetStudentRelationshipStoryRows = jest.fn<(uid: string) => Promise<unknown>>();
const mockSaveStudentBasicInfo =
  jest.fn<
    (
      env: Env,
      senseiId: number,
      studentUid: string,
      input: {
        tier: number;
        currentState: RecruitedStudentCurrentStateInput;
        relationshipBonds: Record<string, number>;
      },
      options: {
        requestMode: "legacy" | "nullable";
        equipmentValidation?: { student: { equipments: string[] }; catalog: unknown };
      },
    ) => Promise<void>
  >();
const mockGetRelationshipLevels =
  jest.fn<
    (
      env: Env,
      senseiId: number,
      studentIds: readonly string[],
    ) => Promise<
      Array<{
        studentId: string;
        targetLevel: number;
        currentLevel: number;
        currentExp: number | null;
        items: Record<string, number>;
      }>
    >
  >();
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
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
}));

jest.mock("~/models/student-basic-info", () => ({
  saveStudentBasicInfo: mockSaveStudentBasicInfo,
}));

jest.mock("~/lib/observability.server", () => ({
  getLogger: () => logger,
}));

import { StaleStudentStateRequestError } from "~/domain/student-state-errors";
import { StudentSkillSelectionCondition } from "~/graphql/graphql";
import {
  getGrowthProgressPercent,
  shouldShowStickyFooterSurface,
} from "~/routes/students.$id._components/GrowthEditorSheet";
import {
  getAbilityReleaseDisabledReason,
  getSkillSelectionConditionLabel,
  scrollToStudentBasicInfo,
} from "~/routes/students.$id._components/StudentBasicInfo";
import { action, toStudentBasicInfoCurrentStateInput } from "~/routes/students.$id._index";

const env = {} as Env;
const originalDocument = (globalThis as { document?: unknown }).document;

afterEach(() => {
  if (originalDocument === undefined) {
    delete (globalThis as { document?: unknown }).document;
  } else {
    Object.defineProperty(globalThis, "document", { configurable: true, value: originalDocument });
  }
});

beforeEach(() => {
  jest.clearAllMocks();
  mockGetActiveSensei.mockResolvedValue({ id: 1 });
  mockGetStudentDetailData.mockResolvedValue({
    studentCatalog: {
      equipment: [
        { category: "hat", tier: 1, maxLevel: 10 },
        { category: "bag", tier: 1, maxLevel: 20 },
        { category: "shoes", tier: 1, maxLevel: 30 },
      ],
    },
    student: {
      uid: "student-a",
      released: true,
      initialTier: 3,
      equipments: ["hat", "bag", "shoes"],
      studentVariant: { primaryStudent: { uid: "student-a" } },
      character: { studentVariants: [{ primaryStudent: { uid: "student-a" } }] },
    },
  });
  mockGetRelationshipLevels.mockResolvedValue([]);
  mockSaveStudentBasicInfo.mockResolvedValue(undefined);
});

describe("student basic info ability release", () => {
  it.each([5, 6])("validates EX 6 against the fresh student detail cap of %i", async (maxLevel) => {
    mockGetStudentDetailData.mockResolvedValueOnce({
      student: {
        uid: "student-a",
        released: true,
        initialTier: 3,
        skills: [{ skillType: "ex", maxLevel }],
        studentVariant: { primaryStudent: { uid: "student-a" } },
        character: { studentVariants: [{ primaryStudent: { uid: "student-a" } }] },
      },
    });
    const response = await action({
      params: { id: "student-a" },
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.test/students/student-a", {
        method: "POST",
        body: JSON.stringify({ stateFormat: "nullable", skillEx: 6, exSkillMaxLevel: 6 }),
        headers: { "Content-Type": "application/json" },
      }),
    } as never);

    expect(response).toMatchObject({ data: { ok: maxLevel === 6 } });
    expect(mockSaveStudentBasicInfo).toHaveBeenCalledTimes(maxLevel === 6 ? 1 : 0);
  });

  it("scrolls the student basic info anchor after a client transition", () => {
    const scrollIntoView = jest.fn<(options?: ScrollIntoViewOptions) => void>();
    const getElementById = jest.fn<(id: string) => { scrollIntoView: (options?: ScrollIntoViewOptions) => void }>(
      () => ({ scrollIntoView }),
    );
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { getElementById },
    });

    scrollToStudentBasicInfo();

    expect(getElementById).toHaveBeenCalledWith("student-basic-info");
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
  });

  it("prioritizes the weapon tier requirement", () => {
    expect(getAbilityReleaseDisabledReason(5)).toBe("고유무기 1성부터 능력 개방을 설정할 수 있어요");
  });

  it("enables every ability release stat after equipping the unique weapon", () => {
    expect(getAbilityReleaseDisabledReason(6)).toBeNull();
  });

  it("reports the level requirement after equipping the unique weapon", () => {
    expect(getAbilityReleaseDisabledReason(6, 89)).toBe("학생 레벨 90부터 능력 개방을 설정할 수 있어요");
  });

  it("preserves omitted equipment levels while retaining explicit null", () => {
    const withoutEquipmentLevels = toStudentBasicInfoCurrentStateInput({ level: 80 });
    const withExplicitNull = toStudentBasicInfoCurrentStateInput({ level: 80, equip1Level: null });

    expect(withoutEquipmentLevels).not.toHaveProperty("equip1Level");
    expect(withoutEquipmentLevels).not.toHaveProperty("equip2Level");
    expect(withoutEquipmentLevels).not.toHaveProperty("equip3Level");
    expect(withExplicitNull).toHaveProperty("equip1Level", null);
  });
});

describe("growth field progress", () => {
  it.each([
    [1, 1, 90, 0],
    [90, 1, 90, 100],
    [45, 1, 90, ((45 - 1) / 89) * 100],
    [1, 1, 100, 0],
    [100, 1, 100, 100],
    [0, 0, 25, 0],
    [25, 0, 25, 100],
    [-1, 0, 25, 0],
    [26, 0, 25, 100],
  ])("maps %s in [%s, %s] to %s percent", (value, min, max, expected) => {
    expect(getGrowthProgressPercent(value, min, max)).toBeCloseTo(expected as number);
  });
});

describe("growth sheet sticky footer surface", () => {
  it.each([
    [0, 400, 400, false],
    [0, 900, 600, true],
    [298, 900, 600, true],
    [299, 900, 600, false],
    [300, 900, 600, false],
  ])("scrollTop=%s, scrollHeight=%s, clientHeight=%s shows the surface: %s", (scrollTop, scrollHeight, clientHeight, expected) => {
    expect(shouldShowStickyFooterSurface(scrollTop, scrollHeight, clientHeight)).toBe(expected);
  });
});

describe("student basic info equipment-level action", () => {
  it("rejects an equipment level above the selected catalog maximum before persistence", async () => {
    const response = await action({
      params: { id: "student-a" },
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.test/students/student-a", {
        method: "POST",
        body: JSON.stringify({ tier: 3, equip1: 1, equip1Level: 70 }),
        headers: { "Content-Type": "application/json" },
      }),
    } as never);

    expect(response).toMatchObject({
      data: { ok: false, error: "장비 1 레벨은(는) 1부터 10 사이만 입력할 수 있어요" },
      init: { status: 400 },
    });
    expect(mockSaveStudentBasicInfo).not.toHaveBeenCalled();
  });

  it("rejects an equipment level when the selected catalog equipment is missing", async () => {
    mockGetStudentDetailData.mockResolvedValueOnce({
      studentCatalog: { equipment: [] },
      student: {
        uid: "student-a",
        released: true,
        initialTier: 3,
        equipments: ["hat"],
        studentVariant: { primaryStudent: { uid: "student-a" } },
        character: { studentVariants: [{ primaryStudent: { uid: "student-a" } }] },
      },
    });

    const response = await action({
      params: { id: "student-a" },
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.test/students/student-a", {
        method: "POST",
        body: JSON.stringify({ tier: 3, equip1: 1, equip1Level: 1 }),
        headers: { "Content-Type": "application/json" },
      }),
    } as never);

    expect(response).toMatchObject({
      data: { ok: false, error: "장비 1 정보를 확인하지 못했어요" },
      init: { status: 400 },
    });
    expect(mockSaveStudentBasicInfo).not.toHaveBeenCalled();
  });

  it("accepts an equipment level at the selected catalog maximum", async () => {
    const response = await action({
      params: { id: "student-a" },
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.test/students/student-a", {
        method: "POST",
        body: JSON.stringify({ tier: 3, equip1: 1, equip1Level: 10 }),
        headers: { "Content-Type": "application/json" },
      }),
    } as never);

    expect(response).toMatchObject({ data: { ok: true } });
    expect(mockSaveStudentBasicInfo).toHaveBeenCalledWith(
      env,
      1,
      "student-a",
      expect.objectContaining({
        tier: 3,
        currentState: expect.objectContaining({ equip1Level: 10 }),
        relationshipBonds: {},
      }),
      { requestMode: "legacy" },
    );
  });

  it("saves without reading the relationship stories, so a failure of only that read does not block a save", async () => {
    mockGetStudentRelationshipStoryRows.mockRejectedValue(new Error("Field 'relationshipStories' doesn't exist"));

    const response = await action({
      params: { id: "student-a" },
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.test/students/student-a", {
        method: "POST",
        body: JSON.stringify({ tier: 3, equip1: 1, equip1Level: 10 }),
        headers: { "Content-Type": "application/json" },
      }),
    } as never);

    expect(response).toMatchObject({ data: { ok: true } });
    expect(mockSaveStudentBasicInfo).toHaveBeenCalledTimes(1);
    expect(mockGetStudentRelationshipStoryRows).not.toHaveBeenCalled();
  });

  it("defers nullable equipment validation to the locked save with catalog metadata", async () => {
    const response = await action({
      params: { id: "student-a" },
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.test/students/student-a", {
        method: "POST",
        body: JSON.stringify({ stateFormat: "nullable", equip1Level: 20 }),
        headers: { "Content-Type": "application/json" },
      }),
    } as never);

    expect(response).toMatchObject({ data: { ok: true } });
    expect(mockSaveStudentBasicInfo).toHaveBeenCalledWith(
      env,
      1,
      "student-a",
      expect.objectContaining({ currentState: { equip1Level: 20 } }),
      expect.objectContaining({
        requestMode: "nullable",
        equipmentValidation: expect.objectContaining({
          student: expect.objectContaining({ equipments: ["hat", "bag", "shoes"] }),
        }),
      }),
    );
  });

  it("keeps the display-only skill-effects toggle out of persisted state", async () => {
    const response = await action({
      params: { id: "student-a" },
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.test/students/student-a", {
        method: "POST",
        body: JSON.stringify({ tier: 3, includeSkillEffects: true }),
        headers: { "Content-Type": "application/json" },
      }),
    } as never);

    expect(response).toMatchObject({ data: { ok: true } });
    expect(mockSaveStudentBasicInfo).toHaveBeenCalledWith(
      env,
      1,
      "student-a",
      expect.objectContaining({
        currentState: expect.not.objectContaining({ includeSkillEffects: expect.anything() }),
      }),
      { requestMode: "legacy" },
    );
  });

  it("returns a safe retryable 500 and logs unexpected save failures", async () => {
    const internalError = new Error("SQL timeout; password=secret");
    mockSaveStudentBasicInfo.mockRejectedValueOnce(internalError);

    const response = await action({
      params: { id: "student-a" },
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.test/students/student-a", {
        method: "POST",
        body: JSON.stringify({ tier: 3, equip1: 1, equip1Level: 10 }),
        headers: { "Content-Type": "application/json" },
      }),
    } as never);

    expect(response).toMatchObject({
      data: {
        ok: false,
        error: "육성 상태를 프로필에 반영하지 못했어요.",
        retryable: true,
      },
      init: { status: 500 },
    });
    expect(JSON.stringify(response)).not.toContain("password=secret");
    expect(logger.error).toHaveBeenCalledWith(
      "Student basic info save failed",
      internalError,
      expect.objectContaining({ operation: "save", studentUid: "student-a", userId: 1 }),
    );
  });

  it("returns the typed stale response without a retryable save", async () => {
    mockSaveStudentBasicInfo.mockRejectedValueOnce(new StaleStudentStateRequestError());

    const response = await action({
      params: { id: "student-a" },
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.test/students/student-a", {
        method: "POST",
        body: JSON.stringify({ tier: 3, level: 80 }),
        headers: { "Content-Type": "application/json" },
      }),
    } as never);

    expect(response).toMatchObject({
      data: {
        ok: false,
        code: "STUDENT_STATE_STALE",
        error: "페이지가 최신 상태가 아니라 저장하지 못했어요. 새로고침 후 다시 입력해주세요.",
      },
      init: { status: 409 },
    });
  });
});

describe("student skill selection condition", () => {
  it.each([
    [StudentSkillSelectionCondition.Enemy, "적에게 사용 시"],
    [StudentSkillSelectionCondition.Self, "자신에게 사용 시"],
  ])("translates %s into an in-game style label", (condition, expected) => {
    expect(getSkillSelectionConditionLabel(condition)).toBe(expected);
  });
});
