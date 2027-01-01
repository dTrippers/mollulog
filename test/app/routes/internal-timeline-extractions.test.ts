import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { isAuthorizedOcrMachineRequest } from "~/lib/ocr-machine-auth.server";
import {
  claimExtraction,
  completeExtraction,
  failExtraction,
  releaseExtraction,
  saveExtractionProgress,
} from "~/models/timeline-extraction.server";
import { action as failureAction } from "~/routes/internal.timeline-extractions.v1.$uid.failure";
import { action as progressAction } from "~/routes/internal.timeline-extractions.v1.$uid.progress";
import { action as releaseAction } from "~/routes/internal.timeline-extractions.v1.$uid.release";
import { action as resultAction } from "~/routes/internal.timeline-extractions.v1.$uid.result";
import { action as claimAction } from "~/routes/internal.timeline-extractions.v1.claim";
import { WORKER_FRAME_MAX_LENGTH } from "~/routes/timeline-extractor._components/worker-progress.server";
import { extractionCast, extractionParty } from "../../helpers/timeline-extraction-fixtures";

jest.mock("~/lib/ocr-machine-auth.server", () => ({ isAuthorizedOcrMachineRequest: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({
  getLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));
jest.mock("~/models/timeline-extraction.server", () => ({
  claimExtraction: jest.fn(),
  completeExtraction: jest.fn(),
  failExtraction: jest.fn(),
  releaseExtraction: jest.fn(),
  saveExtractionProgress: jest.fn(),
}));

const casts = [extractionCast()];
const parties = [extractionParty([["s1", 5]])];
const progress = { stage: "ex", ratio: 0.5, scannedSec: 60, durationSec: 240, casts, parties: [] };
const bodies = {
  claim: { workerId: "worker-1" },
  progress: { leaseToken: "lease", progress, frame: "data:image/webp;base64,AAAA" },
  result: { leaseToken: "lease", result: { durationSec: 240, casts, parties } },
  failure: { leaseToken: "lease", errorCode: "no_battle", retry: false },
  release: { leaseToken: "lease" },
};
const actions = {
  claim: claimAction,
  progress: progressAction,
  result: resultAction,
  failure: failureAction,
  release: releaseAction,
};
const writes = {
  progress: saveExtractionProgress,
  result: completeExtraction,
  failure: failExtraction,
  release: releaseExtraction,
};
const names = Object.keys(actions) as (keyof typeof actions)[];

async function post(name: keyof typeof actions, body: unknown, method = "POST") {
  const result = await actions[name]({
    request: new Request("https://mollulog.test/internal", {
      method,
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    context: { cloudflare: { env: {} as Env, ctx: {} as ExecutionContext } },
    params: name === "claim" ? {} : { uid: "ex1" },
  } as never);
  const answer = result as unknown as { data: unknown; init: ResponseInit | null };
  return { status: answer.init?.status ?? 200, data: answer.data };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(isAuthorizedOcrMachineRequest).mockResolvedValue(true);
  jest.mocked(claimExtraction).mockResolvedValue(null);
  for (const write of Object.values(writes)) jest.mocked(write).mockResolvedValue(true);
});

describe("timeline extraction worker routes", () => {
  it.each(names)("%s refuses a request without the worker's token", async (name) => {
    jest.mocked(isAuthorizedOcrMachineRequest).mockResolvedValue(false);
    await expect(post(name, bodies[name])).resolves.toMatchObject({ status: 401 });
    expect(claimExtraction).not.toHaveBeenCalled();
    for (const write of Object.values(writes)) expect(write).not.toHaveBeenCalled();
  });

  it.each(names)("%s refuses a body it cannot read", async (name) => {
    await expect(post(name, "{")).resolves.toMatchObject({ status: 400 });
    await expect(post(name, {})).resolves.toMatchObject({ status: 400 });
  });

  it.each(names)("%s accepts a valid request", async (name) => {
    await expect(post(name, bodies[name])).resolves.toMatchObject({ status: 200 });
  });

  it.each(Object.keys(writes) as (keyof typeof writes)[])("%s answers 409 for a lost lease", async (name) => {
    jest.mocked(writes[name]).mockResolvedValue(false);
    await expect(post(name, bodies[name])).resolves.toMatchObject({ status: 409 });
  });

  it("refuses a frame that is too large or is not a small picture", async () => {
    const prefix = "data:image/jpeg;base64,";
    for (const frame of [
      `${prefix}${"A".repeat(WORKER_FRAME_MAX_LENGTH)}`,
      "data:image/svg+xml;base64,AAAA",
      "https://example.com/frame.jpg",
    ]) {
      await expect(post("progress", { ...bodies.progress, frame })).resolves.toMatchObject({ status: 400 });
    }
    expect(saveExtractionProgress).not.toHaveBeenCalled();

    const largest = `${prefix}${"A".repeat(WORKER_FRAME_MAX_LENGTH - prefix.length)}`;
    await expect(post("progress", { ...bodies.progress, frame: largest })).resolves.toMatchObject({ status: 200 });
  });
});
