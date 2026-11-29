import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("~/lib/observability.client", () => ({
  captureClientError: jest.fn(),
}));

import { captureClientError } from "~/lib/observability.client";
import {
  getScannerUploadFailureContext,
  reportScannerUploadFailure,
  ScannerApiRequestError,
  ScannerExpiredSubmitError,
  ScannerInputError,
  ScannerUploadError,
  type ScannerUploadFailure,
  uploadScannerFile,
} from "~/routes/scanner._components/scanner-client";
import {
  type ResourceUploadSubmissionOptions,
  submitResourceUploadSelection,
} from "~/routes/scanner.resource._components/ResourceScanner";
import {
  type StudentUploadSubmissionOptions,
  submitStudentUploadSelection,
} from "~/routes/scanner.student._components/StudentScanner";

const capture = captureClientError as jest.MockedFunction<typeof captureClientError>;

function file(name: string, type: string, size = 1): File {
  return { name, type, size } as File;
}

const quota = { limit: 50, used: 0, remaining: 50, nextAvailableAt: null };

type FakeXhrOutcome = { status: number } | "error" | "abort";

function installFakeXhr(outcomes: FakeXhrOutcome[]) {
  const sent: string[] = [];
  class FakeXMLHttpRequest {
    status = 0;
    upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    private url = "";
    open(_method: string, url: string) {
      this.url = url;
    }
    setRequestHeader() {}
    send() {
      sent.push(this.url);
      const outcome = outcomes.shift() ?? { status: 200 };
      queueMicrotask(() => {
        if (outcome === "error") this.onerror?.();
        else if (outcome === "abort") this.onabort?.();
        else {
          this.status = outcome.status;
          this.onload?.();
        }
      });
    }
  }
  (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest = FakeXMLHttpRequest;
  return sent;
}

afterEach(() => {
  delete (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest;
  capture.mockClear();
});

describe("scanner file upload failure classification", () => {
  async function uploadError(outcomes: FakeXhrOutcome[]) {
    const sent = installFakeXhr(outcomes);
    const error = await uploadScannerFile({
      url: "https://r2.example/presigned",
      file: file("inventory.png", "image/png", 10),
      contentType: "image/png",
    }).catch((caught: unknown) => caught);
    return { error, sent };
  }

  it("records the R2 status and both attempts when a retryable status persists", async () => {
    const { error, sent } = await uploadError([{ status: 503 }, { status: 503 }]);
    expect(error).toBeInstanceOf(ScannerUploadError);
    expect(error).toMatchObject({ failure: "http_status", httpStatus: 503, attempts: 2 });
    expect(sent).toHaveLength(2);
  });

  it("records a single attempt for a status that is not retried", async () => {
    const { error } = await uploadError([{ status: 403 }]);
    expect(error).toMatchObject({ failure: "http_status", httpStatus: 403, attempts: 1 });
  });

  it("records a network error after its retry", async () => {
    const { error } = await uploadError(["error", "error"]);
    expect(error).toMatchObject({ failure: "network_error", httpStatus: null, attempts: 2 });
  });

  it("records an abort without retrying", async () => {
    const { error } = await uploadError(["abort"]);
    expect(error).toMatchObject({ failure: "aborted", httpStatus: null, attempts: 1 });
  });

  it("keeps the user-facing upload message", async () => {
    const { error } = await uploadError([{ status: 403 }]);
    expect((error as Error).message).toBe("파일 업로드에 실패했어요. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.");
  });
});

describe("scanner upload failure report", () => {
  const files = [file("secret-name.png", "image/png", 100), file("other.webp", "", 50)];
  const baseFailure: ScannerUploadFailure = {
    stage: "submit",
    error: new ScannerApiRequestError("secret-name.png 업로드를 확인할 수 없어요", undefined, 400),
    jobKind: "item_inventory_images_v1",
    jobUid: "job-1",
    files,
    contentTypes: ["image/png", "image/webp"],
    uploadedFileCount: 2,
  };

  it("describes the failure without filenames, URLs, or server messages", () => {
    const context = getScannerUploadFailureContext(baseFailure);
    expect(context).toEqual({
      source: "scanner.upload",
      stage: "submit",
      jobKind: "item_inventory_images_v1",
      jobUid: "job-1",
      fileCount: 2,
      totalBytes: 150,
      contentTypes: ["image/png", "image/webp"],
      uploadedFileCount: 2,
      errorName: "ScannerApiRequestError",
      apiHttpStatus: 400,
    });
  });

  it("sends a fixed stage message instead of the original error", () => {
    reportScannerUploadFailure(baseFailure);
    expect(capture).toHaveBeenCalledTimes(1);
    const [reported, context] = capture.mock.calls[0];
    expect((reported as Error).message).toBe("Scanner upload failed at submit (job job-1)");
    expect((reported as Error).cause).toBeUndefined();
    expect(JSON.stringify(context)).not.toContain("secret-name");
  });

  it("does not report an input problem the screen already explains", () => {
    reportScannerUploadFailure({ ...baseFailure, stage: "hashing", error: new ScannerInputError("PNG만") });
    expect(capture).not.toHaveBeenCalled();
  });

  it("does not report a job creation refused because the upload quota is used up", () => {
    reportScannerUploadFailure({
      ...baseFailure,
      stage: "job_creation",
      jobUid: null,
      error: new ScannerApiRequestError("업로드 가능 수가 부족해요", quota, 429),
    });
    expect(capture).not.toHaveBeenCalled();
  });

  it("still reports a 429 without a quota, other API failures, and every R2 PUT failure", () => {
    const failures: ScannerUploadFailure[] = [
      {
        ...baseFailure,
        stage: "job_creation",
        jobUid: null,
        error: new ScannerApiRequestError("잠시 후", undefined, 429),
      },
      { ...baseFailure, stage: "job_creation", jobUid: null, error: new ScannerApiRequestError("실패", quota, 500) },
      { ...baseFailure, stage: "submit", error: new ScannerApiRequestError("요청이 많아요", quota, 429) },
      { ...baseFailure, stage: "file_upload", error: new ScannerUploadError("http_status", true, 429) },
    ];
    for (const value of failures) reportScannerUploadFailure(value);
    expect(capture).toHaveBeenCalledTimes(4);
    expect(capture.mock.calls.map(([, context]) => context?.stage)).toEqual([
      "job_creation",
      "job_creation",
      "submit",
      "file_upload",
    ]);
  });
});

describe("item scanner upload stages", () => {
  const files = [file("a.png", "image/png", 10), file("b.jpg", "image/jpeg", 20)];
  let reports: ScannerUploadFailure[];
  let reportUploadFailure: jest.Mock<(failure: ScannerUploadFailure) => void>;

  beforeEach(() => {
    reports = [];
    reportUploadFailure = jest.fn((failure: ScannerUploadFailure) => {
      reports.push(failure);
    });
  });

  function options(overrides: Partial<ResourceUploadSubmissionOptions> = {}): ResourceUploadSubmissionOptions {
    const requestJson: NonNullable<ResourceUploadSubmissionOptions["requestJson"]> = async <T>(input: string) => {
      if (input === "/api/ocr/jobs") {
        return {
          jobUid: "item-job",
          quota,
          images: files.map((candidate, index) => ({
            imageUid: `image-${index}`,
            filename: candidate.name,
            uploadUrl: `url-${index}`,
          })),
        } as T;
      }
      if (input === "/api/ocr/jobs/item-job/submit") return { uid: "item-job", quota } as T;
      throw new Error(`unexpected request: ${input}`);
    };
    return {
      hashFile: async (candidate) => `${candidate.name}-hash`,
      requestJson,
      uploadFile: async () => undefined,
      reportUploadFailure,
      ...overrides,
    };
  }

  it("does not report a successful upload", async () => {
    await expect(submitResourceUploadSelection(files, false, options())).resolves.toMatchObject({ uid: "item-job" });
    expect(reportUploadFailure).not.toHaveBeenCalled();
  });

  it("reports a hashing failure before a job exists", async () => {
    const hashError = new Error("파일 정보를 계산하지 못했어요");
    await expect(
      submitResourceUploadSelection(
        files,
        false,
        options({
          hashFile: async () => {
            throw hashError;
          },
        }),
      ),
    ).rejects.toBe(hashError);
    expect(reports).toEqual([
      expect.objectContaining({
        stage: "hashing",
        error: hashError,
        jobKind: "item_inventory_images_v1",
        jobUid: null,
        contentTypes: ["image/png", "image/jpeg"],
        uploadedFileCount: 0,
      }),
    ]);
  });

  it("reports a job creation failure", async () => {
    const createError = new ScannerApiRequestError("요청이 너무 많아요", quota, 429);
    await expect(
      submitResourceUploadSelection(
        files,
        false,
        options({
          requestJson: async () => {
            throw createError;
          },
        }),
      ),
    ).rejects.toBe(createError);
    expect(reports).toEqual([expect.objectContaining({ stage: "job_creation", jobUid: null, error: createError })]);
  });

  it("reports a file upload failure with the job and the failed file's size", async () => {
    const uploadError = new ScannerUploadError("network_error", true);
    uploadError.attempts = 2;
    await expect(
      submitResourceUploadSelection(
        files,
        false,
        options({
          uploadFile: async ({ url }) => {
            if (url === "url-1") throw uploadError;
          },
        }),
      ),
    ).rejects.toBe(uploadError);
    expect(reports).toEqual([
      expect.objectContaining({
        stage: "file_upload",
        jobUid: "item-job",
        uploadedFileCount: 1,
        failedFileBytes: 20,
        error: uploadError,
      }),
    ]);
    expect(getScannerUploadFailureContext(reports[0])).toMatchObject({
      uploadFailure: "network_error",
      uploadHttpStatus: null,
      uploadAttempts: 2,
    });
  });

  it("reports a submit failure after every file uploaded", async () => {
    const submitError = new ScannerApiRequestError("a.png 업로드를 확인할 수 없어요", undefined, 400);
    const base = options();
    const requestJson: NonNullable<ResourceUploadSubmissionOptions["requestJson"]> = async <T>(
      input: string,
      init?: RequestInit,
    ) => {
      if (input.endsWith("/submit")) throw submitError;
      return (base.requestJson as NonNullable<ResourceUploadSubmissionOptions["requestJson"]>)<T>(input, init);
    };
    await expect(submitResourceUploadSelection(files, false, options({ requestJson }))).rejects.toBe(submitError);
    expect(reports).toEqual([expect.objectContaining({ stage: "submit", jobUid: "item-job", uploadedFileCount: 2 })]);
  });

  it("marks an unsupported file as an input problem that the real reporter skips", async () => {
    const unsupported = [file("notes.txt", "text/plain", 5)];
    await expect(
      submitResourceUploadSelection(unsupported, false, { ...options(), reportUploadFailure: undefined }),
    ).rejects.toBeInstanceOf(ScannerInputError);
    expect(capture).not.toHaveBeenCalled();
  });
});

describe("student scanner upload stages", () => {
  const image = file("student.png", "image/png", 10);
  const video = file("students.mp4", "video/mp4", 30);

  it("reports each failing branch with its own job kind and stage", async () => {
    const reports: ScannerUploadFailure[] = [];
    const uploadError = new ScannerUploadError("http_status", false, 403);
    const requestJson: NonNullable<StudentUploadSubmissionOptions["requestJson"]> = async <T>(
      input: string,
      init?: RequestInit,
    ) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
      if (input === "/api/ocr/jobs" && body?.jobKind === "student_detail_images_v1") {
        return {
          jobUid: "image-job",
          quota,
          images: [{ imageUid: "image-uid", filename: image.name, uploadUrl: "image-url" }],
        } as T;
      }
      if (input === "/api/ocr/jobs" && body?.jobKind === "student_detail_video_v1") {
        throw new ScannerApiRequestError("영상 업로드 가능 수가 부족해요", quota, 429);
      }
      throw new Error(`unexpected request: ${input}`);
    };

    const result = await submitStudentUploadSelection({ images: [image], video }, false, {
      hashFile: async (candidate) => `${candidate.name}-hash`,
      requestJson,
      uploadFile: async () => {
        throw uploadError;
      },
      reportUploadFailure: (failure) => reports.push(failure),
    });

    expect(result.failures.map(({ kind }) => kind)).toEqual(["images", "video"]);
    expect(reports).toHaveLength(2);
    expect(reports).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          stage: "file_upload",
          jobKind: "student_detail_images_v1",
          jobUid: "image-job",
          files: [image],
          contentTypes: ["image/png"],
          uploadedFileCount: 0,
          failedFileBytes: 10,
          error: uploadError,
        }),
        expect.objectContaining({
          stage: "job_creation",
          jobKind: "student_detail_video_v1",
          jobUid: null,
          files: [video],
          contentTypes: ["video/mp4"],
        }),
      ]),
    );
  });

  it("reports a submit failure for the video branch", async () => {
    const reports: ScannerUploadFailure[] = [];
    const requestJson: NonNullable<StudentUploadSubmissionOptions["requestJson"]> = async <T>(input: string) => {
      if (input === "/api/ocr/jobs") return { jobUid: "video-job", quota, video: { uploadUrl: "video-url" } } as T;
      throw new ScannerApiRequestError("영상 업로드를 확인할 수 없어요", undefined, 400);
    };

    await submitStudentUploadSelection({ images: [], video }, false, {
      hashFile: async () => "hash",
      requestJson,
      uploadFile: async () => undefined,
      reportUploadFailure: (failure) => reports.push(failure),
    });

    expect(reports).toEqual([
      expect.objectContaining({
        stage: "submit",
        jobUid: "video-job",
        uploadedFileCount: 1,
        failedFileBytes: undefined,
      }),
    ]);
  });

  it("reports a hashing failure before the branch creates its job", async () => {
    const reports: ScannerUploadFailure[] = [];
    await submitStudentUploadSelection({ images: [image], video: null }, false, {
      hashFile: async () => {
        throw new Error("파일 정보를 계산하지 못했어요");
      },
      reportUploadFailure: (failure) => reports.push(failure),
    });
    expect(reports).toEqual([expect.objectContaining({ stage: "hashing", jobUid: null })]);
  });
});

describe("submit answered with an expired job", () => {
  const files = [file("a.png", "image/png", 10), file("b.jpg", "image/jpeg", 20)];

  function itemOptions(status: string, reports: ScannerUploadFailure[]): ResourceUploadSubmissionOptions {
    const requestJson: NonNullable<ResourceUploadSubmissionOptions["requestJson"]> = async <T>(input: string) => {
      if (input === "/api/ocr/jobs") {
        return {
          jobUid: "item-job",
          quota,
          images: files.map((candidate, index) => ({
            imageUid: `image-${index}`,
            filename: candidate.name,
            uploadUrl: `url-${index}`,
          })),
        } as T;
      }
      return { uid: "item-job", status, quota } as T;
    };
    return {
      hashFile: async () => "hash",
      requestJson,
      uploadFile: async () => undefined,
      reportUploadFailure: (failure) => reports.push(failure),
    };
  }

  it("reports an item job whose submit came back expired and still returns it to the screen", async () => {
    const reports: ScannerUploadFailure[] = [];
    await expect(submitResourceUploadSelection(files, false, itemOptions("expired", reports))).resolves.toMatchObject({
      uid: "item-job",
      status: "expired",
    });
    expect(reports).toEqual([
      expect.objectContaining({
        stage: "submit",
        jobKind: "item_inventory_images_v1",
        jobUid: "item-job",
        uploadedFileCount: 2,
        submitJobStatus: "expired",
        error: expect.any(ScannerExpiredSubmitError),
      }),
    ]);
    expect(getScannerUploadFailureContext(reports[0])).toMatchObject({
      stage: "submit",
      submitJobStatus: "expired",
      errorName: "ScannerExpiredSubmitError",
      fileCount: 2,
      totalBytes: 30,
    });
  });

  it("does not report a submit that queued the item job", async () => {
    const reports: ScannerUploadFailure[] = [];
    await submitResourceUploadSelection(files, false, itemOptions("queued", reports));
    expect(reports).toEqual([]);
  });

  it("reports expired student image and video submits while keeping both as successful jobs", async () => {
    const image = file("student.png", "image/png", 10);
    const video = file("students.mp4", "video/mp4", 30);
    const reports: ScannerUploadFailure[] = [];
    const requestJson: NonNullable<StudentUploadSubmissionOptions["requestJson"]> = async <T>(
      input: string,
      init?: RequestInit,
    ) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
      if (input === "/api/ocr/jobs" && body?.jobKind === "student_detail_images_v1") {
        return {
          jobUid: "image-job",
          quota,
          images: [{ imageUid: "image-uid", filename: image.name, uploadUrl: "image-url" }],
        } as T;
      }
      if (input === "/api/ocr/jobs") return { jobUid: "video-job", quota, video: { uploadUrl: "video-url" } } as T;
      if (input === "/api/ocr/jobs/image-job/submit") {
        return { uid: "image-job", jobKind: "student_detail_images_v1", status: "expired" } as T;
      }
      return { uid: "video-job", jobKind: "student_detail_video_v1", status: "expired" } as T;
    };

    const result = await submitStudentUploadSelection({ images: [image], video }, false, {
      hashFile: async () => "hash",
      requestJson,
      uploadFile: async () => undefined,
      reportUploadFailure: (failure) => reports.push(failure),
    });

    expect(result.failures).toEqual([]);
    expect(result.successfulJobs.map(({ uid, status }) => [uid, status])).toEqual([
      ["image-job", "expired"],
      ["video-job", "expired"],
    ]);
    expect(reports).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          stage: "submit",
          jobKind: "student_detail_images_v1",
          jobUid: "image-job",
          uploadedFileCount: 1,
          submitJobStatus: "expired",
        }),
        expect.objectContaining({
          stage: "submit",
          jobKind: "student_detail_video_v1",
          jobUid: "video-job",
          files: [video],
          uploadedFileCount: 1,
          submitJobStatus: "expired",
        }),
      ]),
    );
    expect(reports).toHaveLength(2);
  });

  it("does not report student submits that queued their jobs", async () => {
    const reports: ScannerUploadFailure[] = [];
    const requestJson: NonNullable<StudentUploadSubmissionOptions["requestJson"]> = async <T>(input: string) => {
      if (input === "/api/ocr/jobs") return { jobUid: "video-job", quota, video: { uploadUrl: "video-url" } } as T;
      return { uid: "video-job", jobKind: "student_detail_video_v1", status: "queued" } as T;
    };
    await submitStudentUploadSelection({ images: [], video: file("v.mp4", "video/mp4", 5) }, false, {
      hashFile: async () => "hash",
      requestJson,
      uploadFile: async () => undefined,
      reportUploadFailure: (failure) => reports.push(failure),
    });
    expect(reports).toEqual([]);
  });
});
