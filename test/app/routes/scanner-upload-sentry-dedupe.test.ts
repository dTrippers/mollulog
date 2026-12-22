/** @jest-environment jsdom */
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import * as Sentry from "@sentry/browser";

// Sends reports straight to the real Sentry wrapper instead of the lazily loaded chunk.
jest.mock("~/lib/observability.client", () => {
  const sentry = jest.requireActual<typeof import("~/lib/observability-sentry.client")>(
    "~/lib/observability-sentry.client",
  );
  return { captureClientError: sentry.captureClientErrorWithSentry };
});

import { initializeSentry } from "~/lib/observability-sentry.client";
import {
  reportScannerUploadFailure,
  ScannerApiRequestError,
  ScannerUploadError,
  type ScannerUploadFailure,
} from "~/routes/scanner._components/scanner-client";

const sent: Sentry.Event[] = [];
const originalFetch = globalThis.fetch;

function failure(overrides: Partial<ScannerUploadFailure>): ScannerUploadFailure {
  return {
    stage: "file_upload",
    error: new ScannerUploadError("http_status", false, 403),
    jobKind: "item_inventory_images_v1",
    jobUid: "job-A",
    files: [{ name: "a.png", type: "image/png", size: 10 } as File],
    contentTypes: ["image/png"],
    uploadedFileCount: 0,
    ...overrides,
  };
}

async function report(...failures: ScannerUploadFailure[]) {
  for (const value of failures) reportScannerUploadFailure(value);
  await Sentry.flush(2000);
}

beforeAll(() => {
  globalThis.fetch = jest.fn(async () => ({ status: 200, headers: { get: () => null } }) as unknown as Response);
  initializeSentry({ dsn: "https://public@o0.ingest.sentry.io/1", stage: "test" });
  // Fires only for events that survived every event processor, including Dedupe, and `beforeSend`.
  Sentry.getClient()?.on("beforeSendEvent", (event) => {
    sent.push(event);
  });
});

afterAll(async () => {
  await Sentry.close(2000);
  globalThis.fetch = originalFetch;
});

beforeEach(() => {
  sent.length = 0;
});

describe("scanner upload reports through Sentry's Dedupe", () => {
  it("sends both of two jobs that fail at the same stage back to back", async () => {
    await report(
      failure({ jobUid: "job-A", error: new ScannerUploadError("http_status", false, 403) }),
      failure({ jobUid: "job-B", error: new ScannerUploadError("http_status", true, 503) }),
    );

    expect(sent.map((event) => event.extra?.jobUid)).toEqual(["job-A", "job-B"]);
    expect(sent.map((event) => event.extra?.uploadHttpStatus)).toEqual([403, 503]);
    expect(sent.map((event) => event.fingerprint)).toEqual([
      ["scanner-upload-failure", "file_upload"],
      ["scanner-upload-failure", "file_upload"],
    ]);
  });

  it("sends two failures before job creation as separate attempts", async () => {
    await report(
      failure({ stage: "hashing", jobUid: null, error: new Error("파일 정보를 계산하지 못했어요") }),
      failure({ stage: "hashing", jobUid: null, error: new Error("파일 정보를 계산하지 못했어요") }),
    );

    expect(sent).toHaveLength(2);
    expect(sent.map((event) => event.fingerprint)).toEqual([
      ["scanner-upload-failure", "hashing"],
      ["scanner-upload-failure", "hashing"],
    ]);
  });

  it("still drops an exact repeat of the same job's report, so Dedupe is active in this test", async () => {
    await report(failure({ jobUid: "job-C" }), failure({ jobUid: "job-C" }));

    expect(sent.map((event) => event.extra?.jobUid)).toEqual(["job-C"]);
  });

  it("names the job in the exception value without a filename", async () => {
    await report(
      failure({
        stage: "submit",
        jobUid: "job-D",
        error: new ScannerApiRequestError("a.png 업로드를 확인할 수 없어요", undefined, 400),
      }),
    );

    expect(sent[0].exception?.values?.[0]).toMatchObject({
      type: "ScannerUploadFailure",
      value: "Scanner upload failed at submit (job job-D)",
    });
    expect(JSON.stringify(sent[0])).not.toContain("a.png");
  });
});
