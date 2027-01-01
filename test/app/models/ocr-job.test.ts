import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Client } from "pg";
import { OcrTaskResultRejectedError } from "~/domain/ocr";
import type { StudentDetailImageTaskResult } from "~/domain/student-image-ocr";
import {
  cancelOcrJob,
  claimOcrTask,
  commitOcrTaskResult,
  createOcrJob,
  getOcrImageDownloadUrl,
  getOcrJob,
  getOcrUploadQuota,
  getOwnedOcrArtifactObjectKey,
  listRecentOcrJobs,
  markOcrTaskDeadLetter,
  prepareOcrResultArtifacts,
  publishPendingOcrOutbox,
  reconcileOcrJobs,
  submitOcrJob,
} from "~/models/ocr-job";
import studentImagesResult from "../../fixtures/student-detail-images-result.v1.json";
import studentVideoResult from "../../fixtures/student-detail-video-result.v1.json";

const jobRow = {
  uid: "job-1",
  userId: 7,
  jobKind: "item_inventory_images_v1",
  status: "uploading",
  generation: 1,
  totalImages: 1,
  completedImages: 0,
  failedImages: 0,
  createdAt: new Date("2026-07-20T00:00:00Z"),
  updatedAt: new Date("2026-07-20T00:00:00Z"),
  expiresAt: new Date("2026-07-21T00:00:00Z"),
  purgeAfter: new Date("2026-07-24T00:00:00Z"),
  storagePurgedAt: null as Date | null,
  inputSource: "upload" as "upload" | "screen_share",
};

const imageRow = {
  uid: "image-1",
  jobUid: "job-1",
  objectKey: "ocr/local/job-1/image-1",
  originalFilename: "inventory.png",
  contentType: "image/png",
  byteSize: 12,
  inputSha256: "a".repeat(64),
  status: "queued",
  generation: 1,
  lastErrorCode: null as string | null,
  lastErrorMessage: null as string | null,
};

const videoRow = {
  uid: "video-1",
  jobUid: "job-1",
  objectKey: "ocr/local/job-1/video-1",
  originalFilename: "students.mp4",
  contentType: "video/mp4",
  byteSize: 1024,
  inputSha256: "b".repeat(64),
  status: "processing",
  generation: 1,
  lastErrorCode: null as string | null,
  lastErrorMessage: null as string | null,
  rawInputPurgeAfter: new Date("2026-07-21T01:00:00Z"),
};

const artifactRow = {
  uid: "artifact-1",
  jobUid: "job-1",
  attemptUid: "attempt-video",
  taskUid: "job-1",
  generation: 1,
  studentUid: studentVideoResult.students[0].studentUid,
  sourceFrame: studentVideoResult.students[0].sourceFrames[0],
  timestampMs: Math.round(studentVideoResult.students[0].sourceTimestampsSeconds[0] * 1000),
  objectKey: "ocr/local/job-1/artifacts/1/artifact-1.webp",
  contentType: "image/webp",
  byteSize: 4096,
  sha256: "c".repeat(64),
  width: 1040,
  height: 480,
  status: "pending",
  purgeAfter: new Date("2026-07-24T00:00:00Z"),
  deletedAt: null,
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
    null,
    null,
    row.expiresAt,
    row.purgeAfter,
    row.storagePurgedAt,
    null,
    null,
    row.inputSource,
  ];
}

function imageDatabaseRow(overrides: Partial<typeof imageRow> = {}): unknown[] {
  const row = { ...imageRow, ...overrides };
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
    row.lastErrorCode,
    row.lastErrorMessage,
    new Date("2026-07-20T00:00:00Z"),
    new Date("2026-07-20T00:00:00Z"),
    null,
  ];
}

function videoDatabaseRow(overrides: Partial<typeof videoRow> = {}): unknown[] {
  const row = { ...videoRow, ...overrides };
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
    null,
    null,
    null,
    row.lastErrorCode,
    row.lastErrorMessage,
    row.rawInputPurgeAfter,
    null,
    new Date("2026-07-20T00:00:00Z"),
    new Date("2026-07-20T00:00:00Z"),
    null,
  ];
}

function artifactDatabaseRow(overrides: Partial<typeof artifactRow> = {}): unknown[] {
  const row = { ...artifactRow, ...overrides };
  return [
    1,
    row.uid,
    row.jobUid,
    row.attemptUid,
    row.taskUid,
    row.generation,
    row.studentUid,
    row.sourceFrame,
    row.timestampMs,
    row.objectKey,
    row.contentType,
    row.byteSize,
    row.sha256,
    row.width,
    row.height,
    row.status,
    row.purgeAfter,
    row.deletedAt,
    new Date("2026-07-20T00:00:00Z"),
    new Date("2026-07-20T00:00:00Z"),
  ];
}

function studentImageTaskResult(imageUid = imageRow.uid): StudentDetailImageTaskResult {
  const {
    sourceFrames: _sourceFrames,
    sourceTimestampsSeconds: _sourceTimestampsSeconds,
    ...student
  } = studentVideoResult.students[0];
  return {
    schemaVersion: 1,
    jobType: "student_detail_image_v1",
    executionProvider: "cpu",
    image: { imageUid, filename: `${imageUid}.png`, width: 1040, height: 480 },
    students: [{ ...student, sourceImageUids: [imageUid] }],
    unresolvedCount: 2,
    elapsedMs: 1,
  } as StudentDetailImageTaskResult;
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

function createEnv(overrides: Partial<Env> = {}): Env {
  return {
    HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive,
    OCR_UPLOADS: {
      head: jest.fn(async () => ({
        size: artifactRow.byteSize,
        httpMetadata: { contentType: "image/webp" },
        checksums: { sha256: new Uint8Array(32).fill(0xcc).buffer },
      })),
      delete: jest.fn(async () => undefined),
    } as unknown as R2Bucket,
    OCR_R2_ACCOUNT_ID: "account",
    OCR_R2_ACCESS_KEY_ID: "access",
    OCR_R2_SECRET_ACCESS_KEY: "secret",
    OCR_R2_BUCKET_NAME: "bucket",
    ...overrides,
  } as Env;
}

describe("PostgreSQL OCR control plane", () => {
  it("cancels a review-ready job without changing its purge schedule", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-07-21T12:00:00Z"));
    const { client, query } = createClient((sql) =>
      sql.includes('from "ocr_jobs"') ? [jobDatabaseRow({ status: "review_ready", generation: 3 })] : [],
    );

    await expect(cancelOcrJob(createEnv(), 7, "job-1", { createClient: () => client })).resolves.toEqual({
      uid: "job-1",
      status: "cancelled",
    });

    const updateJob = query.mock.calls.find(([queryConfig]) =>
      queryText(queryConfig).includes('update "ocr_jobs" set'),
    );
    expect(updateJob).toBeDefined();
    expect(queryText(updateJob?.[0] as QueryConfig)).toContain('"status" = $1');
    expect(queryText(updateJob?.[0] as QueryConfig)).toContain('"generation" = $2');
    expect(queryText(updateJob?.[0] as QueryConfig)).toContain('"expires_at" =');
    expect(queryText(updateJob?.[0] as QueryConfig)).not.toContain('"purge_after" =');
    expect(updateJob?.[1]).toEqual(expect.arrayContaining(["cancelled", 4, "2026-07-21T12:00:00.000Z"]));
    jest.useRealTimers();
  });

  it("treats cancelling an already-cancelled job as an idempotent success", async () => {
    const { client, query } = createClient((sql) =>
      sql.includes('from "ocr_jobs"') ? [jobDatabaseRow({ status: "cancelled" })] : [],
    );

    await expect(cancelOcrJob(createEnv(), 7, "job-1", { createClient: () => client })).resolves.toEqual({
      uid: "job-1",
      status: "cancelled",
    });
    expect(query.mock.calls.some(([queryConfig]) => queryText(queryConfig).includes('update "ocr_jobs" set'))).toBe(
      false,
    );
  });

  it("rejects cancelling a job that is not ready for review", async () => {
    const { client, query } = createClient((sql) =>
      sql.includes('from "ocr_jobs"') ? [jobDatabaseRow({ status: "processing" })] : [],
    );

    await expect(cancelOcrJob(createEnv(), 7, "job-1", { createClient: () => client })).rejects.toMatchObject({
      message: "검토할 수 있는 인식 결과만 취소할 수 있어요",
      status: 409,
    });
    expect(query.mock.calls.some(([queryConfig]) => queryText(queryConfig).includes('update "ocr_jobs" set'))).toBe(
      false,
    );
  });

  it("signs the declared size on image and video upload URLs", async () => {
    const images = await createOcrJob(
      createEnv(),
      7,
      {
        images: [{ filename: "inventory.png", contentType: "image/png", byteSize: 12, sha256: "a".repeat(64) }],
        trainingConsent: false,
      },
      { createClient: () => createClient(() => []).client },
    );
    const video = await createOcrJob(
      createEnv(),
      7,
      {
        jobKind: "student_detail_video_v1",
        video: { filename: "students.mp4", contentType: "video/mp4", byteSize: 1024, sha256: "b".repeat(64) },
        trainingConsent: false,
      },
      { createClient: () => createClient(() => []).client },
    );
    if (!("images" in images) || !("video" in video)) throw new Error("unexpected upload job shape");

    for (const uploadUrl of [images.images[0].uploadUrl, video.video.uploadUrl]) {
      expect(new URL(uploadUrl).searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;host");
    }
  });

  it("exposes newly created jobs for seven days and purges them after a three-day grace period", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-07-21T00:00:00Z"));
    const { client, query } = createClient(() => []);

    await createOcrJob(
      createEnv(),
      7,
      {
        images: [{ filename: "inventory.png", contentType: "image/png", byteSize: 12, sha256: "a".repeat(64) }],
        trainingConsent: true,
      },
      { createClient: () => client },
    );

    const insertJob = query.mock.calls.find(([queryConfig]) =>
      queryText(queryConfig).includes('insert into "ocr_jobs"'),
    );
    expect((insertJob?.[1] as unknown[])[6]).toBe("2026-07-28T00:00:00.000Z");
    expect((insertJob?.[1] as unknown[])[7]).toBe("2026-07-31T00:00:00.000Z");
    expect((insertJob?.[1] as unknown[])[8]).toBe("2026-07-21T00:00:00.000Z");
    expect((insertJob?.[1] as unknown[])[9]).toBe("2026-07-23-v1");
    expect(
      query.mock.calls
        .filter(([queryConfig]) => !["begin isolation level serializable", "commit"].includes(queryText(queryConfig)))
        .every(([queryConfig]) => typeof queryConfig === "object"),
    ).toBe(true);
    jest.useRealTimers();
  });

  it("returns only the owned job with progress and immutable result", async () => {
    const { client } = createClient((sql) => {
      if (sql.includes('from "ocr_jobs"')) return [jobDatabaseRow()];
      if (sql.includes('from "ocr_images"')) return [imageDatabaseRow()];
      if (sql.includes('from "ocr_job_results"')) {
        return [[{ items: [] }, "m1", "c1", "1"]];
      }
      return [];
    });

    await expect(getOcrJob(createEnv(), 7, "job-1", { createClient: () => client })).resolves.toEqual(
      expect.objectContaining({
        uid: "job-1",
        progress: { completed: 0, failed: 0, total: 1 },
        result: { items: [] },
      }),
    );
  });

  it("does not expose worker error details in a student video job response", async () => {
    const { client } = createClient((sql) => {
      if (sql.includes('from "ocr_jobs"')) {
        return [jobDatabaseRow({ jobKind: "student_detail_video_v1", status: "failed" })];
      }
      if (sql.includes('from "ocr_video_inputs"')) {
        return [
          videoDatabaseRow({
            status: "failed",
            lastErrorCode: "ffprobe_missing",
            lastErrorMessage: "ffprobe binary was not found at /private/internal/path",
          }),
        ];
      }
      return [];
    });

    const job = await getOcrJob(createEnv(), 7, "job-1", { createClient: () => client });

    expect(job?.video?.error).toEqual({
      code: "recognition_failed",
      message: "영상을 인식하지 못했어요",
    });
    expect(JSON.stringify(job)).not.toContain("ffprobe");
    expect(JSON.stringify(job)).not.toContain("/private/internal/path");
  });

  it("maps only the oversized student image error to safe resolution guidance", async () => {
    const { client } = createClient((sql) => {
      if (sql.includes('from "ocr_jobs"')) {
        return [jobDatabaseRow({ jobKind: "student_detail_images_v1", status: "failed" })];
      }
      if (sql.includes('from "ocr_images"')) {
        return [
          imageDatabaseRow({
            originalFilename: "large.png",
            status: "failed",
            lastErrorCode: "image_dimensions_exceeded",
            lastErrorMessage: null,
          }),
        ];
      }
      return [];
    });

    const job = await getOcrJob(createEnv(), 7, "job-1", { createClient: () => client });

    expect(job?.images[0]?.error).toEqual({
      code: "image_dimensions_exceeded",
      message: "이미지 해상도가 너무 커요. 4K급 이미지를 사용해 주세요.",
    });
    expect(JSON.stringify(job)).not.toContain("allowed resource budget");
  });

  it("continues masking unknown student image worker errors", async () => {
    const { client } = createClient((sql) => {
      if (sql.includes('from "ocr_jobs"')) {
        return [jobDatabaseRow({ jobKind: "student_detail_images_v1", status: "failed" })];
      }
      if (sql.includes('from "ocr_images"')) {
        return [
          imageDatabaseRow({
            originalFilename: "broken.png",
            status: "failed",
            lastErrorCode: "worker_internal_failure",
            lastErrorMessage: "internal path /private/worker/secret",
          }),
        ];
      }
      return [];
    });

    const job = await getOcrJob(createEnv(), 7, "job-1", { createClient: () => client });

    expect(job?.images[0]?.error).toEqual({
      code: "recognition_failed",
      message: "이미지를 인식하지 못했어요",
    });
    expect(JSON.stringify(job)).not.toContain("worker_internal_failure");
    expect(JSON.stringify(job)).not.toContain("/private/worker/secret");
  });

  it("lists only unexpired submitted jobs for the signed-in user", async () => {
    const { client, query } = createClient((sql) =>
      sql.includes('from "ocr_jobs"') ? [jobDatabaseRow({ status: "review_ready" })] : [],
    );

    await expect(listRecentOcrJobs(createEnv(), 7, { createClient: () => client })).resolves.toEqual([
      expect.objectContaining({
        uid: "job-1",
        status: "review_ready",
        progress: { completed: 0, failed: 0, total: 1 },
      }),
    ]);
    // A screen share still taking frames is not listed either: it has no result to open yet.
    expect(queryText(query.mock.calls[0][0])).toContain('"ocr_jobs"."status" not in ($2, $3)');
    expect(queryText(query.mock.calls[0][0])).toContain('"ocr_jobs"."expires_at" > $4');
    expect(query.mock.calls[0][1]?.slice(0, 3)).toEqual([7, "uploading", "capturing"]);
  });

  it("reports the rolling seven-day image quota", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-07-21T00:00:00Z"));
    const { client, query } = createClient((sql) =>
      sql.includes('select "total_images", "submitted_at"') ? [[23, new Date("2026-07-18T00:00:00Z")]] : [],
    );

    await expect(getOcrUploadQuota(createEnv(), 7, { createClient: () => client })).resolves.toEqual({
      limit: 200,
      used: 23,
      remaining: 177,
      nextAvailableAt: "2026-07-25T00:00:00.000Z",
    });
    expect(query.mock.calls[0][1]).toEqual([7, "item_inventory_images_v1", "2026-07-14T00:00:00.000Z"]);
    jest.useRealTimers();
  });

  it("uses the shared rolling image quota for student image jobs", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-07-21T00:00:00Z"));
    const { client, query } = createClient((sql) =>
      sql.includes('select "total_images", "submitted_at"') ? [[3, new Date("2026-07-18T00:00:00Z")]] : [],
    );

    await expect(
      getOcrUploadQuota(createEnv(), 7, {
        createClient: () => client,
        jobKind: "student_detail_images_v1",
      }),
    ).resolves.toMatchObject({ limit: 200, used: 3, remaining: 197 });
    expect(queryText(query.mock.calls[0][0])).toContain("student_detail_images_v1");
    jest.useRealTimers();
  });

  it("reports the rolling seven-day video quota separately", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-07-21T00:00:00Z"));
    const createdAt = new Date("2026-07-18T00:00:00Z");
    const { client } = createClient((sql, values) =>
      sql.includes('select "created_at"') && values?.includes("student_detail_video_v1")
        ? Array.from({ length: 4 }, () => [createdAt])
        : [],
    );

    await expect(
      getOcrUploadQuota(createEnv(), 7, {
        createClient: () => client,
        jobKind: "student_detail_video_v1",
      }),
    ).resolves.toEqual({
      limit: 10,
      used: 4,
      remaining: 6,
      nextAvailableAt: "2026-07-25T00:00:00.000Z",
    });
    jest.useRealTimers();
  });

  it("rejects a job that would exceed the rolling image quota before issuing upload URLs", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-07-21T00:00:00Z"));
    const { client, query } = createClient((sql) =>
      sql.includes('select "total_images", "submitted_at"') ? [[199, new Date("2026-07-18T00:00:00Z")]] : [],
    );

    await expect(
      createOcrJob(
        createEnv(),
        7,
        {
          images: [
            { filename: "one.png", contentType: "image/png", byteSize: 12, sha256: "a".repeat(64) },
            { filename: "two.png", contentType: "image/png", byteSize: 12, sha256: "b".repeat(64) },
          ],
          trainingConsent: true,
        },
        { createClient: () => client },
      ),
    ).rejects.toMatchObject({ quota: expect.objectContaining({ limit: 200, used: 199, remaining: 1 }) });
    expect(query.mock.calls.some(([queryConfig]) => queryText(queryConfig).includes('insert into "ocr_jobs"'))).toBe(
      false,
    );
    jest.useRealTimers();
  });

  it("retries a serializable quota reservation without using a session advisory lock", async () => {
    let shouldFail = true;
    const { client, query } = createClient((sql) => {
      if (shouldFail && sql.includes('insert into "ocr_jobs"')) {
        shouldFail = false;
        throw Object.assign(new Error("serialization failure"), { code: "40001" });
      }
      return [];
    });

    await expect(
      createOcrJob(
        createEnv(),
        7,
        {
          images: [{ filename: "inventory.png", contentType: "image/png", byteSize: 12, sha256: "a".repeat(64) }],
          trainingConsent: false,
        },
        { createClient: () => client },
      ),
    ).resolves.toMatchObject({ quota: { used: 1, remaining: 199 } });

    const sql = query.mock.calls.map(([queryConfig]) => queryText(queryConfig)).join("\n");
    expect(
      query.mock.calls.filter(([queryConfig]) => queryText(queryConfig) === "begin isolation level serializable"),
    ).toHaveLength(2);
    expect(sql).toContain("rollback");
    expect(sql).not.toContain("pg_advisory");
  });

  it("creates an owned, short-lived image preview URL", async () => {
    const { client, query } = createClient((sql) =>
      sql.includes('inner join "ocr_jobs"') ? [[imageRow.objectKey]] : [],
    );

    await expect(
      getOcrImageDownloadUrl(createEnv(), 7, "job-1", "image-1", { createClient: () => client }),
    ).resolves.toContain("X-Amz-Expires=300");
    expect(queryText(query.mock.calls[0][0])).toContain('"ocr_jobs"."purge_after" > $4');
  });

  it("creates one direct-upload input for a student video job", async () => {
    const { client, query } = createClient(() => []);

    await expect(
      createOcrJob(
        createEnv(),
        7,
        {
          jobKind: "student_detail_video_v1",
          video: {
            filename: "students.mp4",
            contentType: "video/mp4",
            byteSize: 1024,
            sha256: "b".repeat(64),
          },
          trainingConsent: true,
        },
        { createClient: () => client },
      ),
    ).resolves.toMatchObject({
      jobKind: "student_detail_video_v1",
      video: {
        filename: "students.mp4",
        uploadUrl: expect.stringContaining("X-Amz-Signature"),
      },
    });

    const sql = query.mock.calls.map(([queryConfig]) => queryText(queryConfig)).join("\n");
    expect(sql).toContain('insert into "ocr_jobs"');
    expect(sql).toContain('insert into "ocr_video_inputs"');
    expect(query.mock.calls.some(([, values]) => values?.includes("student_detail_video_v1"))).toBe(true);
    expect(query.mock.calls.some(([, values]) => values?.includes("2026-07-23-v1"))).toBe(true);
  });

  it("rejects an eleventh student video within the rolling seven-day window", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-07-21T00:00:00Z"));
    const createdAt = new Date("2026-07-18T00:00:00Z");
    const { client, query } = createClient((sql, values) =>
      sql.includes('select "created_at"') && values?.includes("student_detail_video_v1")
        ? Array.from({ length: 10 }, () => [createdAt])
        : [],
    );

    await expect(
      createOcrJob(
        createEnv(),
        7,
        {
          jobKind: "student_detail_video_v1",
          video: {
            filename: "students.mp4",
            contentType: "video/mp4",
            byteSize: 1024,
            sha256: "b".repeat(64),
          },
          trainingConsent: false,
        },
        { createClient: () => client },
      ),
    ).rejects.toMatchObject({
      message: "최근 7일 동안 업로드할 수 있는 영상을 모두 사용했어요",
      quota: { limit: 10, used: 10, remaining: 0, nextAvailableAt: "2026-07-25T00:00:00.000Z" },
    });
    expect(query.mock.calls.some(([queryConfig]) => queryText(queryConfig).includes('insert into "ocr_jobs"'))).toBe(
      false,
    );
    jest.useRealTimers();
  });

  it("verifies and queues one whole-video recognition task", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-07-21T00:00:00Z"));
    const { client, query } = createClient((sql) => {
      if (sql.includes('from "ocr_jobs"')) {
        return [jobDatabaseRow({ jobKind: "student_detail_video_v1", status: "uploading" })];
      }
      if (sql.includes('from "ocr_video_inputs"')) {
        return [videoDatabaseRow({ status: "pending_upload" })];
      }
      return [];
    });
    const fetchObject = jest.fn(
      async (_input: Parameters<typeof fetch>[0], _init?: Parameters<typeof fetch>[1]) =>
        new Response(null, {
          status: 200,
          headers: { "content-length": "1024", "content-type": "video/mp4" },
        }),
    );

    await submitOcrJob(createEnv(), 7, "job-1", {
      createClient: () => client,
      fetch: fetchObject as unknown as typeof fetch,
    });

    expect(fetchObject).toHaveBeenCalledWith(expect.stringContaining("X-Amz-Signature"), { method: "HEAD" });
    expect(
      query.mock.calls.some(
        ([queryConfig, values]) =>
          queryText(queryConfig).includes('insert into "ocr_outbox"') &&
          values?.includes("ocr.student_detail_video.recognize.v1"),
      ),
    ).toBe(true);
    const videoUpdate = query.mock.calls.find(([queryConfig]) =>
      queryText(queryConfig).includes('update "ocr_video_inputs" set "status" = $1'),
    );
    expect(videoUpdate?.[1]).toContain("2026-07-31T00:00:00.000Z");
    jest.useRealTimers();
  });

  it("verifies the uploaded object through a signed R2 HEAD request and creates one image outbox event", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('from "ocr_jobs"')) return [jobDatabaseRow()];
      if (sql.includes('from "ocr_images"')) return [imageDatabaseRow()];
      return [];
    });
    const env = createEnv();
    const fetchObject = jest.fn(
      async (_input: Parameters<typeof fetch>[0], _init?: Parameters<typeof fetch>[1]) =>
        new Response(null, {
          status: 200,
          headers: { "content-length": "12", "content-type": "image/png" },
        }),
    );

    await submitOcrJob(env, 7, "job-1", {
      createClient: () => client,
      fetch: fetchObject as unknown as typeof fetch,
    });

    expect(fetchObject).toHaveBeenCalledWith(expect.stringContaining("X-Amz-Signature"), { method: "HEAD" });
    const sql = query.mock.calls.map(([queryConfig]) => queryText(queryConfig)).join("\n");
    expect(sql).toContain("begin");
    expect(sql).toContain('insert into "ocr_outbox"');
    expect(sql).toContain("on conflict");
    expect(sql).toContain("commit");
    const submitUpdate = query.mock.calls.find(([queryConfig]) =>
      queryText(queryConfig).includes('update "ocr_jobs" set "status" = $1, "updated_at" = $2, "submitted_at" = $3'),
    );
    const submitValues = submitUpdate?.[1] as unknown[];
    expect(new Date(submitValues[3] as string).getTime() - new Date(submitValues[2] as string).getTime()).toBe(
      7 * 24 * 60 * 60 * 1000,
    );
    expect(new Date(submitValues[4] as string).getTime() - new Date(submitValues[3] as string).getTime()).toBe(
      3 * 24 * 60 * 60 * 1000,
    );
  });

  it("verifies multiple uploaded objects concurrently", async () => {
    const secondImage = {
      ...imageRow,
      uid: "image-2",
      objectKey: "ocr/local/job-1/image-2",
      originalFilename: "inventory-2.png",
    };
    const { client } = createClient((sql) => {
      if (sql.includes('from "ocr_jobs"')) return [jobDatabaseRow({ totalImages: 2 })];
      if (sql.includes('from "ocr_images"')) return [imageDatabaseRow(), imageDatabaseRow(secondImage)];
      return [];
    });
    let releaseRequests: () => void = () => undefined;
    const requestGate = new Promise<void>((resolve) => {
      releaseRequests = resolve;
    });
    let activeRequests = 0;
    let maxActiveRequests = 0;
    const fetchObject = jest.fn(async () => {
      activeRequests += 1;
      maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
      await requestGate;
      activeRequests -= 1;
      return new Response(null, {
        status: 200,
        headers: { "content-length": "12", "content-type": "image/png" },
      });
    });

    const submission = submitOcrJob(createEnv(), 7, "job-1", {
      createClient: () => client,
      fetch: fetchObject as unknown as typeof fetch,
    });
    for (let attempt = 0; attempt < 100 && fetchObject.mock.calls.length < 2; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1));
    }
    const requestsStartedTogether = fetchObject.mock.calls.length === 2;
    releaseRequests();
    await submission;

    expect(requestsStartedTogether).toBe(true);
    expect(maxActiveRequests).toBe(2);
  });

  it("claims an image with a single-object signed URL and a distinct attempt", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('inner join "ocr_jobs"')) return [[...imageDatabaseRow(), "processing"]];
      return [];
    });
    const claim = await claimOcrTask(
      createEnv(),
      { type: "ocr.image.recognize.v1", taskUid: "image-1", generation: 1 },
      "worker-1",
      2,
      { createClient: () => client },
    );

    expect(claim).toEqual(
      expect.objectContaining({
        disposition: "ready",
        input: expect.objectContaining({
          sha256: imageRow.inputSha256,
          downloadUrl: expect.stringContaining("X-Amz-Signature"),
        }),
      }),
    );
    expect(
      query.mock.calls.some(([queryConfig]) => queryText(queryConfig).includes('insert into "ocr_attempts"')),
    ).toBe(true);
  });

  it("sends the upload time only on an item inventory image claim", async () => {
    const { client } = createClient((sql) => {
      if (sql.includes('inner join "ocr_jobs"')) return [[...imageDatabaseRow(), "processing"]];
      return [];
    });
    const itemClaim = await claimOcrTask(
      createEnv(),
      { type: "ocr.image.recognize.v1", taskUid: "image-1", generation: 1 },
      "worker-1",
      2,
      { createClient: () => client },
    );
    expect(itemClaim).toEqual(
      expect.objectContaining({
        disposition: "ready",
        input: expect.objectContaining({ uploadedAt: "2026-07-20T00:00:00.000Z" }),
      }),
    );

    const studentClient = createClient((sql) => {
      if (sql.includes('inner join "ocr_jobs"')) return [[...imageDatabaseRow(), "processing"]];
      return [];
    }).client;
    const studentClaim = await claimOcrTask(
      createEnv(),
      { type: "ocr.student_detail_image.recognize.v1", taskUid: "image-1", generation: 1 },
      "worker-1",
      2,
      { createClient: () => studentClient },
    );
    expect(studentClaim).toEqual(expect.objectContaining({ disposition: "ready" }));
    expect(studentClaim).not.toHaveProperty("input.uploadedAt");
  });

  it("claims a student video as one contract-v2 task with integrity metadata", async () => {
    const { client } = createClient((sql) => {
      if (sql.includes('from "ocr_video_inputs"') && sql.includes('inner join "ocr_jobs"')) {
        return [[...videoDatabaseRow({ status: "queued" }), "queued"]];
      }
      return [];
    });

    await expect(
      claimOcrTask(
        createEnv(),
        { type: "ocr.student_detail_video.recognize.v1", taskUid: "job-1", generation: 1 },
        "video-worker",
        1,
        { createClient: () => client },
      ),
    ).resolves.toEqual(
      expect.objectContaining({
        disposition: "ready",
        contractVersion: "2",
        input: expect.objectContaining({
          inputUid: "video-1",
          filename: "students.mp4",
          contentType: "video/mp4",
          byteSize: 1024,
          sha256: "b".repeat(64),
          downloadUrl: expect.stringContaining("X-Amz-Signature"),
          validation: expect.objectContaining({
            allowedContainers: ["mp4", "mov"],
          }),
        }),
      }),
    );
  });

  it("prepares one checksum-bound private artifact per student for the exact processing attempt", async () => {
    let artifactSelectCount = 0;
    const { client, query } = createClient((sql) => {
      if (sql.includes('from "ocr_attempts"')) {
        return [
          [
            1,
            "attempt-video",
            "ocr.student_detail_video.recognize.v1",
            "job-1",
            1,
            "worker-1",
            "processing",
            1,
            null,
            null,
            new Date("2026-07-20T00:00:00Z"),
            null,
          ],
        ];
      }
      if (sql.includes('select "generation", "purge_after" from "ocr_jobs"')) {
        return [[1, jobRow.purgeAfter]];
      }
      if (sql.includes('from "ocr_result_artifacts"')) {
        artifactSelectCount += 1;
        return artifactSelectCount === 1 ? [] : [artifactDatabaseRow()];
      }
      return [];
    });

    const prepared = await prepareOcrResultArtifacts(
      createEnv(),
      { type: "ocr.student_detail_video.recognize.v1", taskUid: "job-1", generation: 1 },
      {
        attemptUid: "attempt-video",
        artifacts: [
          {
            studentUid: artifactRow.studentUid,
            sourceFrame: artifactRow.sourceFrame,
            timestampSeconds: artifactRow.timestampMs / 1000,
            contentType: "image/webp",
            byteSize: artifactRow.byteSize,
            sha256: artifactRow.sha256,
            width: artifactRow.width,
            height: artifactRow.height,
          },
        ],
      },
      { createClient: () => client },
    );

    expect(prepared.artifacts[0]).toEqual(
      expect.objectContaining({
        artifactUid: "artifact-1",
        studentUid: artifactRow.studentUid,
        requiredHeaders: {
          "content-type": "image/webp",
          "x-amz-checksum-sha256": expect.any(String),
        },
      }),
    );
    const signed = new URL(prepared.artifacts[0].uploadUrl);
    expect(signed.searchParams.get("X-Amz-SignedHeaders")).toBe("content-type;host;x-amz-checksum-sha256");
    expect(
      query.mock.calls.some(([queryConfig]) => queryText(queryConfig).includes('insert into "ocr_result_artifacts"')),
    ).toBe(true);
  });

  it("prepares a later artifact batch without returning rows from an earlier batch", async () => {
    const secondArtifact = {
      ...artifactRow,
      uid: "artifact-2",
      studentUid: "10001",
      sourceFrame: 456,
      timestampMs: 15_200,
      objectKey: "ocr/local/job-1/artifacts/1/artifact-2.webp",
      sha256: "d".repeat(64),
    };
    const { client, query } = createClient((sql) => {
      if (sql.includes('from "ocr_attempts"')) {
        return [
          [
            1,
            "attempt-video",
            "ocr.student_detail_video.recognize.v1",
            "job-1",
            1,
            "worker-1",
            "processing",
            1,
            null,
            null,
            new Date("2026-07-20T00:00:00Z"),
            null,
          ],
        ];
      }
      if (sql.includes('select "generation", "purge_after" from "ocr_jobs"')) {
        return [[1, jobRow.purgeAfter]];
      }
      if (sql.includes('from "ocr_result_artifacts"')) {
        return sql.includes('"student_uid" in') ? [artifactDatabaseRow(secondArtifact)] : [artifactDatabaseRow()];
      }
      return [];
    });

    await expect(
      prepareOcrResultArtifacts(
        createEnv(),
        { type: "ocr.student_detail_video.recognize.v1", taskUid: "job-1", generation: 1 },
        {
          attemptUid: "attempt-video",
          artifacts: [
            {
              studentUid: secondArtifact.studentUid,
              sourceFrame: secondArtifact.sourceFrame,
              timestampSeconds: secondArtifact.timestampMs / 1000,
              contentType: "image/webp",
              byteSize: secondArtifact.byteSize,
              sha256: secondArtifact.sha256,
              width: secondArtifact.width,
              height: secondArtifact.height,
            },
          ],
        },
        { createClient: () => client },
      ),
    ).resolves.toEqual({
      artifacts: [
        expect.objectContaining({
          artifactUid: secondArtifact.uid,
          studentUid: secondArtifact.studentUid,
        }),
      ],
    });

    const filteredSelect = query.mock.calls.find(
      ([queryConfig]) =>
        queryText(queryConfig).includes('from "ocr_result_artifacts"') &&
        queryText(queryConfig).includes('"student_uid" in'),
    );
    expect(filteredSelect?.[1]).toContain(secondArtifact.studentUid);
  });

  it("resolves an artifact only through job, user, generation, and committed-state ownership", async () => {
    const { client, query } = createClient((sql) =>
      sql.includes('from "ocr_result_artifacts"') ? [[artifactRow.objectKey]] : [],
    );

    await expect(
      getOwnedOcrArtifactObjectKey(createEnv(), 7, "job-1", "artifact-1", {
        createClient: () => client,
      }),
    ).resolves.toBe(artifactRow.objectKey);

    const [queryConfig, values] = query.mock.calls.find(([config]) =>
      queryText(config).includes('from "ocr_result_artifacts"'),
    ) as [QueryConfig, unknown[]];
    expect(queryText(queryConfig)).toContain('"ocr_result_artifacts"."generation" = "ocr_jobs"."generation"');
    expect(values).toEqual(expect.arrayContaining(["artifact-1", "job-1", "committed", 7]));
  });

  it("rejects an artifact that is not owned by the submitted attempt", async () => {
    const { client } = createClient(() => []);

    await expect(
      commitOcrTaskResult(
        createEnv(),
        { type: "ocr.student_detail_video.recognize.v1", taskUid: "job-1", generation: 1 },
        {
          attemptUid: "attempt-video",
          status: "succeeded",
          inputSha256: "b".repeat(64),
          modelVersion: "0.1.0",
          catalogVersion: "catalog-1",
          schemaVersion: "student-detail-video-result.v1",
          result: studentVideoResult,
          artifacts: [{ artifactUid: "artifact-from-another-attempt", studentUid: artifactRow.studentUid }],
        },
        { createClient: () => client },
      ),
    ).rejects.toThrow("현재 OCR 시도의 인식 화면");
  });

  it("commits a validated student video result directly to review-ready", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('update "ocr_result_artifacts"') && sql.includes('returning "uid"')) {
        return [[artifactRow.uid]];
      }
      if (sql.includes('from "ocr_result_artifacts"')) return [artifactDatabaseRow()];
      if (sql.includes('from "ocr_attempts"')) return [["attempt-video"]];
      if (sql.includes('from "ocr_video_inputs"')) return [videoDatabaseRow()];
      if (sql.includes('from "ocr_job_results"')) return [];
      if (sql.includes('select "expires_at" from "ocr_jobs"')) return [[jobRow.expiresAt]];
      return [];
    });

    await expect(
      commitOcrTaskResult(
        createEnv(),
        { type: "ocr.student_detail_video.recognize.v1", taskUid: "job-1", generation: 1 },
        {
          attemptUid: "attempt-video",
          status: "succeeded",
          inputSha256: "b".repeat(64),
          modelVersion: "0.1.0",
          catalogVersion: "catalog-1",
          schemaVersion: "student-detail-video-result.v1",
          result: studentVideoResult,
          artifacts: [
            {
              artifactUid: artifactRow.uid,
              studentUid: artifactRow.studentUid,
            },
          ],
        },
        { createClient: () => client },
      ),
    ).resolves.toEqual({ accepted: true, duplicate: false });

    const sql = query.mock.calls.map(([queryConfig]) => queryText(queryConfig)).join("\n");
    expect(sql).toContain('insert into "ocr_job_results"');
    expect(sql).toContain('update "ocr_result_artifacts" set "status" = $1');
    expect(sql).toContain('"status" = $1');
    expect(
      query.mock.calls.some(
        ([queryConfig, values]) =>
          queryText(queryConfig).includes('update "ocr_jobs"') && (values as unknown[])?.includes("review_ready"),
      ),
    ).toBe(true);
  });

  it("accepts a redelivered student video result as an idempotent duplicate", async () => {
    const { client } = createClient((sql) => {
      if (sql.includes('from "ocr_result_artifacts"')) {
        return [artifactDatabaseRow({ attemptUid: "attempt-video-redelivery", status: "committed" })];
      }
      if (sql.includes('from "ocr_attempts"')) return [["attempt-video-redelivery"]];
      if (sql.includes('from "ocr_video_inputs"')) return [videoDatabaseRow()];
      if (sql.includes('from "ocr_job_results"')) return [["result-1", "attempt-video-redelivery"]];
      return [];
    });

    await expect(
      commitOcrTaskResult(
        createEnv(),
        { type: "ocr.student_detail_video.recognize.v1", taskUid: "job-1", generation: 1 },
        {
          attemptUid: "attempt-video-redelivery",
          status: "succeeded",
          inputSha256: "b".repeat(64),
          modelVersion: "0.1.0",
          catalogVersion: "catalog-1",
          schemaVersion: "student-detail-video-result.v1",
          result: studentVideoResult,
          artifacts: [
            {
              artifactUid: artifactRow.uid,
              studentUid: artifactRow.studentUid,
            },
          ],
        },
        { createClient: () => client },
      ),
    ).resolves.toEqual({ accepted: true, duplicate: true });
  });

  it("stores the result, updates counts, and enqueues finalize before accepting", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('select "uid" from "ocr_attempts"')) return [["attempt-1"]];
      if (sql.includes('from "ocr_images"') && sql.includes('"ocr_images"."uid" = $1')) {
        return [imageDatabaseRow()];
      }
      if (sql.includes('from "ocr_jobs"') && sql.includes("for update")) {
        return sql.includes('"job_kind"') ? [["item_inventory_images_v1"]] : [["processing"]];
      }
      if (sql.includes('from "ocr_image_results"')) return [];
      if (sql.includes('select "status" from "ocr_images"')) return [["succeeded"]];
      return [];
    });

    await expect(
      commitOcrTaskResult(
        createEnv(),
        { type: "ocr.image.recognize.v1", taskUid: "image-1", generation: 1 },
        {
          attemptUid: "attempt-1",
          status: "succeeded",
          inputSha256: imageRow.inputSha256,
          modelVersion: "model-1",
          catalogVersion: "catalog-1",
          schemaVersion: "1",
          result: { observations: [] },
        },
        { createClient: () => client },
      ),
    ).resolves.toEqual({ accepted: true, duplicate: false });

    const sql = query.mock.calls.map(([queryConfig]) => queryText(queryConfig)).join("\n");
    expect(sql).toContain('insert into "ocr_image_results"');
    expect(sql).toContain('update "ocr_jobs" set "completed_images" = $1, "failed_images" = $2, "updated_at" = $3');
    expect(query.mock.calls.some(([, values]) => values?.includes("ocr.job.finalize.v1"))).toBe(true);
  });

  it("requires the student image task kind and validates its source image result", async () => {
    const { client } = createClient((sql) => {
      if (sql.includes('select "uid" from "ocr_attempts"')) return [["attempt-student-image"]];
      if (sql.includes('from "ocr_images"') && sql.includes('"ocr_images"."uid" = $1')) {
        return [imageDatabaseRow({ status: "processing" })];
      }
      if (sql.includes('from "ocr_jobs"') && sql.includes("for update") && sql.includes('"job_kind"')) {
        return [["item_inventory_images_v1"]];
      }
      return [];
    });

    await expect(
      commitOcrTaskResult(
        createEnv(),
        { type: "ocr.student_detail_image.recognize.v1", taskUid: "image-1", generation: 1 },
        {
          attemptUid: "attempt-student-image",
          status: "succeeded",
          inputSha256: imageRow.inputSha256,
          modelVersion: "model-1",
          catalogVersion: "catalog-1",
          schemaVersion: "student-detail-image-result.v1",
          result: studentImageTaskResult(),
        },
        { createClient: () => client },
      ),
    ).rejects.toThrow("OCR 이미지 작업 종류가 일치하지 않아요");
  });

  it("enqueues finalization when one student image succeeds and another fails", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('select "uid" from "ocr_attempts"')) return [["attempt-student-image"]];
      if (sql.includes('from "ocr_images"') && sql.includes('"ocr_images"."uid" = $1')) {
        return [imageDatabaseRow({ status: "processing" })];
      }
      if (sql.includes('from "ocr_jobs"') && sql.includes("for update") && sql.includes('"job_kind"')) {
        return [["student_detail_images_v1"]];
      }
      if (sql.includes('from "ocr_image_results"')) return [];
      if (sql.includes('select "status" from "ocr_images"')) return [["succeeded"], ["failed"]];
      if (sql.includes('from "ocr_jobs"') && sql.includes("for update") && sql.includes('"status"')) {
        return [["processing"]];
      }
      return [];
    });

    await expect(
      commitOcrTaskResult(
        createEnv(),
        { type: "ocr.student_detail_image.recognize.v1", taskUid: "image-1", generation: 1 },
        {
          attemptUid: "attempt-student-image",
          status: "succeeded",
          inputSha256: imageRow.inputSha256,
          modelVersion: "model-1",
          catalogVersion: "catalog-1",
          schemaVersion: "student-detail-image-result.v1",
          result: studentImageTaskResult(),
        },
        { createClient: () => client },
      ),
    ).resolves.toEqual({ accepted: true, duplicate: false });

    expect(query.mock.calls.some(([, values]) => values?.includes("ocr.job.finalize.v1"))).toBe(true);
    expect(query.mock.calls.some(([, values]) => values?.includes("finalizing"))).toBe(true);
  });

  it("commits a validated student image finalizer result to review", async () => {
    const finalResult = studentImagesResult;
    const { client, query } = createClient((sql) => {
      if (sql.includes('select "uid" from "ocr_attempts"')) return [["attempt-finalizer"]];
      if (sql.includes('from "ocr_job_results"')) return [];
      if (sql.includes('select "job_kind" from "ocr_jobs"')) return [["student_detail_images_v1"]];
      return [];
    });

    await expect(
      commitOcrTaskResult(
        createEnv(),
        { type: "ocr.job.finalize.v1", taskUid: "job-1", generation: 1 },
        {
          attemptUid: "attempt-finalizer",
          status: "succeeded",
          inputSha256: "a".repeat(64),
          modelVersion: "model-1",
          catalogVersion: "catalog-1",
          schemaVersion: "student-detail-images-result.v1",
          result: finalResult,
        },
        { createClient: () => client },
      ),
    ).resolves.toEqual({ accepted: true, duplicate: false });

    expect(
      query.mock.calls.some(
        ([queryConfig, values]) =>
          queryText(queryConfig).includes('update "ocr_jobs"') && (values as unknown[])?.includes("review_ready"),
      ),
    ).toBe(true);
  });

  it("fails a student image batch when every image fails", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('select "uid" from "ocr_attempts"')) return [["attempt-student-image-failed"]];
      if (sql.includes('from "ocr_images"') && sql.includes('"ocr_images"."uid" = $1')) {
        return [imageDatabaseRow({ status: "processing" })];
      }
      if (sql.includes('from "ocr_jobs"') && sql.includes("for update") && sql.includes('"job_kind"')) {
        return [["student_detail_images_v1"]];
      }
      if (sql.includes('select "status" from "ocr_images"')) return [["failed"]];
      if (sql.includes('from "ocr_jobs"') && sql.includes("for update") && sql.includes('"status"')) {
        return [["processing"]];
      }
      return [];
    });

    await expect(
      commitOcrTaskResult(
        createEnv(),
        { type: "ocr.student_detail_image.recognize.v1", taskUid: "image-1", generation: 1 },
        {
          attemptUid: "attempt-student-image-failed",
          status: "failed",
          error: { code: "recognition_failed", message: "인식에 실패했어요" },
        },
        { createClient: () => client },
      ),
    ).resolves.toEqual({ accepted: true, duplicate: false });

    const jobUpdates = query.mock.calls.filter(([queryConfig, values]) => {
      return queryText(queryConfig).includes('update "ocr_jobs"') && (values as unknown[])?.includes("failed");
    });
    expect(jobUpdates.length).toBeGreaterThan(0);
    expect(query.mock.calls.some(([, values]) => values?.includes("ocr.job.finalize.v1"))).toBe(false);
  });

  it("repairs an all-failed student image batch during finalizer reconciliation", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('from "ocr_jobs"') && sql.includes("for update")) {
        return [jobDatabaseRow({ jobKind: "student_detail_images_v1", status: "finalizing" })];
      }
      if (sql.includes('inner join "ocr_image_results"')) return [];
      if (sql.includes('select "status" from "ocr_images"')) return [["failed"]];
      return [];
    });

    await expect(
      claimOcrTask(
        createEnv(),
        { type: "ocr.job.finalize.v1", taskUid: "job-1", generation: 1 },
        "finalizer-worker",
        1,
        { createClient: () => client },
      ),
    ).resolves.toEqual({ disposition: "cancelled" });
    expect(
      query.mock.calls.some(
        ([queryConfig, values]) =>
          queryText(queryConfig).includes('update "ocr_jobs"') && (values as unknown[])?.includes("failed"),
      ),
    ).toBe(true);
  });

  it("locks the parent job before aggregating a dead-lettered image failure", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('update "ocr_images"') && sql.includes('returning "job_uid"')) return [["job-1"]];
      if (sql.includes('select "uid" from "ocr_jobs"') && sql.includes("for update")) return [["job-1"]];
      if (sql.includes('select "status" from "ocr_images"')) return [["failed"]];
      if (sql.includes('select "status" from "ocr_jobs"') && sql.includes("for update")) return [["processing"]];
      return [];
    });

    await expect(
      markOcrTaskDeadLetter(
        createEnv(),
        { type: "ocr.student_detail_image.recognize.v1", taskUid: "image-1", generation: 1 },
        { createClient: () => client },
      ),
    ).resolves.toBeUndefined();

    const statements = query.mock.calls.map(([queryConfig]) => queryText(queryConfig));
    const parentLockIndex = statements.findIndex(
      (statement) => statement.includes('select "uid" from "ocr_jobs"') && statement.includes("for update"),
    );
    const aggregateIndex = statements.findIndex((statement) => statement.includes('select "status" from "ocr_images"'));
    expect(parentLockIndex).toBeGreaterThanOrEqual(0);
    expect(aggregateIndex).toBeGreaterThan(parentLockIndex);
  });

  it("rejects a result for an unknown attempt with a contract error", async () => {
    const { client } = createClient(() => []);

    await expect(
      commitOcrTaskResult(
        createEnv(),
        { type: "ocr.image.recognize.v1", taskUid: "image-1", generation: 1 },
        {
          attemptUid: "missing-attempt",
          status: "succeeded",
          inputSha256: imageRow.inputSha256,
          modelVersion: "model-1",
          catalogVersion: "catalog-1",
          schemaVersion: "1",
          result: { observations: [] },
        },
        { createClient: () => client },
      ),
    ).rejects.toBeInstanceOf(OcrTaskResultRejectedError);
  });

  it("publishes a claimed outbox row and only then marks it published", async () => {
    const task = { type: "ocr.image.recognize.v1", taskUid: "image-1", generation: 1 } as const;
    const { client, query } = createClient((sql) => {
      if (sql.includes('select "id" from "ocr_outbox"')) return [[1]];
      if (sql.includes('returning "uid", "payload", "attempts"')) return [["outbox-1", task, 0]];
      return [];
    });
    const send = jest.fn(async (_body: unknown, _options?: unknown) => undefined);

    await expect(
      publishPendingOcrOutbox(createEnv({ OCR_TASKS: { send } as unknown as Queue }), 25, {
        createClient: () => client,
      }),
    ).resolves.toBe(1);

    expect(send).toHaveBeenCalledWith(task, { contentType: "json" });
    const publishUpdate = query.mock.calls.find(
      ([queryConfig, values]) =>
        queryText(queryConfig).startsWith('update "ocr_outbox" set') && values?.includes("published"),
    );
    expect(publishUpdate).toBeDefined();
  });

  it("uses the Queue REST API when local E2E credentials are configured", async () => {
    const task = { type: "ocr.image.recognize.v1", taskUid: "image-1", generation: 1 } as const;
    const { client } = createClient((sql) => {
      if (sql.includes('select "id" from "ocr_outbox"')) return [[1]];
      if (sql.includes('returning "uid", "payload", "attempts"')) return [["outbox-1", task, 0]];
      return [];
    });
    const send = jest.fn(async (_body: unknown, _options?: unknown) => undefined);
    const fetchQueue = jest.fn(async (_input: Parameters<typeof fetch>[0], _init?: Parameters<typeof fetch>[1]) =>
      Response.json({ success: true }),
    );

    await expect(
      publishPendingOcrOutbox(
        createEnv({
          OCR_TASKS: { send } as unknown as Queue,
          OCR_QUEUE_API_URL: "https://api.cloudflare.com/client/v4/accounts/account/queues/queue",
          OCR_QUEUE_API_TOKEN: "queue-token",
        }),
        25,
        { createClient: () => client, fetch: fetchQueue as unknown as typeof fetch },
      ),
    ).resolves.toBe(1);

    expect(send).not.toHaveBeenCalled();
    expect(fetchQueue).toHaveBeenCalledWith(
      "https://api.cloudflare.com/client/v4/accounts/account/queues/queue/messages",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ body: task, content_type: "json" }),
      }),
    );
  });

  it("publishes student video tasks to the video queue and nothing else", async () => {
    const task = {
      type: "ocr.student_detail_video.recognize.v1",
      taskUid: "job-1",
      generation: 1,
    } as const;
    const { client } = createClient((sql) => {
      if (sql.includes('select "id" from "ocr_outbox"')) return [[1]];
      if (sql.includes('returning "uid", "payload", "attempts"')) return [["outbox-video", task, 0]];
      return [];
    });
    const send = jest.fn(async (_body: unknown, _options?: unknown) => undefined);
    const sendVideo = jest.fn(async (_body: unknown, _options?: unknown) => undefined);

    await expect(
      publishPendingOcrOutbox(
        createEnv({
          OCR_TASKS: { send } as unknown as Queue,
          OCR_VIDEO_TASKS: { send: sendVideo } as unknown as Queue,
        }),
        25,
        { createClient: () => client },
      ),
    ).resolves.toBe(1);

    expect(sendVideo).toHaveBeenCalledWith(task, { contentType: "json" });
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    { type: "ocr.image.recognize.v1", taskUid: "image-1", generation: 1 },
    { type: "ocr.job.finalize.v1", taskUid: "job-1", generation: 1 },
    { type: "ocr.student_detail_image.recognize.v1", taskUid: "student-image-1", generation: 1 },
  ] as const)("keeps $type on the OCR task queue", async (task) => {
    const { client } = createClient((sql) => {
      if (sql.includes('select "id" from "ocr_outbox"')) return [[1]];
      if (sql.includes('returning "uid", "payload", "attempts"')) return [["outbox-1", task, 0]];
      return [];
    });
    const send = jest.fn(async (_body: unknown, _options?: unknown) => undefined);
    const sendVideo = jest.fn(async (_body: unknown, _options?: unknown) => undefined);

    await expect(
      publishPendingOcrOutbox(
        createEnv({
          OCR_TASKS: { send } as unknown as Queue,
          OCR_VIDEO_TASKS: { send: sendVideo } as unknown as Queue,
        }),
        25,
        { createClient: () => client },
      ),
    ).resolves.toBe(1);

    expect(send).toHaveBeenCalledWith(task, { contentType: "json" });
    expect(sendVideo).not.toHaveBeenCalled();
  });

  it("keeps a video task pending when the video queue binding is missing", async () => {
    const task = {
      type: "ocr.student_detail_video.recognize.v1",
      taskUid: "job-1",
      generation: 1,
    } as const;
    const { client, query } = createClient((sql) => {
      if (sql.includes('select "id" from "ocr_outbox"')) return [[1]];
      if (sql.includes('returning "uid", "payload", "attempts"')) return [["outbox-video", task, 0]];
      return [];
    });
    const send = jest.fn(async (_body: unknown, _options?: unknown) => undefined);

    await expect(
      publishPendingOcrOutbox(createEnv({ OCR_TASKS: { send } as unknown as Queue }), 25, {
        createClient: () => client,
      }),
    ).resolves.toBe(0);

    expect(send).not.toHaveBeenCalled();
    const retryUpdate = query.mock.calls.find(
      ([queryConfig, values]) =>
        queryText(queryConfig).startsWith('update "ocr_outbox" set') &&
        values?.includes("OCR 동영상 Queue binding을 찾을 수 없어요"),
    );
    expect(retryUpdate).toBeDefined();
  });

  it("sends a video task to the video Queue REST endpoint in local E2E development", async () => {
    const task = {
      type: "ocr.student_detail_video.recognize.v1",
      taskUid: "job-1",
      generation: 1,
    } as const;
    const { client } = createClient((sql) => {
      if (sql.includes('select "id" from "ocr_outbox"')) return [[1]];
      if (sql.includes('returning "uid", "payload", "attempts"')) return [["outbox-video", task, 0]];
      return [];
    });
    const fetchQueue = jest.fn(async (_input: Parameters<typeof fetch>[0], _init?: Parameters<typeof fetch>[1]) =>
      Response.json({ success: true }),
    );

    await expect(
      publishPendingOcrOutbox(
        createEnv({
          OCR_TASKS: { send: jest.fn() } as unknown as Queue,
          OCR_QUEUE_API_URL: "https://api.cloudflare.com/client/v4/accounts/account/queues/queue",
          OCR_VIDEO_QUEUE_API_URL: "https://api.cloudflare.com/client/v4/accounts/account/queues/video-queue/",
          OCR_QUEUE_API_TOKEN: "queue-token",
        }),
        25,
        { createClient: () => client, fetch: fetchQueue as unknown as typeof fetch },
      ),
    ).resolves.toBe(1);

    expect(fetchQueue).toHaveBeenCalledTimes(1);
    expect(fetchQueue).toHaveBeenCalledWith(
      "https://api.cloudflare.com/client/v4/accounts/account/queues/video-queue/messages",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ authorization: "Bearer queue-token" }),
        body: JSON.stringify({ body: task, content_type: "json" }),
      }),
    );
  });

  it("never sends a video task to the OCR task Queue REST endpoint", async () => {
    const task = {
      type: "ocr.student_detail_video.recognize.v1",
      taskUid: "job-1",
      generation: 1,
    } as const;
    const { client } = createClient((sql) => {
      if (sql.includes('select "id" from "ocr_outbox"')) return [[1]];
      if (sql.includes('returning "uid", "payload", "attempts"')) return [["outbox-video", task, 0]];
      return [];
    });
    const fetchQueue = jest.fn(async (_input: Parameters<typeof fetch>[0], _init?: Parameters<typeof fetch>[1]) =>
      Response.json({ success: true }),
    );

    await expect(
      publishPendingOcrOutbox(
        createEnv({
          OCR_TASKS: { send: jest.fn() } as unknown as Queue,
          OCR_QUEUE_API_URL: "https://api.cloudflare.com/client/v4/accounts/account/queues/queue",
          OCR_QUEUE_API_TOKEN: "queue-token",
        }),
        25,
        { createClient: () => client, fetch: fetchQueue as unknown as typeof fetch },
      ),
    ).resolves.toBe(0);

    expect(fetchQueue).not.toHaveBeenCalled();
  });

  it("deletes expired source images while preserving their control-plane records", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('select "uid" from "ocr_jobs"') && sql.includes('"purge_after" <')) return [["job-1"]];
      if (sql.includes('select "uid", "object_key" from "ocr_images"')) {
        return [["image-1", imageRow.objectKey]];
      }
      return [];
    });
    const removeObjects = jest.fn(async (_keys: string | string[]) => undefined);

    await reconcileOcrJobs(createEnv({ OCR_UPLOADS: { delete: removeObjects } as unknown as R2Bucket }), {
      createClient: () => client,
    });

    expect(removeObjects).toHaveBeenCalledWith([imageRow.objectKey]);
    const sql = query.mock.calls.map(([queryConfig]) => queryText(queryConfig)).join("\n");
    expect(sql).toContain('update "ocr_jobs" set');
    expect(sql).toContain('"storage_purged_at" =');
    expect(sql).toContain('update "ocr_video_inputs" set "raw_input_deleted_at"');
    expect(sql).toContain('update "ocr_result_artifacts" set "deleted_at"');
    expect(sql).toContain('"ocr_jobs"."purge_after" <');
    expect(sql).toContain('"ocr_jobs"."storage_purged_at" is null');
    expect(sql).not.toContain('delete from "ocr_jobs"');
    expect(sql).not.toContain('delete from "ocr_attempts"');
    expect(sql).not.toContain('delete from "ocr_outbox"');
    expect(sql).not.toContain('delete from "ocr_image_results"');
    expect(sql).not.toContain('delete from "ocr_job_results"');
  });

  it("leaves a still-uploading job's video to the expiry diagnostic and the expired-job purge", async () => {
    const { client, query } = createClient(() => []);

    await reconcileOcrJobs(createEnv({ OCR_UPLOADS: { delete: jest.fn() } as unknown as R2Bucket }), {
      createClient: () => client,
    });

    const rawInputPurge = query.mock.calls
      .map(([queryConfig, values]) => ({ sql: queryText(queryConfig), values }))
      .find(
        ({ sql }) =>
          sql.includes('select "uid", "object_key" from "ocr_video_inputs"') &&
          sql.includes('"raw_input_purge_after" <='),
      );
    expect(rawInputPurge?.sql).toContain(
      'not exists (select "uid" from "ocr_jobs" where ("ocr_jobs"."uid" = "ocr_video_inputs"."job_uid" and "ocr_jobs"."status" = $',
    );
    expect(rawInputPurge?.values).toContain("uploading");
  });

  it("purges completed video input independently from the seven-day result", async () => {
    const { client, query } = createClient((sql) => {
      if (
        sql.includes('select "uid", "object_key" from "ocr_video_inputs"') &&
        sql.includes('"raw_input_deleted_at" is null')
      ) {
        return [["video-1", videoRow.objectKey]];
      }
      return [];
    });
    const removeObjects = jest.fn(async (_keys: string | string[]) => undefined);

    await reconcileOcrJobs(createEnv({ OCR_UPLOADS: { delete: removeObjects } as unknown as R2Bucket }), {
      createClient: () => client,
    });

    expect(removeObjects).toHaveBeenCalledWith([videoRow.objectKey]);
    expect(
      query.mock.calls.some(([queryConfig]) =>
        queryText(queryConfig).includes('update "ocr_video_inputs" set "raw_input_deleted_at"'),
      ),
    ).toBe(true);
  });

  it("purges an uncommitted or obsolete artifact after its short retention window", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('select "uid", "object_key" from "ocr_result_artifacts"') && sql.includes('"status" in')) {
        return [["artifact-1", artifactRow.objectKey]];
      }
      return [];
    });
    const removeObjects = jest.fn(async (_keys: string | string[]) => undefined);

    await reconcileOcrJobs(createEnv({ OCR_UPLOADS: { delete: removeObjects } as unknown as R2Bucket }), {
      createClient: () => client,
    });

    expect(removeObjects).toHaveBeenCalledWith([artifactRow.objectKey]);
    expect(
      query.mock.calls.some(([queryConfig]) =>
        queryText(queryConfig).includes('update "ocr_result_artifacts" set "deleted_at"'),
      ),
    ).toBe(true);
  });

  it("deletes committed representative frames while preserving the owning job", async () => {
    const { client, query } = createClient((sql) => {
      if (sql.includes('select "uid" from "ocr_jobs"') && sql.includes('"purge_after" <')) {
        return [["job-1"]];
      }
      if (sql.includes('from "ocr_result_artifacts"') && sql.includes('"job_uid" in') && !sql.includes('"status" in')) {
        return [[artifactRow.uid, artifactRow.objectKey, null]];
      }
      return [];
    });
    const removeObjects = jest.fn(async (_keys: string | string[]) => undefined);

    await reconcileOcrJobs(createEnv({ OCR_UPLOADS: { delete: removeObjects } as unknown as R2Bucket }), {
      createClient: () => client,
    });

    expect(removeObjects).toHaveBeenCalledWith([artifactRow.objectKey]);
    expect(query.mock.calls.some(([queryConfig]) => queryText(queryConfig).includes('delete from "ocr_jobs"'))).toBe(
      false,
    );
    expect(
      query.mock.calls.some(
        ([queryConfig]) =>
          queryText(queryConfig).includes('update "ocr_jobs" set') &&
          queryText(queryConfig).includes('"storage_purged_at" ='),
      ),
    ).toBe(true);
    expect(
      query.mock.calls.some(([queryConfig]) =>
        queryText(queryConfig).includes('update "ocr_result_artifacts" set "deleted_at"'),
      ),
    ).toBe(true);
  });

  it("deletes more than one thousand expired R2 objects in bounded batches", async () => {
    const expiredArtifacts = Array.from({ length: 1001 }, (_, index) => [
      `artifact-${index}`,
      `ocr/local/job-1/artifacts/1/artifact-${index}.webp`,
      null,
    ]);
    const { client } = createClient((sql) => {
      if (sql.includes('select "uid" from "ocr_jobs"') && sql.includes('"purge_after" <')) {
        return [["job-1"]];
      }
      if (sql.includes('from "ocr_result_artifacts"') && sql.includes('"job_uid" in') && !sql.includes('"status" in')) {
        return expiredArtifacts;
      }
      return [];
    });
    const removeObjects = jest.fn(async (_keys: string | string[]) => undefined);

    await reconcileOcrJobs(createEnv({ OCR_UPLOADS: { delete: removeObjects } as unknown as R2Bucket }), {
      createClient: () => client,
    });

    expect(removeObjects).toHaveBeenCalledTimes(2);
    expect(removeObjects.mock.calls[0][0]).toHaveLength(1000);
    expect(removeObjects.mock.calls[1][0]).toHaveLength(1);
  });

  describe("expired upload diagnostics", () => {
    const expiredAt = new Date("2026-07-20T00:20:00Z");
    const createdAt = "2026-07-20T00:04:30.000Z";
    const uploads: Array<[string, string, number]> = [
      ["job-1", "ocr/local/job-1/image-1", 12],
      ["job-1", "ocr/local/job-1/image-2", 20],
      ["job-1", "ocr/local/job-1/image-3", 30],
      ["job-1", "ocr/local/job-1/image-4", 40],
    ];

    function expiringClient(overrides: { failUploadRead?: boolean } = {}) {
      return createClient((sql) => {
        if (
          sql.includes('update "ocr_jobs" set') &&
          sql.includes('returning "uid", "job_kind", "created_at", "total_images"')
        ) {
          return [["job-1", "item_inventory_images_v1", createdAt, 4]];
        }
        if (sql.includes('select "job_uid", "object_key", "byte_size" from "ocr_images"')) {
          if (overrides.failUploadRead) throw new Error("connection reset");
          return uploads;
        }
        if (sql.includes('select "job_uid", "object_key", "byte_size" from "ocr_video_inputs"')) return [];
        if (sql.includes('select "uid" from "ocr_jobs"') && sql.includes('"purge_after" <')) return [["job-1"]];
        if (sql.includes('select "uid", "object_key" from "ocr_images"')) {
          return uploads.map(([, objectKey], index) => [`image-${index + 1}`, objectKey]);
        }
        return [];
      });
    }

    function logged(spy: jest.SpiedFunction<typeof console.info>) {
      return spy.mock.calls.filter(([message]) => message === "OCR upload job expired").map(([, context]) => context);
    }

    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] }).setSystemTime(expiredAt);
    });

    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    it("records which upload objects reached R2 before the purge deletes them", async () => {
      const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
      const { client } = expiringClient();
      const head = jest.fn(async (key: string) => {
        if (key.endsWith("image-1")) return { size: 12 };
        if (key.endsWith("image-2")) return { size: 19 };
        if (key.endsWith("image-3")) return { size: 30 };
        return null;
      });
      const removeObjects = jest.fn(async (_keys: string | string[]) => undefined);

      await reconcileOcrJobs(createEnv({ OCR_UPLOADS: { head, delete: removeObjects } as unknown as R2Bucket }), {
        createClient: () => client,
      });

      expect(logged(info)).toEqual([
        expect.objectContaining({
          job: "ocr-maintenance",
          jobUid: "job-1",
          jobKind: "item_inventory_images_v1",
          ageSeconds: 930,
          declaredFileCount: 4,
          presentCount: 3,
          missingCount: 1,
          sizeMismatchCount: 1,
          checkFailedCount: 0,
          storageCheck: "complete",
        }),
      ]);
      expect(head).toHaveBeenCalledTimes(4);
      expect(removeObjects).toHaveBeenCalledWith(uploads.map(([, objectKey]) => objectKey));
      const lastHead = Math.max(...head.mock.invocationCallOrder);
      expect(lastHead).toBeLessThan(removeObjects.mock.invocationCallOrder[0]);
    });

    it("logs a failed R2 check as failed, not missing, and still expires and purges", async () => {
      const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
      const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
      const { client, query } = expiringClient();
      const head = jest.fn(async (key: string) => {
        if (key.endsWith("image-2")) throw new Error("R2 unavailable");
        return key.endsWith("image-4") ? null : { size: key.endsWith("image-1") ? 12 : 30 };
      });
      const removeObjects = jest.fn(async (_keys: string | string[]) => undefined);

      await expect(
        reconcileOcrJobs(createEnv({ OCR_UPLOADS: { head, delete: removeObjects } as unknown as R2Bucket }), {
          createClient: () => client,
        }),
      ).resolves.toBeUndefined();

      expect(logged(info)).toEqual([]);
      expect(logged(error)).toEqual([
        expect.objectContaining({
          jobUid: "job-1",
          declaredFileCount: 4,
          presentCount: 2,
          missingCount: 1,
          sizeMismatchCount: 0,
          checkFailedCount: 1,
          storageCheck: "failed",
          error: expect.objectContaining({ message: "R2 unavailable" }),
        }),
      ]);
      expect(
        query.mock.calls.some(([queryConfig]) => queryText(queryConfig).includes('returning "uid", "job_kind"')),
      ).toBe(true);
      expect(removeObjects).toHaveBeenCalled();
    });

    it("logs each job's own R2 check error", async () => {
      const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
      jest.spyOn(console, "info").mockImplementation(() => undefined);
      const { client } = createClient((sql) => {
        if (
          sql.includes('update "ocr_jobs" set') &&
          sql.includes('returning "uid", "job_kind", "created_at", "total_images"')
        ) {
          return [
            ["job-1", "item_inventory_images_v1", createdAt, 2],
            ["job-2", "student_detail_video_v1", createdAt, 1],
          ];
        }
        if (sql.includes('select "job_uid", "object_key", "byte_size" from "ocr_images"')) {
          return [
            ["job-1", "ocr/local/job-1/image-1", 12],
            ["job-1", "ocr/local/job-1/image-2", 20],
          ];
        }
        if (sql.includes('select "job_uid", "object_key", "byte_size" from "ocr_video_inputs"')) {
          return [["job-2", "ocr/local/job-2/video-1", 1024]];
        }
        return [];
      });
      const head = jest.fn(async (key: string) => {
        if (key.startsWith("ocr/local/job-1/")) throw new Error("job-1 head timed out");
        throw new Error("job-2 head refused");
      });

      await reconcileOcrJobs(createEnv({ OCR_UPLOADS: { head, delete: jest.fn() } as unknown as R2Bucket }), {
        createClient: () => client,
      });

      expect(logged(error)).toEqual([
        expect.objectContaining({
          jobUid: "job-1",
          checkFailedCount: 2,
          error: expect.objectContaining({ message: "job-1 head timed out" }),
        }),
        expect.objectContaining({
          jobUid: "job-2",
          jobKind: "student_detail_video_v1",
          declaredFileCount: 1,
          checkFailedCount: 1,
          error: expect.objectContaining({ message: "job-2 head refused" }),
        }),
      ]);
    });

    it("logs the job as unchecked when its upload rows cannot be read", async () => {
      const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
      jest.spyOn(console, "info").mockImplementation(() => undefined);
      const { client } = expiringClient({ failUploadRead: true });
      const head = jest.fn(async () => null);
      const removeObjects = jest.fn(async (_keys: string | string[]) => undefined);

      await reconcileOcrJobs(createEnv({ OCR_UPLOADS: { head, delete: removeObjects } as unknown as R2Bucket }), {
        createClient: () => client,
      });

      expect(logged(error)).toEqual([
        expect.objectContaining({ jobUid: "job-1", ageSeconds: 930, declaredFileCount: 4, storageCheck: "failed" }),
      ]);
      expect(logged(error)[0]).not.toHaveProperty("missingCount");
      expect(head).not.toHaveBeenCalled();
      expect(removeObjects).toHaveBeenCalled();
    });

    it("logs nothing when no upload expired", async () => {
      const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
      const { client } = createClient(() => []);
      const head = jest.fn(async () => null);

      await reconcileOcrJobs(createEnv({ OCR_UPLOADS: { head, delete: jest.fn() } as unknown as R2Bucket }), {
        createClient: () => client,
      });

      expect(logged(info)).toEqual([]);
      expect(head).not.toHaveBeenCalled();
    });
  });
});

describe("publishing next to the video and screen-share queues", () => {
  // A frame of a scan, a student video and every other task, each with all three queues configured.
  const routed = [
    {
      kind: "a screen-share frame",
      task: { type: "ocr.image.recognize.v1", taskUid: "frame-1", generation: 1, scanUid: "scan-1" },
      queue: "live",
    },
    {
      kind: "a screen-share finalizer",
      task: { type: "ocr.job.finalize.v1", taskUid: "job-1", generation: 1, scanUid: "scan-1" },
      queue: "live",
    },
    {
      kind: "a student video",
      task: { type: "ocr.student_detail_video.recognize.v1", taskUid: "video-1", generation: 1 },
      queue: "video",
    },
    {
      kind: "an uploaded image",
      task: { type: "ocr.image.recognize.v1", taskUid: "image-1", generation: 1 },
      queue: "shared",
    },
    {
      kind: "a student image",
      task: { type: "ocr.student_detail_image.recognize.v1", taskUid: "student-image-1", generation: 1 },
      queue: "shared",
    },
  ] as const;

  function outboxClient(task: unknown) {
    return createClient((sql) => {
      if (sql.includes('select "id" from "ocr_outbox"')) return [[1]];
      if (sql.includes('returning "uid", "payload", "attempts"')) return [["outbox-1", task, 0]];
      return [];
    }).client;
  }

  it.each(routed)("sends $kind to the $queue queue binding only", async ({ task, queue }) => {
    const sends = {
      shared: jest.fn(async (_body: unknown, _options?: unknown) => undefined),
      video: jest.fn(async (_body: unknown, _options?: unknown) => undefined),
      live: jest.fn(async (_body: unknown, _options?: unknown) => undefined),
    };
    const client = outboxClient(task);

    await expect(
      publishPendingOcrOutbox(
        createEnv({
          OCR_TASKS: { send: sends.shared } as unknown as Queue,
          OCR_VIDEO_TASKS: { send: sends.video } as unknown as Queue,
          OCR_LIVE_TASKS: { send: sends.live } as unknown as Queue,
        }),
        25,
        { createClient: () => client },
      ),
    ).resolves.toBe(1);

    for (const [name, send] of Object.entries(sends)) {
      if (name === queue) expect(send).toHaveBeenCalledWith(task, { contentType: "json" });
      else expect(send).not.toHaveBeenCalled();
    }
  });

  it.each(routed)("posts $kind to the $queue Queue REST endpoint in local E2E development", async ({ task, queue }) => {
    const fetchQueue = jest.fn(async (_input: Parameters<typeof fetch>[0], _init?: Parameters<typeof fetch>[1]) =>
      Response.json({ success: true }),
    );
    const client = outboxClient(task);
    const base = "https://api.cloudflare.com/client/v4/accounts/account/queues";

    await expect(
      publishPendingOcrOutbox(
        createEnv({
          OCR_TASKS: { send: jest.fn() } as unknown as Queue,
          OCR_QUEUE_API_URL: `${base}/shared`,
          OCR_VIDEO_QUEUE_API_URL: `${base}/video`,
          OCR_LIVE_QUEUE_API_URL: `${base}/live`,
          OCR_QUEUE_API_TOKEN: "queue-token",
        }),
        25,
        { createClient: () => client, fetch: fetchQueue as unknown as typeof fetch },
      ),
    ).resolves.toBe(1);

    expect(fetchQueue).toHaveBeenCalledTimes(1);
    expect(fetchQueue).toHaveBeenCalledWith(
      `${base}/${queue}/messages`,
      expect.objectContaining({ body: JSON.stringify({ body: task, content_type: "json" }) }),
    );
  });
});
