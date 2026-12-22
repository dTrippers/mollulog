import { OCR_LIVE_FRAME_CONTENT_TYPE } from "~/domain/ocr";
import type { OcrInventoryReviewCell } from "~/domain/ocr-inventory-review";
import type { ResourceTypeEnum } from "~/graphql/graphql";
import { requestScannerJson, ScannerApiRequestError } from "../scanner._components/scanner-client";
import { notifyScannerJobsChanged } from "../scanner._components/scanner-jobs-events";
import type { ScannerUploadQuota } from "../scanner._components/UploadQuotaMeter";
import type { LiveCaptureWorkerMessage, LiveCaptureWorkerRequest } from "./live-capture.worker";
import type { LiveCaptureGuideState } from "./live-guide";
import { holdLiveScanStop, liveScanStopUrl, releaseLiveScanStop } from "./live-scan-stops";

/** A frame the worker picked and encoded. */
export type LivePickedFrame = { blob: Blob; sha256: string };

export type LiveFrameCells = {
  imageUid: string;
  cells: Array<
    Pick<
      OcrInventoryReviewCell,
      "position" | "imageContentKey" | "status" | "itemUid" | "quantity" | "quantityExact" | "quantityKnown"
    >
  >;
};

export type LiveResourceSummary = { assetUid: string; resourceType: ResourceTypeEnum; name: string; rarity: number };

type LiveProgressResponse = {
  uid: string;
  status: string;
  generation: number;
  progress: { completed: number; failed: number; total: number };
  frames: Array<LiveFrameCells & { cursor: number }>;
  images?: Array<{ uid: string; status: string }>;
  resources: Record<string, LiveResourceSummary>;
  cursor: number;
};

export type LiveScanState = "starting" | "capturing" | "stopping" | "finishing" | "done" | "failed";

export type LiveScanSnapshot = {
  state: LiveScanState;
  jobUid: string | null;
  /** Distinct frames taken from the shared screen (a repeat of a frame already sent is not counted again). */
  picked: number;
  /** Frames whose recognition ended (recognized or failed on the server). */
  recognized: number;
  /** Frames taken but not recognized yet: uploading, queued or being recognized. */
  waiting: number;
  frames: LiveFrameCells[];
  resources: Record<string, LiveResourceSummary>;
  /** Set when frames stopped being taken because the image quota or the job size ran out. */
  limitMessage: string | null;
  error: string | null;
  jobStatus: string | null;
};

export const LIVE_SCAN_POLL_INTERVAL_MS = 1000;
const LIVE_SCAN_POLL_RETRY_MS = 2000;
const LIVE_FRAME_ATTEMPTS = 3;
const TERMINAL_STATUSES = new Set(["review_ready", "failed", "cancelled", "expired"]);

type LiveScanDeps = {
  requestJson: typeof requestScannerJson;
  putFrame: (url: string, blob: Blob, signal?: AbortSignal) => Promise<void>;
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  /** Tells the recent jobs on the page, if any, to read the jobs again. */
  notifyJobsChanged: () => void;
};

const defaultDeps: LiveScanDeps = {
  requestJson: requestScannerJson,
  putFrame: async (url, blob, signal) => {
    const response = await fetch(url, {
      method: "PUT",
      body: blob,
      headers: { "content-type": OCR_LIVE_FRAME_CONTENT_TYPE },
      signal,
    });
    if (!response.ok) throw new Error(`frame upload failed: ${response.status}`);
  },
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (handle) => window.clearTimeout(handle as number),
  notifyJobsChanged: () => notifyScannerJobsChanged(),
};

/**
 * Whether this browser has what the screen-share capture uses: screen capture, a frame reader whose stream can be
 * handed to a worker, and WebP encoding with SHA-256 inside the worker.
 */
export function isLiveScanSupported(scope: unknown = typeof window === "undefined" ? undefined : window): boolean {
  if (!scope || typeof scope !== "object") return false;
  const candidate = scope as {
    navigator?: { mediaDevices?: { getDisplayMedia?: unknown } };
    MediaStreamTrackProcessor?: unknown;
    Worker?: unknown;
    OffscreenCanvas?: unknown;
    crypto?: { subtle?: unknown };
  };
  return (
    typeof candidate.navigator?.mediaDevices?.getDisplayMedia === "function" &&
    typeof candidate.MediaStreamTrackProcessor === "function" &&
    typeof candidate.Worker === "function" &&
    typeof candidate.OffscreenCanvas === "function" &&
    typeof candidate.crypto?.subtle === "object" &&
    candidate.crypto.subtle !== null
  );
}

/** The capture a session ends when it stops taking frames. */
export type LiveCaptureHandle = { stop: () => void };

// Stop attempts after which the page shows the scan failed; the stop is still retried for as long as the page lives.
const LIVE_STOP_ATTEMPTS = 3;
const LIVE_STOP_RETRY_MS = 1000;
const LIVE_STOP_RETRY_MAX_MS = 30_000;
// How long a stop waits for frames still being sent; then their uploads are aborted and the stop is sent (the server's
// stop drops frames whose upload was not confirmed).
export const LIVE_STOP_SEND_WAIT_MS = 30_000;

/** The wait before stop attempt `attempt + 1`: 1 s, 2 s, then doubling up to 30 s. */
export function liveStopRetryDelay(attempt: number): number {
  return Math.min(LIVE_STOP_RETRY_MS * 2 ** (attempt - 1), LIVE_STOP_RETRY_MAX_MS);
}

/** Whether the server answered a stop (any HTTP status but a 5xx); a network error or a 5xx is tried again. */
function stopAnswered(error: unknown): boolean {
  return error instanceof ScannerApiRequestError && error.status !== undefined && error.status < 500;
}
// An encoder that fails this many picked frames in a row (no WebP support, a lost context) is not going to recover.
const LIVE_FRAME_ERROR_LIMIT = 3;
// Frames that could not be sent, in a row, after which the scan ends the same way (storage refusing every upload).
const LIVE_UPLOAD_FAILURE_LIMIT = 3;
// The quota message the server gives when no image is left, shown the same way when a reservation used the last one.
const LIVE_QUOTA_USED_UP_MESSAGE = "최근 7일간 인식에 사용할 수 있는 이미지 한도를 모두 사용했어요";

/**
 * One screen-share scan on the page: it sends each picked frame (reserve, upload, confirm; one at a time, in pick
 * order), polls the scan about once a second, and after a stop waits until the scan's result is final.
 *
 * Frames picked while the scan is being created wait and are sent once it exists. Whatever ends the scan's frame
 * taking (the user, the browser's own stop button, a used-up quota, an expiry) ends the attached capture.
 */
export class LiveScanSession {
  private snapshot: LiveScanSnapshot = {
    state: "starting",
    jobUid: null,
    picked: 0,
    recognized: 0,
    waiting: 0,
    frames: [],
    resources: {},
    limitMessage: null,
    error: null,
    jobStatus: null,
  };
  private readonly sentHashes = new Set<string>();
  private readonly pendingHashes = new Set<string>();
  // The SHA-256 of each frame this page reserved, so a frame whose recognition failed can be sent again.
  private readonly hashByImageUid = new Map<string, string>();
  // Frames the poll reported failed, kept so a send still waiting for its confirm does not mark the frame sent.
  private readonly failedImageUids = new Set<string>();
  private readonly queue: LivePickedFrame[] = [];
  // Aborts the frame uploads still running once a stop gave up waiting for them.
  private readonly uploads = new AbortController();
  private sending: Promise<void> | null = null;
  private failedUploads = 0;
  private consecutiveUploadFailures = 0;
  private cursor = 0;
  private pollTimer: unknown = null;
  private polling = false;
  private stopRequested: Promise<void> | null = null;
  private acceptingFrames = true;
  private serverDone = 0;
  private consecutiveFrameErrors = 0;
  private capture: LiveCaptureHandle | null = null;
  private captureEnded = false;
  private resolveStarted: () => void = () => undefined;
  // Settles once `begin()` has its answer (or the session is disposed), so a stop asked for during the start waits.
  private readonly started = new Promise<void>((resolve) => {
    this.resolveStarted = resolve;
  });

  constructor(
    private readonly onChange: (snapshot: LiveScanSnapshot) => void,
    private readonly onQuota: (quota: ScannerUploadQuota) => void = () => undefined,
    private readonly deps: LiveScanDeps = defaultDeps,
  ) {}

  get current(): LiveScanSnapshot {
    return this.snapshot;
  }

  /** Ties the screen capture to this scan: it is stopped once the scan takes no more frames. */
  attachCapture(capture: LiveCaptureHandle): void {
    this.capture = capture;
    if (!this.isTakingFrames()) this.endCapture();
  }

  /** Creates the scan. A refused start (such as a used-up quota) leaves the session failed with the server's message. */
  async begin(): Promise<boolean> {
    try {
      const created = await this.deps.requestJson<{ jobUid: string; quota: ScannerUploadQuota }>("/api/ocr/jobs", {
        method: "POST",
        body: JSON.stringify({ inputSource: "screen_share" }),
      });
      this.onQuota(created.quota);
      holdLiveScanStop(created.jobUid);
      this.update({ state: "capturing", jobUid: created.jobUid });
      this.schedulePoll(0);
      // Frames picked while the scan was being created are sent now.
      this.startSending();
      return true;
    } catch (error) {
      if (error instanceof ScannerApiRequestError && error.quota) this.onQuota(error.quota);
      this.dropQueued();
      this.update({ state: "failed", error: requestErrorMessage(error) });
      return false;
    } finally {
      this.resolveStarted();
    }
  }

  /** Takes one picked frame. A frame identical to one already sent in this scan is not sent again. */
  offer(frame: LivePickedFrame): void {
    if (!this.acceptingFrames || !this.isTakingFrames()) return;
    this.consecutiveFrameErrors = 0;
    if (this.sentHashes.has(frame.sha256) || this.pendingHashes.has(frame.sha256)) return;
    this.pendingHashes.add(frame.sha256);
    this.queue.push(frame);
    this.update({ picked: this.snapshot.picked + 1 });
    this.refreshWaiting();
    if (this.snapshot.state === "capturing") this.startSending();
  }

  /** A picked frame the capture could not encode. Several in a row end the scan with what it has. */
  frameFailed(): void {
    if (!this.isTakingFrames()) return;
    this.consecutiveFrameErrors += 1;
    if (this.consecutiveFrameErrors < LIVE_FRAME_ERROR_LIMIT) return;
    this.endWithError();
  }

  // Ends the scan with what it has and the general failure message, which the page shows once the scan has ended.
  private endWithError() {
    this.update({ error: requestErrorMessage(null) });
    void this.stop();
  }

  /**
   * Stops taking frames, sends the frames already taken, then stops the scan on the server and waits for its final
   * result. A stop asked for while the scan is being created stops it once it exists. Calling it again returns the
   * same stop.
   */
  stop(): Promise<void> {
    if (this.stopRequested) return this.stopRequested;
    // The stop is stored before it starts: ending the capture inside it calls `stop()` again (the capture's end
    // handler), and that call must get this same stop rather than start a second one.
    let settle: { resolve: () => void; reject: (error: unknown) => void } = {
      resolve: () => undefined,
      reject: () => undefined,
    };
    this.stopRequested = new Promise<void>((resolve, reject) => {
      settle = { resolve, reject };
    });
    this.runStop().then(settle.resolve, settle.reject);
    return this.stopRequested;
  }

  /** Ends polling without stopping the scan, for a page that is going away. */
  dispose(): void {
    this.acceptingFrames = false;
    this.queue.length = 0;
    if (this.pollTimer !== null) this.deps.clearTimeout(this.pollTimer);
    this.pollTimer = null;
    this.snapshot = { ...this.snapshot, state: this.snapshot.state === "done" ? "done" : "failed" };
    this.endCapture();
    this.resolveStarted();
  }

  private async runStop(): Promise<void> {
    this.acceptingFrames = false;
    this.endCapture();
    if (this.state() === "starting") await this.started;
    if (this.state() !== "capturing") return;
    this.update({ state: "stopping" });
    await this.finishSending();
    const jobUid = this.snapshot.jobUid as string;
    for (let attempt = 1; ; attempt += 1) {
      try {
        const stopped = await this.requestStop(jobUid);
        releaseLiveScanStop(jobUid);
        if (stopped.quota) this.onQuota(stopped.quota);
        this.applyProgress(stopped.status, stopped.progress);
        this.update({ state: TERMINAL_STATUSES.has(stopped.status) ? "done" : "finishing" });
        break;
      } catch (error) {
        // A stop the server answered with an error (a scan that no longer exists, for one) is not sent again.
        if (stopAnswered(error)) {
          releaseLiveScanStop(jobUid);
          this.update({ state: "failed", error: requestErrorMessage(error) });
          return;
        }
        // A stop that did not get through is sent again for the same scan. After a few attempts the page shows the
        // scan failed, and the stop keeps being retried apart from the page.
        if (attempt === LIVE_STOP_ATTEMPTS) {
          this.update({ state: "failed", error: requestErrorMessage(error) });
          void this.keepStopping(jobUid, attempt);
          return;
        }
        await this.wait(liveStopRetryDelay(attempt));
      }
    }
    if (this.state() === "finishing") this.schedulePoll(0);
  }

  // Waits for the frames still being sent, at most LIVE_STOP_SEND_WAIT_MS; what is left then is dropped and aborted.
  private async finishSending(): Promise<void> {
    if (!this.sending) return;
    const sent = async () => {
      while (this.sending) await this.sending;
      return true;
    };
    const finished = await Promise.race([sent(), this.wait(LIVE_STOP_SEND_WAIT_MS).then(() => false)]);
    if (finished) return;
    this.queue.length = 0;
    this.uploads.abort();
  }

  private requestStop(jobUid: string) {
    return this.deps.requestJson<{
      status: string;
      progress: LiveProgressResponse["progress"];
      quota?: ScannerUploadQuota;
    }>(liveScanStopUrl(jobUid), { method: "POST" });
  }

  // Retries a stop that has not got through, with a growing wait, until the server answers it.
  private async keepStopping(jobUid: string, attempts: number): Promise<void> {
    for (let attempt = attempts; ; attempt += 1) {
      await this.wait(liveStopRetryDelay(attempt));
      try {
        const stopped = await this.requestStop(jobUid);
        releaseLiveScanStop(jobUid);
        // The page already shows the scan failed and is left as it is; the recent jobs and the quota catch up, as
        // after an ordinary stop (one that drops unconfirmed uploads gives images back).
        if (stopped.quota) this.onQuota(stopped.quota);
        this.deps.notifyJobsChanged();
        return;
      } catch (error) {
        if (stopAnswered(error)) {
          releaseLiveScanStop(jobUid);
          return;
        }
      }
    }
  }

  private startSending() {
    if (this.queue.length === 0) return;
    this.sending ??= this.drain().finally(() => {
      this.sending = null;
    });
  }

  private async drain(): Promise<void> {
    for (let frame = this.queue.shift(); frame; frame = this.queue.shift()) {
      if (this.snapshot.state === "failed") return;
      await this.send(frame);
    }
  }

  private async send(frame: LivePickedFrame): Promise<void> {
    const jobUid = this.snapshot.jobUid as string;
    const base = `/api/ocr/jobs/${encodeURIComponent(jobUid)}/frames`;
    for (let attempt = 1; attempt <= LIVE_FRAME_ATTEMPTS; attempt += 1) {
      if (this.uploads.signal.aborted) return;
      try {
        const reserved = await this.deps.requestJson<{
          frame: { imageUid: string; status: string; uploadUrl: string | null };
          quota: ScannerUploadQuota;
        }>(base, {
          method: "POST",
          body: JSON.stringify({
            contentType: OCR_LIVE_FRAME_CONTENT_TYPE,
            byteSize: frame.blob.size,
            sha256: frame.sha256,
          }),
        });
        this.onQuota(reserved.quota);
        this.hashByImageUid.set(reserved.frame.imageUid, frame.sha256);
        if (reserved.frame.uploadUrl) {
          await this.deps.putFrame(reserved.frame.uploadUrl, frame.blob, this.uploads.signal);
          await this.deps.requestJson(`${base}/${encodeURIComponent(reserved.frame.imageUid)}/confirm`, {
            method: "POST",
          });
        }
        this.pendingHashes.delete(frame.sha256);
        this.consecutiveUploadFailures = 0;
        // A frame whose failure the poll reported before this send finished stays sendable again.
        if (!this.failedImageUids.has(reserved.frame.imageUid)) this.sentHashes.add(frame.sha256);
        this.refreshWaiting();
        if (reserved.quota.remaining === 0 && this.isTakingFrames()) {
          // That frame used the last image of the quota: no more frames are taken, and the scan stops with what it has.
          this.endFrames(null, LIVE_QUOTA_USED_UP_MESSAGE);
          void this.stop();
        }
        return;
      } catch (error) {
        // A stop gave up waiting for this frame: it is not sent again.
        if (this.uploads.signal.aborted) return;
        if (error instanceof ScannerApiRequestError && (error.status === 429 || error.status === 413)) {
          // The image quota or the job size is used up: no more frames are taken, and the scan stops with what it has.
          if (error.quota) this.onQuota(error.quota);
          this.endFrames(frame, error.message);
          void this.stop();
          return;
        }
        if (error instanceof ScannerApiRequestError && (error.status === 409 || error.status === 404)) {
          // The scan is no longer capturing (it expired or was stopped elsewhere).
          this.endFrames(frame, null);
          this.update({ state: "failed", error: error.message });
          return;
        }
        if (attempt === LIVE_FRAME_ATTEMPTS) break;
      }
    }
    // A frame that could not be sent is dropped; the same screen picked again later is sent then.
    this.pendingHashes.delete(frame.sha256);
    this.failedUploads += 1;
    this.refreshWaiting();
    this.consecutiveUploadFailures += 1;
    if (this.consecutiveUploadFailures >= LIVE_UPLOAD_FAILURE_LIMIT && this.isTakingFrames()) {
      // Uploads keep failing: the frames still queued would fail the same way, so they are dropped with the capture.
      this.endFrames(null, null);
      this.endWithError();
    }
  }

  private endFrames(frame: LivePickedFrame | null, limitMessage: string | null) {
    this.acceptingFrames = false;
    this.endCapture();
    const dropped = [...(frame ? [frame] : []), ...this.queue.splice(0)];
    for (const entry of dropped) this.pendingHashes.delete(entry.sha256);
    this.update({
      picked: this.snapshot.picked - dropped.length,
      ...(limitMessage ? { limitMessage } : {}),
    });
    this.refreshWaiting();
  }

  private dropQueued() {
    const dropped = this.queue.splice(0);
    for (const entry of dropped) this.pendingHashes.delete(entry.sha256);
    this.update({ picked: this.snapshot.picked - dropped.length });
    this.refreshWaiting();
  }

  private schedulePoll(delay: number) {
    if (this.pollTimer !== null) this.deps.clearTimeout(this.pollTimer);
    this.pollTimer = this.deps.setTimeout(() => {
      this.pollTimer = null;
      void this.poll();
    }, delay);
  }

  private async poll(): Promise<void> {
    if (this.polling || !this.snapshot.jobUid) return;
    if (this.snapshot.state === "done" || this.snapshot.state === "failed") return;
    this.polling = true;
    let delay = LIVE_SCAN_POLL_INTERVAL_MS;
    try {
      const progress = await this.deps.requestJson<LiveProgressResponse>(
        `/api/ocr/jobs/${encodeURIComponent(this.snapshot.jobUid)}/frames?after=${this.cursor}`,
      );
      this.cursor = progress.cursor;
      this.forgetFailedFrames(progress.images ?? []);
      this.update({
        frames: [...this.snapshot.frames, ...progress.frames.map(({ imageUid, cells }) => ({ imageUid, cells }))],
        resources: { ...this.snapshot.resources, ...progress.resources },
      });
      this.applyProgress(progress.status, progress.progress);
      // A page of results may not hold every stored result yet; ask again right away until it is empty.
      if (progress.frames.length > 0 && progress.cursor > 0) delay = 0;
      if (TERMINAL_STATUSES.has(progress.status) && progress.frames.length === 0) {
        this.update({ state: "done" });
        return;
      }
      if (this.snapshot.state === "capturing" && progress.status !== "capturing") {
        // Stopped elsewhere or expired: no frame is taken any more, and no stop is needed.
        if (this.snapshot.jobUid) releaseLiveScanStop(this.snapshot.jobUid);
        this.acceptingFrames = false;
        this.update({ state: TERMINAL_STATUSES.has(progress.status) ? "done" : "finishing" });
      }
    } catch (error) {
      if (error instanceof ScannerApiRequestError && error.status === 404) {
        // A scan that no longer exists needs no stop.
        if (this.snapshot.jobUid) releaseLiveScanStop(this.snapshot.jobUid);
        this.acceptingFrames = false;
        this.update({ state: "failed", error: error.message });
        return;
      }
      delay = LIVE_SCAN_POLL_RETRY_MS;
    } finally {
      this.polling = false;
    }
    const state = this.state();
    if (state !== "done" && state !== "failed") this.schedulePoll(delay);
  }

  // A frame whose recognition failed may be sent again when the same screen is picked again.
  private forgetFailedFrames(images: Array<{ uid: string; status: string }>) {
    for (const image of images) {
      if (image.status !== "failed") continue;
      const sha256 = this.hashByImageUid.get(image.uid);
      if (sha256 === undefined) continue;
      this.failedImageUids.add(image.uid);
      this.hashByImageUid.delete(image.uid);
      this.sentHashes.delete(sha256);
    }
  }

  private applyProgress(status: string, progress: LiveProgressResponse["progress"]) {
    this.serverDone = progress.completed + progress.failed;
    this.update({ jobStatus: status, recognized: this.serverDone });
    this.refreshWaiting();
  }

  private refreshWaiting() {
    this.update({ waiting: Math.max(0, this.snapshot.picked - this.failedUploads - this.serverDone) });
  }

  private isEnded(): boolean {
    const state = this.state();
    return state === "done" || state === "failed";
  }

  private isTakingFrames(): boolean {
    const state = this.state();
    return state === "starting" || state === "capturing";
  }

  private endCapture() {
    if (this.captureEnded || !this.capture) return;
    this.captureEnded = true;
    this.capture.stop();
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.deps.setTimeout(resolve, ms);
    });
  }

  // Read through a method: the state changes inside awaited calls, which narrowing on the property does not see.
  private state(): LiveScanState {
    return this.snapshot.state;
  }

  private update(patch: Partial<LiveScanSnapshot>) {
    // An ended scan is final: the page handles its end once and lets the session go, so an answer that arrives later
    // (a stop answered after the poll already saw the scan end) must not bring the scan back on the page.
    if (this.isEnded()) return;
    this.snapshot = { ...this.snapshot, ...patch };
    if (!this.isTakingFrames()) this.endCapture();
    this.onChange(this.snapshot);
  }
}

function requestErrorMessage(error: unknown): string {
  return error instanceof ScannerApiRequestError
    ? error.message
    : "화면 공유로 아이템을 인식하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

/** What the capture reports: each picked frame, a picked frame it could not encode, the guide state, and its end. */
export type LiveCaptureCallbacks = {
  onFrame: (frame: LivePickedFrame) => void;
  onFrameError: () => void;
  onGuide?: (state: LiveCaptureGuideState) => void;
  onEnded: () => void;
};

/**
 * Asks the browser for a screen and starts the frame worker on its video track. The capture ends once: when the
 * returned `stop` is called, when the user stops sharing in the browser, or when the worker's frame stream ends. If
 * anything after the screen is chosen fails, the shared screen is released before the error is thrown.
 */
export async function startLiveCapture({ onFrame, onFrameError, onGuide, onEnded }: LiveCaptureCallbacks) {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  const releaseTracks = () => {
    for (const each of stream.getTracks()) each.stop();
  };
  let worker: Worker | null = null;
  try {
    const [track] = stream.getVideoTracks();
    if (!track) throw new Error("no video track");
    const Processor = (
      window as unknown as {
        MediaStreamTrackProcessor: new (init: { track: MediaStreamTrack }) => { readable: ReadableStream<VideoFrame> };
      }
    ).MediaStreamTrackProcessor;
    const processor = new Processor({ track });
    const frameWorker = new Worker(new URL("./live-capture.worker.ts", import.meta.url), { type: "module" });
    worker = frameWorker;
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      frameWorker.postMessage({ type: "stop" } satisfies LiveCaptureWorkerRequest);
      releaseTracks();
      window.setTimeout(() => frameWorker.terminate(), 1000);
      onEnded();
    };
    frameWorker.onmessage = (event: MessageEvent<LiveCaptureWorkerMessage>) => {
      if (event.data.type === "frame") onFrame({ blob: event.data.blob, sha256: event.data.sha256 });
      else if (event.data.type === "frame-error") onFrameError();
      else if (event.data.type === "guide") onGuide?.(event.data.state);
      else if (event.data.type === "ended") end();
    };
    frameWorker.onerror = () => end();
    track.addEventListener("ended", end);
    frameWorker.postMessage({ type: "start", readable: processor.readable } satisfies LiveCaptureWorkerRequest, [
      processor.readable as unknown as Transferable,
    ]);
    return { stop: end };
  } catch (error) {
    worker?.terminate();
    releaseTracks();
    throw error;
  }
}
