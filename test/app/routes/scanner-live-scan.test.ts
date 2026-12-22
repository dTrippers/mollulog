import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { ScannerApiRequestError } from "~/routes/scanner._components/scanner-client";
import {
  buildLiveProgressEvaluation,
  evaluateLiveScanResult,
  formatLiveScanProgress,
  liveEditableQuantity,
  liveQuantityLabel,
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
  liveStopRetryDelay,
  startLiveCapture,
} from "~/routes/scanner.resource._components/live-scan-session";
import {
  beaconLiveScanStops,
  forgetLiveScanStops,
  unansweredLiveScanStops,
} from "~/routes/scanner.resource._components/live-scan-stops";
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

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function reservations<T extends { method: string; url: string }>(calls: T[]): T[] {
  return calls.filter((call) => call.method === "POST" && call.url.endsWith("/frames"));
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
  putFrame: (url: string, blob: Blob, signal?: AbortSignal) => Promise<void> = jest.fn(async () => undefined),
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
  const notifyJobsChanged = jest.fn();
  const session = new LiveScanSession(
    (snapshot) => snapshots.push(snapshot),
    (next) => quotas.push(next),
    {
      requestJson: server.requestJson as never,
      putFrame,
      setTimeout: timers.setTimeout,
      clearTimeout: timers.clearTimeout,
      notifyJobsChanged,
    },
  );
  return { session, server, timers, snapshots, quotas, putFrame, notifyJobsChanged };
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

describe("screen-share capture", () => {
  it("releases the shared screen when the frame worker cannot start", async () => {
    const track = { stop: jest.fn(), addEventListener: jest.fn() };
    const stream = { getVideoTracks: () => [track], getTracks: () => [track] };
    const scope = globalThis as unknown as Record<string, unknown>;
    const saved = { navigator: scope.navigator, window: scope.window, Worker: scope.Worker };
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { mediaDevices: { getDisplayMedia: async () => stream } },
    });
    scope.window = {
      MediaStreamTrackProcessor: function MediaStreamTrackProcessor() {
        return { readable: {} };
      },
    };
    scope.Worker = function Worker() {
      throw new Error("worker blocked");
    };
    try {
      await expect(
        startLiveCapture({ onFrame: () => undefined, onFrameError: () => undefined, onEnded: () => undefined }),
      ).rejects.toThrow("worker blocked");
      expect(track.stop).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(globalThis, "navigator", { configurable: true, value: saved.navigator });
      scope.window = saved.window;
      scope.Worker = saved.Worker;
    }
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

  it("sends a frame picked while the scan was still being created", async () => {
    const created = deferred<unknown>();
    const { session, server } = createSession({ "POST /api/ocr/jobs": () => created.promise });
    const starting = session.begin();
    // The first screen is picked before the create request answers.
    session.offer({ blob: frameBlob(), sha256: "first" });
    await flush();
    expect(reservations(server.calls)).toHaveLength(0);

    created.resolve({ jobUid: "scan-1", quota });
    await starting;
    await flush();

    expect(reservations(server.calls).map((call) => (call.body as { sha256: string }).sha256)).toEqual(["first"]);
    expect(server.calls.filter((call) => call.url.endsWith("/confirm"))).toHaveLength(1);
  });

  it("drops the frames picked during a start the server refused", async () => {
    const { session, server, snapshots } = createSession({
      "POST /api/ocr/jobs": () => {
        throw new ScannerApiRequestError("최근 7일간 인식에 사용할 수 있는 이미지 한도를 모두 사용했어요", quota, 429);
      },
    });
    const capture = { stop: jest.fn() };
    session.attachCapture(capture);
    session.offer({ blob: frameBlob(), sha256: "first" });

    expect(await session.begin()).toBe(false);
    await flush();

    expect(reservations(server.calls)).toHaveLength(0);
    expect(snapshots.at(-1)).toMatchObject({ state: "failed", picked: 0 });
    expect(capture.stop).toHaveBeenCalledTimes(1);
  });

  it("ends the capture when the image quota stops the scan", async () => {
    const { session } = createSession({
      "POST /api/ocr/jobs/scan-1/frames": () => {
        throw new ScannerApiRequestError("used up", { ...quota, used: 200, remaining: 0 }, 429);
      },
    });
    const capture = { stop: jest.fn() };
    session.attachCapture(capture);
    await session.begin();
    session.offer({ blob: frameBlob(), sha256: "c" });
    await flush();

    expect(capture.stop).toHaveBeenCalledTimes(1);
  });

  it("ends the capture when the scan ends elsewhere", async () => {
    const { session, timers } = createSession({ "GET /api/ocr/jobs/scan-1/frames": () => progress("expired") });
    const capture = { stop: jest.fn() };
    session.attachCapture(capture);
    await session.begin();
    await timers.runAll();

    expect(session.current.state).toBe("done");
    expect(capture.stop).toHaveBeenCalledTimes(1);
  });

  it("stops the scan once it exists when sharing ends during the start", async () => {
    const created = deferred<unknown>();
    const { session, server, timers } = createSession({ "POST /api/ocr/jobs": () => created.promise });
    const capture = { stop: jest.fn() };
    session.attachCapture(capture);
    const starting = session.begin();
    // The browser's own stop button, before the create request answers.
    const stopping = session.stop();
    expect(capture.stop).toHaveBeenCalledTimes(1);

    created.resolve({ jobUid: "scan-1", quota });
    await starting;
    await timers.runAll();
    await stopping;

    expect(server.calls.filter((call) => call.url.endsWith("/stop"))).toHaveLength(1);
    expect(session.current.state).toBe("finishing");
  });

  it("stops the scan with what it has when the capture cannot encode frames", async () => {
    const { session, server } = createSession({});
    await session.begin();
    session.frameFailed();
    session.frameFailed();
    expect(server.calls.some((call) => call.url.endsWith("/stop"))).toBe(false);
    session.frameFailed();
    await flush();

    expect(server.calls.some((call) => call.url.endsWith("/stop"))).toBe(true);
    expect(session.current.error).toBe("화면 공유로 아이템을 인식하지 못했어요. 잠시 후 다시 시도해 주세요.");
  });

  it("sends a stop again when it did not get through", async () => {
    let stops = 0;
    const { session, server, timers } = createSession({
      "POST /api/ocr/jobs/scan-1/stop": () => {
        stops += 1;
        if (stops === 1) throw new Error("network");
        return { status: "processing", progress: progress("processing").progress };
      },
    });
    await session.begin();
    const stopping = session.stop();
    await flush();
    await timers.runAll();
    await stopping;

    expect(server.calls.filter((call) => call.url.endsWith("/stop"))).toHaveLength(2);
    expect(session.current.state).toBe("finishing");
  });

  it("shows the scan failed after the stop did not get through three times", async () => {
    const { session, server, timers } = createSession({
      "POST /api/ocr/jobs/scan-1/stop": () => {
        throw new Error("network");
      },
    });
    await session.begin();
    const stopping = session.stop();
    for (let i = 0; i < 2; i += 1) {
      await flush();
      await timers.runAll();
    }
    await stopping;

    expect(server.calls.filter((call) => call.url.endsWith("/stop"))).toHaveLength(3);
    expect(session.current.state).toBe("failed");
  });

  describe("a stop that is not answered", () => {
    beforeEach(() => forgetLiveScanStops());

    function stopServer(answers: Array<() => unknown>) {
      let stops = 0;
      return {
        "POST /api/ocr/jobs/scan-1/stop": () => {
          const answer = answers[Math.min(stops, answers.length - 1)];
          stops += 1;
          return answer();
        },
      };
    }
    const network = () => {
      throw new TypeError("Failed to fetch");
    };
    const unavailable = () => {
      throw new ScannerApiRequestError("요청을 처리하지 못했어요", undefined, 503);
    };
    const accepted = () => ({ status: "processing", progress: progress("processing").progress });

    it("holds a scan from its start until its stop is answered", async () => {
      const { session, timers } = createSession({});
      await session.begin();
      expect(unansweredLiveScanStops()).toEqual(["scan-1"]);
      const stopping = session.stop();
      await flush();
      await timers.runAll();
      await stopping;
      expect(unansweredLiveScanStops()).toEqual([]);
    });

    it("keeps retrying after the page shows the scan failed, and beacons it on leaving until it is answered", async () => {
      const sendBeacon = jest.fn((_url: string) => true);
      Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: sendBeacon });
      const { session, server, timers } = createSession(
        stopServer([network, unavailable, network, unavailable, network, accepted]),
      );
      await session.begin();
      const stopping = session.stop();
      for (let i = 0; i < 2; i += 1) {
        await flush();
        await timers.runAll();
      }
      await stopping;
      // What the page shows today after three failed stops.
      expect(session.current.state).toBe("failed");
      expect(session.current.error).toBe("화면 공유로 아이템을 인식하지 못했어요. 잠시 후 다시 시도해 주세요.");
      session.dispose();
      expect(unansweredLiveScanStops()).toEqual(["scan-1"]);

      // What the document's pagehide listener sends.
      beaconLiveScanStops();
      expect(sendBeacon).toHaveBeenCalledWith("/api/ocr/jobs/scan-1/stop");

      // Retried in the background, past the three attempts, until the server answers.
      for (let i = 0; i < 3; i += 1) await timers.runAll();
      expect(server.calls.filter((call) => call.url.endsWith("/stop"))).toHaveLength(6);
      expect(unansweredLiveScanStops()).toEqual([]);
      expect(session.current.state).toBe("failed");
    });

    it("refreshes the recent jobs and the quota when a stop retried in the background gets through", async () => {
      const returned = { ...quota, used: 3, remaining: 197 };
      const { session, timers, quotas, snapshots, notifyJobsChanged } = createSession(
        stopServer([network, network, network, () => ({ ...accepted(), quota: returned })]),
      );
      await session.begin();
      const stopping = session.stop();
      for (let i = 0; i < 2; i += 1) {
        await flush();
        await timers.runAll();
      }
      await stopping;
      session.dispose();
      const shown = snapshots.length;
      expect(notifyJobsChanged).not.toHaveBeenCalled();

      await timers.runAll();

      expect(notifyJobsChanged).toHaveBeenCalledTimes(1);
      expect(quotas.at(-1)).toEqual(returned);
      // The page keeps what it shows: no new state, and the scan is not opened.
      expect(snapshots).toHaveLength(shown);
      expect(session.current.state).toBe("failed");
    });

    it("lets a scan go when its stop is answered with an error", async () => {
      const { session, server, timers } = createSession(
        stopServer([
          () => {
            throw new ScannerApiRequestError("인식 작업을 찾을 수 없어요", undefined, 404);
          },
        ]),
      );
      await session.begin();
      await session.stop();
      await timers.runAll();
      expect(server.calls.filter((call) => call.url.endsWith("/stop"))).toHaveLength(1);
      expect(unansweredLiveScanStops()).toEqual([]);
      expect(session.current.state).toBe("failed");
    });

    it("waits longer between retries, up to about 30 s", () => {
      expect([1, 2, 3, 4, 5, 6, 7].map(liveStopRetryDelay)).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000]);
    });
  });

  it("sends the stop after waiting a bounded time for an upload that never answers, and aborts the upload", async () => {
    const signals: AbortSignal[] = [];
    const putFrame = jest.fn(
      (_url: string, _blob: Blob, signal?: AbortSignal) =>
        new Promise<void>((_resolve, reject) => {
          if (signal) signals.push(signal);
          signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const { session, server, timers } = createSession({}, putFrame);
    await session.begin();
    session.offer({ blob: frameBlob(), sha256: "a" });
    await flush();
    expect(putFrame).toHaveBeenCalledTimes(1);

    const stopping = session.stop();
    await flush();
    expect(server.calls.some((call) => call.url.endsWith("/stop"))).toBe(false);

    // The wait for frames still being sent runs out.
    await timers.runAll();
    await stopping;

    expect(signals[0]?.aborted).toBe(true);
    expect(putFrame).toHaveBeenCalledTimes(1);
    expect(server.calls.filter((call) => call.url.endsWith("/stop"))).toHaveLength(1);
    expect(server.calls.some((call) => call.url.endsWith("/confirm"))).toBe(false);
    expect(session.current.state).toBe("finishing");
  });

  it("sends a frame again once the poll reports that its recognition failed", async () => {
    let failed = false;
    const { session, server, timers } = createSession({
      "GET /api/ocr/jobs/scan-1/frames": () => ({
        ...progress("capturing"),
        images: [{ uid: "frame-a", filename: "frame-0001.webp", status: failed ? "failed" : "queued" }],
      }),
    });
    await session.begin();
    session.offer({ blob: frameBlob(), sha256: "a" });
    await flush();
    await timers.runAll();
    session.offer({ blob: frameBlob(), sha256: "a" });
    await flush();
    expect(reservations(server.calls)).toHaveLength(1);

    failed = true;
    await timers.runAll();
    session.offer({ blob: frameBlob(), sha256: "a" });
    await flush();

    expect(reservations(server.calls)).toHaveLength(2);
  });

  it("sends the uploading and the queued frame before the server stop when the page is left", async () => {
    const upload = deferred<void>();
    const putFrame = jest.fn<(url: string, blob: Blob) => Promise<void>>();
    putFrame.mockReturnValueOnce(upload.promise).mockResolvedValue(undefined);
    const { session, server } = createSession({}, putFrame);
    // Wired as the page wires it: any end of the capture stops the scan.
    const capture = { stop: jest.fn(() => void session.stop()) };
    session.attachCapture(capture);
    await session.begin();
    session.offer({ blob: frameBlob(), sha256: "uploading" });
    await flush();
    session.offer({ blob: frameBlob(), sha256: "queued" });
    await flush();

    // The page's cleanup when it is left.
    const left = session.stop().finally(() => session.dispose());
    await flush();
    expect(server.calls.some((call) => call.url.endsWith("/stop"))).toBe(false);
    upload.resolve();
    await left;

    const sent = server.calls
      .filter((call) => call.method === "POST" && call.url !== "/api/ocr/jobs")
      .map((call) => (call.url.endsWith("/stop") ? "stop" : call.url.endsWith("/confirm") ? "confirm" : "reserve"));
    expect(sent).toEqual(["reserve", "confirm", "reserve", "confirm", "stop"]);
    expect(reservations(server.calls).map((call) => (call.body as { sha256: string }).sha256)).toEqual([
      "uploading",
      "queued",
    ]);
    expect(capture.stop).toHaveBeenCalledTimes(1);
  });

  it("sends a frame again when the poll reports its failure before the confirm answers", async () => {
    const confirmed = deferred<unknown>();
    let confirms = 0;
    const { session, server, timers } = createSession({
      "POST /api/ocr/jobs/scan-1/frames/": () => {
        confirms += 1;
        return confirms === 1 ? confirmed.promise : { imageUid: "frame", status: "queued" };
      },
      "GET /api/ocr/jobs/scan-1/frames": () => ({
        ...progress("capturing"),
        images: [{ uid: "frame-a", filename: "frame-0001.webp", status: "failed" }],
      }),
    });
    await session.begin();
    session.offer({ blob: frameBlob(), sha256: "a" });
    await flush();
    // The poll sees the failure while the confirm request is still waiting for its answer.
    await timers.runAll();
    confirmed.resolve({ imageUid: "frame-a", status: "queued" });
    await flush();

    session.offer({ blob: frameBlob(), sha256: "a" });
    await flush();

    expect(reservations(server.calls)).toHaveLength(2);
  });

  it("stops taking frames right after a reservation used the last image of the quota", async () => {
    const capture = { stop: jest.fn() };
    const { session, server, snapshots } = createSession({
      "POST /api/ocr/jobs/scan-1/frames": () => ({
        frame: { imageUid: "frame-last", status: "pending_upload", uploadUrl: "https://r2.test/put" },
        quota: { ...quota, used: 200, remaining: 0 },
      }),
    });
    session.attachCapture(capture);
    await session.begin();
    session.offer({ blob: frameBlob(), sha256: "last" });
    await flush();
    session.offer({ blob: frameBlob(), sha256: "next" });
    await flush();

    expect(reservations(server.calls)).toHaveLength(1);
    expect(server.calls.filter((call) => call.url.endsWith("/confirm"))).toHaveLength(1);
    expect(server.calls.some((call) => call.url.endsWith("/stop"))).toBe(true);
    expect(capture.stop).toHaveBeenCalledTimes(1);
    expect(snapshots.at(-1)?.limitMessage).toBe("최근 7일간 인식에 사용할 수 있는 이미지 한도를 모두 사용했어요");
    expect(snapshots.at(-1)?.picked).toBe(1);
  });

  it("ends the scan with the failure message once three frames in a row could not be sent", async () => {
    const putFrame = jest.fn<(url: string, blob: Blob) => Promise<void>>(async () => {
      throw new TypeError("Failed to fetch");
    });
    const { session, server } = createSession(
      {
        "POST /api/ocr/jobs/scan-1/stop": () => ({ status: "cancelled", progress: progress("cancelled").progress }),
      },
      putFrame,
    );
    const capture = { stop: jest.fn() };
    session.attachCapture(capture);
    await session.begin();
    session.offer({ blob: frameBlob(), sha256: "a" });
    await flush();
    session.offer({ blob: frameBlob(), sha256: "b" });
    await flush();
    expect(server.calls.some((call) => call.url.endsWith("/stop"))).toBe(false);
    expect(session.current.error).toBeNull();

    session.offer({ blob: frameBlob(), sha256: "c" });
    await flush();

    expect(putFrame).toHaveBeenCalledTimes(9);
    expect(server.calls.filter((call) => call.url.endsWith("/confirm"))).toHaveLength(0);
    expect(server.calls.filter((call) => call.url.endsWith("/stop"))).toHaveLength(1);
    expect(capture.stop).toHaveBeenCalledTimes(1);
    expect(session.current).toMatchObject({
      state: "done",
      jobStatus: "cancelled",
      error: "화면 공유로 아이템을 인식하지 못했어요. 잠시 후 다시 시도해 주세요.",
    });
  });

  it("counts frames that could not be sent again from zero after a frame was sent", async () => {
    const putFrame = jest.fn<(url: string, blob: Blob) => Promise<void>>(async (url) => {
      if (!url.endsWith("/sent")) throw new TypeError("Failed to fetch");
    });
    const { session, server } = createSession(
      {
        "POST /api/ocr/jobs/scan-1/frames": (_url, init) => {
          const { sha256 } = JSON.parse(String(init?.body));
          return {
            frame: { imageUid: `frame-${sha256}`, status: "pending_upload", uploadUrl: `https://r2.test/${sha256}` },
            quota,
          };
        },
      },
      putFrame,
    );
    await session.begin();
    for (const sha256 of ["lost-1", "lost-2", "sent", "lost-3", "lost-4"]) {
      session.offer({ blob: frameBlob(), sha256 });
      await flush();
    }
    expect(server.calls.some((call) => call.url.endsWith("/stop"))).toBe(false);
    expect(session.current.error).toBeNull();

    session.offer({ blob: frameBlob(), sha256: "lost-5" });
    await flush();

    expect(server.calls.filter((call) => call.url.endsWith("/confirm"))).toHaveLength(1);
    expect(server.calls.some((call) => call.url.endsWith("/stop"))).toBe(true);
    expect(session.current.error).toBe("화면 공유로 아이템을 인식하지 못했어요. 잠시 후 다시 시도해 주세요.");
  });

  it("stays ended when the stop answers after the poll already saw the scan cancelled", async () => {
    const stopped = deferred<unknown>();
    let status = "capturing";
    const { session, timers, snapshots } = createSession({
      "POST /api/ocr/jobs/scan-1/stop": () => stopped.promise,
      "GET /api/ocr/jobs/scan-1/frames": () => progress(status),
    });
    await session.begin();
    await timers.runAll();
    const stopping = session.stop();
    await flush();
    expect(session.current.state).toBe("stopping");

    // The server has cancelled the scan; the poll sees it before the stop request answers.
    status = "cancelled";
    await timers.runAll();
    expect(session.current).toMatchObject({ state: "done", jobStatus: "cancelled" });
    const notified = snapshots.length;

    stopped.resolve({ status: "cancelled", progress: progress("cancelled").progress });
    await stopping;
    await timers.runAll();

    expect(snapshots).toHaveLength(notified);
    expect(session.current).toMatchObject({ state: "done", jobStatus: "cancelled" });
  });

  it("formats the progress counts", () => {
    expect(formatLiveScanProgress({ picked: 5, recognized: 3, waiting: 2 })).toBe(
      "캡처 5장 · 처리 완료 3장 · 처리 중 2장",
    );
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

  it("decides an undecided UID with the picked reading on every frame cell it is applied through", () => {
    const { evaluation, patches } = evaluateLiveScanResult(cells, {}, { "200": 1 }, current);

    expect(evaluation.unresolvedUids).toEqual([]);
    expect(evaluation.changedEntries.find(({ itemUid }) => itemUid === "200")?.quantity).toBe(1);
    expect(patches).toEqual([{ imageUid: "frame-3", position: 0, quantity: 1 }]);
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

  it("applies the recognized quantity of a decided item whose input was cleared, and shows it again", () => {
    const { evaluation, patches } = evaluateLiveScanResult(cells, { "100": "" }, {}, current);

    expect(evaluation.changedEntries.find(({ itemUid }) => itemUid === "100")?.quantity).toBe(5);
    expect(patches).toEqual([]);
    expect(liveEditableQuantity(5, "")).toBe(5);
    expect(liveEditableQuantity(5, "8")).toBe(8);
    expect(liveQuantityLabel("활동 보고서", liveEditableQuantity(5, ""))).toBe("활동 보고서 수량 5개");
  });

  it("keeps an unread item with an empty input out of 반영, and names it without a quantity", () => {
    const { evaluation } = evaluateLiveScanResult(cells, { "300": "" }, {}, current);

    expect(evaluation.unreadUids).toEqual(["300"]);
    expect(evaluation.changedEntries.some(({ itemUid }) => itemUid === "300")).toBe(false);
    expect(liveQuantityLabel("활동 보고서", null)).toBe("활동 보고서 수량");
  });

  it("accepts a UID read in only one frame", () => {
    const { evaluation } = evaluateLiveScanResult([reviewCell(0, "frame-1", "100", 4)], {}, {}, { "100": 0 });

    expect(evaluation.changedEntries.map(({ itemUid, quantity }) => [itemUid, quantity])).toEqual([["100", 4]]);
  });
});
