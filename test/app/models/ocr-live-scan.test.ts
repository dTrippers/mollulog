import { afterEach, describe, expect, it, jest } from "@jest/globals";
import type { Client } from "pg";
import {
  claimOcrTask,
  commitOcrTaskResult,
  confirmOcrLiveFrame,
  getOcrLiveScanProgress,
  getOcrUploadQuota,
  OcrQuotaExceededError,
  publishPendingOcrOutbox,
  reconcileOcrJobs,
  reserveOcrLiveFrame,
  stopOcrLiveScan,
} from "~/models/ocr-job";

const FRAME_SHA = "f".repeat(64);

function quotaOf(used: number) {
  return { limit: 200, used, remaining: 200 - used, windowDays: 7, nextAvailableAt: null };
}

const jobRow = {
  uid: "scan-1",
  userId: 7,
  jobKind: "item_inventory_images_v1",
  status: "capturing",
  generation: 1,
  totalImages: 1,
  completedImages: 0,
  failedImages: 0,
  createdAt: new Date("2026-12-05T00:00:00Z"),
  updatedAt: new Date("2026-12-05T00:00:00Z"),
  expiresAt: new Date("2026-12-06T00:00:00Z"),
  purgeAfter: new Date("2026-12-09T00:00:00Z"),
  inputSource: "screen_share" as "upload" | "screen_share",
};

const frameRow = {
  uid: "frame-1",
  jobUid: "scan-1",
  objectKey: "ocr/local/scan-1/frame-1",
  originalFilename: "frame-0001.webp",
  contentType: "image/webp",
  byteSize: 1200,
  inputSha256: FRAME_SHA,
  status: "queued",
  generation: 1,
};

function jobDatabaseRow(overrides: Partial<typeof jobRow> = {}): unknown[] {
  const row = { ...jobRow, ...overrides };
  return [
    1,
    row.uid,
    row.userId,
    row.jobKind,
    row.status,
    row.generation,
    row.totalImages,
    row.completedImages,
    row.failedImages,
    row.createdAt,
    row.updatedAt,
    row.createdAt,
    null,
    row.expiresAt,
    row.purgeAfter,
    null,
    null,
    null,
    row.inputSource,
  ];
}

function frameDatabaseRow(overrides: Partial<typeof frameRow> = {}): unknown[] {
  const row = { ...frameRow, ...overrides };
  return [
    1,
    row.uid,
    row.jobUid,
    row.objectKey,
    row.originalFilename,
    row.contentType,
    row.byteSize,
    row.inputSha256,
    row.status,
    row.generation,
    null,
    null,
    null,
    new Date("2026-12-05T00:00:00Z"),
    new Date("2026-12-05T00:00:00Z"),
    null,
  ];
}

type QueryConfig = { text: string; rowMode?: string };

function queryText(query: string | QueryConfig): string {
  return typeof query === "string" ? query : query.text;
}

function createClient(rowsFor: (sql: string, values?: unknown[]) => unknown[]) {
  const query = jest.fn(async (queryConfig: string | QueryConfig, values?: unknown[]) => ({
    rows: rowsFor(queryText(queryConfig), values),
    rowCount: 1,
  }));
  const client = {
    connect: jest.fn(async () => undefined),
    end: jest.fn(async () => undefined),
    query,
  } as unknown as Client;
  return { client, query };
}

function sqlOf(query: ReturnType<typeof createClient>["query"]): string {
  return query.mock.calls.map(([queryConfig]) => queryText(queryConfig)).join("\n");
}

/** The JSON payload stored with an outbox row. */
function outboxPayload(query: ReturnType<typeof createClient>["query"]): Record<string, unknown> | undefined {
  const call = query.mock.calls.find(([config]) => queryText(config).startsWith('insert into "ocr_outbox"'));
  const payload = call?.[1]?.find((value) => typeof value === "string" && value.startsWith("{"));
  return typeof payload === "string" ? JSON.parse(payload) : undefined;
}

function createEnv(overrides: Partial<Env> = {}): Env {
  return {
    HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive,
    OCR_UPLOADS: { delete: jest.fn(async () => undefined) } as unknown as R2Bucket,
    OCR_R2_ACCOUNT_ID: "account",
    OCR_R2_ACCESS_KEY_ID: "access",
    OCR_R2_SECRET_ACCESS_KEY: "secret",
    OCR_R2_BUCKET_NAME: "bucket",
    ...overrides,
  } as Env;
}

/** Rows of a scan: the job row, its frames, and the image quota already used in the window. */
function scanRows({
  job = jobDatabaseRow(),
  frames = [] as unknown[][],
  usedImages = 0,
  returning = [] as unknown[][],
} = {}) {
  return (sql: string) => {
    if (sql.startsWith('select "total_images", "submitted_at" from "ocr_jobs"')) {
      return usedImages > 0 ? [[usedImages, new Date()]] : [];
    }
    if (sql.startsWith('select "total_images", "created_at" from "ocr_jobs"')) return [];
    if (sql.includes('from "ocr_jobs"')) return [job];
    if (
      sql.startsWith('insert into "ocr_images"') ||
      (sql.startsWith('update "ocr_images"') && sql.includes("returning"))
    ) {
      return returning;
    }
    if (sql.includes('from "ocr_images"')) return frames;
    return [];
  };
}

afterEach(() => {
  jest.useRealTimers();
});

describe("screen-share frame reservation", () => {
  it("returns the frame already sent for a repeated SHA-256 instead of reserving another", async () => {
    const { client, query } = createClient(scanRows({ frames: [frameDatabaseRow()] }));

    const reserved = await reserveOcrLiveFrame(
      createEnv(),
      7,
      "scan-1",
      { contentType: "image/webp", byteSize: 1200, sha256: FRAME_SHA },
      { createClient: () => client },
    );

    expect(reserved.frame).toEqual({ imageUid: "frame-1", status: "queued", uploadUrl: null, existing: true });
    expect(sqlOf(query)).not.toContain('insert into "ocr_images"');
  });

  it("reserves a new frame for a SHA-256 whose earlier frame failed recognition", async () => {
    const { client, query } = createClient(
      scanRows({
        frames: [frameDatabaseRow({ status: "failed" })],
        returning: [frameDatabaseRow({ uid: "frame-2", status: "pending_upload" })],
      }),
    );

    const reserved = await reserveOcrLiveFrame(
      createEnv(),
      7,
      "scan-1",
      { contentType: "image/webp", byteSize: 1200, sha256: FRAME_SHA },
      { createClient: () => client },
    );

    expect(reserved.frame).toEqual(expect.objectContaining({ imageUid: "frame-2", existing: false }));
    expect(sqlOf(query)).toContain('insert into "ocr_images"');
    // The failed frame stays in the scan, so the count includes it and the new frame.
    const update = query.mock.calls.find(([config]) =>
      queryText(config).startsWith('update "ocr_jobs" set "total_images"'),
    );
    expect(update?.[1]?.[0]).toBe(2);
  });

  it("signs the reserved size on the frame upload URL", async () => {
    const { client } = createClient(scanRows({ frames: [frameDatabaseRow({ status: "pending_upload" })] }));

    const reserved = await reserveOcrLiveFrame(
      createEnv(),
      7,
      "scan-1",
      { contentType: "image/webp", byteSize: 1200, sha256: FRAME_SHA },
      { createClient: () => client },
    );

    const uploadUrl = new URL(reserved.frame.uploadUrl as string);
    expect(uploadUrl.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;host");
  });

  it("signs the upload again for a retried reservation that was never uploaded", async () => {
    const { client } = createClient(scanRows({ frames: [frameDatabaseRow({ status: "pending_upload" })] }));

    const reserved = await reserveOcrLiveFrame(
      createEnv(),
      7,
      "scan-1",
      { contentType: "image/webp", byteSize: 1200, sha256: FRAME_SHA },
      { createClient: () => client },
    );

    expect(reserved.frame.existing).toBe(true);
    expect(reserved.frame.uploadUrl).toContain("frame-1");
  });

  it("counts a new frame against the image quota as soon as it is reserved", async () => {
    const { client, query } = createClient(
      scanRows({
        usedImages: 10,
        returning: [frameDatabaseRow({ uid: "frame-2", status: "pending_upload", inputSha256: "e".repeat(64) })],
      }),
    );

    const reserved = await reserveOcrLiveFrame(
      createEnv(),
      7,
      "scan-1",
      { contentType: "image/webp", byteSize: 1200, sha256: "e".repeat(64) },
      { createClient: () => client },
    );

    expect(reserved.frame).toEqual(expect.objectContaining({ imageUid: "frame-2", existing: false }));
    expect(reserved.quota.remaining).toBe(200 - 10 - 1);
    const update = query.mock.calls.find(([config]) =>
      queryText(config).startsWith('update "ocr_jobs" set "total_images"'),
    );
    expect(update?.[1]?.[0]).toBe(1);
  });

  it("refuses a frame once the image quota is used up", async () => {
    const { client, query } = createClient(scanRows({ usedImages: 200 }));

    await expect(
      reserveOcrLiveFrame(
        createEnv(),
        7,
        "scan-1",
        { contentType: "image/webp", byteSize: 1200, sha256: "e".repeat(64) },
        { createClient: () => client },
      ),
    ).rejects.toThrow(new OcrQuotaExceededError(quotaOf(200), "screen_share"));
    expect(sqlOf(query)).not.toContain('insert into "ocr_images"');
  });

  it("names the image quota, not uploads, when a screen share runs out of it", () => {
    expect(new OcrQuotaExceededError(quotaOf(200), "screen_share").message).toBe(
      "최근 7일간 인식에 사용할 수 있는 이미지 한도를 모두 사용했어요",
    );
    // Screenshot and student uploads keep the upload wording.
    expect(new OcrQuotaExceededError(quotaOf(200)).message).toBe(
      "최근 7일 동안 업로드할 수 있는 스크린샷 수를 모두 사용했어요",
    );
  });

  it("refuses a frame for a scan that is no longer capturing", async () => {
    const { client } = createClient(scanRows({ job: jobDatabaseRow({ status: "processing" }) }));

    await expect(
      reserveOcrLiveFrame(
        createEnv(),
        7,
        "scan-1",
        { contentType: "image/webp", byteSize: 1200, sha256: "e".repeat(64) },
        { createClient: () => client },
      ),
    ).rejects.toMatchObject({ status: 409, message: "화면 공유가 이미 끝났어요" });
  });

  it("does not treat a screenshot job as a screen share", async () => {
    const { client } = createClient(scanRows({ job: jobDatabaseRow({ inputSource: "upload" }) }));

    await expect(
      reserveOcrLiveFrame(
        createEnv(),
        7,
        "scan-1",
        { contentType: "image/webp", byteSize: 1200, sha256: "e".repeat(64) },
        { createClient: () => client },
      ),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("screen-share frame confirmation", () => {
  it("returns the current state for a retried confirmation without checking storage again", async () => {
    const { client, query } = createClient(scanRows({ frames: [frameDatabaseRow({ status: "queued" })] }));
    const fetchHead = jest.fn(async () => new Response(null));

    await expect(
      confirmOcrLiveFrame(createEnv(), 7, "scan-1", "frame-1", {
        createClient: () => client,
        fetch: fetchHead as unknown as typeof fetch,
      }),
    ).resolves.toEqual({ imageUid: "frame-1", status: "queued" });
    expect(fetchHead).not.toHaveBeenCalled();
    expect(sqlOf(query)).not.toContain('insert into "ocr_outbox"');
  });

  it("queues the frame's recognition for the scan once storage has it", async () => {
    const { client, query } = createClient(scanRows({ frames: [frameDatabaseRow({ status: "pending_upload" })] }));
    const fetchHead = jest.fn(
      async () => new Response(null, { headers: { "content-length": "1200", "content-type": "image/webp" } }),
    );

    await expect(
      confirmOcrLiveFrame(createEnv(), 7, "scan-1", "frame-1", {
        createClient: () => client,
        fetch: fetchHead as unknown as typeof fetch,
      }),
    ).resolves.toEqual({ imageUid: "frame-1", status: "queued" });
    expect(outboxPayload(query)).toEqual({
      type: "ocr.image.recognize.v1",
      taskUid: "frame-1",
      generation: 1,
      scanUid: "scan-1",
    });
  });

  it("rejects a frame whose upload does not match its reservation", async () => {
    const { client } = createClient(scanRows({ frames: [frameDatabaseRow({ status: "pending_upload" })] }));
    const fetchHead = jest.fn(async () => new Response(null, { headers: { "content-length": "99" } }));

    await expect(
      confirmOcrLiveFrame(createEnv(), 7, "scan-1", "frame-1", {
        createClient: () => client,
        fetch: fetchHead as unknown as typeof fetch,
      }),
    ).rejects.toThrow("캡처한 화면이 제대로 올라갔는지 확인하지 못했어요");
  });
});

describe("screen-share stop", () => {
  it("removes unconfirmed frames and fixes the input set to the confirmed ones", async () => {
    const removeObjects = jest.fn(async (_keys: string | string[]) => undefined);
    const { client, query } = createClient(
      scanRows({
        frames: [frameDatabaseRow({ status: "queued" }), frameDatabaseRow({ uid: "frame-2", status: "cancelled" })],
        returning: [["ocr/local/scan-1/frame-2"]],
      }),
    );

    await stopOcrLiveScan(createEnv({ OCR_UPLOADS: { delete: removeObjects } as unknown as R2Bucket }), 7, "scan-1", {
      createClient: () => client,
    });

    const sql = sqlOf(query);
    expect(sql).toContain('update "ocr_images" set "status" = $1');
    const jobUpdate = query.mock.calls.find(
      ([config, values]) =>
        queryText(config).startsWith('update "ocr_jobs" set "status"') && values?.[0] === "processing",
    );
    // `totalImages` is the one confirmed frame.
    expect(jobUpdate?.[1]?.[1]).toBe(1);
    expect(removeObjects).toHaveBeenCalledWith(["ocr/local/scan-1/frame-2"]);
  });

  it("ends a scan stopped before any frame was confirmed as cancelled", async () => {
    const { client, query } = createClient(scanRows({ frames: [], returning: [] }));

    await stopOcrLiveScan(createEnv(), 7, "scan-1", { createClient: () => client });

    const jobUpdate = query.mock.calls.find(([config]) =>
      queryText(config).startsWith('update "ocr_jobs" set "status"'),
    );
    expect(jobUpdate?.[1]?.[0]).toBe("cancelled");
    expect(sqlOf(query)).not.toContain('insert into "ocr_outbox"');
  });

  it("changes nothing when the scan already stopped", async () => {
    const { client, query } = createClient(scanRows({ job: jobDatabaseRow({ status: "finalizing" }) }));

    await stopOcrLiveScan(createEnv(), 7, "scan-1", { createClient: () => client });

    expect(sqlOf(query)).not.toContain('update "ocr_jobs"');
    expect(sqlOf(query)).not.toContain('update "ocr_images"');
  });
});

describe("screen-share finalization", () => {
  it("does not claim the finalizer of a scan that is still capturing", async () => {
    const { client } = createClient(scanRows());

    await expect(
      claimOcrTask(createEnv(), { type: "ocr.job.finalize.v1", taskUid: "scan-1", generation: 1 }, "worker", 1, {
        createClient: () => client,
      }),
    ).resolves.toEqual({ disposition: "stale" });
  });

  it("does not finalize while capturing even when every confirmed frame has ended", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('select "uid" from "ocr_attempts"')) return [["attempt-1"]];
      if (sql.includes('from "ocr_images"') && sql.includes('"ocr_images"."uid" = $1')) {
        return [frameDatabaseRow({ status: "processing" })];
      }
      if (sql.includes('from "ocr_jobs"') && sql.includes("for update")) {
        if (sql.includes('"job_kind"')) return [["item_inventory_images_v1", "capturing", "screen_share"]];
        if (sql.includes('"input_source"')) return [["capturing", "screen_share"]];
        return [["capturing"]];
      }
      if (sql.includes('select "status" from "ocr_images"')) return [["succeeded"]];
      return [];
    });

    const committed = await commitOcrTaskResult(
      createEnv(),
      { type: "ocr.image.recognize.v1", taskUid: "frame-1", generation: 1, scanUid: "scan-1" },
      {
        attemptUid: "attempt-1",
        status: "succeeded",
        inputSha256: FRAME_SHA,
        modelVersion: "model-1",
        catalogVersion: "catalog-1",
        schemaVersion: "3",
        result: { observations: [] },
      },
      { createClient: () => client },
    );

    expect(query.mock.calls.some(([, values]) => values?.includes("ocr.job.finalize.v1"))).toBe(false);
    expect(committed).toEqual({ accepted: true, duplicate: false, liveScan: true });
  });

  it("publishes the finalizer of a stopped scan on the live queue", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('select "uid" from "ocr_attempts"')) return [["attempt-1"]];
      if (sql.includes('from "ocr_images"') && sql.includes('"ocr_images"."uid" = $1')) {
        return [frameDatabaseRow({ status: "processing" })];
      }
      if (sql.includes('from "ocr_jobs"') && sql.includes("for update")) {
        if (sql.includes('"job_kind"')) return [["item_inventory_images_v1", "processing", "screen_share"]];
        if (sql.includes('"input_source"')) return [["processing", "screen_share"]];
        return [["processing"]];
      }
      if (sql.includes('select "status" from "ocr_images"')) return [["succeeded"]];
      return [];
    });

    const committed = await commitOcrTaskResult(
      createEnv(),
      { type: "ocr.image.recognize.v1", taskUid: "frame-1", generation: 1, scanUid: "scan-1" },
      {
        attemptUid: "attempt-1",
        status: "succeeded",
        inputSha256: FRAME_SHA,
        modelVersion: "model-1",
        catalogVersion: "catalog-1",
        schemaVersion: "3",
        result: { observations: [] },
      },
      { createClient: () => client },
    );

    const finalizeTask = { type: "ocr.job.finalize.v1", taskUid: "scan-1", generation: 1, scanUid: "scan-1" };
    expect(outboxPayload(query)).toEqual(finalizeTask);
    // The answer hands the same finalizer to the runner, and only once the transaction that queued it committed.
    expect(committed).toEqual({ accepted: true, duplicate: false, liveScan: true, finalizeTask });
    const statements = query.mock.calls.map(([config]) => queryText(config).toLowerCase());
    const inserted = statements.findIndex((sql) => sql.startsWith('insert into "ocr_outbox"'));
    const committedAt = statements.findIndex((sql, index) => index > inserted && sql.startsWith("commit"));
    expect(committedAt).toBeGreaterThan(inserted);
    expect(statements.at(-1)).toMatch(/^commit/);
  });

  it("expires a scan left capturing with no frame for 15 minutes", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-05T01:00:00Z"));
    const { client, query } = createClient(() => []);

    await reconcileOcrJobs(createEnv(), { createClient: () => client });

    const expire = query.mock.calls.find(([config]) =>
      queryText(config).includes("not in ('pending_upload', 'cancelled')"),
    );
    expect(expire?.[1]?.[0]).toBe("expired");
    expect(expire?.[1]).toContain("capturing");
    expect(expire?.[1]).toContain("2026-12-05T00:45:00.000Z");
  });
});

describe("screen-share scan lifetime", () => {
  const frameResult = {
    attemptUid: "attempt-1",
    status: "succeeded" as const,
    inputSha256: FRAME_SHA,
    modelVersion: "model-1",
    catalogVersion: "catalog-1",
    schemaVersion: "3",
    result: { observations: [] },
  };
  const frameTask = { type: "ocr.image.recognize.v1", taskUid: "frame-1", generation: 1, scanUid: "scan-1" } as const;

  function commitRows(jobStatus: string) {
    return (sql: string) => {
      if (sql.includes('select "uid" from "ocr_attempts"')) return [["attempt-1"]];
      if (sql.includes('from "ocr_images"') && sql.includes('"ocr_images"."uid" = $1')) {
        return [frameDatabaseRow({ status: "processing" })];
      }
      if (sql.includes('from "ocr_jobs"') && sql.includes('"job_kind"')) {
        return [["item_inventory_images_v1", jobStatus, "screen_share"]];
      }
      return [];
    };
  }

  it("marks a capturing scan as in use when its page polls, at most once a minute", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-05T01:00:00Z"));
    const { client, query } = createClient(() => []);

    await getOcrLiveScanProgress(createEnv(), 7, "scan-1", 0, { createClient: () => client });

    const touch = query.mock.calls.find(([config]) =>
      queryText(config).startsWith('update "ocr_jobs" set "updated_at"'),
    );
    expect(touch?.[1]).toEqual(
      expect.arrayContaining(["scan-1", 7, "screen_share", "capturing", "2026-12-05T00:59:00.000Z"]),
    );
  });

  it("does not record a frame result that arrives after its scan expired", async () => {
    const { client, query } = createClient(commitRows("expired"));

    const committed = await commitOcrTaskResult(createEnv(), frameTask, frameResult, { createClient: () => client });

    expect(committed).toEqual({ accepted: true, duplicate: true, liveScan: true });
    const sql = sqlOf(query);
    expect(sql).not.toContain('insert into "ocr_image_results"');
    expect(sql).not.toContain('update "ocr_images"');
    const attempt = query.mock.calls.find(([config]) => queryText(config).startsWith('update "ocr_attempts"'));
    expect(attempt?.[1]?.[0]).toBe("failed");
  });

  it("tells the result route that a recorded frame result belongs to a screen share", async () => {
    const { client } = createClient(commitRows("capturing"));

    const committed = await commitOcrTaskResult(createEnv(), frameTask, frameResult, { createClient: () => client });

    expect(committed).toEqual({ accepted: true, duplicate: false, liveScan: true });
  });

  it("does not let a job without images set when images become available again", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-05T01:00:00Z"));
    const { client } = createClient((sql) => {
      if (sql.startsWith('select "total_images", "submitted_at" from "ocr_jobs"')) {
        return [
          [0, new Date("2026-11-30T00:00:00Z")],
          [3, new Date("2026-12-01T00:00:00Z")],
        ];
      }
      return [];
    });

    const quota = await getOcrUploadQuota(createEnv(), 7, { createClient: () => client });

    expect(quota.used).toBe(3);
    expect(quota.nextAvailableAt).toBe("2026-12-08T00:00:00.000Z");
  });
});

describe("screen-share queue", () => {
  it("publishes frame and finalizer tasks of a scan to the live queue only", async () => {
    const task = { type: "ocr.image.recognize.v1", taskUid: "frame-1", generation: 1, scanUid: "scan-1" } as const;
    const { client } = createClient((sql) => {
      if (sql.includes('select "id" from "ocr_outbox"')) return [[1]];
      if (sql.includes('returning "uid", "payload", "attempts"')) return [["outbox-1", task, 0]];
      return [];
    });
    const sendBatch = jest.fn(async (_body: unknown, _options?: unknown) => undefined);
    const sendLive = jest.fn(async (_body: unknown, _options?: unknown) => undefined);

    await publishPendingOcrOutbox(
      createEnv({
        OCR_TASKS: { send: sendBatch } as unknown as Queue,
        OCR_LIVE_TASKS: { send: sendLive } as unknown as Queue,
      }),
      25,
      { createClient: () => client },
    );

    expect(sendLive).toHaveBeenCalledWith(task, { contentType: "json" });
    expect(sendBatch).not.toHaveBeenCalled();
  });

  it("publishes only scan tasks when asked for the live outbox", async () => {
    const { client, query } = createClient(() => []);

    const send = jest.fn(async (_body: unknown, _options?: unknown) => undefined);
    await publishPendingOcrOutbox(
      createEnv({ OCR_TASKS: { send } as unknown as Queue, OCR_LIVE_TASKS: { send } as unknown as Queue }),
      25,
      { createClient: () => client, liveOnly: true },
    );

    expect(sqlOf(query)).toContain("\"payload\"->>'scanUid' is not null");
  });
});
