import { OCR_LIVE_FRAME_CONTENT_TYPE } from "~/domain/ocr";
import type { OcrInventoryReviewCell } from "~/domain/ocr-inventory-review";
import type { ResourceTypeEnum } from "~/graphql/graphql";
import { requestScannerJson, ScannerApiRequestError } from "../scanner._components/scanner-client";
import type { ScannerUploadQuota } from "../scanner._components/UploadQuotaMeter";
import type { LiveCaptureWorkerMessage, LiveCaptureWorkerRequest } from "./live-capture.worker";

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
  putFrame: (url: string, blob: Blob) => Promise<void>;
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

const defaultDeps: LiveScanDeps = {
  requestJson: requestScannerJson,
  putFrame: async (url, blob) => {
    const response = await fetch(url, {
      method: "PUT",
      body: blob,
      headers: { "content-type": OCR_LIVE_FRAME_CONTENT_TYPE },
    });
    if (!response.ok) throw new Error(`frame upload failed: ${response.status}`);
  },
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (handle) => window.clearTimeout(handle as number),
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

/**
 * One screen-share scan on the page: it sends each picked frame (reserve, upload, confirm; one at a time, in pick
 * order), polls the scan about once a second, and after a stop waits until the scan's result is final.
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
  private readonly queue: LivePickedFrame[] = [];
  private sending: Promise<void> | null = null;
  private failedUploads = 0;
  private cursor = 0;
  private pollTimer: unknown = null;
  private polling = false;
  private stopRequested: Promise<void> | null = null;
  private acceptingFrames = true;
  private serverDone = 0;

  constructor(
    private readonly onChange: (snapshot: LiveScanSnapshot) => void,
    private readonly onQuota: (quota: ScannerUploadQuota) => void = () => undefined,
    private readonly deps: LiveScanDeps = defaultDeps,
  ) {}

  get current(): LiveScanSnapshot {
    return this.snapshot;
  }

  /** Creates the scan. A refused start (such as a used-up quota) leaves the session failed with the server's message. */
  async begin(): Promise<boolean> {
    try {
      const created = await this.deps.requestJson<{ jobUid: string; quota: ScannerUploadQuota }>("/api/ocr/jobs", {
        method: "POST",
        body: JSON.stringify({ inputSource: "screen_share" }),
      });
      this.onQuota(created.quota);
      this.update({ state: "capturing", jobUid: created.jobUid });
      this.schedulePoll(0);
      return true;
    } catch (error) {
      if (error instanceof ScannerApiRequestError && error.quota) this.onQuota(error.quota);
      this.update({ state: "failed", error: requestErrorMessage(error) });
      return false;
    }
  }

  /** Takes one picked frame. A frame identical to one already sent in this scan is not sent again. */
  offer(frame: LivePickedFrame): void {
    if (!this.acceptingFrames || this.snapshot.state !== "capturing") return;
    if (this.sentHashes.has(frame.sha256) || this.pendingHashes.has(frame.sha256)) return;
    this.pendingHashes.add(frame.sha256);
    this.queue.push(frame);
    this.update({ picked: this.snapshot.picked + 1 });
    this.refreshWaiting();
    this.sending ??= this.drain().finally(() => {
      this.sending = null;
    });
  }

  /**
   * Stops taking frames, sends the frames already taken, then stops the scan on the server and waits for its final
   * result. Calling it again returns the same stop.
   */
  stop(): Promise<void> {
    this.stopRequested ??= this.runStop();
    return this.stopRequested;
  }

  /** Ends polling without stopping the scan, for a page that is going away. */
  dispose(): void {
    this.acceptingFrames = false;
    this.queue.length = 0;
    if (this.pollTimer !== null) this.deps.clearTimeout(this.pollTimer);
    this.pollTimer = null;
    this.snapshot = { ...this.snapshot, state: this.snapshot.state === "done" ? "done" : "failed" };
  }

  private async runStop(): Promise<void> {
    if (this.snapshot.state !== "capturing") return;
    this.acceptingFrames = false;
    this.update({ state: "stopping" });
    while (this.sending) await this.sending;
    const jobUid = this.snapshot.jobUid as string;
    try {
      const stopped = await this.deps.requestJson<{
        status: string;
        progress: LiveProgressResponse["progress"];
        quota?: ScannerUploadQuota;
      }>(`/api/ocr/jobs/${encodeURIComponent(jobUid)}/stop`, { method: "POST" });
      if (stopped.quota) this.onQuota(stopped.quota);
      this.applyProgress(stopped.status, stopped.progress);
      this.update({ state: TERMINAL_STATUSES.has(stopped.status) ? "done" : "finishing" });
    } catch (error) {
      this.update({ state: "failed", error: requestErrorMessage(error) });
      return;
    }
    if (this.state() === "finishing") this.schedulePoll(0);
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
        if (reserved.frame.uploadUrl) {
          await this.deps.putFrame(reserved.frame.uploadUrl, frame.blob);
          await this.deps.requestJson(`${base}/${encodeURIComponent(reserved.frame.imageUid)}/confirm`, {
            method: "POST",
          });
        }
        this.pendingHashes.delete(frame.sha256);
        this.sentHashes.add(frame.sha256);
        this.refreshWaiting();
        return;
      } catch (error) {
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
  }

  private endFrames(frame: LivePickedFrame, limitMessage: string | null) {
    this.acceptingFrames = false;
    const dropped = [frame, ...this.queue.splice(0)];
    for (const entry of dropped) this.pendingHashes.delete(entry.sha256);
    this.update({
      picked: this.snapshot.picked - dropped.length,
      ...(limitMessage ? { limitMessage } : {}),
    });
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
        // Stopped elsewhere or expired: no frame is taken any more.
        this.acceptingFrames = false;
        this.update({ state: TERMINAL_STATUSES.has(progress.status) ? "done" : "finishing" });
      }
    } catch (error) {
      if (error instanceof ScannerApiRequestError && error.status === 404) {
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

  private applyProgress(status: string, progress: LiveProgressResponse["progress"]) {
    this.serverDone = progress.completed + progress.failed;
    this.update({ jobStatus: status, recognized: this.serverDone });
    this.refreshWaiting();
  }

  private refreshWaiting() {
    this.update({ waiting: Math.max(0, this.snapshot.picked - this.failedUploads - this.serverDone) });
  }

  // Read through a method: the state changes inside awaited calls, which narrowing on the property does not see.
  private state(): LiveScanState {
    return this.snapshot.state;
  }

  private update(patch: Partial<LiveScanSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.onChange(this.snapshot);
  }
}

function requestErrorMessage(error: unknown): string {
  return error instanceof ScannerApiRequestError ? error.message : "화면 공유 인식을 진행하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

/** Asks the browser for a screen and starts the frame worker on its video track. */
export async function startLiveCapture(onFrame: (frame: LivePickedFrame) => void, onEnded: () => void) {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  const [track] = stream.getVideoTracks();
  if (!track) {
    for (const each of stream.getTracks()) each.stop();
    throw new Error("no video track");
  }
  const Processor = (
    window as unknown as {
      MediaStreamTrackProcessor: new (init: { track: MediaStreamTrack }) => { readable: ReadableStream<VideoFrame> };
    }
  ).MediaStreamTrackProcessor;
  const processor = new Processor({ track });
  const worker = new Worker(new URL("./live-capture.worker.ts", import.meta.url), { type: "module" });
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    worker.postMessage({ type: "stop" } satisfies LiveCaptureWorkerRequest);
    for (const each of stream.getTracks()) each.stop();
    window.setTimeout(() => worker.terminate(), 1000);
    onEnded();
  };
  worker.onmessage = (event: MessageEvent<LiveCaptureWorkerMessage>) => {
    if (event.data.type === "frame") onFrame({ blob: event.data.blob, sha256: event.data.sha256 });
  };
  track.addEventListener("ended", end);
  worker.postMessage({ type: "start", readable: processor.readable } satisfies LiveCaptureWorkerRequest, [
    processor.readable as unknown as Transferable,
  ]);
  return { stop: end };
}
