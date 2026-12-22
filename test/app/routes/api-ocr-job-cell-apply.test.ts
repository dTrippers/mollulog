import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { OCR_INVENTORY_REVIEW_RULE_VERSION } from "~/domain/ocr-inventory-review";
import { getLogger } from "~/lib/observability.server";
import { getItemCatalogResources } from "~/models/item-catalog";
import { getOcrJob } from "~/models/ocr-job";
import { createAndApplySyncDraft, getSyncDraftBySourceRef } from "~/models/sync-draft";
import { getUserResourceInventoryMapByItemUids } from "~/models/user-resource-inventory";
import { action } from "~/routes/api.ocr.jobs.$jobUid.apply";
import typedResult from "../../fixtures/item-inventory-typed-uids.v2.json";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: jest.fn() }));
jest.mock("~/models/item-catalog", () => ({ getItemCatalogResources: jest.fn() }));
jest.mock("~/models/ocr-job", () => ({ getOcrJob: jest.fn() }));
jest.mock("~/models/sync-draft", () => ({ createAndApplySyncDraft: jest.fn(), getSyncDraftBySourceRef: jest.fn() }));
jest.mock("~/models/user-resource-inventory", () => ({ getUserResourceInventoryMapByItemUids: jest.fn() }));
jest.mock("~/models/student", () => ({ getAllStudentsMap: jest.fn() }));

type DataResult<T> = { type: "DataWithResponseInit"; data: T; init: ResponseInit | null };
const mockedGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockedGetLogger = getLogger as jest.MockedFunction<typeof getLogger>;
const mockedGetItemCatalogResources = getItemCatalogResources as jest.MockedFunction<typeof getItemCatalogResources>;
const mockedGetOcrJob = getOcrJob as jest.MockedFunction<typeof getOcrJob>;
const mockedCreateAndApply = createAndApplySyncDraft as jest.MockedFunction<typeof createAndApplySyncDraft>;
const mockedGetDraft = getSyncDraftBySourceRef as jest.MockedFunction<typeof getSyncDraftBySourceRef>;
const mockedGetInventory = getUserResourceInventoryMapByItemUids as jest.MockedFunction<
  typeof getUserResourceInventoryMapByItemUids
>;
const env = { KV_CACHE: { get: jest.fn(async () => null) } } as unknown as Env;
const ctx = { waitUntil: jest.fn() };
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
const job = {
  uid: "job-1",
  jobKind: "item_inventory_images_v1",
  status: "review_ready",
  generation: 4,
  images: [{ uid: "image-1", filename: "screen.png", status: "succeeded", inputSha256: "a".repeat(64) }],
  result: {
    images: [
      {
        filename: "screen.png",
        observations: [
          { resource_uid: "100", quantity: 2, quantity_exact: true, candidates: [{ uid: "100", score: 0.9 }] },
          { resource_uid: "200", quantity: 3, quantity_exact: true, candidates: [{ uid: "200", score: 0.8 }] },
          { resource_uid: null, quantity: null, quantity_exact: false, candidates: [] },
        ],
      },
    ],
  },
  versions: { model: "m", catalog: "c", schema: "s" },
};

function expectDataResult<T>(result: unknown): DataResult<T> {
  expect(result).toMatchObject({ type: "DataWithResponseInit" });
  return result as DataResult<T>;
}

function createArgs(body: Record<string, unknown>) {
  return createRawArgs({ reviewRuleVersion: OCR_INVENTORY_REVIEW_RULE_VERSION, ...body });
}

function createRawArgs(body: unknown) {
  return {
    request: new Request("https://mollulog.net/api/ocr/jobs/job-1/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    context: { cloudflare: { env, ctx } },
    params: { jobUid: "job-1" },
  } as never;
}

describe("OCR cell apply", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetActiveSensei.mockResolvedValue({ id: 7 } as never);
    mockedGetLogger.mockReturnValue(logger);
    mockedGetOcrJob.mockResolvedValue(job as never);
    mockedGetDraft.mockResolvedValue(null);
    mockedGetItemCatalogResources.mockResolvedValue([
      { uid: "100", name: "A", rarity: 1, type: "item", category: null, subCategory: null },
      { uid: "200", name: "B", rarity: 1, type: "item", category: null, subCategory: null },
      { uid: "300", name: "C", rarity: 1, type: "item", category: null, subCategory: null },
      { uid: "501000", name: "모자 만능 설계도", rarity: 1, type: "equipment", category: "hat", subCategory: null },
      { uid: "23", name: "엘리그마", rarity: 1, type: "item", category: "coin", subCategory: null },
      {
        uid: "23",
        name: "티타늄 해머",
        rarity: 4,
        type: "equipment",
        category: "weapon_exp_growth_b",
        subCategory: null,
      },
    ] as never);
    mockedGetInventory.mockResolvedValue({ "100": 1, "200": 3, "300": 0, "501000": 2, "equipment:23": 0 });
    mockedCreateAndApply.mockResolvedValue({
      draft: { status: "applied", appliedAt: "2026-01-01T00:00:00.000Z" },
      alreadyApplied: false,
    } as never);
  });

  it("applies AOI v2 identities using existing inventory keys, preserving type collisions and candidate source", async () => {
    mockedGetOcrJob.mockResolvedValue({
      ...job,
      result: typedResult,
      versions: { ...job.versions, schema: "2" },
    } as never);
    const response = expectDataResult<{ summary: { applicableChanged: number } }>(
      await action(createArgs({ resultGeneration: 4, cells: [{ imageUid: "image-1", position: 3, itemUid: "100" }] })),
    );
    expect(response.init?.status).toBe(201);
    expect(mockedGetInventory).toHaveBeenCalledWith(env, 7, ["23", "equipment:23", "501000", "100"]);
    expect(mockedCreateAndApply).toHaveBeenCalledWith(
      env,
      7,
      expect.objectContaining({
        entries: [
          expect.objectContaining({ entryKey: "23", value: 7 }),
          expect.objectContaining({ entryKey: "equipment:23", value: 8 }),
          expect.objectContaining({ entryKey: "501000", value: 9 }),
          expect.objectContaining({
            entryKey: "100",
            value: 4,
            meta: expect.objectContaining({ selectionSource: "ocr_candidate", candidateScore: 0.8 }),
          }),
        ],
      }),
    );
  });

  it("does not apply duplicate aliases or unknown typed resources as a different resource type", async () => {
    mockedGetOcrJob.mockResolvedValue({
      ...job,
      result: {
        images: [
          {
            filename: "screen.png",
            observations: [
              { resource_uid: "item:100", quantity: 10, quantity_exact: true },
              { resource_uid: "100", quantity: 11, quantity_exact: true },
              { resource_uid: "equipment:200", quantity: 12, quantity_exact: true },
              { resource_uid: "item:501000", quantity: 13, quantity_exact: true },
              { resource_uid: "item:300", quantity: 14, quantity_exact: true },
            ],
          },
        ],
      },
    } as never);
    const response = expectDataResult<{ summary: { unresolvedUids: unknown[]; omitted: number } }>(
      await action(createArgs({ resultGeneration: 4, cells: [] })),
    );
    // `item:100` and `100` are one UID shown with two quantities in one image.
    expect(response.data.summary).toMatchObject({
      unresolvedUids: [{ itemUid: "100", reason: "split_within_image" }],
      omitted: 4,
    });
    expect(mockedCreateAndApply).toHaveBeenCalledWith(
      env,
      7,
      expect.objectContaining({ entries: [expect.objectContaining({ entryKey: "300", value: 14 })] }),
    );
  });

  it("compares typed recognition with the existing saved quantity", async () => {
    mockedGetOcrJob.mockResolvedValue({
      ...job,
      result: {
        images: [
          { filename: "screen.png", observations: [{ resource_uid: "item:200", quantity: 3, quantity_exact: true }] },
        ],
      },
    } as never);
    const response = expectDataResult<{ error: string }>(await action(createArgs({ resultGeneration: 4, cells: [] })));
    expect(response.data.error).toBe("변경된 수량이 없어요");
    expect(mockedCreateAndApply).not.toHaveBeenCalled();
  });

  it("rejects a stale generation before applying", async () => {
    const response = expectDataResult<{ error: string; code?: string }>(
      await action(createArgs({ resultGeneration: 3, cells: [{ imageUid: "image-1", position: 0, quantity: 2 }] })),
    );
    expect(response.init?.status).toBe(409);
    // Only another review rule is answered with a code; a stale generation keeps its message alone.
    expect(response.data.code).toBeUndefined();
    expect(response.data.error).toBe("인식 결과가 최신 상태가 아니에요. 결과를 새로고침해 주세요");
    expect(mockedCreateAndApply).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith("OCR job application rejected", {
      jobKind: "item_inventory_images_v1",
      status: 409,
      reason: "result_generation_stale",
      field: undefined,
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("partially applies safe changed cells and reports UIDs the user set different quantities on", async () => {
    const response = expectDataResult<{ summary: { applicableChanged: number; unresolvedUids: unknown[] } }>(
      await action(
        createArgs({
          resultGeneration: 4,
          cells: [
            { imageUid: "image-1", position: 0, quantity: 2 },
            { imageUid: "image-1", position: 1, itemUid: "100", quantity: 3 },
            { imageUid: "image-1", position: 2, itemUid: "300", quantity: 7 },
          ],
        }),
      ),
    );
    expect(response.init?.status).toBe(201);
    expect(response.data.summary).toMatchObject({
      applicableChanged: 1,
      unresolvedUids: [{ itemUid: "100", reason: "user_quantity_conflict" }],
    });
    expect(mockedCreateAndApply).toHaveBeenCalledWith(
      env,
      7,
      expect.objectContaining({ entries: [expect.objectContaining({ entryKey: "300", value: 7 })] }),
    );
  });

  it("rejects an apply computed with another review rule version", async () => {
    for (const body of [
      { resultGeneration: 4, cells: [] },
      { resultGeneration: 4, reviewRuleVersion: "duplicate-omission.v0", cells: [] },
    ]) {
      const response = expectDataResult<{ error: string; code?: string }>(await action(createRawArgs(body)));
      expect(response.init?.status).toBe(409);
      expect(response.data.code).toBe("review_rule_version_stale");
      // A page built before the rule check shows this text as is: it asks for a reload, not a result refresh.
      expect(response.data.error).toBe(
        "페이지가 최신 상태가 아니라 반영할 수 없어요. 새로고침한 뒤 다시 확인해 주세요.",
      );
    }
    expect(mockedCreateAndApply).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith("OCR job application rejected", {
      jobKind: "item_inventory_images_v1",
      status: 409,
      reason: "review_rule_version_stale",
      field: undefined,
    });
  });

  it("applies a UID agreed by several images and records its votes", async () => {
    mockedGetOcrJob.mockResolvedValue({
      ...job,
      images: [
        { uid: "image-1", filename: "one.png", status: "succeeded", inputSha256: "a".repeat(64) },
        { uid: "image-2", filename: "two.png", status: "succeeded", inputSha256: "b".repeat(64) },
        { uid: "image-3", filename: "three.png", status: "succeeded", inputSha256: "c".repeat(64) },
      ],
      result: {
        images: [
          { filename: "one.png", observations: [{ resource_uid: "100", quantity: 9, quantity_exact: true }] },
          { filename: "two.png", observations: [{ resource_uid: "100", quantity: 9, quantity_exact: true }] },
          { filename: "three.png", observations: [{ resource_uid: "100", quantity: 8, quantity_exact: true }] },
        ],
      },
    } as never);
    const response = expectDataResult<{ summary: { applicableChanged: number; omitted: number } }>(
      await action(createArgs({ resultGeneration: 4, cells: [] })),
    );

    expect(response.init?.status).toBe(201);
    expect(response.data.summary).toMatchObject({ applicableChanged: 1, omitted: 1 });
    expect(mockedCreateAndApply).toHaveBeenCalledWith(
      env,
      7,
      expect.objectContaining({
        entries: [
          expect.objectContaining({
            entryKey: "100",
            value: 9,
            meta: expect.objectContaining({
              cells: [
                { imageIndex: 0, position: 0 },
                { imageIndex: 1, position: 0 },
              ],
              observedQuantities: [8, 9, 9],
              selectionSource: "stored_recognition",
              imageUids: ["image-1", "image-2"],
            }),
          }),
        ],
      }),
    );
  });

  it("applies untouched safe cells when the sparse patch array is empty", async () => {
    const response = expectDataResult<{ summary: { applicableChanged: number } }>(
      await action(createArgs({ resultGeneration: 4, cells: [] })),
    );

    expect(response.init?.status).toBe(201);
    expect(response.data.summary.applicableChanged).toBe(1);
    expect(mockedCreateAndApply).toHaveBeenCalledWith(
      env,
      7,
      expect.objectContaining({ entries: [expect.objectContaining({ entryKey: "100", value: 2 })] }),
    );
  });

  it("accepts a type-prefixed equipment UID when the catalog source UID collides", async () => {
    await action(
      createArgs({
        resultGeneration: 4,
        cells: [{ imageUid: "image-1", position: 2, itemUid: "equipment:23", quantity: 4 }],
      }),
    );

    expect(mockedCreateAndApply).toHaveBeenCalledWith(
      env,
      7,
      expect.objectContaining({
        entries: expect.arrayContaining([expect.objectContaining({ entryKey: "equipment:23", value: 4 })]),
      }),
    );
  });

  it("accepts a canonical universal equipment blueprint UID from manual review", async () => {
    await action(
      createArgs({
        resultGeneration: 4,
        cells: [{ imageUid: "image-1", position: 2, itemUid: "501000", quantity: 4 }],
      }),
    );

    expect(mockedCreateAndApply).toHaveBeenCalledWith(
      env,
      7,
      expect.objectContaining({
        entries: expect.arrayContaining([expect.objectContaining({ entryKey: "501000", value: 4 })]),
      }),
    );
  });

  it("rejects unknown catalog UIDs and duplicate patch addresses", async () => {
    const unknown = expectDataResult<{ error: string }>(
      await action(createArgs({ resultGeneration: 4, cells: [{ imageUid: "image-1", position: 2, itemUid: "999" }] })),
    );
    expect(unknown.init?.status).toBe(400);
    const duplicate = expectDataResult<{ error: string }>(
      await action(
        createArgs({
          resultGeneration: 4,
          cells: [
            { imageUid: "image-1", position: 2, quantity: 1 },
            { imageUid: "image-1", position: 2, quantity: 2 },
          ],
        }),
      ),
    );
    expect(duplicate.init?.status).toBe(400);
  });

  describe("screen-share result", () => {
    const scan = {
      ...job,
      uid: "scan-1",
      inputSource: "screen_share",
      images: [
        { uid: "frame-1", filename: "frame-0001.webp", status: "succeeded", inputSha256: "a".repeat(64) },
        { uid: "frame-2", filename: "frame-0002.webp", status: "succeeded", inputSha256: "b".repeat(64) },
      ],
      result: {
        images: [
          {
            filename: "frame-0001.webp",
            observations: [{ resource_uid: "300", quantity: 4, quantity_exact: true, candidates: [] }],
          },
          {
            filename: "frame-0002.webp",
            observations: [{ resource_uid: "300", quantity: 5, quantity_exact: true, candidates: [] }],
          },
        ],
      },
    };

    it("applies the quantity picked for an undecided UID, addressed by frame UID, after the scan stopped", async () => {
      mockedGetOcrJob.mockResolvedValue(scan as never);

      const response = expectDataResult<{ summary: { applicableChanged: number } }>(
        await action(createArgs({ resultGeneration: 4, cells: [{ imageUid: "frame-2", position: 0, quantity: 5 }] })),
      );

      expect(response.init?.status).toBe(201);
      expect(mockedCreateAndApply).toHaveBeenCalledWith(
        env,
        7,
        expect.objectContaining({
          toolName: "화면 공유로 아이템 인식",
          entries: [expect.objectContaining({ entryKey: "300", value: 5 })],
        }),
      );
    });

    it("applies nothing for an undecided UID that was not picked", async () => {
      mockedGetOcrJob.mockResolvedValue(scan as never);

      const response = expectDataResult<{ error: string }>(
        await action(createArgs({ resultGeneration: 4, cells: [] })),
      );

      expect(response.init?.status).toBe(400);
      expect(mockedCreateAndApply).not.toHaveBeenCalled();
    });

    it("rejects a cell addressed by image position instead of image UID", async () => {
      mockedGetOcrJob.mockResolvedValue(scan as never);

      const response = expectDataResult<{ error: string }>(
        await action(createArgs({ resultGeneration: 4, cells: [{ imageIndex: 1, position: 0, quantity: 5 }] })),
      );

      expect(response.init?.status).toBe(400);
      expect(response.data.error).toBe("반영할 셀 정보를 확인해주세요");
    });
  });
});
