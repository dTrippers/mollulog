import { describe, expect, it, jest } from "@jest/globals";
import { ScannerApiRequestError } from "~/routes/scanner._components/scanner-client";
import {
  buildLiveProgressEvaluation,
  evaluateLiveScanResult,
  formatLiveScanProgress,
} from "~/routes/scanner.resource._components/LiveScan";
import {
  analyzeLiveFrame,
  DEFAULT_LIVE_FRAME_PICKER_CONFIG,
  LiveFramePicker,
} from "~/routes/scanner.resource._components/live-frame-picker";
import {
  isLiveScanSupported,
  type LiveFrameCells,
  LiveScanSession,
  type LiveScanSnapshot,
} from "~/routes/scanner.resource._components/live-scan-session";
import type { ReviewCell } from "~/routes/scanner.resource._components/resource-cell-review";

const quota = { limit: 200, used: 0, remaining: 200, windowDays: 7, nextAvailableAt: null };

function frameBlob(): Blob {
  return new Blob([new Uint8Array([1, 2, 3])], { type: "image/webp" });
}

type Route = (url: string, init?: RequestInit) => unknown;

/** A scan server: each request is answered by the first route whose key the request matches. */
function fakeServer(routes: Record<string, Route>) {
  const calls: Array<{ method: string; url: string; body: unknown }> = [];
  const requestJson = jest.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : null });
    const key = Object.keys(routes).find((candidate) => {
      const [routeMethod, path] = candidate.split(" ");
      return routeMethod === method && url.includes(path);
    });
    if (!key) throw new Error(`unexpected request ${method} ${url}`);
    return routes[key](url, init);
  });
  return { calls, requestJson };
}

/** Timers that run only when the test advances them. */
function manualTimers() {
  let pending: Array<{ callback: () => void; handle: number }> = [];
  let next = 1;
  return {
    setTimeout: (callback: () => void) => {
      const handle = next++;
      pending.push({ callback, handle });
      return handle;
    },
    clearTimeout: (handle: unknown) => {
      pending = pending.filter((timer) => timer.handle !== handle);
    },
    async runAll() {
      const due = pending;
      pending = [];
      for (const timer of due) timer.callback();
      await flush();
    },
  };
}

async function flush() {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

function progress(status: string, frames: Array<LiveFrameCells & { cursor: number }> = [], done = 0) {
  return {
    uid: "scan-1",
    status,
    generation: 1,
    progress: { completed: done, failed: 0, total: done },
    frames,
    resources: {},
    cursor: frames.at(-1)?.cursor ?? 0,
  };
}

function createSession(
  routes: Record<string, Route>,
  putFrame: (url: string, blob: Blob) => Promise<void> = jest.fn(async () => undefined),
) {
  const server = fakeServer({
    "POST /api/ocr/jobs/scan-1/frames/": () => ({ imageUid: "frame", status: "queued" }),
    "POST /api/ocr/jobs/scan-1/stop": () => ({ status: "processing", progress: progress("processing").progress }),
    "GET /api/ocr/jobs/scan-1/frames": () => progress("capturing"),
    "POST /api/ocr/jobs/scan-1/frames": (_url, init) => {
      const { sha256 } = JSON.parse(String(init?.body));
      return {
        frame: { imageUid: `frame-${sha256}`, status: "pending_upload", uploadUrl: "https://r2.test/put" },
        quota,
      };
    },
    "POST /api/ocr/jobs": () => ({ jobUid: "scan-1", quota }),
    ...routes,
  });
  const timers = manualTimers();
  const snapshots: LiveScanSnapshot[] = [];
  const quotas: unknown[] = [];
  const session = new LiveScanSession(
    (snapshot) => snapshots.push(snapshot),
    (next) => quotas.push(next),
    {
      requestJson: server.requestJson as never,
      putFrame,
      setTimeout: timers.setTimeout,
      clearTimeout: timers.clearTimeout,
    },
  );
  return { session, server, timers, snapshots, quotas, putFrame };
}

describe("screen-share frame picker", () => {
  const still = { diff: 0.1, black: false };
  const moving = { diff: 5, black: false };

  it("picks a screen once it has stayed still for 250 ms after moving", () => {
    const picker = new LiveFramePicker();
    expect(picker.offer(moving, 1000)).toBe(false);
    expect(picker.offer(still, 1100)).toBe(false);
    expect(picker.offer(still, 1300)).toBe(false);
    expect(picker.offer(still, 1350)).toBe(true);
    // The same still screen is not picked again.
    expect(picker.offer(still, 2000)).toBe(false);
  });

  it("waits for movement before the next pick and keeps 300 ms between picks", () => {
    const picker = new LiveFramePicker({ ...DEFAULT_LIVE_FRAME_PICKER_CONFIG, stableMs: 0 });
    expect(picker.offer(moving, 1000)).toBe(false);
    expect(picker.offer(still, 1010)).toBe(true);
    expect(picker.offer(moving, 1020)).toBe(false);
    expect(picker.offer(still, 1100)).toBe(false);
    expect(picker.offer(still, 1310)).toBe(true);
  });

  it("ignores black frames and small changes between the thresholds", () => {
    const picker = new LiveFramePicker();
    picker.offer(moving, 0);
    expect(picker.offer({ diff: 0.1, black: true }, 1000)).toBe(false);
    expect(picker.offer({ diff: 1.0, black: false }, 1000)).toBe(false);
    expect(picker.offer(still, 1100)).toBe(false);
    expect(picker.offer(still, 1350)).toBe(true);
  });

  it("measures the mean luma difference and marks a black frame", () => {
    const white = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255]);
    const black = new Uint8ClampedArray(8);
    const first = analyzeLiveFrame(white, 2, null);
    expect(first.diff).toBe(Number.POSITIVE_INFINITY);
    expect(first.black).toBe(false);
    const second = analyzeLiveFrame(black, 2, first.luma);
    expect(second.diff).toBeCloseTo(255, 0);
    expect(second.black).toBe(true);
  });
});

describe("screen-share support", () => {
  const supported = {
    navigator: { mediaDevices: { getDisplayMedia: () => undefined } },
    MediaStreamTrackProcessor: function MediaStreamTrackProcessor() {},
    Worker: function Worker() {},
    OffscreenCanvas: function OffscreenCanvas() {},
    crypto: { subtle: {} },
  };

  it("offers the entry only where screen capture and the frame reader are available", () => {
    expect(isLiveScanSupported(supported)).toBe(true);
    expect(isLiveScanSupported({ ...supported, MediaStreamTrackProcessor: undefined })).toBe(false);
    expect(isLiveScanSupported({ ...supported, navigator: { mediaDevices: {} } })).toBe(false);
    expect(isLiveScanSupported({ ...supported, OffscreenCanvas: undefined })).toBe(false);
    expect(isLiveScanSupported(undefined)).toBe(false);
  });
});

describe("screen-share session", () => {
  it("does not send a frame identical to one already sent", async () => {
    const { session, server, snapshots } = createSession({});
    await session.begin();
    session.offer({ blob: frameBlob(), sha256: "a" });
    session.offer({ blob: frameBlob(), sha256: "a" });
    await flush();
    session.offer({ blob: frameBlob(), sha256: "a" });
    await flush();

    const reservations = server.calls.filter((call) => call.method === "POST" && call.url.endsWith("/frames"));
    expect(reservations).toHaveLength(1);
    expect(snapshots.at(-1)?.picked).toBe(1);
  });

  it("retries a frame whose upload failed and confirms it once uploaded", async () => {
    const putFrame = jest
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValue(undefined);
    const { session, server } = createSession({}, putFrame);
    await session.begin();
    session.offer({ blob: frameBlob(), sha256: "b" });
    await flush();

    expect(putFrame).toHaveBeenCalledTimes(2);
    expect(server.calls.filter((call) => call.url.endsWith("/confirm"))).toHaveLength(1);
  });

  it("stops taking frames and stops the scan when the image quota runs out", async () => {
    const message = "최근 7일 동안 업로드할 수 있는 이미지를 모두 사용했어요";
    const { session, server, snapshots } = createSession({
      "POST /api/ocr/jobs/scan-1/frames": () => {
        throw new ScannerApiRequestError(message, { ...quota, used: 200, remaining: 0 }, 429);
      },
    });
    await session.begin();
    session.offer({ blob: frameBlob(), sha256: "c" });
    await flush();
    session.offer({ blob: frameBlob(), sha256: "d" });
    await flush();

    const last = snapshots.at(-1);
    expect(last?.limitMessage).toBe(message);
    expect(last?.picked).toBe(0);
    expect(server.calls.filter((call) => call.url.endsWith("/frames") && call.method === "POST")).toHaveLength(1);
    expect(server.calls.some((call) => call.url.endsWith("/stop"))).toBe(true);
  });

  it("after a stop, waits for the final result before it is done", async () => {
    let status = "capturing";
    const { session, timers, snapshots } = createSession({
      "GET /api/ocr/jobs/scan-1/frames": () => progress(status),
    });
    await session.begin();
    await timers.runAll();
    await session.stop();
    expect(snapshots.at(-1)?.state).toBe("finishing");

    status = "finalizing";
    await timers.runAll();
    expect(snapshots.at(-1)?.state).toBe("finishing");

    status = "review_ready";
    await timers.runAll();
    expect(snapshots.at(-1)?.state).toBe("done");
  });

  it("adds each polled frame result once, in cursor order", async () => {
    const cells = [
      {
        position: 0,
        imageContentKey: "k1",
        status: "recognized" as const,
        itemUid: "100",
        quantity: 5,
        quantityExact: true,
        quantityKnown: true,
      },
    ];
    let served = false;
    const { session, timers, snapshots, server } = createSession({
      "GET /api/ocr/jobs/scan-1/frames": () => {
        if (served) return progress("capturing", [], 1);
        served = true;
        return progress("capturing", [{ cursor: 3, imageUid: "frame-1", cells }], 1);
      },
    });
    await session.begin();
    await timers.runAll();
    await timers.runAll();

    expect(snapshots.at(-1)?.frames).toEqual([{ imageUid: "frame-1", cells }]);
    const polls = server.calls.filter((call) => call.method === "GET").map((call) => call.url);
    expect(polls).toEqual(["/api/ocr/jobs/scan-1/frames?after=0", "/api/ocr/jobs/scan-1/frames?after=3"]);
  });

  it("formats the progress counts", () => {
    expect(formatLiveScanProgress({ picked: 5, recognized: 3, waiting: 2 })).toBe("선택 5 · 인식 3 · 대기 2");
  });
});

function frameCell(
  itemUid: string | null,
  quantity: number | null,
  contentKey: string,
): LiveFrameCells["cells"][number] {
  return {
    position: 0,
    imageContentKey: contentKey,
    status: itemUid ? "recognized" : "unrecognized",
    itemUid,
    quantity,
    quantityExact: quantity !== null,
    quantityKnown: quantity !== null,
  };
}

describe("screen-share progress list", () => {
  it("shows a UID once the frames so far decide it, by the server's majority rule", () => {
    const evaluation = buildLiveProgressEvaluation({
      frames: [
        { imageUid: "f1", cells: [frameCell("100", 5, "k1")] },
        { imageUid: "f2", cells: [frameCell("100", 5, "k2")] },
        { imageUid: "f3", cells: [frameCell("200", 1, "k3")] },
        { imageUid: "f4", cells: [frameCell("200", 2, "k4")] },
      ],
      resources: { "100": {}, "200": {} } as never,
    });

    expect(evaluation.safeEntries.map(({ itemUid, quantity }) => [itemUid, quantity])).toEqual([["100", 5]]);
    expect(evaluation.unresolvedUids.map(({ itemUid }) => itemUid)).toEqual(["200"]);
  });
});

function reviewCell(imageIndex: number, imageUid: string, itemUid: string, quantity: number | null): ReviewCell {
  return {
    imageIndex,
    position: 0,
    imageUid,
    filename: `${imageUid}.webp`,
    imageContentKey: imageUid,
    width: 100,
    height: 100,
    bbox: null,
    status: "recognized",
    itemUid,
    resource: { uid: itemUid, name: itemUid, rarity: 1 },
    currentQuantity: 0,
    quantity,
    quantityExact: quantity !== null,
    quantityKnown: quantity !== null,
    candidates: [],
    reasons: [],
  } as ReviewCell;
}

describe("screen-share result", () => {
  const cells = [
    reviewCell(0, "frame-1", "100", 5),
    reviewCell(1, "frame-2", "100", 5),
    reviewCell(2, "frame-3", "200", 1),
    reviewCell(3, "frame-4", "200", 2),
    reviewCell(4, "frame-5", "300", null),
  ];
  const current = { "100": 0, "200": 0, "300": 0 };

  it("applies decided UIDs and leaves undecided and unread UIDs out until the user settles them", () => {
    const { base, evaluation, patches } = evaluateLiveScanResult(cells, {}, {}, current);

    expect(base.safeEntries.map(({ itemUid }) => itemUid)).toEqual(["100"]);
    expect(base.unresolvedUids).toEqual([
      expect.objectContaining({
        itemUid: "200",
        readings: [
          { quantity: 1, images: 1 },
          { quantity: 2, images: 1 },
        ],
      }),
    ]);
    expect(base.unreadUids).toEqual(["300"]);
    expect(evaluation.changedEntries.map(({ itemUid }) => itemUid)).toEqual(["100"]);
    expect(patches).toEqual([]);
  });

  it("applies a picked reading and a typed quantity, addressed by image UID", () => {
    const { evaluation, patches } = evaluateLiveScanResult(cells, { "300": "7" }, { "200": 2 }, current);

    expect(evaluation.changedEntries.map(({ itemUid, quantity }) => [itemUid, quantity])).toEqual([
      ["100", 5],
      ["200", 2],
      ["300", 7],
    ]);
    expect(patches).toEqual(
      expect.arrayContaining([
        { imageUid: "frame-3", position: 0, quantity: 2 },
        { imageUid: "frame-5", position: 0, quantity: 7 },
      ]),
    );
    expect(patches.every((patch) => !("imageIndex" in patch))).toBe(true);
  });

  it("applies an edited quantity of a decided UID", () => {
    const { evaluation, patches } = evaluateLiveScanResult(cells, { "100": "9" }, {}, current);

    expect(evaluation.changedEntries.find(({ itemUid }) => itemUid === "100")?.quantity).toBe(9);
    expect(patches).toEqual([{ imageUid: "frame-1", position: 0, quantity: 9 }]);
  });

  it("does not apply an unread UID whose input is empty or invalid", () => {
    for (const typed of ["", "-1", "1.5"]) {
      const { evaluation } = evaluateLiveScanResult(cells, { "300": typed }, {}, current);
      expect(evaluation.changedEntries.some(({ itemUid }) => itemUid === "300")).toBe(false);
    }
  });

  it("accepts a UID read in only one frame", () => {
    const { evaluation } = evaluateLiveScanResult([reviewCell(0, "frame-1", "100", 4)], {}, {}, { "100": 0 });

    expect(evaluation.changedEntries.map(({ itemUid, quantity }) => [itemUid, quantity])).toEqual([["100", 4]]);
  });
});
