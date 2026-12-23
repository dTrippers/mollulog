import { and, asc, desc, eq, exists, gt, inArray, isNull, lt, lte, ne, not, notInArray, or, sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { nanoid } from "nanoid/non-secure";
import {
  pgOcrAttemptsTable,
  pgOcrImageResultsTable,
  pgOcrImagesTable,
  pgOcrJobResultsTable,
  pgOcrJobsTable,
  pgOcrOutboxTable,
  pgOcrResultArtifactsTable,
  pgOcrVideoInputsTable,
} from "~/db/postgres/schema";
import {
  OCR_ALLOWED_VIDEO_CONTAINERS,
  OCR_CONTRACT_VERSION,
  OCR_DOWNLOAD_EXPIRES_SECONDS,
  OCR_JOB_PURGE_GRACE_DAYS,
  OCR_JOB_VISIBILITY_DAYS,
  OCR_LIVE_FRAME_CONTENT_TYPE,
  OCR_MAX_ARTIFACT_BYTES,
  OCR_MAX_JOB_BYTES,
  OCR_QUOTA_WINDOW_DAYS,
  OCR_ROLLING_IMAGE_LIMIT,
  OCR_ROLLING_VIDEO_LIMIT,
  OCR_STUDENT_IMAGE_CONTRACT_VERSION,
  OCR_STUDENT_VIDEO_CONTRACT_VERSION,
  OCR_TRAINING_CONSENT_VERSION,
  OCR_UPLOAD_EXPIRES_SECONDS,
  type OcrArtifactPreparationRequest,
  type OcrInputSource,
  type OcrJobKind,
  type OcrLiveFrameReservationInput,
  OcrPublicError,
  type OcrResultEnvelope,
  type OcrStudentVideoUploadRequest,
  type OcrTaskMessage,
  OcrTaskResultRejectedError,
  type OcrUploadInput,
  type OcrUploadRequest,
  parseOcrTaskMessage,
} from "~/domain/ocr";
import {
  parseStudentDetailImageEnvelope,
  parseStudentDetailImagesResult,
  STUDENT_IMAGE_DIMENSIONS_EXCEEDED_CODE,
  STUDENT_IMAGE_DIMENSIONS_EXCEEDED_MESSAGE,
} from "~/domain/student-image-ocr";
import { parseStudentDetailVideoEnvelope } from "~/domain/student-video-ocr";
import { getLogger } from "~/lib/observability.server";
import { createPostgresClient, type PostgresClientFactory, withPostgresClient } from "~/lib/postgres.server";
import { createR2PresignedUrl } from "~/lib/r2-presign.server";

type OcrRepositoryOptions = {
  ctx?: ExecutionContext;
  createClient?: PostgresClientFactory;
  fetch?: typeof fetch;
  jobKind?: OcrJobKind;
};

const OCR_HEAD_EXPIRES_SECONDS = 60;
const OCR_SERIALIZABLE_RETRY_LIMIT = 3;
const OCR_VIDEO_RAW_INPUT_GRACE_MS = 24 * 60 * 60 * 1000;
// A screen share that has seen no frame, result or stop for this long expires, as an upload does when it is not
// submitted in time. The page reserves a frame whenever the shared screen settles after a scroll.
const OCR_LIVE_CAPTURE_IDLE_SECONDS = OCR_UPLOAD_EXPIRES_SECONDS;
const OCR_LIVE_RESULT_PAGE_SIZE = 30;

type OcrImageRow = typeof pgOcrImagesTable.$inferSelect;
type OcrDatabase = Pick<NodePgDatabase, "select" | "insert" | "update" | "delete">;

export type OcrJobView = {
  uid: string;
  jobKind: OcrJobKind;
  inputSource: OcrInputSource;
  status: string;
  generation: number;
  progress: { completed: number; failed: number; total: number };
  images: Array<{
    uid: string;
    filename: string;
    status: string;
    inputSha256: string;
    error: { code: string; message: string } | null;
  }>;
  video: {
    inputUid: string;
    filename: string;
    contentType: string;
    status: string;
    error: { code: string; message: string } | null;
    evidenceAvailableUntil: string | null;
  } | null;
  result: unknown | null;
  artifacts: Array<{
    uid: string;
    studentUid: string;
    sourceFrame: number;
    timestampSeconds: number;
  }>;
  versions: { model: string; catalog: string; schema: string } | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
};

export type OcrJobSummary = Pick<
  OcrJobView,
  "uid" | "jobKind" | "inputSource" | "status" | "progress" | "createdAt" | "updatedAt" | "expiresAt"
>;

export type OcrUploadQuota = {
  limit: number;
  used: number;
  remaining: number;
  nextAvailableAt: string | null;
};

export class OcrQuotaExceededError extends Error {
  constructor(
    readonly quota: OcrUploadQuota,
    kind: "image" | "video" | "screen_share" = "image",
  ) {
    super(
      kind === "video"
        ? "최근 7일 동안 업로드할 수 있는 영상을 모두 사용했어요"
        : kind === "screen_share"
          ? // Screen-share captures use the image quota without an upload.
            "최근 7일간 인식에 사용할 수 있는 이미지 한도를 모두 사용했어요"
          : quota.remaining === 0
            ? "최근 7일 동안 업로드할 수 있는 스크린샷 수를 모두 사용했어요"
          : `현재 업로드할 수 있는 스크린샷은 ${quota.remaining}장이에요`,
    );
    this.name = "OcrQuotaExceededError";
  }
}

export type OcrClaimResult =
  | { disposition: "already_completed" | "cancelled" | "stale" }
  | {
      disposition: "ready";
      attemptUid: string;
      contractVersion: string;
      task: OcrTaskMessage;
      uploadedAt?: string;
      input?: {
        inputUid?: string;
        filename: string;
        contentType: string;
        byteSize: number;
        sha256: string;
        uploadedAt?: string;
        downloadUrl: string;
        validation?: {
          allowedContainers: string[];
          allowedCodecs: string[];
        };
      };
      jobKind?: OcrJobKind;
      images?: Array<{ uid: string; filename: string; result: unknown }>;
    };

export async function createOcrJob(
  env: Env,
  userId: number,
  input:
    | OcrUploadRequest
    | {
        images: OcrUploadInput[];
        trainingConsent: boolean;
        jobKind?: "item_inventory_images_v1" | "student_detail_images_v1";
      },
  options: OcrRepositoryOptions = {},
) {
  if ("video" in input) {
    return createStudentVideoOcrJob(env, userId, input, options);
  }
  assertR2PresignConfig(env);
  const jobUid = nanoid(16);
  const jobKind = input.jobKind ?? "item_inventory_images_v1";
  const expiresAt = new Date(Date.now() + OCR_JOB_VISIBILITY_DAYS * 24 * 60 * 60 * 1000);
  const purgeAfter = new Date(expiresAt.getTime() + OCR_JOB_PURGE_GRACE_DAYS * 24 * 60 * 60 * 1000);
  const rows = input.images.map((image) => {
    const uid = nanoid(16);
    return { ...image, uid, objectKey: `ocr/${getOcrObjectStage(env)}/${jobUid}/${uid}` };
  });

  const quota = await withOcrDatabase(env, options, (db) =>
    withSerializableRetry(() =>
      db.transaction(
        async (tx) => {
          const currentQuota = await readOcrUploadQuota(tx, userId);
          if (rows.length > currentQuota.remaining) throw new OcrQuotaExceededError(currentQuota);
          const now = new Date();
          await tx.insert(pgOcrJobsTable).values({
            uid: jobUid,
            userId,
            jobKind,
            status: "uploading",
            generation: 1,
            totalImages: rows.length,
            expiresAt,
            purgeAfter,
            trainingConsentAt: input.trainingConsent ? now : null,
            trainingConsentVersion: input.trainingConsent ? OCR_TRAINING_CONSENT_VERSION : null,
          });
          await tx.insert(pgOcrImagesTable).values(
            rows.map((image) => ({
              uid: image.uid,
              jobUid,
              objectKey: image.objectKey,
              originalFilename: image.filename,
              contentType: image.contentType,
              byteSize: image.byteSize,
              inputSha256: image.sha256,
              status: "pending_upload",
              generation: 1,
            })),
          );
          return applyQuotaUsage(
            currentQuota,
            rows.length,
            new Date(now.getTime() + OCR_UPLOAD_EXPIRES_SECONDS * 1000).toISOString(),
          );
        },
        { isolationLevel: "serializable" },
      ),
    ),
  );

  return {
    jobUid,
    jobKind,
    expiresAt: expiresAt.toISOString(),
    quota,
    images: await Promise.all(
      rows.map(async (image) => ({
        imageUid: image.uid,
        filename: image.filename,
        uploadUrl: await createR2UploadUrl(env, image.objectKey, image.byteSize),
      })),
    ),
  };
}

async function createStudentVideoOcrJob(
  env: Env,
  userId: number,
  input: OcrStudentVideoUploadRequest,
  options: OcrRepositoryOptions,
) {
  assertR2PresignConfig(env);
  const jobUid = nanoid(16);
  const inputUid = nanoid(16);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OCR_JOB_VISIBILITY_DAYS * 24 * 60 * 60 * 1000);
  const purgeAfter = new Date(expiresAt.getTime() + OCR_JOB_PURGE_GRACE_DAYS * 24 * 60 * 60 * 1000);
  const rawInputPurgeAfter = new Date(now.getTime() + OCR_UPLOAD_EXPIRES_SECONDS * 1000);
  const objectKey = `ocr/${getOcrObjectStage(env)}/${jobUid}/${inputUid}`;

  const quota = await withOcrDatabase(env, options, (db) =>
    withSerializableRetry(() =>
      db.transaction(
        async (tx) => {
          const currentQuota = await readOcrVideoUploadQuota(tx, userId);
          if (currentQuota.remaining === 0) throw new OcrQuotaExceededError(currentQuota, "video");
          await tx.insert(pgOcrJobsTable).values({
            uid: jobUid,
            userId,
            jobKind: "student_detail_video_v1",
            status: "uploading",
            generation: 1,
            totalImages: 1,
            expiresAt,
            purgeAfter,
            trainingConsentAt: input.trainingConsent ? now : null,
            trainingConsentVersion: input.trainingConsent ? OCR_TRAINING_CONSENT_VERSION : null,
          });
          await tx.insert(pgOcrVideoInputsTable).values({
            uid: inputUid,
            jobUid,
            objectKey,
            originalFilename: input.video.filename,
            contentType: input.video.contentType,
            byteSize: input.video.byteSize,
            inputSha256: input.video.sha256,
            status: "pending_upload",
            generation: 1,
            rawInputPurgeAfter,
          });
          return applyQuotaUsage(
            currentQuota,
            1,
            new Date(now.getTime() + OCR_QUOTA_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString(),
          );
        },
        { isolationLevel: "serializable" },
      ),
    ),
  );

  return {
    jobUid,
    jobKind: "student_detail_video_v1" as const,
    expiresAt: expiresAt.toISOString(),
    quota,
    video: {
      inputUid,
      filename: input.video.filename,
      uploadUrl: await createR2UploadUrl(env, objectKey, input.video.byteSize),
    },
  };
}

export async function submitOcrJob(
  env: Env,
  userId: number,
  jobUid: string,
  options: OcrRepositoryOptions = {},
): Promise<OcrJobView> {
  const current = await getOcrJob(env, userId, jobUid, options);
  if (!current) throw new OcrPublicError("인식 작업을 찾을 수 없어요", 404);
  if (current.status !== "uploading") return current;
  if (current.jobKind === "student_detail_video_v1") {
    return submitStudentVideoOcrJob(env, userId, jobUid, current, options);
  }

  const images = await withOcrDatabase(env, options, (db) => listImageRows(db, jobUid));
  await Promise.all(
    images.map(async (image) => {
      const response = await (options.fetch ?? fetch)(
        await createR2Url(env, image.objectKey, "HEAD", OCR_HEAD_EXPIRES_SECONDS),
        { method: "HEAD" },
      );
      const uploadedLength = response.headers.get("content-length");
      const uploadedSize = uploadedLength === null ? Number.NaN : Number(uploadedLength);
      if (!response.ok || !Number.isSafeInteger(uploadedSize) || uploadedSize !== image.byteSize) {
        throw new OcrPublicError(`${image.originalFilename} 업로드를 확인할 수 없어요`);
      }
      const uploadedType = response.headers.get("content-type");
      if (uploadedType && uploadedType !== image.contentType) {
        throw new OcrPublicError(`${image.originalFilename} 파일 형식이 요청과 달라요`);
      }
    }),
  );

  await withOcrDatabase(env, options, (db) =>
    db.transaction(async (tx) => {
      const locked = await getOwnedJobRow(tx, userId, jobUid, true);
      if (!locked) throw new OcrPublicError("인식 작업을 찾을 수 없어요", 404);
      if (locked.status !== "uploading") return;
      const submittedAt = new Date();
      const expiresAt = new Date(submittedAt.getTime() + OCR_JOB_VISIBILITY_DAYS * 24 * 60 * 60 * 1000);
      const purgeAfter = new Date(expiresAt.getTime() + OCR_JOB_PURGE_GRACE_DAYS * 24 * 60 * 60 * 1000);
      await tx
        .update(pgOcrJobsTable)
        .set({ status: "queued", submittedAt, expiresAt, purgeAfter, updatedAt: submittedAt })
        .where(
          and(
            eq(pgOcrJobsTable.uid, jobUid),
            eq(pgOcrJobsTable.userId, userId),
            eq(pgOcrJobsTable.status, "uploading"),
          ),
        );
      for (const image of images) {
        await tx
          .update(pgOcrImagesTable)
          .set({ status: "queued", updatedAt: submittedAt })
          .where(
            and(
              eq(pgOcrImagesTable.uid, image.uid),
              eq(pgOcrImagesTable.jobUid, jobUid),
              eq(pgOcrImagesTable.status, "pending_upload"),
            ),
          );
        await insertOutbox(tx, {
          type:
            current.jobKind === "student_detail_images_v1"
              ? "ocr.student_detail_image.recognize.v1"
              : "ocr.image.recognize.v1",
          taskUid: image.uid,
          generation: image.generation,
        });
      }
    }),
  );
  return (await getOcrJob(env, userId, jobUid, options)) as OcrJobView;
}

export async function cancelOcrJob(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  jobUid: string,
  options: OcrRepositoryOptions = {},
): Promise<{ uid: string; status: "cancelled" }> {
  return withOcrDatabase(env, options, (db) =>
    db.transaction(async (tx) => {
      const job = await getOwnedJobRow(tx, userId, jobUid, true);
      if (!job) throw new OcrPublicError("인식 작업을 찾을 수 없어요", 404);
      if (job.status === "cancelled") return { uid: job.uid, status: "cancelled" };
      if (job.status !== "review_ready") {
        throw new OcrPublicError("검토할 수 있는 인식 결과만 취소할 수 있어요", 409);
      }

      const cancelledAt = new Date();
      await tx
        .update(pgOcrJobsTable)
        .set({
          status: "cancelled",
          generation: job.generation + 1,
          expiresAt: cancelledAt,
          updatedAt: cancelledAt,
        })
        .where(
          and(
            eq(pgOcrJobsTable.uid, job.uid),
            eq(pgOcrJobsTable.userId, userId),
            eq(pgOcrJobsTable.status, "review_ready"),
            eq(pgOcrJobsTable.generation, job.generation),
          ),
        );
      return { uid: job.uid, status: "cancelled" };
    }),
  );
}

export type OcrLiveFrame = {
  imageUid: string;
  status: string;
  /** A presigned PUT URL while the frame still waits for its upload; null once it is confirmed. */
  uploadUrl: string | null;
  /** True when the scan already had a frame with this SHA-256: the existing frame is returned, not a new one. */
  existing: boolean;
};

/**
 * Starts a screen-share scan: an item inventory job that takes frames while it is capturing. Its frames count against
 * the rolling image quota as they are reserved, so the scan is counted from now (`submittedAt`).
 */
export async function createOcrLiveScan(
  env: Env,
  userId: number,
  options: OcrRepositoryOptions = {},
): Promise<{ jobUid: string; quota: OcrUploadQuota }> {
  assertR2PresignConfig(env);
  const jobUid = nanoid(16);
  const quota = await withOcrDatabase(env, options, (db) =>
    withSerializableRetry(() =>
      db.transaction(
        async (tx) => {
          const currentQuota = await readOcrUploadQuota(tx, userId);
          if (currentQuota.remaining === 0) throw new OcrQuotaExceededError(currentQuota, "screen_share");
          const now = new Date();
          const expiresAt = new Date(now.getTime() + OCR_JOB_VISIBILITY_DAYS * 24 * 60 * 60 * 1000);
          await tx.insert(pgOcrJobsTable).values({
            uid: jobUid,
            userId,
            jobKind: "item_inventory_images_v1",
            inputSource: "screen_share",
            status: "capturing",
            generation: 1,
            totalImages: 0,
            submittedAt: now,
            expiresAt,
            purgeAfter: new Date(expiresAt.getTime() + OCR_JOB_PURGE_GRACE_DAYS * 24 * 60 * 60 * 1000),
            // Shared-screen frames never go to the training dataset, so the scan records no consent.
            trainingConsentAt: null,
            trainingConsentVersion: null,
          });
          return currentQuota;
        },
        { isolationLevel: "serializable" },
      ),
    ),
  );
  return { jobUid, quota };
}

async function getOwnedLiveScanRow(db: OcrDatabase, userId: number, jobUid: string, lock = false) {
  const job = await getOwnedJobRow(db, userId, jobUid, lock);
  if (job?.inputSource !== "screen_share") throw new OcrPublicError("인식 작업을 찾을 수 없어요", 404);
  return job;
}

function liveScanStoppedError(): OcrPublicError {
  return new OcrPublicError("화면 공유가 이미 끝났어요", 409);
}

/**
 * Reserves one picked frame of a capturing scan and returns where to upload it. A frame whose SHA-256 the scan
 * already has, or a retried request for it, returns that frame instead of a new one; a frame whose recognition
 * failed is reserved again as a new frame (the failed one stays failed), so a scan has at most one frame per SHA-256
 * that is not cancelled or failed. Reservation, confirmation and stop take the job row lock, so they never interleave.
 */
export async function reserveOcrLiveFrame(
  env: Env,
  userId: number,
  jobUid: string,
  input: OcrLiveFrameReservationInput,
  options: OcrRepositoryOptions = {},
): Promise<{ frame: OcrLiveFrame; quota: OcrUploadQuota }> {
  assertR2PresignConfig(env);
  const reserved = await withOcrDatabase(env, options, (db) =>
    withSerializableRetry(() =>
      db.transaction(
        async (tx) => {
          const job = await getOwnedLiveScanRow(tx, userId, jobUid, true);
          if (job.status !== "capturing") throw liveScanStoppedError();
          const images = await listImageRows(tx, jobUid);
          const existing = images.find(
            (image) => image.inputSha256 === input.sha256 && image.status !== "cancelled" && image.status !== "failed",
          );
          const currentQuota = await readOcrUploadQuota(tx, userId);
          if (existing) return { image: existing, existing: true, quota: currentQuota };
          if (currentQuota.remaining === 0) throw new OcrQuotaExceededError(currentQuota, "screen_share");
          const activeImages = images.filter((image) => image.status !== "cancelled");
          const jobBytes = activeImages.reduce((total, image) => total + image.byteSize, 0);
          if (jobBytes + input.byteSize > OCR_MAX_JOB_BYTES) {
            throw new OcrPublicError("캡처한 화면은 한 번에 총 120MB까지 올릴 수 있어요.", 413);
          }
          const now = new Date();
          const uid = nanoid(16);
          const [image] = await tx
            .insert(pgOcrImagesTable)
            .values({
              uid,
              jobUid,
              objectKey: `ocr/${getOcrObjectStage(env)}/${jobUid}/${uid}`,
              // The frame's number in the scan: frames are never renumbered, so it names the same frame throughout.
              originalFilename: `frame-${String(images.length + 1).padStart(4, "0")}.webp`,
              contentType: OCR_LIVE_FRAME_CONTENT_TYPE,
              byteSize: input.byteSize,
              inputSha256: input.sha256,
              status: "pending_upload",
              generation: job.generation,
            })
            .returning();
          await tx
            .update(pgOcrJobsTable)
            .set({ totalImages: activeImages.length + 1, updatedAt: now })
            .where(and(eq(pgOcrJobsTable.uid, jobUid), eq(pgOcrJobsTable.status, "capturing")));
          return {
            image,
            existing: false,
            quota: applyQuotaUsage(
              currentQuota,
              1,
              new Date(now.getTime() + OCR_QUOTA_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString(),
            ),
          };
        },
        { isolationLevel: "serializable" },
      ),
    ),
  );
  const { image } = reserved;
  return {
    frame: {
      imageUid: image.uid,
      status: image.status,
      uploadUrl:
        image.status === "pending_upload"
          ? await createR2UploadUrl(env, image.objectKey, image.byteSize)
          : null,
      existing: reserved.existing,
    },
    quota: reserved.quota,
  };
}

/**
 * Confirms that a reserved frame reached storage and queues its recognition on the live queue. Confirming a frame
 * that is already confirmed returns its current state.
 */
export async function confirmOcrLiveFrame(
  env: Env,
  userId: number,
  jobUid: string,
  imageUid: string,
  options: OcrRepositoryOptions = {},
): Promise<{ imageUid: string; status: string }> {
  const image = await withOcrDatabase(env, options, async (db) => {
    const job = await getOwnedLiveScanRow(db, userId, jobUid);
    const rows = await db
      .select()
      .from(pgOcrImagesTable)
      .where(and(eq(pgOcrImagesTable.uid, imageUid), eq(pgOcrImagesTable.jobUid, job.uid)))
      .limit(1);
    return rows[0] ?? null;
  });
  if (!image || image.status === "cancelled") throw new OcrPublicError("캡처한 화면을 찾을 수 없어요", 404);
  if (image.status !== "pending_upload") return { imageUid: image.uid, status: image.status };

  const response = await (options.fetch ?? fetch)(
    await createR2Url(env, image.objectKey, "HEAD", OCR_HEAD_EXPIRES_SECONDS),
    { method: "HEAD" },
  );
  const uploadedLength = response.headers.get("content-length");
  const uploadedSize = uploadedLength === null ? Number.NaN : Number(uploadedLength);
  if (!response.ok || !Number.isSafeInteger(uploadedSize) || uploadedSize !== image.byteSize) {
    throw new OcrPublicError("캡처한 화면이 제대로 올라갔는지 확인하지 못했어요");
  }
  const uploadedType = response.headers.get("content-type");
  if (uploadedType && uploadedType !== image.contentType) {
    throw new OcrPublicError("캡처한 화면이 제대로 올라갔는지 확인하지 못했어요");
  }

  return withOcrDatabase(env, options, (db) =>
    db.transaction(async (tx) => {
      const job = await getOwnedLiveScanRow(tx, userId, jobUid, true);
      const rows = await tx
        .select()
        .from(pgOcrImagesTable)
        .where(and(eq(pgOcrImagesTable.uid, imageUid), eq(pgOcrImagesTable.jobUid, job.uid)))
        .limit(1);
      const current = rows[0];
      if (!current || current.status === "cancelled") throw new OcrPublicError("캡처한 화면을 찾을 수 없어요", 404);
      if (current.status !== "pending_upload") return { imageUid: current.uid, status: current.status };
      if (job.status !== "capturing") throw liveScanStoppedError();
      const now = new Date();
      await tx
        .update(pgOcrImagesTable)
        .set({ status: "queued", updatedAt: now })
        .where(and(eq(pgOcrImagesTable.uid, current.uid), eq(pgOcrImagesTable.status, "pending_upload")));
      await tx
        .update(pgOcrJobsTable)
        .set({ updatedAt: now })
        .where(and(eq(pgOcrJobsTable.uid, job.uid), eq(pgOcrJobsTable.status, "capturing")));
      await insertOutbox(tx, {
        type: "ocr.image.recognize.v1",
        taskUid: current.uid,
        generation: current.generation,
        scanUid: job.uid,
      });
      return { imageUid: current.uid, status: "queued" };
    }),
  );
}

/**
 * Stops a capturing scan and fixes its input set: unconfirmed frames leave the job, `totalImages` becomes the number of
 * confirmed frames, and the scan is finalized once when every confirmed frame has ended. A scan stopped before any
 * frame was confirmed has nothing to review and ends cancelled. Stopping a scan that is no longer capturing returns
 * its current state.
 */
export async function stopOcrLiveScan(
  env: Env,
  userId: number,
  jobUid: string,
  options: OcrRepositoryOptions = {},
): Promise<OcrJobView> {
  const removedObjectKeys = await withOcrDatabase(env, options, (db) =>
    db.transaction(async (tx) => {
      const job = await getOwnedLiveScanRow(tx, userId, jobUid, true);
      if (job.status !== "capturing") return [];
      const now = new Date();
      const removed = await tx
        .update(pgOcrImagesTable)
        .set({ status: "cancelled", updatedAt: now })
        .where(and(eq(pgOcrImagesTable.jobUid, job.uid), eq(pgOcrImagesTable.status, "pending_upload")))
        .returning({ objectKey: pgOcrImagesTable.objectKey });
      const confirmed = (await listImageRows(tx, job.uid)).filter((image) => image.status !== "cancelled");
      if (confirmed.length === 0) {
        await tx
          .update(pgOcrJobsTable)
          .set({ status: "cancelled", totalImages: 0, expiresAt: now, completedAt: now, updatedAt: now })
          .where(and(eq(pgOcrJobsTable.uid, job.uid), eq(pgOcrJobsTable.status, "capturing")));
        return removed.map(({ objectKey }) => objectKey);
      }
      await tx
        .update(pgOcrJobsTable)
        .set({ status: "processing", totalImages: confirmed.length, updatedAt: now })
        .where(and(eq(pgOcrJobsTable.uid, job.uid), eq(pgOcrJobsTable.status, "capturing")));
      await updateJobCounts(tx, job.uid);
      await finalizeIfTerminal(tx, job.uid, job.generation);
      return removed.map(({ objectKey }) => objectKey);
    }),
  );
  // The rows stay (cancelled), so the scheduled purge deletes these objects too if this delete fails.
  if (removedObjectKeys.length > 0) {
    await deleteR2Objects(env.OCR_UPLOADS, removedObjectKeys).catch((error) => {
      getLogger(env, options.ctx, { job: "ocr-live-scan" }).warn("Unconfirmed screen-share frames were not deleted", {
        jobUid,
        frameCount: removedObjectKeys.length,
        error: error instanceof Error ? error.message : "unknown",
      });
    });
  }
  return (await getOcrJob(env, userId, jobUid, options)) as OcrJobView;
}

export type OcrLiveFrameResult = {
  /** Increases with every stored result; the page asks for results after the last cursor it has. */
  cursor: number;
  imageUid: string;
  result: unknown;
};

/**
 * The scan's state and the frame results stored after `afterCursor`, in the order they were stored. A page polls this
 * while it shares the screen and builds its progress list from the results.
 */
export async function getOcrLiveScanProgress(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  jobUid: string,
  afterCursor: number,
  options: OcrRepositoryOptions = {},
): Promise<{ job: OcrJobView; results: OcrLiveFrameResult[]; cursor: number } | null> {
  await withOcrDatabase(env, options, (db) => touchCapturingLiveScan(db, userId, jobUid));
  const job = await getOcrJob(env, userId, jobUid, options);
  if (job?.inputSource !== "screen_share") return null;
  const rows = await withOcrDatabase(env, options, (db) =>
    db
      .select({
        cursor: pgOcrImageResultsTable.id,
        imageUid: pgOcrImagesTable.uid,
        result: pgOcrImageResultsTable.resultJson,
      })
      .from(pgOcrImageResultsTable)
      .innerJoin(
        pgOcrImagesTable,
        and(
          eq(pgOcrImagesTable.uid, pgOcrImageResultsTable.imageUid),
          eq(pgOcrImagesTable.generation, pgOcrImageResultsTable.generation),
        ),
      )
      .where(
        and(
          eq(pgOcrImagesTable.jobUid, jobUid),
          eq(pgOcrImagesTable.status, "succeeded"),
          gt(pgOcrImageResultsTable.id, afterCursor),
        ),
      )
      .orderBy(asc(pgOcrImageResultsTable.id))
      .limit(OCR_LIVE_RESULT_PAGE_SIZE),
  );
  return { job, results: rows, cursor: rows.at(-1)?.cursor ?? afterCursor };
}

// A page polls a scan about once a second while it shares; this often, a poll marks the scan as still in use.
const OCR_LIVE_ACTIVITY_REFRESH_SECONDS = 60;

/**
 * Marks a capturing scan as still in use by a page, at most once a minute. The idle expiry in `reconcileOcrJobs` reads
 * this time, so a scan whose page is open (and polling) does not expire while the user pauses; one whose page went
 * away does.
 */
async function touchCapturingLiveScan(db: OcrDatabase, userId: number, jobUid: string) {
  const now = new Date();
  await db
    .update(pgOcrJobsTable)
    .set({ updatedAt: now })
    .where(
      and(
        eq(pgOcrJobsTable.uid, jobUid),
        eq(pgOcrJobsTable.userId, userId),
        eq(pgOcrJobsTable.inputSource, "screen_share"),
        eq(pgOcrJobsTable.status, "capturing"),
        lt(pgOcrJobsTable.updatedAt, new Date(now.getTime() - OCR_LIVE_ACTIVITY_REFRESH_SECONDS * 1000)),
      ),
    );
}

async function submitStudentVideoOcrJob(
  env: Env,
  userId: number,
  jobUid: string,
  current: OcrJobView,
  options: OcrRepositoryOptions,
): Promise<OcrJobView> {
  const video = await withOcrDatabase(env, options, async (db) => {
    const rows = await db.select().from(pgOcrVideoInputsTable).where(eq(pgOcrVideoInputsTable.jobUid, jobUid)).limit(1);
    return rows[0] ?? null;
  });
  if (!video) throw new OcrPublicError("업로드한 영상 정보를 찾을 수 없어요", 404);

  const response = await (options.fetch ?? fetch)(
    await createR2Url(env, video.objectKey, "HEAD", OCR_HEAD_EXPIRES_SECONDS),
    { method: "HEAD" },
  );
  const uploadedLength = response.headers.get("content-length");
  const uploadedSize = uploadedLength === null ? Number.NaN : Number(uploadedLength);
  if (!response.ok || !Number.isSafeInteger(uploadedSize) || uploadedSize !== video.byteSize) {
    throw new OcrPublicError("영상 업로드를 확인할 수 없어요");
  }
  const uploadedType = response.headers.get("content-type");
  if (uploadedType && uploadedType !== video.contentType) {
    throw new OcrPublicError("업로드된 영상 형식이 요청과 달라요");
  }

  await withOcrDatabase(env, options, (db) =>
    db.transaction(async (tx) => {
      const locked = await getOwnedJobRow(tx, userId, jobUid, true);
      if (!locked) throw new OcrPublicError("인식 작업을 찾을 수 없어요", 404);
      if (locked.status !== "uploading") return;
      const submittedAt = new Date();
      const expiresAt = new Date(submittedAt.getTime() + OCR_JOB_VISIBILITY_DAYS * 24 * 60 * 60 * 1000);
      const purgeAfter = new Date(expiresAt.getTime() + OCR_JOB_PURGE_GRACE_DAYS * 24 * 60 * 60 * 1000);
      await tx
        .update(pgOcrJobsTable)
        .set({ status: "queued", submittedAt, expiresAt, purgeAfter, updatedAt: submittedAt })
        .where(
          and(
            eq(pgOcrJobsTable.uid, jobUid),
            eq(pgOcrJobsTable.userId, userId),
            eq(pgOcrJobsTable.status, "uploading"),
          ),
        );
      await tx
        .update(pgOcrVideoInputsTable)
        .set({ status: "queued", rawInputPurgeAfter: purgeAfter, updatedAt: submittedAt })
        .where(and(eq(pgOcrVideoInputsTable.jobUid, jobUid), eq(pgOcrVideoInputsTable.status, "pending_upload")));
      await insertOutbox(tx, {
        type: "ocr.student_detail_video.recognize.v1",
        taskUid: jobUid,
        generation: locked.generation,
      });
    }),
  );
  return (await getOcrJob(env, userId, jobUid, options)) ?? current;
}

export async function getOcrJob(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  jobUid: string,
  options: OcrRepositoryOptions = {},
): Promise<OcrJobView | null> {
  return withOcrDatabase(env, options, async (db) => {
    const job = await getOwnedJobRow(db, userId, jobUid);
    if (!job) return null;
    const [images, videos, results, artifacts] = await Promise.all([
      isImageJobKind(job.jobKind) ? listImageRows(db, jobUid) : Promise.resolve([]),
      job.jobKind === "student_detail_video_v1"
        ? db.select().from(pgOcrVideoInputsTable).where(eq(pgOcrVideoInputsTable.jobUid, jobUid)).limit(1)
        : Promise.resolve([]),
      db
        .select({
          resultJson: pgOcrJobResultsTable.resultJson,
          modelVersion: pgOcrJobResultsTable.modelVersion,
          catalogVersion: pgOcrJobResultsTable.catalogVersion,
          schemaVersion: pgOcrJobResultsTable.schemaVersion,
        })
        .from(pgOcrJobResultsTable)
        .where(and(eq(pgOcrJobResultsTable.jobUid, jobUid), eq(pgOcrJobResultsTable.generation, job.generation)))
        .limit(1),
      job.jobKind === "student_detail_video_v1"
        ? db
            .select({
              uid: pgOcrResultArtifactsTable.uid,
              studentUid: pgOcrResultArtifactsTable.studentUid,
              sourceFrame: pgOcrResultArtifactsTable.sourceFrame,
              timestampMs: pgOcrResultArtifactsTable.timestampMs,
            })
            .from(pgOcrResultArtifactsTable)
            .where(
              and(
                eq(pgOcrResultArtifactsTable.jobUid, jobUid),
                eq(pgOcrResultArtifactsTable.generation, job.generation),
                eq(pgOcrResultArtifactsTable.status, "committed"),
                isNull(pgOcrResultArtifactsTable.deletedAt),
              ),
            )
        : Promise.resolve([]),
    ]);
    const result = results[0];
    const video = videos[0];
    return {
      uid: job.uid,
      jobKind: job.jobKind,
      inputSource: job.inputSource ?? "upload",
      status: job.status,
      generation: job.generation,
      progress: { completed: job.completedImages, failed: job.failedImages, total: job.totalImages },
      // A screen-share frame left unconfirmed when the capture stopped is no longer part of the job.
      images: images.filter((image) => image.status !== "cancelled").map((image) => ({
        uid: image.uid,
        filename: image.originalFilename,
        status: image.status,
        inputSha256: image.inputSha256,
        error: image.lastErrorCode
          ? image.lastErrorCode === STUDENT_IMAGE_DIMENSIONS_EXCEEDED_CODE
            ? {
                code: STUDENT_IMAGE_DIMENSIONS_EXCEEDED_CODE,
                message: STUDENT_IMAGE_DIMENSIONS_EXCEEDED_MESSAGE,
              }
            : { code: "recognition_failed", message: "이미지를 인식하지 못했어요" }
          : null,
      })),
      video: video
        ? {
            inputUid: video.uid,
            filename: video.originalFilename,
            contentType: video.contentType,
            status: video.status,
            error:
              video.lastErrorCode && video.lastErrorMessage
                ? { code: "recognition_failed", message: "영상을 인식하지 못했어요" }
                : null,
            evidenceAvailableUntil:
              video.rawInputDeletedAt || video.rawInputPurgeAfter <= new Date()
                ? null
                : toIso(video.rawInputPurgeAfter),
          }
        : null,
      result: result?.resultJson ?? null,
      artifacts: artifacts.map((artifact) => ({
        uid: artifact.uid,
        studentUid: artifact.studentUid,
        sourceFrame: artifact.sourceFrame,
        timestampSeconds: artifact.timestampMs / 1000,
      })),
      versions: result
        ? { model: result.modelVersion, catalog: result.catalogVersion, schema: result.schemaVersion }
        : null,
      createdAt: toIso(job.createdAt),
      updatedAt: toIso(job.updatedAt),
      expiresAt: toIso(job.expiresAt),
    };
  });
}

export async function listRecentOcrJobs(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  options: OcrRepositoryOptions = {},
): Promise<OcrJobSummary[]> {
  return withOcrDatabase(env, options, async (db) => {
    const jobs = await db
      .select()
      .from(pgOcrJobsTable)
      .where(
        and(
          eq(pgOcrJobsTable.userId, userId),
          options.jobKind ? eq(pgOcrJobsTable.jobKind, options.jobKind) : undefined,
          // Like an upload, a screen share still capturing has no fixed input set yet.
          notInArray(pgOcrJobsTable.status, ["uploading", "capturing"]),
          gt(pgOcrJobsTable.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(pgOcrJobsTable.createdAt));
    return jobs.map((job) => ({
      uid: job.uid,
      jobKind: job.jobKind,
      inputSource: job.inputSource ?? "upload",
      status: job.status,
      progress: { completed: job.completedImages, failed: job.failedImages, total: job.totalImages },
      createdAt: toIso(job.createdAt),
      updatedAt: toIso(job.updatedAt),
      expiresAt: toIso(job.expiresAt),
    }));
  });
}

export async function getOcrUploadQuota(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  options: OcrRepositoryOptions = {},
): Promise<OcrUploadQuota> {
  return withOcrDatabase(env, options, (db) =>
    options.jobKind === "student_detail_video_v1"
      ? readOcrVideoUploadQuota(db, userId)
      : readOcrUploadQuota(db, userId),
  );
}

export async function getOcrImageDownloadUrl(
  env: Env,
  userId: number,
  jobUid: string,
  imageUid: string,
  options: OcrRepositoryOptions = {},
): Promise<string | null> {
  const objectKey = await withOcrDatabase(env, options, async (db) => {
    const rows = await db
      .select({ objectKey: pgOcrImagesTable.objectKey })
      .from(pgOcrImagesTable)
      .innerJoin(pgOcrJobsTable, eq(pgOcrJobsTable.uid, pgOcrImagesTable.jobUid))
      .where(
        and(
          eq(pgOcrImagesTable.uid, imageUid),
          eq(pgOcrJobsTable.uid, jobUid),
          eq(pgOcrJobsTable.userId, userId),
          gt(pgOcrJobsTable.purgeAfter, new Date()),
        ),
      )
      .limit(1);
    return rows[0]?.objectKey ?? null;
  });
  return objectKey ? createR2Url(env, objectKey, "GET", OCR_DOWNLOAD_EXPIRES_SECONDS) : null;
}

export async function getOcrVideoDownloadUrl(
  env: Env,
  userId: number,
  jobUid: string,
  options: OcrRepositoryOptions = {},
): Promise<string | null> {
  const objectKey = await withOcrDatabase(env, options, async (db) => {
    const rows = await db
      .select({ objectKey: pgOcrVideoInputsTable.objectKey })
      .from(pgOcrVideoInputsTable)
      .innerJoin(pgOcrJobsTable, eq(pgOcrJobsTable.uid, pgOcrVideoInputsTable.jobUid))
      .where(
        and(
          eq(pgOcrJobsTable.uid, jobUid),
          eq(pgOcrJobsTable.userId, userId),
          eq(pgOcrJobsTable.jobKind, "student_detail_video_v1"),
          isNull(pgOcrVideoInputsTable.rawInputDeletedAt),
          gt(pgOcrVideoInputsTable.rawInputPurgeAfter, new Date()),
        ),
      )
      .limit(1);
    return rows[0]?.objectKey ?? null;
  });
  return objectKey ? createR2Url(env, objectKey, "GET", OCR_DOWNLOAD_EXPIRES_SECONDS) : null;
}

export async function getOwnedOcrArtifactObjectKey(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  jobUid: string,
  artifactUid: string,
  options: OcrRepositoryOptions = {},
): Promise<string | null> {
  return withOcrDatabase(env, options, async (db) => {
    const rows = await db
      .select({ objectKey: pgOcrResultArtifactsTable.objectKey })
      .from(pgOcrResultArtifactsTable)
      .innerJoin(pgOcrJobsTable, eq(pgOcrJobsTable.uid, pgOcrResultArtifactsTable.jobUid))
      .where(
        and(
          eq(pgOcrResultArtifactsTable.uid, artifactUid),
          eq(pgOcrResultArtifactsTable.jobUid, jobUid),
          eq(pgOcrResultArtifactsTable.generation, pgOcrJobsTable.generation),
          eq(pgOcrResultArtifactsTable.status, "committed"),
          isNull(pgOcrResultArtifactsTable.deletedAt),
          eq(pgOcrJobsTable.userId, userId),
          eq(pgOcrJobsTable.jobKind, "student_detail_video_v1"),
          gt(pgOcrJobsTable.expiresAt, new Date()),
        ),
      )
      .limit(1);
    return rows[0]?.objectKey ?? null;
  });
}

export async function prepareOcrResultArtifacts(
  env: Env,
  task: OcrTaskMessage,
  request: OcrArtifactPreparationRequest,
  options: OcrRepositoryOptions = {},
): Promise<{
  artifacts: Array<{
    artifactUid: string;
    studentUid: string;
    uploadUrl: string;
    requiredHeaders: Record<string, string>;
  }>;
}> {
  if (task.type !== "ocr.student_detail_video.recognize.v1") {
    throw new OcrTaskResultRejectedError("학생 영상 작업만 artifact를 만들 수 있어요");
  }
  const rows = await withOcrDatabase(env, options, (db) =>
    db.transaction(async (tx) => {
      const attempts = await tx
        .select()
        .from(pgOcrAttemptsTable)
        .where(
          and(
            eq(pgOcrAttemptsTable.uid, request.attemptUid),
            eq(pgOcrAttemptsTable.taskType, task.type),
            eq(pgOcrAttemptsTable.taskUid, task.taskUid),
            eq(pgOcrAttemptsTable.generation, task.generation),
            eq(pgOcrAttemptsTable.status, "processing"),
          ),
        )
        .for("update");
      if (!attempts[0]) throw new OcrTaskResultRejectedError("유효한 OCR 시도를 찾을 수 없어요");
      const jobs = await tx
        .select({ generation: pgOcrJobsTable.generation, purgeAfter: pgOcrJobsTable.purgeAfter })
        .from(pgOcrJobsTable)
        .where(
          and(
            eq(pgOcrJobsTable.uid, task.taskUid),
            eq(pgOcrJobsTable.jobKind, "student_detail_video_v1"),
            eq(pgOcrJobsTable.generation, task.generation),
            inArray(pgOcrJobsTable.status, ["queued", "processing"]),
          ),
        )
        .for("update");
      if (!jobs[0]) throw new OcrTaskResultRejectedError("유효한 학생 영상 작업을 찾을 수 없어요");

      const existing = await tx
        .select()
        .from(pgOcrResultArtifactsTable)
        .where(eq(pgOcrResultArtifactsTable.attemptUid, request.attemptUid));
      const existingByStudentUid = new Map(existing.map((row) => [row.studentUid, row]));
      for (const manifest of request.artifacts) {
        const row = existingByStudentUid.get(manifest.studentUid);
        if (
          row &&
          (row.sourceFrame !== manifest.sourceFrame ||
            row.timestampMs !== Math.round(manifest.timestampSeconds * 1000) ||
            row.contentType !== manifest.contentType ||
            row.byteSize !== manifest.byteSize ||
            row.sha256 !== manifest.sha256 ||
            row.width !== manifest.width ||
            row.height !== manifest.height)
        ) {
          throw new OcrTaskResultRejectedError("기존 artifact 정보와 일치하지 않아요");
        }
      }

      const pendingPurgeAfter = new Date(Math.min(jobs[0].purgeAfter.getTime(), Date.now() + 2 * 60 * 60 * 1000));
      const missing = request.artifacts.filter(({ studentUid }) => !existingByStudentUid.has(studentUid));
      if (missing.length > 0) {
        await tx
          .insert(pgOcrResultArtifactsTable)
          .values(
            missing.map((manifest) => {
              const uid = crypto.randomUUID();
              return {
                uid,
                jobUid: task.taskUid,
                attemptUid: request.attemptUid,
                taskUid: task.taskUid,
                generation: task.generation,
                studentUid: manifest.studentUid,
                sourceFrame: manifest.sourceFrame,
                timestampMs: Math.round(manifest.timestampSeconds * 1000),
                objectKey: `ocr/${getOcrObjectStage(env)}/${task.taskUid}/artifacts/${task.generation}/${uid}.webp`,
                contentType: manifest.contentType,
                byteSize: manifest.byteSize,
                sha256: manifest.sha256,
                width: manifest.width,
                height: manifest.height,
                status: "pending",
                purgeAfter: pendingPurgeAfter,
                updatedAt: new Date(),
              };
            }),
          )
          .onConflictDoNothing({
            target: [pgOcrResultArtifactsTable.attemptUid, pgOcrResultArtifactsTable.studentUid],
          });
      }
      const prepared = await tx
        .select()
        .from(pgOcrResultArtifactsTable)
        .where(
          and(
            eq(pgOcrResultArtifactsTable.attemptUid, request.attemptUid),
            inArray(
              pgOcrResultArtifactsTable.studentUid,
              request.artifacts.map(({ studentUid }) => studentUid),
            ),
          ),
        );
      if (
        prepared.length !== request.artifacts.length ||
        prepared.some((row) => row.status !== "pending" || row.deletedAt)
      ) {
        throw new OcrTaskResultRejectedError("artifact 준비 상태가 올바르지 않아요");
      }
      return prepared;
    }),
  );

  return {
    artifacts: await Promise.all(
      rows.map(async (row) => {
        const requiredHeaders = {
          "content-type": "image/webp",
          "x-amz-checksum-sha256": sha256HexToBase64(row.sha256),
        };
        return {
          artifactUid: row.uid,
          studentUid: row.studentUid,
          uploadUrl: await createR2Url(env, row.objectKey, "PUT", OCR_UPLOAD_EXPIRES_SECONDS, requiredHeaders),
          requiredHeaders,
        };
      }),
    ),
  };
}

export async function claimOcrTask(
  env: Env,
  task: OcrTaskMessage,
  workerId: string,
  queueAttempts: number,
  options: OcrRepositoryOptions = {},
): Promise<OcrClaimResult> {
  const claim = await withOcrDatabase(env, options, (db) =>
    db.transaction(
      async (tx): Promise<Omit<Extract<OcrClaimResult, { disposition: "ready" }>, "input"> | OcrClaimResult> => {
        if (task.type === "ocr.student_detail_video.recognize.v1") {
          const videoRows = await tx
            .select({
              video: pgOcrVideoInputsTable,
              jobStatus: pgOcrJobsTable.status,
            })
            .from(pgOcrVideoInputsTable)
            .innerJoin(pgOcrJobsTable, eq(pgOcrJobsTable.uid, pgOcrVideoInputsTable.jobUid))
            .where(eq(pgOcrJobsTable.uid, task.taskUid))
            .for("update", { of: [pgOcrVideoInputsTable, pgOcrJobsTable] });
          const row = videoRows[0];
          const video = row?.video;
          if (!video || video.generation !== task.generation) return { disposition: "stale" };
          if (["cancelled", "expired", "failed"].includes(row.jobStatus)) return { disposition: "cancelled" };
          if (["succeeded", "failed"].includes(video.status)) return { disposition: "already_completed" };

          const attemptUid = nanoid(16);
          const now = new Date();
          await insertAttempt(tx, task, attemptUid, workerId, queueAttempts);
          await tx
            .update(pgOcrVideoInputsTable)
            .set({ status: "processing", currentAttemptUid: attemptUid, updatedAt: now })
            .where(
              and(
                eq(pgOcrVideoInputsTable.uid, video.uid),
                eq(pgOcrVideoInputsTable.generation, task.generation),
                inArray(pgOcrVideoInputsTable.status, ["queued", "processing"]),
              ),
            );
          await tx
            .update(pgOcrJobsTable)
            .set({ status: "processing", updatedAt: now })
            .where(
              and(
                eq(pgOcrJobsTable.uid, task.taskUid),
                eq(pgOcrJobsTable.jobKind, "student_detail_video_v1"),
                inArray(pgOcrJobsTable.status, ["queued", "processing"]),
              ),
            );
          return {
            disposition: "ready",
            attemptUid,
            contractVersion: OCR_STUDENT_VIDEO_CONTRACT_VERSION,
            task,
            images: [
              {
                uid: video.uid,
                filename: video.originalFilename,
                result: {
                  objectKey: video.objectKey,
                  contentType: video.contentType,
                  byteSize: video.byteSize,
                  sha256: video.inputSha256,
                },
              },
            ],
          };
        }

        if (task.type === "ocr.image.recognize.v1" || task.type === "ocr.student_detail_image.recognize.v1") {
          const imageRows = await tx
            .select({
              image: pgOcrImagesTable,
              jobStatus: pgOcrJobsTable.status,
              jobKind: pgOcrJobsTable.jobKind,
            })
            .from(pgOcrImagesTable)
            .innerJoin(pgOcrJobsTable, eq(pgOcrJobsTable.uid, pgOcrImagesTable.jobUid))
            .where(eq(pgOcrImagesTable.uid, task.taskUid))
            .for("update", { of: [pgOcrImagesTable, pgOcrJobsTable] });
          const row = imageRows[0];
          const image = row?.image;
          if (!image || image.generation !== task.generation) return { disposition: "stale" };
          const imageJobKind = row?.jobKind;
          if (
            imageJobKind &&
            ((task.type === "ocr.student_detail_image.recognize.v1" && imageJobKind !== "student_detail_images_v1") ||
              (task.type === "ocr.image.recognize.v1" && imageJobKind !== "item_inventory_images_v1"))
          ) {
            return { disposition: "stale" };
          }
          if (["cancelled", "expired", "failed"].includes(row.jobStatus)) return { disposition: "cancelled" };
          if (["succeeded", "failed"].includes(image.status)) return { disposition: "already_completed" };

          const attemptUid = nanoid(16);
          const now = new Date();
          await insertAttempt(tx, task, attemptUid, workerId, queueAttempts);
          await tx
            .update(pgOcrImagesTable)
            .set({ status: "processing", currentAttemptUid: attemptUid, updatedAt: now })
            .where(
              and(
                eq(pgOcrImagesTable.uid, task.taskUid),
                eq(pgOcrImagesTable.generation, task.generation),
                inArray(pgOcrImagesTable.status, ["queued", "processing"]),
              ),
            );
          await tx
            .update(pgOcrJobsTable)
            .set({ status: "processing", updatedAt: now })
            .where(and(eq(pgOcrJobsTable.uid, image.jobUid), inArray(pgOcrJobsTable.status, ["queued", "processing"])));
          return {
            disposition: "ready",
            attemptUid,
            contractVersion:
              task.type === "ocr.student_detail_image.recognize.v1"
                ? OCR_STUDENT_IMAGE_CONTRACT_VERSION
                : OCR_CONTRACT_VERSION,
            task,
            ...(task.type === "ocr.image.recognize.v1" ? { uploadedAt: image.createdAt.toISOString() } : {}),
            jobKind: imageJobKind,
            images: [
              {
                uid: image.uid,
                filename: image.originalFilename,
                result: {
                  objectKey: image.objectKey,
                  contentType: image.contentType,
                  byteSize: image.byteSize,
                  sha256: image.inputSha256,
                },
              },
            ],
          };
        }

        const jobRows = await tx
          .select()
          .from(pgOcrJobsTable)
          .where(eq(pgOcrJobsTable.uid, task.taskUid))
          .for("update");
        const job = jobRows[0];
        if (!job || job.generation !== task.generation) return { disposition: "stale" };
        if (["cancelled", "expired", "failed"].includes(job.status)) return { disposition: "cancelled" };
        if (job.status === "review_ready") return { disposition: "already_completed" };
        // A screen share still capturing has no fixed input set: it is finalized only after it stops.
        if (job.status === "capturing") return { disposition: "stale" };
        const results = await tx
          .select({
            uid: pgOcrImagesTable.uid,
            filename: pgOcrImagesTable.originalFilename,
            result: pgOcrImageResultsTable.resultJson,
          })
          .from(pgOcrImagesTable)
          .innerJoin(
            pgOcrImageResultsTable,
            and(
              eq(pgOcrImageResultsTable.imageUid, pgOcrImagesTable.uid),
              eq(pgOcrImageResultsTable.generation, pgOcrImagesTable.generation),
            ),
          )
          .where(and(eq(pgOcrImagesTable.jobUid, job.uid), eq(pgOcrImagesTable.status, "succeeded")))
          .orderBy(asc(pgOcrImagesTable.id));
        if (results.length === 0) {
          // A stale finalizer can be left behind after an all-failed batch. It
          // has no image result to claim, but the terminal job state must still
          // be repaired so reconciliation does not leave it perpetually
          // finalizing.
          const state = await readJobImageCounts(tx, job.uid);
          if (state.active === 0) {
            const completedAt = new Date();
            await tx
              .update(pgOcrJobsTable)
              .set({ status: "failed", completedAt, updatedAt: completedAt })
              .where(
                and(
                  eq(pgOcrJobsTable.uid, job.uid),
                  eq(pgOcrJobsTable.generation, job.generation),
                  notInArray(pgOcrJobsTable.status, ["review_ready", "cancelled", "expired"]),
                ),
              );
          }
          return { disposition: "cancelled" };
        }

        const attemptUid = nanoid(16);
        await insertAttempt(tx, task, attemptUid, workerId, queueAttempts);
        await tx
          .update(pgOcrJobsTable)
          .set({ status: "finalizing", updatedAt: new Date() })
          .where(
            and(
              eq(pgOcrJobsTable.uid, job.uid),
              eq(pgOcrJobsTable.generation, job.generation),
              inArray(pgOcrJobsTable.status, ["processing", "finalizing"]),
            ),
          );
        return {
          disposition: "ready",
          attemptUid,
          contractVersion: OCR_CONTRACT_VERSION,
          task,
          jobKind: job.jobKind,
          images: results,
        };
      },
    ),
  );

  if (
    claim.disposition !== "ready" ||
    (task.type !== "ocr.image.recognize.v1" &&
      task.type !== "ocr.student_detail_image.recognize.v1" &&
      task.type !== "ocr.student_detail_video.recognize.v1")
  ) {
    return claim;
  }
  const source = claim.images?.[0];
  const metadata = source?.result as
    | { objectKey: string; contentType: string; byteSize: number; sha256: string }
    | undefined;
  if (!source || !metadata) throw new Error("OCR 입력 메타데이터를 찾을 수 없어요");
  return {
    disposition: "ready",
    attemptUid: claim.attemptUid,
    contractVersion: claim.contractVersion,
    task,
    jobKind: claim.jobKind,
    input: {
      ...(task.type === "ocr.student_detail_video.recognize.v1" || task.type === "ocr.student_detail_image.recognize.v1"
        ? { inputUid: source.uid }
        : {}),
      filename: source.filename,
      contentType: metadata.contentType,
      byteSize: metadata.byteSize,
      sha256: metadata.sha256,
      ...(claim.uploadedAt ? { uploadedAt: claim.uploadedAt } : {}),
      downloadUrl: await createR2Url(env, metadata.objectKey, "GET", OCR_DOWNLOAD_EXPIRES_SECONDS),
      ...(task.type === "ocr.student_detail_video.recognize.v1"
        ? {
            validation: {
              allowedContainers: [...OCR_ALLOWED_VIDEO_CONTAINERS],
              allowedCodecs: ["h264", "hevc", "av1", "mpeg4"],
            },
          }
        : {}),
    },
  };
}

type VerifiedStudentVideoEnvelope = ReturnType<typeof parseStudentDetailVideoEnvelope> & {
  artifacts: Array<{ artifactUid: string; studentUid: string }>;
};

async function verifyStudentVideoArtifacts(
  env: Pick<Env, "HYPERDRIVE" | "OCR_UPLOADS">,
  task: OcrTaskMessage,
  envelope: ReturnType<typeof parseStudentDetailVideoEnvelope>,
  options: OcrRepositoryOptions,
): Promise<VerifiedStudentVideoEnvelope> {
  const references = envelope.artifacts;
  if (!references || references.length !== envelope.result.students.length) {
    throw new OcrTaskResultRejectedError("학생별 인식 화면이 모두 필요해요");
  }
  if (
    new Set(references.map(({ artifactUid }) => artifactUid)).size !== references.length ||
    new Set(references.map(({ studentUid }) => studentUid)).size !== references.length
  ) {
    throw new OcrTaskResultRejectedError("인식 화면 참조가 중복되었어요");
  }
  const students = new Map(envelope.result.students.map((student) => [student.studentUid, student]));
  if (references.some(({ studentUid }) => !students.has(studentUid))) {
    throw new OcrTaskResultRejectedError("인식 화면의 학생 정보가 결과와 일치하지 않아요");
  }

  const rows = await withOcrDatabase(env, options, (db) =>
    db
      .select()
      .from(pgOcrResultArtifactsTable)
      .where(
        and(
          inArray(
            pgOcrResultArtifactsTable.uid,
            references.map(({ artifactUid }) => artifactUid),
          ),
          eq(pgOcrResultArtifactsTable.attemptUid, envelope.attemptUid),
          eq(pgOcrResultArtifactsTable.jobUid, task.taskUid),
          eq(pgOcrResultArtifactsTable.taskUid, task.taskUid),
          eq(pgOcrResultArtifactsTable.generation, task.generation),
          inArray(pgOcrResultArtifactsTable.status, ["pending", "committed"]),
          isNull(pgOcrResultArtifactsTable.deletedAt),
        ),
      ),
  );
  if (rows.length !== references.length) {
    throw new OcrTaskResultRejectedError("현재 OCR 시도의 인식 화면을 찾을 수 없어요");
  }
  const rowsByUid = new Map(rows.map((row) => [row.uid, row]));
  for (const reference of references) {
    const row = rowsByUid.get(reference.artifactUid);
    const student = students.get(reference.studentUid);
    if (!row || !student || row.studentUid !== reference.studentUid) {
      throw new OcrTaskResultRejectedError("인식 화면의 소유 관계가 일치하지 않아요");
    }
    if (
      !student.sourceFrames.includes(row.sourceFrame) ||
      !student.sourceTimestampsSeconds.some(
        (timestamp) => Math.abs(Math.round(timestamp * 1000) - row.timestampMs) <= 1,
      )
    ) {
      throw new OcrTaskResultRejectedError("인식 화면이 학생 인식 근거와 일치하지 않아요");
    }
  }

  for (let offset = 0; offset < rows.length; offset += 20) {
    await Promise.all(
      rows.slice(offset, offset + 20).map(async (row) => {
        const object = await env.OCR_UPLOADS.head(row.objectKey);
        const checksum = object?.checksums.sha256;
        if (
          !object ||
          object.size !== row.byteSize ||
          object.size > OCR_MAX_ARTIFACT_BYTES ||
          object.httpMetadata?.contentType !== "image/webp" ||
          !checksum ||
          bytesToHex(new Uint8Array(checksum)) !== row.sha256
        ) {
          throw new OcrTaskResultRejectedError("업로드된 인식 화면의 무결성을 확인할 수 없어요");
        }
      }),
    );
  }
  return { ...envelope, artifacts: references };
}

export async function commitOcrTaskResult(
  env: Pick<Env, "HYPERDRIVE" | "OCR_UPLOADS">,
  task: OcrTaskMessage,
  envelope: OcrResultEnvelope,
  options: OcrRepositoryOptions = {},
): Promise<{
  accepted: true;
  duplicate: boolean;
  /** Set when the result belongs to a screen-share scan, whose next task (its finalizer) goes to the live queue. */
  liveScan?: true;
  /**
   * The scan's finalizer, when this screen-share frame result ended the scan's last frame and queued it. Returned only
   * after the transaction that wrote its outbox row committed, so the runner can run it right away.
   */
  finalizeTask?: OcrTaskMessage;
}> {
  const verifiedVideoEnvelope =
    task.type === "ocr.student_detail_video.recognize.v1" && envelope.status === "succeeded"
      ? await verifyStudentVideoArtifacts(env, task, parseStudentDetailVideoEnvelope(envelope), options)
      : null;
  const verifiedStudentImageEnvelope =
    task.type === "ocr.student_detail_image.recognize.v1" && envelope.status === "succeeded"
      ? parseStudentDetailImageEnvelope(envelope)
      : null;
  return withOcrDatabase(env, options, (db) =>
    db.transaction(async (tx) => {
      const attempts = await tx
        .select({ uid: pgOcrAttemptsTable.uid })
        .from(pgOcrAttemptsTable)
        .where(
          and(
            eq(pgOcrAttemptsTable.uid, envelope.attemptUid),
            eq(pgOcrAttemptsTable.taskType, task.type),
            eq(pgOcrAttemptsTable.taskUid, task.taskUid),
            eq(pgOcrAttemptsTable.generation, task.generation),
          ),
        )
        .for("update");
      if (!attempts[0]) throw new OcrTaskResultRejectedError("유효한 OCR 시도를 찾을 수 없어요");

      if (task.type === "ocr.student_detail_video.recognize.v1") {
        const videos = await tx
          .select()
          .from(pgOcrVideoInputsTable)
          .where(eq(pgOcrVideoInputsTable.jobUid, task.taskUid))
          .for("update");
        const video = videos[0];
        if (!video || video.generation !== task.generation) {
          throw new OcrTaskResultRejectedError("OCR 영상 입력을 찾을 수 없어요");
        }
        const existing = await tx
          .select({ uid: pgOcrJobResultsTable.uid, attemptUid: pgOcrJobResultsTable.attemptUid })
          .from(pgOcrJobResultsTable)
          .where(
            and(eq(pgOcrJobResultsTable.jobUid, task.taskUid), eq(pgOcrJobResultsTable.generation, task.generation)),
          )
          .limit(1);
        if (existing[0] || video.status === "failed") {
          if (existing[0]?.attemptUid !== envelope.attemptUid) {
            await tx
              .update(pgOcrResultArtifactsTable)
              .set({ status: "obsolete", purgeAfter: new Date(), updatedAt: new Date() })
              .where(
                and(
                  eq(pgOcrResultArtifactsTable.attemptUid, envelope.attemptUid),
                  eq(pgOcrResultArtifactsTable.status, "pending"),
                ),
              );
          }
          await tx
            .update(pgOcrAttemptsTable)
            .set({ status: existing[0] ? "succeeded" : "failed", finishedAt: new Date(), updatedAt: new Date() })
            .where(and(eq(pgOcrAttemptsTable.uid, envelope.attemptUid), eq(pgOcrAttemptsTable.status, "processing")));
          return { accepted: true, duplicate: true } as const;
        }
        if (envelope.status === "succeeded" && envelope.inputSha256 !== video.inputSha256) {
          throw new OcrTaskResultRejectedError("입력 영상 hash가 일치하지 않아요");
        }

        const parsedEnvelope: VerifiedStudentVideoEnvelope | Extract<OcrResultEnvelope, { status: "failed" }> =
          envelope.status === "succeeded" ? (verifiedVideoEnvelope as VerifiedStudentVideoEnvelope) : envelope;
        if (parsedEnvelope.status === "succeeded") {
          await tx
            .insert(pgOcrJobResultsTable)
            .values({
              uid: nanoid(16),
              jobUid: task.taskUid,
              generation: task.generation,
              attemptUid: envelope.attemptUid,
              resultJson: parsedEnvelope.result,
              modelVersion: parsedEnvelope.modelVersion,
              catalogVersion: parsedEnvelope.catalogVersion,
              schemaVersion: parsedEnvelope.schemaVersion,
            })
            .onConflictDoNothing({ target: [pgOcrJobResultsTable.jobUid, pgOcrJobResultsTable.generation] });
          const artifactUids = parsedEnvelope.artifacts.map(({ artifactUid }) => artifactUid);
          const jobs = await tx
            .select({ expiresAt: pgOcrJobsTable.expiresAt })
            .from(pgOcrJobsTable)
            .where(
              and(
                eq(pgOcrJobsTable.uid, task.taskUid),
                eq(pgOcrJobsTable.generation, task.generation),
                eq(pgOcrJobsTable.jobKind, "student_detail_video_v1"),
              ),
            )
            .limit(1);
          if (!jobs[0]) throw new OcrTaskResultRejectedError("OCR 작업을 찾을 수 없어요");
          const committedArtifacts = await tx
            .update(pgOcrResultArtifactsTable)
            .set({ status: "committed", purgeAfter: jobs[0].expiresAt, updatedAt: new Date() })
            .where(
              and(
                inArray(pgOcrResultArtifactsTable.uid, artifactUids),
                eq(pgOcrResultArtifactsTable.attemptUid, envelope.attemptUid),
                eq(pgOcrResultArtifactsTable.status, "pending"),
              ),
            )
            .returning({ uid: pgOcrResultArtifactsTable.uid });
          if (committedArtifacts.length !== artifactUids.length) {
            throw new OcrTaskResultRejectedError("인식 화면을 확정하지 못했어요");
          }
          await tx
            .update(pgOcrResultArtifactsTable)
            .set({ status: "obsolete", purgeAfter: new Date(), updatedAt: new Date() })
            .where(
              and(
                eq(pgOcrResultArtifactsTable.jobUid, task.taskUid),
                eq(pgOcrResultArtifactsTable.generation, task.generation),
                ne(pgOcrResultArtifactsTable.attemptUid, envelope.attemptUid),
                eq(pgOcrResultArtifactsTable.status, "pending"),
              ),
            );
        } else {
          await tx
            .update(pgOcrResultArtifactsTable)
            .set({ status: "obsolete", purgeAfter: new Date(), updatedAt: new Date() })
            .where(
              and(
                eq(pgOcrResultArtifactsTable.attemptUid, envelope.attemptUid),
                eq(pgOcrResultArtifactsTable.status, "pending"),
              ),
            );
        }

        const finishedAt = new Date();
        const status = parsedEnvelope.status === "succeeded" ? "succeeded" : "failed";
        const videoMetadata = parsedEnvelope.status === "succeeded" ? parsedEnvelope.result.video : null;
        await tx
          .update(pgOcrVideoInputsTable)
          .set({
            status,
            durationMs: videoMetadata ? Math.round(videoMetadata.durationSeconds * 1000) : null,
            width: videoMetadata?.width ?? null,
            height: videoMetadata?.height ?? null,
            codec: videoMetadata?.codec ?? null,
            container: videoMetadata?.container ?? null,
            lastErrorCode: parsedEnvelope.error?.code ?? null,
            lastErrorMessage: parsedEnvelope.error?.message ?? null,
            rawInputPurgeAfter: new Date(finishedAt.getTime() + OCR_VIDEO_RAW_INPUT_GRACE_MS),
            completedAt: finishedAt,
            updatedAt: finishedAt,
          })
          .where(
            and(
              eq(pgOcrVideoInputsTable.uid, video.uid),
              eq(pgOcrVideoInputsTable.generation, task.generation),
              inArray(pgOcrVideoInputsTable.status, ["queued", "processing"]),
            ),
          );
        await tx
          .update(pgOcrAttemptsTable)
          .set({
            status,
            errorCode: parsedEnvelope.error?.code ?? null,
            errorMessage: parsedEnvelope.error?.message ?? null,
            finishedAt,
            updatedAt: finishedAt,
          })
          .where(and(eq(pgOcrAttemptsTable.uid, envelope.attemptUid), eq(pgOcrAttemptsTable.status, "processing")));
        await tx
          .update(pgOcrJobsTable)
          .set({
            status: status === "succeeded" ? "review_ready" : "failed",
            completedImages: status === "succeeded" ? 1 : 0,
            failedImages: status === "failed" ? 1 : 0,
            completedAt: finishedAt,
            updatedAt: finishedAt,
          })
          .where(
            and(
              eq(pgOcrJobsTable.uid, task.taskUid),
              eq(pgOcrJobsTable.generation, task.generation),
              eq(pgOcrJobsTable.jobKind, "student_detail_video_v1"),
              inArray(pgOcrJobsTable.status, ["queued", "processing"]),
            ),
          );
        return { accepted: true, duplicate: false } as const;
      }

      if (task.type === "ocr.image.recognize.v1" || task.type === "ocr.student_detail_image.recognize.v1") {
        const images = await tx
          .select()
          .from(pgOcrImagesTable)
          .where(eq(pgOcrImagesTable.uid, task.taskUid))
          .for("update");
        const image = images[0];
        if (!image || image.generation !== task.generation) {
          throw new OcrTaskResultRejectedError("OCR 이미지를 찾을 수 없어요");
        }
        const expectedImageJobKind =
          task.type === "ocr.student_detail_image.recognize.v1"
            ? "student_detail_images_v1"
            : "item_inventory_images_v1";
        // Serialize every image result commit on the parent job. Without this
        // lock, two final images can each observe the other as still active
        // and both skip the terminal transition.
        const jobs = await tx
          .select({
            jobKind: pgOcrJobsTable.jobKind,
            status: pgOcrJobsTable.status,
            inputSource: pgOcrJobsTable.inputSource,
          })
          .from(pgOcrJobsTable)
          .where(and(eq(pgOcrJobsTable.uid, image.jobUid), eq(pgOcrJobsTable.generation, task.generation)))
          .for("update");
        if (!jobs[0]) {
          throw new OcrTaskResultRejectedError("OCR 작업을 찾을 수 없어요");
        }
        if (jobs[0].jobKind !== expectedImageJobKind) {
          throw new OcrTaskResultRejectedError("OCR 이미지 작업 종류가 일치하지 않아요");
        }
        const liveScan = jobs[0].inputSource === "screen_share" ? { liveScan: true as const } : {};
        if (jobs[0].status === "expired" || jobs[0].status === "cancelled") {
          // The job ended (an abandoned screen share expired, or the job was cancelled) while this image was being
          // recognized: its result is not recorded. The attempt ends, and the runner acknowledges the message.
          await tx
            .update(pgOcrAttemptsTable)
            .set({ status: "failed", finishedAt: new Date(), updatedAt: new Date() })
            .where(and(eq(pgOcrAttemptsTable.uid, envelope.attemptUid), eq(pgOcrAttemptsTable.status, "processing")));
          return { accepted: true, duplicate: true, ...liveScan } as const;
        }
        const existing = await tx
          .select({ uid: pgOcrImageResultsTable.uid })
          .from(pgOcrImageResultsTable)
          .where(
            and(eq(pgOcrImageResultsTable.imageUid, image.uid), eq(pgOcrImageResultsTable.generation, task.generation)),
          )
          .limit(1);
        if (existing[0] || image.status === "failed") {
          await tx
            .update(pgOcrAttemptsTable)
            .set({ status: existing[0] ? "succeeded" : "failed", finishedAt: new Date(), updatedAt: new Date() })
            .where(and(eq(pgOcrAttemptsTable.uid, envelope.attemptUid), eq(pgOcrAttemptsTable.status, "processing")));
          return { accepted: true, duplicate: true } as const;
        }
        if (envelope.status === "succeeded" && envelope.inputSha256 !== image.inputSha256) {
          throw new OcrTaskResultRejectedError("입력 이미지 hash가 일치하지 않아요");
        }
        if (verifiedStudentImageEnvelope && verifiedStudentImageEnvelope.result.image.imageUid !== image.uid) {
          throw new OcrTaskResultRejectedError("학생 이미지 결과의 출처 UID가 일치하지 않아요");
        }

        if (envelope.status === "succeeded") {
          const resultJson = verifiedStudentImageEnvelope?.result ?? envelope.result;
          await tx
            .insert(pgOcrImageResultsTable)
            .values({
              uid: nanoid(16),
              imageUid: image.uid,
              generation: task.generation,
              attemptUid: envelope.attemptUid,
              resultJson,
              modelVersion: envelope.modelVersion,
              catalogVersion: envelope.catalogVersion,
              schemaVersion: envelope.schemaVersion,
            })
            .onConflictDoNothing({ target: [pgOcrImageResultsTable.imageUid, pgOcrImageResultsTable.generation] });
        }
        const terminalStatus = envelope.status === "succeeded" ? "succeeded" : "failed";
        const finishedAt = new Date();
        await tx
          .update(pgOcrImagesTable)
          .set({
            status: terminalStatus,
            lastErrorCode: envelope.error?.code ?? null,
            lastErrorMessage: envelope.error?.message ?? null,
            completedAt: finishedAt,
            updatedAt: finishedAt,
          })
          .where(
            and(
              eq(pgOcrImagesTable.uid, image.uid),
              eq(pgOcrImagesTable.generation, task.generation),
              inArray(pgOcrImagesTable.status, ["queued", "processing"]),
            ),
          );
        await tx
          .update(pgOcrAttemptsTable)
          .set({
            status: terminalStatus,
            errorCode: envelope.error?.code ?? null,
            errorMessage: envelope.error?.message ?? null,
            finishedAt,
            updatedAt: finishedAt,
          })
          .where(and(eq(pgOcrAttemptsTable.uid, envelope.attemptUid), eq(pgOcrAttemptsTable.status, "processing")));
        await updateJobCounts(tx, image.jobUid);
        const finalizeTask = await finalizeIfTerminal(tx, image.jobUid, task.generation);
        return {
          accepted: true,
          duplicate: false,
          ...liveScan,
          ...(finalizeTask?.scanUid !== undefined ? { finalizeTask } : {}),
        } as const;
      }

      const existing = await tx
        .select({ uid: pgOcrJobResultsTable.uid })
        .from(pgOcrJobResultsTable)
        .where(and(eq(pgOcrJobResultsTable.jobUid, task.taskUid), eq(pgOcrJobResultsTable.generation, task.generation)))
        .limit(1);
      if (existing[0]) {
        await tx
          .update(pgOcrAttemptsTable)
          .set({ status: "succeeded", finishedAt: new Date(), updatedAt: new Date() })
          .where(and(eq(pgOcrAttemptsTable.uid, envelope.attemptUid), eq(pgOcrAttemptsTable.status, "processing")));
        return { accepted: true, duplicate: true } as const;
      }
      if (envelope.status === "failed") {
        const finishedAt = new Date();
        await tx
          .update(pgOcrAttemptsTable)
          .set({
            status: "failed",
            errorCode: envelope.error?.code ?? "finalize_failed",
            errorMessage: envelope.error?.message ?? "Finalize failed",
            finishedAt,
            updatedAt: finishedAt,
          })
          .where(eq(pgOcrAttemptsTable.uid, envelope.attemptUid));
        await tx
          .update(pgOcrJobsTable)
          .set({ status: "failed", completedAt: finishedAt, updatedAt: finishedAt })
          .where(and(eq(pgOcrJobsTable.uid, task.taskUid), eq(pgOcrJobsTable.generation, task.generation)));
        return { accepted: true, duplicate: false } as const;
      }

      const jobKindRows = await tx
        .select({ jobKind: pgOcrJobsTable.jobKind })
        .from(pgOcrJobsTable)
        .where(and(eq(pgOcrJobsTable.uid, task.taskUid), eq(pgOcrJobsTable.generation, task.generation)))
        .limit(1);
      if (jobKindRows[0]?.jobKind === "student_detail_images_v1") {
        if (envelope.schemaVersion !== "student-detail-images-result.v1") {
          throw new OcrTaskResultRejectedError("학생 이미지 묶음 결과 schema가 올바르지 않아요");
        }
        parseStudentDetailImagesResult(envelope.result);
      }

      await tx
        .insert(pgOcrJobResultsTable)
        .values({
          uid: nanoid(16),
          jobUid: task.taskUid,
          generation: task.generation,
          attemptUid: envelope.attemptUid,
          resultJson: envelope.result,
          modelVersion: envelope.modelVersion,
          catalogVersion: envelope.catalogVersion,
          schemaVersion: envelope.schemaVersion,
        })
        .onConflictDoNothing({ target: [pgOcrJobResultsTable.jobUid, pgOcrJobResultsTable.generation] });
      const finishedAt = new Date();
      await tx
        .update(pgOcrAttemptsTable)
        .set({ status: "succeeded", finishedAt, updatedAt: finishedAt })
        .where(eq(pgOcrAttemptsTable.uid, envelope.attemptUid));
      await tx
        .update(pgOcrJobsTable)
        .set({ status: "review_ready", completedAt: finishedAt, updatedAt: finishedAt })
        .where(
          and(
            eq(pgOcrJobsTable.uid, task.taskUid),
            eq(pgOcrJobsTable.generation, task.generation),
            inArray(pgOcrJobsTable.status, ["processing", "finalizing"]),
          ),
        );
      return { accepted: true, duplicate: false } as const;
    }),
  );
}

export async function publishPendingOcrOutbox(
  env: Env,
  limit = 25,
  options: OcrRepositoryOptions & { liveOnly?: boolean } = {},
): Promise<number> {
  if (!env.OCR_TASKS) return 0;
  const rows = await withOcrDatabase(env, options, (db) =>
    db.transaction(async (tx) => {
      const candidates = await tx
        .select({ id: pgOcrOutboxTable.id })
        .from(pgOcrOutboxTable)
        .where(
          and(
            eq(pgOcrOutboxTable.status, "pending"),
            lte(pgOcrOutboxTable.availableAt, new Date()),
            // A screen-share wake-up publishes only screen-share tasks, so batch rows ahead of them do not delay them.
            options.liveOnly ? sql`${pgOcrOutboxTable.payload}->>'scanUid' is not null` : undefined,
          ),
        )
        .orderBy(asc(pgOcrOutboxTable.id))
        .limit(limit)
        .for("update", { skipLocked: true });
      if (candidates.length === 0) return [];
      return tx
        .update(pgOcrOutboxTable)
        .set({ status: "publishing", updatedAt: new Date() })
        .where(
          inArray(
            pgOcrOutboxTable.id,
            candidates.map(({ id }) => id),
          ),
        )
        .returning({
          uid: pgOcrOutboxTable.uid,
          payload: pgOcrOutboxTable.payload,
          attempts: pgOcrOutboxTable.attempts,
        });
    }),
  );

  let published = 0;
  for (const row of rows) {
    try {
      await publishOcrTask(env, parseOcrTaskMessage(row.payload), options.fetch ?? fetch);
      await withOcrDatabase(env, options, (db) =>
        db
          .update(pgOcrOutboxTable)
          .set({
            status: "published",
            attempts: row.attempts + 1,
            publishedAt: new Date(),
            updatedAt: new Date(),
            lastError: null,
          })
          .where(and(eq(pgOcrOutboxTable.uid, row.uid), eq(pgOcrOutboxTable.status, "publishing"))),
      );
      published += 1;
    } catch (error) {
      await withOcrDatabase(env, options, (db) => {
        const now = new Date();
        const attempts = row.attempts + 1;
        return db
          .update(pgOcrOutboxTable)
          .set({
            status: "pending",
            attempts,
            lastError: error instanceof Error ? error.message.slice(0, 500) : "Queue publish failed",
            availableAt: new Date(now.getTime() + Math.min(300, attempts * attempts) * 1000),
            updatedAt: now,
          })
          .where(and(eq(pgOcrOutboxTable.uid, row.uid), eq(pgOcrOutboxTable.status, "publishing")));
      });
    }
  }
  return published;
}

// Screen-share tasks (those with a scanUid) go to the live queue; student video tasks go to the video queue, which a
// runner of their own reads, so a long video never holds up image recognition; every other task goes to the OCR task
// queue.
async function publishOcrTask(env: Env, task: OcrTaskMessage, fetcher: typeof fetch): Promise<void> {
  const live = task.scanUid !== undefined;
  const video = !live && task.type === "ocr.student_detail_video.recognize.v1";
  if (env.OCR_QUEUE_API_URL || env.OCR_QUEUE_API_TOKEN) {
    if (!env.OCR_QUEUE_API_URL || !env.OCR_QUEUE_API_TOKEN) {
      throw new Error("로컬 OCR Queue REST 설정이 완료되지 않았어요");
    }
    const queueUrl = live ? env.OCR_LIVE_QUEUE_API_URL : video ? env.OCR_VIDEO_QUEUE_API_URL : env.OCR_QUEUE_API_URL;
    if (!queueUrl) {
      throw new Error(
        live ? "로컬 OCR 화면 공유 Queue REST 설정이 완료되지 않았어요" : "로컬 OCR 동영상 Queue REST 설정이 완료되지 않았어요",
      );
    }
    const response = await fetcher(`${queueUrl.replace(/\/$/, "")}/messages`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.OCR_QUEUE_API_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ body: task, content_type: "json" }),
    });
    const result = (await response.json().catch(() => null)) as { success?: boolean } | null;
    if (!response.ok || result?.success !== true) {
      throw new Error(`Cloudflare Queue publish failed: HTTP ${response.status}`);
    }
    return;
  }
  if (live) {
    if (!env.OCR_LIVE_TASKS) throw new Error("OCR 화면 공유 Queue binding을 찾을 수 없어요");
    await env.OCR_LIVE_TASKS.send(task, { contentType: "json" });
    return;
  }
  if (video) {
    if (!env.OCR_VIDEO_TASKS) throw new Error("OCR 동영상 Queue binding을 찾을 수 없어요");
    await env.OCR_VIDEO_TASKS.send(task, { contentType: "json" });
    return;
  }
  if (!env.OCR_TASKS) throw new Error("OCR Queue binding을 찾을 수 없어요");
  await env.OCR_TASKS.send(task, { contentType: "json" });
}

// `totalImages` is the declared file count: the image count, or 1 for a video job.
type ExpiredOcrUploadJob = { uid: string; jobKind: OcrJobKind; createdAt: Date; totalImages: number };
type OcrUploadObjectCheck = "present" | "size_mismatch" | "missing" | "check_failed";

const OCR_UPLOAD_CHECK_CONCURRENCY = 20;

// Records, for each job that expired while uploading, which of its declared upload objects reached R2, so an upload
// that never finished can be told apart from one whose submit never came. It never fails the expiry: a failed check
// is logged as a failed check, not as a missing object.
async function logExpiredOcrUploads(
  env: Env,
  jobs: ExpiredOcrUploadJob[],
  expiredAt: Date,
  options: OcrRepositoryOptions,
): Promise<void> {
  if (jobs.length === 0) return;
  const logger = getLogger(env, options.ctx, { job: "ocr-maintenance" });
  const jobUids = jobs.map(({ uid }) => uid);
  const jobContext = (job: ExpiredOcrUploadJob) => ({
    jobUid: job.uid,
    jobKind: job.jobKind,
    ageSeconds: Math.round((expiredAt.getTime() - job.createdAt.getTime()) / 1000),
  });

  let uploads: Array<{ jobUid: string; objectKey: string; byteSize: number }>;
  try {
    uploads = await withOcrDatabase(env, options, async (db) => {
      const [images, videos] = await Promise.all([
        db
          .select({
            jobUid: pgOcrImagesTable.jobUid,
            objectKey: pgOcrImagesTable.objectKey,
            byteSize: pgOcrImagesTable.byteSize,
          })
          .from(pgOcrImagesTable)
          .where(inArray(pgOcrImagesTable.jobUid, jobUids)),
        db
          .select({
            jobUid: pgOcrVideoInputsTable.jobUid,
            objectKey: pgOcrVideoInputsTable.objectKey,
            byteSize: pgOcrVideoInputsTable.byteSize,
          })
          .from(pgOcrVideoInputsTable)
          .where(inArray(pgOcrVideoInputsTable.jobUid, jobUids)),
      ]);
      return [...images, ...videos];
    });
  } catch (error) {
    for (const job of jobs) {
      logger.error("OCR upload job expired", error, {
        ...jobContext(job),
        declaredFileCount: job.totalImages,
        storageCheck: "failed",
      });
    }
    return;
  }

  const checks = new Map<string, OcrUploadObjectCheck[]>(jobUids.map((uid) => [uid, []]));
  // The first failed check's error for each job.
  const checkErrors = new Map<string, unknown>();
  for (let offset = 0; offset < uploads.length; offset += OCR_UPLOAD_CHECK_CONCURRENCY) {
    await Promise.all(
      uploads.slice(offset, offset + OCR_UPLOAD_CHECK_CONCURRENCY).map(async (upload) => {
        let check: OcrUploadObjectCheck;
        try {
          const object = await env.OCR_UPLOADS.head(upload.objectKey);
          check = !object ? "missing" : object.size === upload.byteSize ? "present" : "size_mismatch";
        } catch (error) {
          if (!checkErrors.has(upload.jobUid)) checkErrors.set(upload.jobUid, error);
          check = "check_failed";
        }
        checks.get(upload.jobUid)?.push(check);
      }),
    );
  }

  for (const job of jobs) {
    const jobChecks = checks.get(job.uid) ?? [];
    const count = (check: OcrUploadObjectCheck) => jobChecks.filter((value) => value === check).length;
    const sizeMismatchCount = count("size_mismatch");
    const checkFailedCount = count("check_failed");
    const context = {
      ...jobContext(job),
      declaredFileCount: jobChecks.length,
      // Objects found in R2, whether or not their size matches the declared size.
      presentCount: count("present") + sizeMismatchCount,
      missingCount: count("missing"),
      sizeMismatchCount,
      checkFailedCount,
      storageCheck: checkFailedCount > 0 ? "failed" : "complete",
    };
    if (checkFailedCount > 0) logger.error("OCR upload job expired", checkErrors.get(job.uid), context);
    else logger.info("OCR upload job expired", context);
  }
}

export async function reconcileOcrJobs(env: Env, options: OcrRepositoryOptions = {}): Promise<void> {
  const expiredUploadJobs = await withOcrDatabase(env, options, (db) =>
    db.transaction(async (tx) => {
      const now = new Date();
      await tx
        .update(pgOcrOutboxTable)
        .set({ status: "pending", updatedAt: now })
        .where(
          and(
            eq(pgOcrOutboxTable.status, "publishing"),
            lt(pgOcrOutboxTable.updatedAt, new Date(now.getTime() - 5 * 60 * 1000)),
          ),
        );
      const expiredUploadJobs = await tx
        .update(pgOcrJobsTable)
        .set({ status: "expired", purgeAfter: now, updatedAt: now, completedAt: now })
        .where(
          and(
            eq(pgOcrJobsTable.status, "uploading"),
            lt(pgOcrJobsTable.createdAt, new Date(now.getTime() - OCR_UPLOAD_EXPIRES_SECONDS * 1000)),
          ),
        )
        .returning({
          uid: pgOcrJobsTable.uid,
          jobKind: pgOcrJobsTable.jobKind,
          createdAt: pgOcrJobsTable.createdAt,
          totalImages: pgOcrJobsTable.totalImages,
        });
      // A screen share with no frame, result or stop for as long as an upload may take was abandoned (tab closed,
      // connection lost). It expires like an unfinished upload; only its confirmed frames count against the quota.
      await tx
        .update(pgOcrJobsTable)
        .set({
          status: "expired",
          totalImages: sql`(select count(*)::integer from ${pgOcrImagesTable} where ${pgOcrImagesTable.jobUid} = ${pgOcrJobsTable.uid} and ${pgOcrImagesTable.status} not in ('pending_upload', 'cancelled'))`,
          expiresAt: now,
          purgeAfter: now,
          updatedAt: now,
          completedAt: now,
        })
        .where(
          and(
            eq(pgOcrJobsTable.status, "capturing"),
            lt(pgOcrJobsTable.updatedAt, new Date(now.getTime() - OCR_LIVE_CAPTURE_IDLE_SECONDS * 1000)),
          ),
        );
      const terminalJobs = await tx
        .select({ uid: pgOcrJobsTable.uid, generation: pgOcrJobsTable.generation })
        .from(pgOcrJobsTable)
        .where(
          and(
            inArray(pgOcrJobsTable.status, ["processing", "finalizing"]),
            exists(
              tx
                .select({ uid: pgOcrImagesTable.uid })
                .from(pgOcrImagesTable)
                .where(and(eq(pgOcrImagesTable.jobUid, pgOcrJobsTable.uid), eq(pgOcrImagesTable.status, "succeeded"))),
            ),
            not(
              exists(
                tx
                  .select({ uid: pgOcrImagesTable.uid })
                  .from(pgOcrImagesTable)
                  .where(
                    and(
                      eq(pgOcrImagesTable.jobUid, pgOcrJobsTable.uid),
                      notInArray(pgOcrImagesTable.status, ["succeeded", "failed", "cancelled"]),
                    ),
                  ),
              ),
            ),
          ),
        )
        .for("update", { of: pgOcrJobsTable });
      for (const job of terminalJobs) await finalizeIfTerminal(tx, job.uid, job.generation);
      return { jobs: expiredUploadJobs, expiredAt: now };
    }),
  );
  // The expiry sets `purgeAfter` to now, so the purge below deletes these jobs' objects in this same run.
  await logExpiredOcrUploads(env, expiredUploadJobs.jobs, expiredUploadJobs.expiredAt, options);

  const purgeableVideos = await withOcrDatabase(env, options, (db) =>
    db
      .select({ uid: pgOcrVideoInputsTable.uid, objectKey: pgOcrVideoInputsTable.objectKey })
      .from(pgOcrVideoInputsTable)
      .where(
        and(
          isNull(pgOcrVideoInputsTable.rawInputDeletedAt),
          lte(pgOcrVideoInputsTable.rawInputPurgeAfter, new Date()),
          // A job still uploading keeps its video until it expires, so the expiry diagnostic sees whether it arrived.
          // The expired-job purge then deletes it.
          not(
            exists(
              db
                .select({ uid: pgOcrJobsTable.uid })
                .from(pgOcrJobsTable)
                .where(
                  and(eq(pgOcrJobsTable.uid, pgOcrVideoInputsTable.jobUid), eq(pgOcrJobsTable.status, "uploading")),
                ),
            ),
          ),
        ),
      )
      .orderBy(asc(pgOcrVideoInputsTable.rawInputPurgeAfter))
      .limit(25),
  );
  if (purgeableVideos.length > 0) {
    await env.OCR_UPLOADS.delete(purgeableVideos.map(({ objectKey }) => objectKey));
    await withOcrDatabase(env, options, (db) =>
      db
        .update(pgOcrVideoInputsTable)
        .set({ rawInputDeletedAt: new Date(), updatedAt: new Date() })
        .where(
          inArray(
            pgOcrVideoInputsTable.uid,
            purgeableVideos.map(({ uid }) => uid),
          ),
        ),
    );
  }

  const purgeableArtifacts = await withOcrDatabase(env, options, (db) =>
    db
      .select({ uid: pgOcrResultArtifactsTable.uid, objectKey: pgOcrResultArtifactsTable.objectKey })
      .from(pgOcrResultArtifactsTable)
      .where(
        and(
          inArray(pgOcrResultArtifactsTable.status, ["pending", "committed", "obsolete"]),
          isNull(pgOcrResultArtifactsTable.deletedAt),
          lte(pgOcrResultArtifactsTable.purgeAfter, new Date()),
        ),
      )
      .orderBy(asc(pgOcrResultArtifactsTable.purgeAfter))
      .limit(100),
  );
  if (purgeableArtifacts.length > 0) {
    await env.OCR_UPLOADS.delete(purgeableArtifacts.map(({ objectKey }) => objectKey));
    await withOcrDatabase(env, options, (db) =>
      db
        .update(pgOcrResultArtifactsTable)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(
          inArray(
            pgOcrResultArtifactsTable.uid,
            purgeableArtifacts.map(({ uid }) => uid),
          ),
        ),
    );
  }

  const expired = await withOcrDatabase(env, options, async (db) => {
    const jobs = await db
      .select({ uid: pgOcrJobsTable.uid })
      .from(pgOcrJobsTable)
      .where(and(lt(pgOcrJobsTable.purgeAfter, new Date()), isNull(pgOcrJobsTable.storagePurgedAt)))
      .orderBy(asc(pgOcrJobsTable.purgeAfter))
      .limit(25);
    const jobUids = jobs.map(({ uid }) => uid);
    if (jobUids.length === 0) return { jobUids, images: [], videos: [], artifacts: [] };
    const [images, videos, artifacts] = await Promise.all([
      db
        .select({ uid: pgOcrImagesTable.uid, objectKey: pgOcrImagesTable.objectKey })
        .from(pgOcrImagesTable)
        .where(inArray(pgOcrImagesTable.jobUid, jobUids)),
      db
        .select({
          uid: pgOcrVideoInputsTable.uid,
          objectKey: pgOcrVideoInputsTable.objectKey,
          deletedAt: pgOcrVideoInputsTable.rawInputDeletedAt,
        })
        .from(pgOcrVideoInputsTable)
        .where(inArray(pgOcrVideoInputsTable.jobUid, jobUids)),
      db
        .select({
          uid: pgOcrResultArtifactsTable.uid,
          objectKey: pgOcrResultArtifactsTable.objectKey,
          deletedAt: pgOcrResultArtifactsTable.deletedAt,
        })
        .from(pgOcrResultArtifactsTable)
        .where(inArray(pgOcrResultArtifactsTable.jobUid, jobUids)),
    ]);
    return { jobUids, images, videos, artifacts };
  });
  if (expired.jobUids.length === 0) return;

  const jobUids = expired.jobUids;
  const objectKeys = [
    ...expired.images.map(({ objectKey }) => objectKey),
    ...expired.videos.flatMap(({ objectKey, deletedAt }) => (deletedAt ? [] : [objectKey])),
    ...expired.artifacts.flatMap(({ objectKey, deletedAt }) => (deletedAt ? [] : [objectKey])),
  ];
  await deleteR2Objects(env.OCR_UPLOADS, objectKeys);

  await withOcrDatabase(env, options, (db) =>
    db.transaction(async (tx) => {
      const storagePurgedAt = new Date();
      await tx
        .update(pgOcrVideoInputsTable)
        .set({ rawInputDeletedAt: storagePurgedAt, updatedAt: storagePurgedAt })
        .where(and(inArray(pgOcrVideoInputsTable.jobUid, jobUids), isNull(pgOcrVideoInputsTable.rawInputDeletedAt)));
      await tx
        .update(pgOcrResultArtifactsTable)
        .set({ deletedAt: storagePurgedAt, updatedAt: storagePurgedAt })
        .where(and(inArray(pgOcrResultArtifactsTable.jobUid, jobUids), isNull(pgOcrResultArtifactsTable.deletedAt)));
      await tx
        .update(pgOcrJobsTable)
        .set({ storagePurgedAt, updatedAt: storagePurgedAt })
        .where(
          and(
            inArray(pgOcrJobsTable.uid, jobUids),
            lt(pgOcrJobsTable.purgeAfter, storagePurgedAt),
            isNull(pgOcrJobsTable.storagePurgedAt),
          ),
        );
    }),
  );
}

export async function markOcrTaskDeadLetter(
  env: Pick<Env, "HYPERDRIVE">,
  value: unknown,
  options: OcrRepositoryOptions = {},
): Promise<void> {
  const task = parseOcrTaskMessage(value);
  await withOcrDatabase(env, options, (db) =>
    db.transaction(async (tx) => {
      if (task.type === "ocr.student_detail_video.recognize.v1") {
        const completedAt = new Date();
        const videos = await tx
          .update(pgOcrVideoInputsTable)
          .set({
            status: "failed",
            lastErrorCode: "queue_retries_exhausted",
            lastErrorMessage: "처리 재시도 횟수를 초과했어요",
            rawInputPurgeAfter: new Date(completedAt.getTime() + OCR_VIDEO_RAW_INPUT_GRACE_MS),
            completedAt,
            updatedAt: completedAt,
          })
          .where(
            and(
              eq(pgOcrVideoInputsTable.jobUid, task.taskUid),
              eq(pgOcrVideoInputsTable.generation, task.generation),
              notInArray(pgOcrVideoInputsTable.status, ["succeeded", "failed", "cancelled"]),
            ),
          )
          .returning({ jobUid: pgOcrVideoInputsTable.jobUid });
        if (videos[0]) {
          await tx
            .update(pgOcrJobsTable)
            .set({ status: "failed", failedImages: 1, completedAt, updatedAt: completedAt })
            .where(
              and(
                eq(pgOcrJobsTable.uid, task.taskUid),
                eq(pgOcrJobsTable.generation, task.generation),
                notInArray(pgOcrJobsTable.status, ["review_ready", "failed", "cancelled", "expired"]),
              ),
            );
        }
        return;
      }
      if (task.type === "ocr.image.recognize.v1" || task.type === "ocr.student_detail_image.recognize.v1") {
        const completedAt = new Date();
        const images = await tx
          .update(pgOcrImagesTable)
          .set({
            status: "failed",
            lastErrorCode: "queue_retries_exhausted",
            lastErrorMessage: "처리 재시도 횟수를 초과했어요",
            completedAt,
            updatedAt: completedAt,
          })
          .where(
            and(
              eq(pgOcrImagesTable.uid, task.taskUid),
              eq(pgOcrImagesTable.generation, task.generation),
              notInArray(pgOcrImagesTable.status, ["succeeded", "failed", "cancelled"]),
            ),
          )
          .returning({ jobUid: pgOcrImagesTable.jobUid });
        const jobUid = images[0]?.jobUid;
        if (jobUid) {
          const jobs = await tx
            .select({ uid: pgOcrJobsTable.uid })
            .from(pgOcrJobsTable)
            .where(and(eq(pgOcrJobsTable.uid, jobUid), eq(pgOcrJobsTable.generation, task.generation)))
            .for("update");
          if (!jobs[0]) return;
          await updateJobCounts(tx, jobUid);
          await finalizeIfTerminal(tx, jobUid, task.generation);
        }
        return;
      }
      const completedAt = new Date();
      await tx
        .update(pgOcrJobsTable)
        .set({ status: "failed", completedAt, updatedAt: completedAt })
        .where(
          and(
            eq(pgOcrJobsTable.uid, task.taskUid),
            eq(pgOcrJobsTable.generation, task.generation),
            notInArray(pgOcrJobsTable.status, ["review_ready", "failed", "cancelled", "expired"]),
          ),
        );
    }),
  );
}

async function getOwnedJobRow(db: OcrDatabase, userId: number, jobUid: string, lock = false) {
  const query = db
    .select()
    .from(pgOcrJobsTable)
    .where(
      and(eq(pgOcrJobsTable.uid, jobUid), eq(pgOcrJobsTable.userId, userId), gt(pgOcrJobsTable.purgeAfter, new Date())),
    )
    .limit(1);
  const rows = lock ? await query.for("update") : await query;
  return rows[0] ?? null;
}

async function readOcrUploadQuota(db: OcrDatabase, userId: number): Promise<OcrUploadQuota> {
  const now = new Date();
  const submittedSince = new Date(now.getTime() - OCR_QUOTA_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const reservationSince = new Date(now.getTime() - OCR_UPLOAD_EXPIRES_SECONDS * 1000);
  const [submittedJobs, uploadReservations] = await Promise.all([
    db
      .select({ totalImages: pgOcrJobsTable.totalImages, submittedAt: pgOcrJobsTable.submittedAt })
      .from(pgOcrJobsTable)
      .where(
        and(
          eq(pgOcrJobsTable.userId, userId),
          or(
            eq(pgOcrJobsTable.jobKind, "item_inventory_images_v1"),
            sql`${pgOcrJobsTable.jobKind} = 'student_detail_images_v1'`,
          ),
          gt(pgOcrJobsTable.submittedAt, submittedSince),
        ),
      ),
    db
      .select({ totalImages: pgOcrJobsTable.totalImages, createdAt: pgOcrJobsTable.createdAt })
      .from(pgOcrJobsTable)
      .where(
        and(
          eq(pgOcrJobsTable.userId, userId),
          or(
            eq(pgOcrJobsTable.jobKind, "item_inventory_images_v1"),
            sql`${pgOcrJobsTable.jobKind} = 'student_detail_images_v1'`,
          ),
          isNull(pgOcrJobsTable.submittedAt),
          eq(pgOcrJobsTable.status, "uploading"),
          gt(pgOcrJobsTable.createdAt, reservationSince),
        ),
      ),
  ]);
  const usages = [
    ...submittedJobs.flatMap((job) =>
      job.submittedAt
        ? [
            {
              totalImages: job.totalImages,
              releasesAt: new Date(job.submittedAt.getTime() + OCR_QUOTA_WINDOW_DAYS * 24 * 60 * 60 * 1000),
            },
          ]
        : [],
    ),
    ...uploadReservations.map((job) => ({
      totalImages: job.totalImages,
      releasesAt: new Date(job.createdAt.getTime() + OCR_UPLOAD_EXPIRES_SECONDS * 1000),
    })),
  ];
  const used = usages.reduce((sum, usage) => sum + usage.totalImages, 0);
  // A job that holds no image (a screen share stopped before any frame was confirmed) frees nothing when it leaves
  // the window, so it does not set when images become available again.
  const nextAvailableAt = usages
    .filter((usage) => usage.totalImages > 0)
    .reduce<Date | null>(
      (earliest, usage) => (!earliest || usage.releasesAt < earliest ? usage.releasesAt : earliest),
      null,
    );
  return {
    limit: OCR_ROLLING_IMAGE_LIMIT,
    used,
    remaining: Math.max(0, OCR_ROLLING_IMAGE_LIMIT - used),
    nextAvailableAt: nextAvailableAt ? toIso(nextAvailableAt) : null,
  };
}

async function readOcrVideoUploadQuota(db: OcrDatabase, userId: number): Promise<OcrUploadQuota> {
  const now = new Date();
  const createdSince = new Date(now.getTime() - OCR_QUOTA_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const jobs = await db
    .select({ createdAt: pgOcrJobsTable.createdAt })
    .from(pgOcrJobsTable)
    .where(
      and(
        eq(pgOcrJobsTable.userId, userId),
        eq(pgOcrJobsTable.jobKind, "student_detail_video_v1"),
        gt(pgOcrJobsTable.createdAt, createdSince),
      ),
    );
  const nextAvailableAt = jobs.reduce<Date | null>((earliest, job) => {
    const releasesAt = new Date(job.createdAt.getTime() + OCR_QUOTA_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    return !earliest || releasesAt < earliest ? releasesAt : earliest;
  }, null);
  return {
    limit: OCR_ROLLING_VIDEO_LIMIT,
    used: jobs.length,
    remaining: Math.max(0, OCR_ROLLING_VIDEO_LIMIT - jobs.length),
    nextAvailableAt: nextAvailableAt ? toIso(nextAvailableAt) : null,
  };
}

function applyQuotaUsage(quota: OcrUploadQuota, usageCount: number, reservationExpiresAt: string): OcrUploadQuota {
  const used = quota.used + usageCount;
  const nextAvailableAt =
    quota.nextAvailableAt && quota.nextAvailableAt < reservationExpiresAt
      ? quota.nextAvailableAt
      : reservationExpiresAt;
  return { ...quota, used, remaining: Math.max(0, quota.limit - used), nextAvailableAt };
}

async function listImageRows(db: OcrDatabase, jobUid: string): Promise<OcrImageRow[]> {
  return db
    .select()
    .from(pgOcrImagesTable)
    .where(eq(pgOcrImagesTable.jobUid, jobUid))
    .orderBy(asc(pgOcrImagesTable.id));
}

function isImageJobKind(jobKind: OcrJobKind): jobKind is "item_inventory_images_v1" | "student_detail_images_v1" {
  return jobKind === "item_inventory_images_v1" || jobKind === "student_detail_images_v1";
}

async function insertAttempt(
  db: OcrDatabase,
  task: OcrTaskMessage,
  attemptUid: string,
  workerId: string,
  queueAttempts: number,
) {
  await db.insert(pgOcrAttemptsTable).values({
    uid: attemptUid,
    taskType: task.type,
    taskUid: task.taskUid,
    generation: task.generation,
    workerId,
    status: "processing",
    queueAttempts,
  });
}

async function insertOutbox(db: OcrDatabase, task: OcrTaskMessage) {
  await db
    .insert(pgOcrOutboxTable)
    .values({
      uid: nanoid(16),
      eventType: task.type,
      aggregateUid: task.taskUid,
      generation: task.generation,
      payload: task,
    })
    .onConflictDoNothing({
      target: [pgOcrOutboxTable.eventType, pgOcrOutboxTable.aggregateUid, pgOcrOutboxTable.generation],
    });
}

async function readJobImageCounts(db: OcrDatabase, jobUid: string) {
  const images = await db
    .select({ status: pgOcrImagesTable.status })
    .from(pgOcrImagesTable)
    .where(eq(pgOcrImagesTable.jobUid, jobUid));
  return images.reduce(
    (counts, image) => {
      if (image.status === "succeeded") counts.succeeded += 1;
      if (image.status === "failed") counts.failed += 1;
      if (!["succeeded", "failed", "cancelled"].includes(image.status)) counts.active += 1;
      return counts;
    },
    { active: 0, succeeded: 0, failed: 0 },
  );
}

async function updateJobCounts(db: OcrDatabase, jobUid: string) {
  const counts = await readJobImageCounts(db, jobUid);
  await db
    .update(pgOcrJobsTable)
    .set({ completedImages: counts.succeeded, failedImages: counts.failed, updatedAt: new Date() })
    .where(eq(pgOcrJobsTable.uid, jobUid));
}

/** Queues the job's finalizer once every image ended; returns it when it is queued (now or before), else null. */
async function finalizeIfTerminal(
  db: OcrDatabase,
  jobUid: string,
  generation: number,
): Promise<OcrTaskMessage | null> {
  const jobs = await db
    .select({ status: pgOcrJobsTable.status, inputSource: pgOcrJobsTable.inputSource })
    .from(pgOcrJobsTable)
    .where(and(eq(pgOcrJobsTable.uid, jobUid), eq(pgOcrJobsTable.generation, generation)))
    .for("update");
  if (!jobs[0]) return null;
  // Between two frames of a screen share no image is active, but more frames may follow until the user stops.
  if (jobs[0].status === "capturing") return null;
  const state = await readJobImageCounts(db, jobUid);
  if (state.active > 0) return null;
  if (state.succeeded === 0) {
    const completedAt = new Date();
    await db
      .update(pgOcrJobsTable)
      .set({ status: "failed", completedAt, updatedAt: completedAt })
      .where(
        and(
          eq(pgOcrJobsTable.uid, jobUid),
          eq(pgOcrJobsTable.generation, generation),
          notInArray(pgOcrJobsTable.status, ["review_ready", "cancelled", "expired"]),
        ),
      );
    return null;
  }
  const finalizeTask: OcrTaskMessage = {
    type: "ocr.job.finalize.v1",
    taskUid: jobUid,
    generation,
    // A screen share is finalized on the live queue, together with its frames.
    ...(jobs[0].inputSource === "screen_share" ? { scanUid: jobUid } : {}),
  };
  await insertOutbox(db, finalizeTask);
  await db
    .update(pgOcrJobsTable)
    .set({ status: "finalizing", updatedAt: new Date() })
    .where(
      and(
        eq(pgOcrJobsTable.uid, jobUid),
        eq(pgOcrJobsTable.generation, generation),
        inArray(pgOcrJobsTable.status, ["queued", "processing", "finalizing"]),
      ),
    );
  return finalizeTask;
}

async function withSerializableRetry<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= OCR_SERIALIZABLE_RETRY_LIMIT || getPostgresErrorCode(error) !== "40001") throw error;
    }
  }
}

function getPostgresErrorCode(error: unknown): string | null {
  let current = error;
  for (let depth = 0; depth < 3 && typeof current === "object" && current !== null; depth += 1) {
    if ("code" in current && typeof current.code === "string") return current.code;
    current = "cause" in current ? current.cause : null;
  }
  return null;
}

function withOcrDatabase<T>(
  env: Pick<Env, "HYPERDRIVE">,
  options: OcrRepositoryOptions,
  operation: (db: NodePgDatabase) => Promise<T>,
) {
  return withPostgresClient(
    env,
    (client) => operation(drizzle(client)),
    options.createClient ?? createPostgresClient,
    options.ctx,
  );
}

function assertR2PresignConfig(
  env: Env,
): asserts env is Env &
  Required<
    Pick<Env, "OCR_R2_ACCOUNT_ID" | "OCR_R2_ACCESS_KEY_ID" | "OCR_R2_SECRET_ACCESS_KEY" | "OCR_R2_BUCKET_NAME">
  > {
  if (!env.OCR_R2_ACCOUNT_ID || !env.OCR_R2_ACCESS_KEY_ID || !env.OCR_R2_SECRET_ACCESS_KEY || !env.OCR_R2_BUCKET_NAME) {
    throw new Error("OCR 이미지 저장소 설정이 완료되지 않았어요");
  }
}

/** A user upload URL that accepts only a body of the declared size; browsers send Content-Length themselves. */
function createR2UploadUrl(env: Env, key: string, byteSize: number): Promise<string> {
  return createR2Url(env, key, "PUT", OCR_UPLOAD_EXPIRES_SECONDS, { "content-length": String(byteSize) });
}

function createR2Url(
  env: Env,
  key: string,
  method: "GET" | "HEAD" | "PUT",
  expiresSeconds: number,
  signedHeaders?: Record<string, string>,
): Promise<string> {
  assertR2PresignConfig(env);
  return createR2PresignedUrl({
    accountId: env.OCR_R2_ACCOUNT_ID,
    accessKeyId: env.OCR_R2_ACCESS_KEY_ID,
    secretAccessKey: env.OCR_R2_SECRET_ACCESS_KEY,
    bucket: env.OCR_R2_BUCKET_NAME,
    key,
    method,
    expiresSeconds,
    signedHeaders,
  });
}

function sha256HexToBase64(value: string): string {
  const bytes = value.match(/.{2}/g)?.map((pair) => Number.parseInt(pair, 16));
  if (bytes?.length !== 32) throw new Error("SHA-256 값을 확인해주세요");
  return btoa(String.fromCharCode(...bytes));
}

async function deleteR2Objects(bucket: R2Bucket, objectKeys: string[]): Promise<void> {
  for (let offset = 0; offset < objectKeys.length; offset += 1000) {
    await bucket.delete(objectKeys.slice(offset, offset + 1000));
  }
}

function getOcrObjectStage(env: Pick<Env, "STAGE">): string {
  return (env.STAGE ?? "local").replace(/[^a-zA-Z0-9_-]/g, "_");
}

function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
