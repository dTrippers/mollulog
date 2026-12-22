import type { OcrJobKind } from "~/domain/ocr";
import { captureClientError } from "~/lib/observability.client";
import type { ScannerUploadQuota } from "./UploadQuotaMeter";

export type ScannerPhase = "idle" | "uploading" | "waiting" | "review" | "applying" | "applied";

export async function requestScannerJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = (await response.json().catch(() => null)) as
    | ({ error?: string; quota?: ScannerUploadQuota; code?: string } & T)
    | null;
  if (!response.ok) {
    throw new ScannerApiRequestError(body?.error ?? "요청을 처리하지 못했어요", body?.quota, response.status, body?.code);
  }
  return body as T;
}

export async function uploadScannerFile({
  url,
  file,
  contentType,
  onProgress,
  retries = 1,
}: {
  url: string;
  file: File;
  contentType: string;
  onProgress?: (uploadedBytes: number) => void;
  retries?: number;
}): Promise<void> {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      await uploadScannerFileOnce(url, file, contentType, onProgress);
      return;
    } catch (error) {
      if (error instanceof ScannerUploadError) error.attempts = attempt + 1;
      if (!(error instanceof ScannerUploadError) || !error.retryable || attempt === retries) throw error;
      onProgress?.(0);
    }
  }
}

// The steps of a scanner upload, in order, so a failure report says where the upload stopped.
export type ScannerUploadStage = "hashing" | "job_creation" | "file_upload" | "submit";

// A problem with the user's own selection that the screen already explains, such as an unsupported file type.
// It is shown to the user but not reported as a failure.
export class ScannerInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScannerInputError";
  }
}

export type ScannerUploadFailure = {
  stage: ScannerUploadStage;
  error: unknown;
  jobKind: OcrJobKind;
  // Null until the job creation request has returned one.
  jobUid: string | null;
  files: ReadonlyArray<File>;
  // The content type each file is uploaded with, in the order of `files`.
  contentTypes: ReadonlyArray<string>;
  uploadedFileCount: number;
  // The size of the file whose upload failed, for a file upload failure.
  failedFileBytes?: number;
  // The job status the submit answered with, when the submit returned a job that can no longer run.
  submitJobStatus?: string;
};

// Stands for a submit the server answered with an expired job, which the screen handles as an ordinary response.
// It is only reported, never thrown.
export class ScannerExpiredSubmitError extends Error {
  constructor() {
    super("The submit returned an expired job");
    this.name = "ScannerExpiredSubmitError";
  }
}

// Reports a submit that reached the server after the job's upload window had closed.
export function reportScannerExpiredSubmitIfNeeded(
  submitted: { status: string },
  failure: Omit<ScannerUploadFailure, "stage" | "error" | "submitJobStatus">,
  report: (failure: ScannerUploadFailure) => void,
): void {
  if (submitted.status !== "expired") return;
  report({ ...failure, stage: "submit", error: new ScannerExpiredSubmitError(), submitJobStatus: submitted.status });
}

// Builds the Sentry context for a failed upload. It carries no filenames, file contents, presigned URLs, or server
// error messages, which can name the user's files.
export function getScannerUploadFailureContext(failure: ScannerUploadFailure): Record<string, unknown> {
  const { error } = failure;
  const context: Record<string, unknown> = {
    source: "scanner.upload",
    stage: failure.stage,
    jobKind: failure.jobKind,
    jobUid: failure.jobUid,
    fileCount: failure.files.length,
    totalBytes: failure.files.reduce((sum, file) => sum + file.size, 0),
    contentTypes: Array.from(new Set(failure.contentTypes)).sort(),
    uploadedFileCount: failure.uploadedFileCount,
    errorName: error instanceof Error ? error.name : typeof error,
  };
  if (failure.failedFileBytes !== undefined) context.failedFileBytes = failure.failedFileBytes;
  if (failure.submitJobStatus !== undefined) context.submitJobStatus = failure.submitJobStatus;
  if (error instanceof ScannerUploadError) {
    context.uploadFailure = error.failure;
    context.uploadHttpStatus = error.httpStatus;
    context.uploadAttempts = error.attempts;
  }
  if (error instanceof ScannerApiRequestError) {
    context.apiHttpStatus = error.status ?? null;
  }
  return context;
}

export class ScannerUploadFailureReport extends Error {
  // `attemptLabel` names the job, or the attempt when no job exists yet. Sentry's Dedupe integration drops an event
  // whose exception type, value, stack, and fingerprint match the previous one, and it ignores extras, so without it a
  // second job failing at the same stage right after the first would be dropped.
  constructor(stage: ScannerUploadStage, attemptLabel: string) {
    super(`Scanner upload failed at ${stage} (${attemptLabel})`);
    this.name = "ScannerUploadFailure";
  }
}

let unsubmittedReportCount = 0;

// A job creation refused because the upload quota is used up. The screen explains it and updates the quota meter.
function isQuotaRefusal(failure: ScannerUploadFailure): boolean {
  return (
    failure.stage === "job_creation" &&
    failure.error instanceof ScannerApiRequestError &&
    failure.error.status === 429 &&
    failure.error.quota !== undefined
  );
}

// Reports a failed upload to Sentry. The original error is not attached, because its message can name the user's
// files; the context above classifies it instead. The fixed fingerprint keeps one Sentry issue per stage although the
// message names the job.
export function reportScannerUploadFailure(failure: ScannerUploadFailure): void {
  if (failure.error instanceof ScannerInputError || isQuotaRefusal(failure)) return;
  const attemptLabel = failure.jobUid
    ? `job ${failure.jobUid}`
    : `before job creation, report ${++unsubmittedReportCount}`;
  captureClientError(
    new ScannerUploadFailureReport(failure.stage, attemptLabel),
    getScannerUploadFailureContext(failure),
    { fingerprint: ["scanner-upload-failure", failure.stage] },
  );
}

export type ScannerJobStatusErrorKind = "not_found" | "transient";

// A missing job (404, for example a purged job) is not retryable. Any other failure is treated as transient.
export function classifyScannerJobStatusError(error: unknown): ScannerJobStatusErrorKind {
  return error instanceof ScannerApiRequestError && error.status === 404 ? "not_found" : "transient";
}

export class ScannerApiRequestError extends Error {
  constructor(
    message: string,
    readonly quota?: ScannerUploadQuota,
    // The HTTP status, so a status read can tell a missing job (404) from a transient failure.
    readonly status?: number,
    // A fixed code some answers carry with the message, for a page that acts on the case.
    readonly code?: string,
  ) {
    super(message);
    this.name = "ScannerApiRequestError";
  }
}

export function toScannerErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "요청을 처리하지 못했어요";
}

export function formatScannerBytes(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)}KB` : `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function uploadScannerFileOnce(
  url: string,
  file: File,
  contentType: string,
  onProgress?: (uploadedBytes: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", contentType);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded);
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress?.(file.size);
        resolve();
        return;
      }
      reject(new ScannerUploadError("http_status", request.status >= 500 || request.status === 429, request.status));
    };
    request.onerror = () => reject(new ScannerUploadError("network_error", true));
    request.onabort = () => reject(new ScannerUploadError("aborted", false));
    request.send(file);
  });
}

export type ScannerUploadFailureKind = "http_status" | "network_error" | "aborted";

export class ScannerUploadError extends Error {
  // How many PUT attempts were made, set by `uploadScannerFile` when it gives up.
  attempts = 1;

  constructor(
    readonly failure: ScannerUploadFailureKind,
    readonly retryable: boolean,
    // The R2 response status for an `http_status` failure.
    readonly httpStatus: number | null = null,
  ) {
    super("파일 업로드에 실패했어요. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.");
    this.name = "ScannerUploadError";
  }
}
