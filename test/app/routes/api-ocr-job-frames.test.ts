import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { buildOcrInventoryCatalogResources } from "~/domain/ocr-resource-identity";
import { getLogger } from "~/lib/observability.server";
import { getItemCatalogResourceMap } from "~/models/item-catalog";
import { getOcrLiveScanProgress, OcrQuotaExceededError, reserveOcrLiveFrame } from "~/models/ocr-job";
import { action, loader } from "~/routes/api.ocr.jobs.$jobUid.frames";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: jest.fn() }));
jest.mock("~/models/item-catalog", () => ({ getItemCatalogResourceMap: jest.fn() }));
jest.mock("~/models/ocr-job", () => {
  class OcrQuotaExceededError extends Error {
    constructor(readonly quota: unknown) {
      super("최근 7일 동안 업로드할 수 있는 이미지를 모두 사용했어요");
    }
  }
  return { getOcrLiveScanProgress: jest.fn(), reserveOcrLiveFrame: jest.fn(), OcrQuotaExceededError };
});

type DataResult<T> = { type: "DataWithResponseInit"; data: T; init: ResponseInit | null };
const env = {} as Env;
const ctx = { waitUntil: jest.fn() } as unknown as ExecutionContext;
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };

function args(method: string, url: string, body?: unknown) {
  return {
    request: new Request(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    context: { cloudflare: { env, ctx } },
    params: { jobUid: "scan-1" },
  } as never;
}

describe("screen-share frames route", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getActiveSensei as jest.Mock<typeof getActiveSensei>).mockResolvedValue({ id: 7 } as never);
    (getLogger as jest.Mock<typeof getLogger>).mockReturnValue(logger as never);
    const catalog = buildOcrInventoryCatalogResources([
      { uid: "100", name: "A", rarity: 2, type: "item", category: null, subCategory: null },
    ] as never);
    (getItemCatalogResourceMap as jest.Mock<typeof getItemCatalogResourceMap>).mockResolvedValue(
      Object.fromEntries(catalog.map((resource) => [resource.inventoryUid, resource])) as never,
    );
  });

  it("returns the frame results after the cursor as cells with their catalog resources", async () => {
    (getOcrLiveScanProgress as jest.Mock<typeof getOcrLiveScanProgress>).mockResolvedValue({
      job: {
        uid: "scan-1",
        status: "capturing",
        generation: 1,
        progress: { completed: 1, failed: 0, total: 2 },
        images: [
          { uid: "frame-1", filename: "frame-0001.webp", status: "succeeded", inputSha256: "a".repeat(64) },
          { uid: "frame-2", filename: "frame-0002.webp", status: "queued", inputSha256: "b".repeat(64) },
        ],
      },
      results: [
        {
          cursor: 11,
          imageUid: "frame-1",
          result: {
            filename: "frame-0001.webp",
            observations: [{ resource_uid: "item:100", quantity: 12, quantity_exact: true, candidates: [] }],
          },
        },
      ],
      cursor: 11,
    } as never);

    const response = (await loader(
      args("GET", "https://mollulog.net/api/ocr/jobs/scan-1/frames?after=4"),
    )) as DataResult<{
      frames: Array<{ cursor: number; imageUid: string; cells: Array<Record<string, unknown>> }>;
      resources: Record<string, unknown>;
      cursor: number;
    }>;

    expect(getOcrLiveScanProgress).toHaveBeenCalledWith(env, 7, "scan-1", 4, { ctx });
    expect(response.data.cursor).toBe(11);
    expect(response.data.frames).toEqual([
      {
        cursor: 11,
        imageUid: "frame-1",
        cells: [
          expect.objectContaining({
            position: 0,
            itemUid: "100",
            quantity: 12,
            quantityExact: true,
            status: "recognized",
          }),
        ],
      },
    ]);
    expect(response.data.resources).toEqual({ "100": { assetUid: "100", resourceType: "item", name: "A", rarity: 2 } });
  });

  it("rejects a cursor that is not a non-negative integer", async () => {
    const response = (await loader(
      args("GET", "https://mollulog.net/api/ocr/jobs/scan-1/frames?after=-1"),
    )) as DataResult<unknown>;

    expect(response.init?.status).toBe(400);
    expect(getOcrLiveScanProgress).not.toHaveBeenCalled();
  });

  it("answers a reservation refused for the quota with 429 and the quota", async () => {
    const quota = { limit: 200, used: 200, remaining: 0, windowDays: 7, nextAvailableAt: null };
    (reserveOcrLiveFrame as jest.Mock<typeof reserveOcrLiveFrame>).mockRejectedValue(
      new (OcrQuotaExceededError as unknown as new (quota: unknown) => Error)(quota),
    );

    const response = (await action(
      args("POST", "https://mollulog.net/api/ocr/jobs/scan-1/frames", {
        contentType: "image/webp",
        byteSize: 100,
        sha256: "c".repeat(64),
      }),
    )) as DataResult<{ quota: unknown }>;

    expect(response.init?.status).toBe(429);
    expect(response.data.quota).toEqual(quota);
  });

  it("answers a repeated frame with 200 and a new one with 201", async () => {
    const reserve = reserveOcrLiveFrame as jest.Mock<typeof reserveOcrLiveFrame>;
    const body = { contentType: "image/webp", byteSize: 100, sha256: "c".repeat(64) };
    reserve.mockResolvedValueOnce({
      frame: { imageUid: "frame-1", status: "queued", uploadUrl: null, existing: true },
    } as never);
    reserve.mockResolvedValueOnce({
      frame: { imageUid: "frame-2", status: "pending_upload", uploadUrl: "https://r2", existing: false },
    } as never);

    const repeated = (await action(
      args("POST", "https://mollulog.net/api/ocr/jobs/scan-1/frames", body),
    )) as DataResult<unknown>;
    const created = (await action(
      args("POST", "https://mollulog.net/api/ocr/jobs/scan-1/frames", body),
    )) as DataResult<unknown>;

    expect(repeated.init?.status).toBe(200);
    expect(created.init?.status).toBe(201);
  });
});
