import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createEmptyGuestEventShopPlanner } from "~/domain/guest-event-shop-planner";
import {
  createEmptyGuestPlanner,
  createGuestPlannerConflictEnvelope,
  createGuestPlannerFromLegacySources,
  createGuestPlannerLegacyMirror,
  type GuestPlannerLegacyConflict,
  mergeGuestPlannerLegacyChanges,
} from "~/domain/guest-planner";
import { createEmptyGuestPyroxenePlanner, type GuestPyroxeneRecord } from "~/domain/guest-pyroxene-planner";
import dayjs from "~/lib/dayjs";

type AsyncMock = (...args: unknown[]) => Promise<unknown>;
const mockGetActiveSensei = jest.fn<AsyncMock>();
const mockFavoriteStudent = jest.fn<AsyncMock>();
const mockImportGuestPlannerState = jest.fn<AsyncMock>();
const mockGetUserFavoritedStudents = jest.fn<AsyncMock>();
const mockGetPyroxeneUserState = jest.fn<AsyncMock>();
const mockGetPyroxenePlannerContents = jest.fn<AsyncMock>();

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: mockGetActiveSensei }));
jest.mock("~/components/features/futures", () => ({ useGuestPlanner: jest.fn() }));
jest.mock("~/models/favorite-students", () => ({
  favoriteStudent: mockFavoriteStudent,
  getUserFavoritedStudents: mockGetUserFavoritedStudents,
}));
jest.mock("~/models/guest-pyroxene-import", () => ({ importGuestPlannerState: mockImportGuestPlannerState }));
jest.mock("~/models/pyroxene-planner", () => ({ getPyroxeneUserState: mockGetPyroxeneUserState }));
jest.mock("~/views/pyroxene", () => ({ getPyroxenePlannerContents: mockGetPyroxenePlannerContents }));

import {
  action,
  applyGuestPlannerImportCleanup,
  buildSources,
  comparedEventShopStateUids,
  countSourceItems,
  countUnselectedItemsToCleanup,
  describeImportCleanup,
  describeImportFailure,
  describeImportSelectionSummary,
  describeImportSuccess,
  describeTimelineGroup,
  formatMinigamePlanSummary,
  formatStudents,
  getGuestPlannerImportDisplayState,
  getMissingGuestCollectedSourceKeys,
  guestPyroxeneRecordsById,
  guestTimelineRecordGroupsById,
  initialSelection,
  MAX_GUEST_PLANNER_IMPORT_REQUEST_BYTES,
  ResourceConflictComparison,
  withComparedEventShopSelections,
  withUncomparedEventShops,
} from "~/routes/planner_.import";

const env = {} as Env;
const ctx = {} as ExecutionContext;

function actionArgs(request: Request) {
  return { context: { cloudflare: { env, ctx } }, request } as never;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetActiveSensei.mockResolvedValue({ id: 7 });
  mockFavoriteStudent.mockResolvedValue(undefined);
  mockImportGuestPlannerState.mockResolvedValue({ verified: [], failed: [], revisionConflict: false });
});

function createPlannerWithGuestRecords() {
  const records: GuestPyroxeneRecord[] = [
    {
      recordId: "buyrecord001",
      createdAt: "2026-01-01T03:00:00.000Z",
      kind: "buy",
      quantity: 2,
      date: "2026-02-08T03:00:00.000Z",
      repeatType: "fixed_days",
      monthlyCount: 1,
    },
    {
      recordId: "fullpack0001",
      createdAt: "2026-01-01T03:00:00.000Z",
      kind: "monthlyPackage",
      startDate: "2026-02-01T03:00:00.000Z",
      packageType: "full",
      autoRepurchase: false,
    },
    {
      recordId: "halfpack0001",
      createdAt: "2026-01-01T03:00:00.000Z",
      kind: "monthlyPackage",
      startDate: "2026-02-03T03:00:00.000Z",
      packageType: "half",
      autoRepurchase: false,
    },
    {
      recordId: "apackage0001",
      createdAt: "2026-01-01T03:00:00.000Z",
      kind: "apPackage",
      startDate: "2026-02-04T03:00:00.000Z",
      autoRepurchase: false,
    },
    {
      recordId: "attendance01",
      createdAt: "2026-01-01T03:00:00.000Z",
      kind: "attendance",
      startDate: "2026-02-02T03:00:00.000Z",
    },
    {
      recordId: "otherrec0001",
      createdAt: "2026-01-01T03:00:00.000Z",
      kind: "other",
      description: "",
      date: "2026-02-09T03:00:00.000Z",
      resources: { pyroxene: 10, oneTimeTicket: 0, tenTimeTicket: 0 },
    },
    {
      recordId: "otherrec0002",
      createdAt: "2026-01-01T03:00:00.000Z",
      kind: "other",
      description: "이벤트 보상",
      date: "2026-02-10T03:00:00.000Z",
      resources: { pyroxene: 10, oneTimeTicket: 0, tenTimeTicket: 0 },
    },
  ];
  const pyroxene = createEmptyGuestPyroxenePlanner();
  pyroxene.data.records = records;
  const eventShops = createEmptyGuestEventShopPlanner();
  const envelope = createGuestPlannerFromLegacySources({ pyroxene, eventShops });
  envelope.legacyMirror = createGuestPlannerLegacyMirror(envelope, { pyroxene, eventShops });
  return { records, pyroxene, eventShops, envelope };
}

function recordGroups(envelope: ReturnType<typeof createPlannerWithGuestRecords>["envelope"]) {
  const guestRecordsById = guestPyroxeneRecordsById(envelope);
  return guestTimelineRecordGroupsById(envelope.document.pyroxene.records, guestRecordsById);
}

describe("formatMinigamePlanSummary", () => {
  it.each([
    ["treasure_hunt", "expected", "6회 · 2회차부터 · 보통 비용"],
    ["treasure_hunt", "min", "6회 · 2회차부터 · 상위 10% 비용"],
    ["treasure_hunt", "max", "6회 · 2회차부터 · 하위 10% 비용"],
    ["dice", "expected", "6회 · 2라운드부터 · 기대 비용"],
    ["dice", "min", "6회 · 2라운드부터 · 최소 비용"],
    ["dice", "max", "6회 · 2라운드부터 · 최대 비용"],
  ] as const)("formats %s plans in %s mode", (minigameType, mode, expected) => {
    expect(
      formatMinigamePlanSummary(
        { minigamePaymentQuantityMode: mode, minigamePlayCount: 6, minigameStartRound: 2 },
        minigameType,
      ),
    ).toBe(expected);
  });
});

describe("unified planner import action", () => {
  it("rejects oversized normalized guest data before starting an import", async () => {
    const envelope = createEmptyGuestPlanner();
    envelope.document.pyroxene.records = Array.from({ length: 501 }, () => ({})) as never;
    const result = await action(
      actionArgs(
        new Request("https://mollulog.test/planner/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sources: [
              {
                id: "current",
                envelope,
                selection: {
                  resources: false,
                  options: false,
                  recordUids: [],
                  sourceKeys: [],
                  eventUids: [],
                  eventShopUids: [],
                  favorites: [],
                },
              },
            ],
          }),
        }),
      ),
    );

    expect(result).toMatchObject({
      data: { success: false, failedLabels: ["가져올 데이터를 확인하지 못했어요"] },
      init: { status: 400 },
    });
    expect(mockImportGuestPlannerState).not.toHaveBeenCalled();
  });

  it("rejects an import request beyond the byte limit while reading the stream", async () => {
    const body = JSON.stringify({ sources: [], padding: "x".repeat(MAX_GUEST_PLANNER_IMPORT_REQUEST_BYTES) });
    const result = await action(
      actionArgs(
        new Request("https://mollulog.test/planner/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        }),
      ),
    );

    expect(result).toMatchObject({
      data: { success: false, failedLabels: ["가져올 데이터를 확인하지 못했어요"] },
      init: { status: 400 },
    });
    expect(mockImportGuestPlannerState).not.toHaveBeenCalled();
  });

  it("uses truthful, particle-neutral wording for failed sections", () => {
    expect(describeImportFailure(["현재 보유 재화"])).toBe(
      "가져오지 못한 항목은 이 브라우저에 남겨뒀어요: 현재 보유 재화. 다시 시도할 수 있어요. 브라우저 계획 정리를 확인하고 있어요.",
    );
    expect(describeImportFailure(["수급/소비 계획"], { deletedCount: 1, hasRemainingItems: true })).toBe(
      "가져오지 못한 항목은 이 브라우저에 남겨뒀어요: 수급/소비 계획. 다시 시도할 수 있어요. 이 브라우저에서 항목 1개를 삭제했어요. 가져오지 않은 항목은 이 브라우저에 남아 있어요.",
    );
  });

  it("does not report a wholly unselected section as deleted", () => {
    const envelope = createEmptyGuestPlanner();
    envelope.document.pyroxene.resources = {
      inputAt: "2026-09-28T00:00:00.000Z",
      pyroxene: 1200,
      oneTimeTicket: 0,
      tenTimeTicket: 0,
    };
    const source = {
      id: "current",
      label: "비로그인 시 등록한 값",
      kind: "current" as const,
      envelope,
      selection: {
        resources: false,
        options: false,
        recordUids: [],
        sourceKeys: [],
        eventUids: [],
        eventShopUids: [],
        favorites: [],
        ap: false,
      },
    };

    expect(countUnselectedItemsToCleanup([source])).toBe(0);
    expect(describeImportSelectionSummary(0, countUnselectedItemsToCleanup([source]))).toBe("0개 항목 선택");

    const cleanup = applyGuestPlannerImportCleanup(envelope, [source], { current: [] }, true);
    expect(cleanup.deletedCount).toBe(0);
    expect(countSourceItems(cleanup.envelope, new Set())).toBe(1);
    expect(describeImportSuccess({ deletedCount: cleanup.deletedCount, hasRemainingItems: true })).toBe(
      "가져오지 않은 항목은 이 브라우저에 남아 있어요.",
    );
  });

  it("counts only unselected record groups before submit and reports the cleanup actually applied", () => {
    const { envelope } = createPlannerWithGuestRecords();
    const uids = [...recordGroups(envelope).keys()];
    const source = {
      id: "current",
      label: "비로그인 시 등록한 값",
      kind: "current" as const,
      envelope,
      selection: {
        resources: false,
        options: false,
        recordUids: uids.slice(0, 1),
        sourceKeys: [],
        eventUids: [],
        eventShopUids: [],
        favorites: [],
        ap: false,
      },
    };
    const unselectedCount = uids.length - 1;
    expect(countUnselectedItemsToCleanup([source])).toBe(unselectedCount);
    expect(describeImportSelectionSummary(1, unselectedCount)).toBe(
      `1개 항목 선택 · 저장에 성공하면 삭제할 미선택 항목 ${unselectedCount}개`,
    );

    const cleanup = applyGuestPlannerImportCleanup(
      envelope,
      [source],
      { current: uids.map((key) => ({ type: "record", key })) },
      true,
    );
    expect(cleanup.deletedCount).toBe(uids.length);
    expect(cleanup.envelope.document.pyroxene.records).toHaveLength(0);
    expect(describeImportCleanup({ deletedCount: cleanup.deletedCount, hasRemainingItems: false })).toBe(
      `이 브라우저에서 항목 ${uids.length}개를 삭제했어요.`,
    );
  });

  it("uses each guest record's own name and date for current and old-version records", () => {
    const { records, pyroxene, envelope } = createPlannerWithGuestRecords();
    const conflict: GuestPlannerLegacyConflict = {
      id: "legacy-conflict-test",
      pyroxene,
      eventShops: null,
      keys: {
        pyroxene: {
          resources: false,
          records: records.map((record) => record.recordId),
          options: false,
          eventTrials: [],
          favorites: [],
          collectedSourceKeys: [],
        },
        eventShopUids: [],
        removed: {
          resources: false,
          records: [],
          eventTrials: [],
          favorites: [],
          collectedSourceKeys: [],
          eventShopUids: [],
        },
      },
    };
    const conflictEnvelope = createGuestPlannerConflictEnvelope(conflict, "pyroxene");
    if (!conflictEnvelope) throw new Error("Conflict fixture did not create a pyroxene source.");
    // Guest dates are normalized to the 04:00 KST daily reset and shown in the viewer's local time.
    const day = (date: string) => dayjs(`${date}T04:00:00+09:00`).format("MM/DD");
    const expected = [
      `청휘석 구매 · ${day("2026-02-08")}`,
      `월정액 · ${day("2026-02-01")}`,
      `반정액 · ${day("2026-02-03")}`,
      `AP 패키지 · ${day("2026-02-04")}`,
      `출석 시작일 · ${day("2026-02-02")}`,
      `기타 수급 · ${day("2026-02-09")}`,
      `이벤트 보상 · ${day("2026-02-10")}`,
    ];
    const labels = (sourceEnvelope: typeof envelope) => {
      const byId = guestPyroxeneRecordsById(sourceEnvelope);
      return [...recordGroups(sourceEnvelope)].map(([_recordId, group]) => describeTimelineGroup(group, byId));
    };

    expect(labels(envelope)).toEqual(expected);
    expect(labels(conflictEnvelope)).toEqual(expected);
  });

  it("defaults attendance checked only when the account has no attendance, matching the old import screen", () => {
    const { records, envelope } = createPlannerWithGuestRecords();
    const source = buildSources({
      status: "ready",
      envelope,
      legacySources: {
        pyroxene: null,
        eventShops: null,
        pyroxeneSignature: null,
        eventShopsSignature: null,
        pyroxeneCorrupt: false,
        eventShopsCorrupt: false,
      },
    })[0];
    const attendance = envelope.document.pyroxene.records.find((record) => record.source === "attendance");
    if (!source || !attendance) throw new Error("Attendance fixture is missing.");
    const attendanceRecordId = records.find((record) => record.kind === "attendance")?.recordId;
    if (!attendanceRecordId) throw new Error("Attendance guest record is missing.");
    const account = {
      resources: null,
      records: [],
      sourceKeys: [],
      eventData: [],
      favorites: [],
    };
    const withoutAccountAttendance = initialSelection(source, account);
    const withDifferentAccountAttendance = initialSelection(source, {
      ...account,
      records: [{ ...attendance, eventAt: "2026-03-01T03:00:00.000Z" }],
    });

    expect(withoutAccountAttendance.recordUids).toContain(attendanceRecordId);
    expect(withDifferentAccountAttendance.recordUids).not.toContain(attendanceRecordId);
  });

  it("uses the established source labels and keeps the account resource choice selected", () => {
    const markup = renderToStaticMarkup(
      createElement(ResourceConflictComparison, {
        selected: "account",
        guestResources: null,
        legacyResources: null,
        accountResources: null,
        onChange: () => undefined,
      }),
    );

    expect(markup).toContain("비로그인 시 등록한 값");
    expect(markup).toContain("이전 버전 화면에서 저장한 값");
    expect(markup).toContain("계정에 저장된 값");
    expect(markup.match(/<input[^>]*checked=""/g)).toHaveLength(1);
  });

  it("hides a received-rewards section when every guest key already exists in the account", () => {
    const envelope = createEmptyGuestPlanner();
    envelope.document.pyroxene.collectedSourceKeys = ["reward-1", "reward-2"];
    const accountKeys = new Set(["reward-1", "reward-2"]);

    expect(getMissingGuestCollectedSourceKeys(envelope.document.pyroxene.collectedSourceKeys, accountKeys)).toEqual([]);
    expect(countSourceItems(envelope, accountKeys)).toBe(0);
  });

  it("offers only the conflicting legacy value as a separately labeled import source", () => {
    const oldPyroxene = createEmptyGuestPyroxenePlanner();
    oldPyroxene.data.resources = {
      inputAt: "2026-09-01T00:00:00.000Z",
      pyroxene: 1200,
      oneTimeTicket: 0,
      tenTimeTicket: 0,
    };
    const oldShops = createEmptyGuestEventShopPlanner();
    const base = createGuestPlannerFromLegacySources({ pyroxene: oldPyroxene, eventShops: oldShops });
    const baseResources = base.document.pyroxene.resources;
    const submittedResources = oldPyroxene.data.resources;
    if (!baseResources || !submittedResources) throw new Error("Fixture resources are missing.");
    base.legacyMirror = createGuestPlannerLegacyMirror(base, { pyroxene: oldPyroxene, eventShops: oldShops });
    const current = {
      ...base,
      document: {
        ...base.document,
        pyroxene: {
          ...base.document.pyroxene,
          resources: { ...baseResources, pyroxene: 2400 },
        },
      },
    };
    const oldTabWrite = {
      ...oldPyroxene,
      revision: oldPyroxene.revision + 1,
      data: { ...oldPyroxene.data, resources: { ...submittedResources, pyroxene: 1800 } },
    };
    const merged = mergeGuestPlannerLegacyChanges(current, oldTabWrite, oldShops);
    const sources = buildSources({
      status: "ready",
      envelope: merged.envelope,
      legacySources: {
        pyroxene: null,
        eventShops: null,
        pyroxeneSignature: null,
        eventShopsSignature: null,
        pyroxeneCorrupt: false,
        eventShopsCorrupt: false,
      },
    });
    const oldSource = sources.find((source) => source.kind === "legacyConflict");

    expect(oldSource?.label).toBe("이전 버전 화면에서 저장한 값");
    expect(oldSource?.envelope.document.pyroxene.resources?.pyroxene).toBe(1800);
    expect(oldSource?.envelope.document.pyroxene.records).toEqual([]);
    expect(oldSource?.envelope.document.eventShops).toEqual({});
    expect(merged.envelope.document.pyroxene.resources?.pyroxene).toBe(2400);
  });

  it("keeps the save result and footer after a successful import clears the last guest section", () => {
    expect(
      getGuestPlannerImportDisplayState({
        sourceCount: 0,
        totalCount: 0,
        isComparing: false,
        compareError: null,
        hasStorageError: false,
        hasLegacyError: false,
        successfulSave: true,
      }),
    ).toEqual({ showNoDataCallout: false, showFooter: true });
  });

  it("shows event-resolvable bonus names and summarizes non-bonus uids once", () => {
    const catalog = {
      studentNamesByUid: { kotama: "코타마", swimsuitMiyu: "미유(수영복)" },
    } as never;
    const line = formatStudents(
      ["kotama", "swimsuitMiyu", ...Array.from({ length: 250 }, (_, index) => `unrelated-${index}`)],
      catalog,
    );

    expect(line).toBe("코타마 · 미유(수영복) · 이벤트 보너스 대상이 아닌 선택 250명");
    expect(line).not.toContain("학생 이름을 확인할 수 없어요");
  });

  it("shows one explicit state when the event student catalog is unavailable", () => {
    expect(
      formatStudents(
        Array.from({ length: 250 }, (_, index) => `student-${index}`),
        null,
      ),
    ).toBe("이벤트 상점 학생 정보를 확인할 수 없어요.");
  });

  it("sends the selected document and favorite command through one import operation", async () => {
    const envelope = createEmptyGuestPlanner();
    envelope.document.pyroxene.resources = {
      inputAt: "2026-09-01T00:00:00.000Z",
      pyroxene: 1200,
      oneTimeTicket: 1,
      tenTimeTicket: 2,
    };
    const favorite = { contentUid: "content-1", studentUid: "student-1" };
    envelope.favorites = [favorite];
    mockImportGuestPlannerState.mockImplementationOnce(async (...args: unknown[]) => {
      const plan = args[2] as { favorites: Array<{ run: () => Promise<void> }> };
      await plan.favorites[0]?.run();
      return {
        verified: [
          { sourceId: "current", datasetId: envelope.datasetId, type: "favorite", key: "content-1\u0000student-1" },
        ],
        failed: [{ sourceId: "current", datasetId: envelope.datasetId, type: "resources", key: "current" }],
        revisionConflict: true,
      };
    });

    const result = await action(
      actionArgs(
        new Request("https://mollulog.test/planner/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sources: [
              {
                id: "current",
                envelope,
                selection: {
                  resources: true,
                  options: false,
                  recordUids: [],
                  sourceKeys: [],
                  eventUids: [],
                  eventShopUids: [],
                  favorites: [favorite],
                },
              },
            ],
          }),
        }),
      ),
    );

    expect(mockImportGuestPlannerState).toHaveBeenCalledTimes(1);
    expect(mockFavoriteStudent).toHaveBeenCalledWith(env, 7, "student-1", "content-1", { ctx });
    expect(result).toMatchObject({
      success: false,
      verified: 1,
      failedLabels: ["현재 보유 재화"],
      revisionConflict: true,
      cleanupItems: {
        current: [{ type: "favorite", key: "content-1\u0000student-1" }],
      },
    });
  });

  it("passes a selected AP section through to the planner-state import", async () => {
    const envelope = createEmptyGuestPlanner();
    const ap = {
      accountLevel: 85,
      cafeRank: 8,
      comfort: 4_500,
      eventPlans: { "event-1": { accessAt: "2026-10-01T03:00:00.000Z" } },
    };
    envelope.document.ap = ap;
    mockImportGuestPlannerState.mockImplementationOnce(async (...args: unknown[]) => {
      const plan = args[2] as {
        sources: Array<{ document: { ap: unknown }; selection: { ap: boolean } }>;
      };
      expect(plan.sources[0]?.selection.ap).toBe(true);
      expect(plan.sources[0]?.document.ap).toEqual(ap);
      return {
        verified: [{ sourceId: "current", datasetId: envelope.datasetId, type: "ap", key: "current" }],
        failed: [],
        revisionConflict: false,
      };
    });

    const result = await action(
      actionArgs(
        new Request("https://mollulog.test/planner/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sources: [
              {
                id: "current",
                envelope,
                selection: {
                  resources: false,
                  options: false,
                  ap: true,
                  recordUids: [],
                  sourceKeys: [],
                  eventUids: [],
                  eventShopUids: [],
                  favorites: [],
                },
              },
            ],
          }),
        }),
      ),
    );

    expect(result).toMatchObject({
      success: true,
      verified: 1,
      cleanupItems: { current: [{ type: "ap", key: "current" }] },
    });
  });

  it("retains a selected AP section when its import item fails", async () => {
    const envelope = createEmptyGuestPlanner();
    envelope.document.ap = {
      accountLevel: 85,
      cafeRank: 8,
      comfort: 4_500,
      eventPlans: { "event-1": { accessAt: "2026-10-01T03:00:00.000Z" } },
    };
    mockImportGuestPlannerState.mockResolvedValueOnce({
      verified: [],
      failed: [{ sourceId: "current", datasetId: envelope.datasetId, type: "ap", key: "current" }],
      revisionConflict: false,
    });

    const result = await action(
      actionArgs(
        new Request("https://mollulog.test/planner/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sources: [
              {
                id: "current",
                envelope,
                selection: {
                  resources: false,
                  options: false,
                  ap: true,
                  recordUids: [],
                  sourceKeys: [],
                  eventUids: [],
                  eventShopUids: [],
                  favorites: [],
                },
              },
            ],
          }),
        }),
      ),
    );

    expect(result).toMatchObject({
      success: false,
      failedLabels: ["AP 플래너"],
      cleanupItems: { current: [] },
    });
  });

  it("does not report an unselected AP section as safe to clear", async () => {
    const envelope = createEmptyGuestPlanner();
    envelope.document.ap = { accountLevel: 85, cafeRank: null, comfort: null, eventPlans: {} };
    const result = await action(
      actionArgs(
        new Request("https://mollulog.test/planner/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sources: [
              {
                id: "current",
                envelope,
                selection: {
                  resources: false,
                  options: false,
                  ap: false,
                  recordUids: [],
                  sourceKeys: [],
                  eventUids: [],
                  eventShopUids: [],
                  favorites: [],
                },
              },
            ],
          }),
        }),
      ),
    );

    expect(result).toMatchObject({ success: true, cleanupItems: { current: [] } });
    expect(mockImportGuestPlannerState).toHaveBeenCalledWith(
      env,
      7,
      expect.objectContaining({
        sources: [expect.objectContaining({ selection: expect.objectContaining({ ap: false }) })],
        favorites: [],
      }),
      { ctx },
    );
  });

  it("preserves an unselected AP section when importing other guest sections", async () => {
    const envelope = createEmptyGuestPlanner();
    envelope.document.ap = { accountLevel: 85, cafeRank: null, comfort: null, eventPlans: {} };
    envelope.document.pyroxene.resources = {
      inputAt: "2026-09-01T00:00:00.000Z",
      pyroxene: 1200,
      oneTimeTicket: 0,
      tenTimeTicket: 0,
    };
    mockImportGuestPlannerState.mockImplementationOnce(async (...args: unknown[]) => {
      const plan = args[2] as { sources: Array<{ document: { ap: unknown }; selection: { resources: boolean } }> };
      expect(plan.sources[0]?.selection.resources).toBe(true);
      expect(plan.sources[0]?.document.ap).toEqual(envelope.document.ap);
      return {
        verified: [{ sourceId: "current", datasetId: envelope.datasetId, type: "resources", key: "current" }],
        failed: [],
        revisionConflict: false,
      };
    });

    const result = await action(
      actionArgs(
        new Request("https://mollulog.test/planner/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sources: [
              {
                id: "current",
                envelope,
                selection: {
                  resources: true,
                  options: false,
                  ap: false,
                  recordUids: [],
                  sourceKeys: [],
                  eventUids: [],
                  eventShopUids: [],
                  favorites: [],
                },
              },
            ],
          }),
        }),
      ),
    );

    expect(mockImportGuestPlannerState).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      success: true,
      verified: 1,
      failedLabels: [],
      cleanupItems: { current: [{ type: "resources", key: "current" }] },
    });
  });

  it("rejects a selected item that is not present in its submitted guest envelope", async () => {
    const envelope = createEmptyGuestPlanner();
    const result = await action(
      actionArgs(
        new Request("https://mollulog.test/planner/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sources: [
              {
                id: "current",
                envelope,
                selection: {
                  resources: false,
                  options: false,
                  recordUids: [],
                  sourceKeys: ["missing-source"],
                  eventUids: [],
                  eventShopUids: [],
                  favorites: [],
                },
              },
            ],
          }),
        }),
      ),
    );

    expect(result).toMatchObject({
      data: { success: false, failedLabels: ["선택한 항목이 원본 데이터와 일치하지 않아요"] },
      init: { status: 400 },
    });
    expect(mockImportGuestPlannerState).not.toHaveBeenCalled();
  });

  it("accepts a reappeared legacy key as a separate import source", async () => {
    const legacy = createEmptyGuestPyroxenePlanner();
    legacy.data.resources = {
      inputAt: "2026-09-01T00:00:00.000Z",
      pyroxene: 900,
      oneTimeTicket: 0,
      tenTimeTicket: 0,
    };
    const envelope = createGuestPlannerFromLegacySources({ pyroxene: legacy, eventShops: null });
    mockImportGuestPlannerState.mockImplementationOnce(async (...args: unknown[]) => {
      const plan = args[2] as { sources: Array<{ sourceId: string; datasetId: string }> };
      expect(plan.sources[0]).toMatchObject({ sourceId: "legacy-pyroxene", datasetId: legacy.datasetId });
      return {
        verified: [{ sourceId: "legacy-pyroxene", datasetId: legacy.datasetId, type: "resources", key: "current" }],
        failed: [],
        revisionConflict: false,
      };
    });

    const result = await action(
      actionArgs(
        new Request("https://mollulog.test/planner/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sources: [
              {
                id: "legacy-pyroxene",
                envelope,
                selection: {
                  resources: true,
                  options: false,
                  recordUids: [],
                  sourceKeys: [],
                  eventUids: [],
                  eventShopUids: [],
                  favorites: [],
                },
              },
            ],
          }),
        }),
      ),
    );

    expect(result).toMatchObject({
      success: true,
      verified: 1,
      cleanupItems: { "legacy-pyroxene": [{ type: "resources", key: "current" }] },
    });
  });

  it("does not mark an unselected current resource as cleanup-success when an older conflict import fails", async () => {
    const current = createEmptyGuestPlanner();
    current.document.pyroxene.resources = {
      inputAt: "2026-09-28T00:00:00.000Z",
      pyroxene: 2400,
      oneTimeTicket: 0,
      tenTimeTicket: 0,
    };
    const legacy = createEmptyGuestPyroxenePlanner();
    legacy.data.resources = {
      inputAt: "2026-09-27T00:00:00.000Z",
      pyroxene: 1800,
      oneTimeTicket: 0,
      tenTimeTicket: 0,
    };
    const legacyEnvelope = createGuestPlannerFromLegacySources({ pyroxene: legacy, eventShops: null });
    mockImportGuestPlannerState.mockResolvedValueOnce({
      verified: [],
      failed: [{ sourceId: "legacy-pyroxene", datasetId: legacy.datasetId, type: "resources", key: "current" }],
      revisionConflict: false,
    });

    const result = await action(
      actionArgs(
        new Request("https://mollulog.test/planner/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sources: [
              {
                id: "current",
                envelope: current,
                selection: {
                  resources: false,
                  options: false,
                  recordUids: [],
                  sourceKeys: [],
                  eventUids: [],
                  eventShopUids: [],
                  favorites: [],
                },
              },
              {
                id: "legacy-pyroxene",
                envelope: legacyEnvelope,
                selection: {
                  resources: true,
                  options: false,
                  recordUids: [],
                  sourceKeys: [],
                  eventUids: [],
                  eventShopUids: [],
                  favorites: [],
                },
              },
            ],
          }),
        }),
      ),
    );

    expect(result).toMatchObject({
      success: false,
      cleanupItems: { current: [], "legacy-pyroxene": [] },
    });
  });

  it("shows the import-time resource note only for older, different guest amounts", () => {
    const html = renderToStaticMarkup(
      createElement(ResourceConflictComparison, {
        selected: "current",
        guestResources: {
          inputAt: "2026-09-27T00:00:00.000Z",
          pyroxene: 2400,
          oneTimeTicket: 0,
          tenTimeTicket: 0,
        },
        legacyResources: {
          inputAt: "2026-09-29T00:00:00.000Z",
          pyroxene: 1800,
          oneTimeTicket: 0,
          tenTimeTicket: 0,
        },
        accountResources: {
          inputAt: "2026-09-28T00:00:00.000Z",
          pyroxene: 100,
          oneTimeTicket: 0,
          tenTimeTicket: 0,
        },
        onChange: () => undefined,
      }),
    );

    expect(html.match(/가져온 시각 기준 보유량으로 저장돼요/g)).toHaveLength(1);
  });
});

describe("withComparedEventShopSelections", () => {
  const selection = {
    resources: true,
    options: false,
    recordUids: ["record000001"],
    sourceKeys: [],
    eventUids: [],
    eventShopUids: ["shop-1", "shop-2"],
    favorites: [],
    ap: false,
  };
  const availableRow = (shopStateUid: string) => ({
    timelineUid: `timeline-${shopStateUid}`,
    shopStateUid,
    status: "available" as const,
    eventName: "이벤트",
    state: null,
    defaultState: null,
    displayCatalog: null,
  });

  it("keeps only event-shop selections whose account plan was compared", () => {
    const compared = comparedEventShopStateUids({
      success: true,
      states: [
        availableRow("shop-1"),
        { timelineUid: "timeline-shop-2", shopStateUid: "shop-2", status: "unavailable" },
      ],
    });

    expect(withComparedEventShopSelections({ current: selection }, compared)).toEqual({
      current: { ...selection, eventShopUids: ["shop-1"] },
    });
  });

  it("blocks every event-shop selection when the account lookup fails inside a successful response", () => {
    const compared = comparedEventShopStateUids({
      success: true,
      states: ["shop-1", "shop-2"].map((shopStateUid) => ({
        timelineUid: `timeline-${shopStateUid}`,
        shopStateUid,
        status: "unavailable" as const,
        eventName: "이벤트",
      })),
    });

    expect(withComparedEventShopSelections({ current: selection }, compared)).toEqual({
      current: { ...selection, eventShopUids: [] },
    });
  });

  it("blocks every event-shop selection when the comparison request fails or has not finished", () => {
    for (const response of [null, { success: false, states: [availableRow("shop-1")] }]) {
      expect(withComparedEventShopSelections({ current: selection }, comparedEventShopStateUids(response))).toEqual({
        current: { ...selection, eventShopUids: [] },
      });
    }
  });
});

describe("event shops whose account plan was not read", () => {
  function sourceWithShops() {
    const envelope = createEmptyGuestPlanner("dataset");
    const state = {} as (typeof envelope.document.eventShops)[string];
    envelope.document.eventShops = { "shop-1": state, "shop-2": state, "shop-3": state };
    return {
      id: "current",
      label: "비로그인 시 등록한 값",
      kind: "current" as const,
      envelope,
      selection: {
        resources: false,
        options: false,
        recordUids: [],
        sourceKeys: [],
        eventUids: [],
        eventShopUids: ["shop-1"],
        favorites: [],
        ap: false,
      },
    };
  }
  const cleanupItems = {
    current: ["shop-1", "shop-2", "shop-3"].map((key) => ({ type: "eventShop" as const, key })),
  };

  it("stay in the browser and out of the count when another shop is imported", () => {
    // shop-2 was compared and left unselected; shop-3 could not be compared, so it could not be chosen either.
    const [source] = withUncomparedEventShops([sourceWithShops()], new Set(["shop-1", "shop-2"]));

    expect(countUnselectedItemsToCleanup([source])).toBe(1);
    const { envelope, deletedCount } = applyGuestPlannerImportCleanup(source.envelope, [source], cleanupItems, true);
    expect(Object.keys(envelope.document.eventShops)).toEqual(["shop-3"]);
    expect(deletedCount).toBe(2);
  });

  it("are removed with the rest once every account plan was read", () => {
    const [source] = withUncomparedEventShops([sourceWithShops()], new Set(["shop-1", "shop-2", "shop-3"]));

    expect(countUnselectedItemsToCleanup([source])).toBe(2);
    const { envelope, deletedCount } = applyGuestPlannerImportCleanup(source.envelope, [source], cleanupItems, true);
    expect(envelope.document.eventShops).toEqual({});
    expect(deletedCount).toBe(3);
  });

  it("stay in an older version's conflict that also deletes a plan", () => {
    const state = {} as (typeof envelope.document.eventShops)[string];
    const eventShops = createEmptyGuestEventShopPlanner();
    eventShops.data.plans = Object.fromEntries(
      ["shop-1", "shop-3"].map((shopStateUid) => [shopStateUid, { timelineUid: "timeline", shopStateUid, state }]),
    );
    const conflict: GuestPlannerLegacyConflict = {
      id: "conflict",
      pyroxene: null,
      eventShops,
      keys: {
        pyroxene: {
          resources: false,
          records: [],
          options: false,
          eventTrials: [],
          favorites: [],
          collectedSourceKeys: [],
        },
        eventShopUids: ["shop-1", "shop-3"],
        removed: {
          resources: false,
          records: [],
          eventTrials: [],
          favorites: [],
          collectedSourceKeys: [],
          eventShopUids: ["shop-9"],
        },
      },
    };
    const envelope = createEmptyGuestPlanner("dataset");
    envelope.legacyConflicts = [conflict];
    const conflictEnvelope = createGuestPlannerConflictEnvelope(conflict, "eventShops");
    if (!conflictEnvelope) throw new Error("Fixture conflict is missing.");
    const [source] = withUncomparedEventShops(
      [
        {
          id: "legacy",
          label: "이전 버전 화면에서 저장한 값",
          kind: "legacyConflict" as const,
          envelope: conflictEnvelope,
          legacyConflict: conflict,
          conflictSource: "eventShops" as const,
          conflictResolutionSections: ["eventShops" as const],
          conflictDeletionCount: 1,
        },
      ],
      new Set(["shop-1"]),
    );

    const cleanup = applyGuestPlannerImportCleanup(
      envelope,
      [source],
      { legacy: ["shop-1", "shop-3"].map((key) => ({ type: "eventShop" as const, key })) },
      true,
    );
    expect(cleanup.deletedCount).toBe(2);
    const [left] = cleanup.envelope.legacyConflicts;
    expect(Object.keys(left.eventShops?.data.plans ?? {})).toEqual(["shop-3"]);
    expect(left.keys.eventShopUids).toEqual(["shop-3"]);
    expect(left.keys.removed.eventShopUids).toEqual([]);
  });
});
