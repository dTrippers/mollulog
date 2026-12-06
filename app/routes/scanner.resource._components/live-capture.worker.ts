// Reads the shared screen's frames, picks still frames after a scroll, and encodes each picked frame as WebP with its
// SHA-256. It also reports the guide state for the Picture-in-Picture window, whose timers run here because a hidden
// page throttles its own. Frame reading and encoding run here so a busy page affects them as little as possible.
import { type LiveCaptureGuideState, LiveGuide } from "./live-guide";
import {
  analyzeLiveFrame,
  DEFAULT_LIVE_FRAME_PICKER_CONFIG,
  LIVE_FRAME_ANALYSIS_WIDTH,
  LiveFramePicker,
} from "./live-frame-picker";

export type LiveCaptureWorkerRequest = { type: "start"; readable: ReadableStream<VideoFrame> } | { type: "stop" };

export type LiveCaptureWorkerMessage =
  | { type: "frame"; blob: Blob; sha256: string; width: number; height: number }
  | { type: "frame-error" }
  | { type: "guide"; state: LiveCaptureGuideState }
  | { type: "ended" };

// The PoC's default encoding, measured on the owner's PoC live runs (89 WebP 0.92 frames, 2756 px wide; p50 334 KB).
const FRAME_CONTENT_TYPE = "image/webp";
const FRAME_QUALITY = 0.92;

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<LiveCaptureWorkerRequest>) => void) | null;
  postMessage: (message: LiveCaptureWorkerMessage) => void;
};

let stopped = false;
let reader: ReadableStreamDefaultReader<VideoFrame> | null = null;

async function encode(frame: VideoFrame): Promise<{ blob: Blob; sha256: string; width: number; height: number }> {
  const width = frame.displayWidth;
  const height = frame.displayHeight;
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2d context unavailable");
  context.drawImage(frame, 0, 0, width, height);
  const blob = await canvas.convertToBlob({ type: FRAME_CONTENT_TYPE, quality: FRAME_QUALITY });
  if (blob.type !== FRAME_CONTENT_TYPE) throw new Error("WebP encoding unavailable");
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const sha256 = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return { blob, sha256, width, height };
}

async function run(readable: ReadableStream<VideoFrame>) {
  const picker = new LiveFramePicker(DEFAULT_LIVE_FRAME_PICKER_CONFIG);
  const guide = new LiveGuide((state) => workerScope.postMessage({ type: "guide", state }));
  let small: OffscreenCanvas | null = null;
  let smallContext: OffscreenCanvasRenderingContext2D | null = null;
  let previousLuma: Float32Array | null = null;
  reader = readable.getReader();
  while (!stopped) {
    const { value: frame, done } = await reader.read();
    if (done || !frame) break;
    const arrival = performance.now();
    try {
      const height = Math.max(1, Math.round((frame.displayHeight / frame.displayWidth) * LIVE_FRAME_ANALYSIS_WIDTH));
      if (!small || small.height !== height) {
        small = new OffscreenCanvas(LIVE_FRAME_ANALYSIS_WIDTH, height);
        smallContext = small.getContext("2d", { willReadFrequently: true });
        previousLuma = null;
      }
      if (!smallContext) throw new Error("2d context unavailable");
      smallContext.drawImage(frame, 0, 0, LIVE_FRAME_ANALYSIS_WIDTH, height);
      const pixels = smallContext.getImageData(0, 0, LIVE_FRAME_ANALYSIS_WIDTH, height).data;
      const analysis = analyzeLiveFrame(pixels, LIVE_FRAME_ANALYSIS_WIDTH * height, previousLuma);
      previousLuma = analysis.luma;
      const picked = picker.offer(analysis, arrival);
      // The guide reads the picker's state after the frame; it never changes what is picked.
      guide.frame(picker.state);
      if (picked) {
        try {
          workerScope.postMessage({ type: "frame", ...(await encode(frame)) });
        } catch {
          workerScope.postMessage({ type: "frame-error" });
        }
      }
    } finally {
      frame.close();
    }
  }
  guide.end();
  workerScope.postMessage({ type: "ended" });
}

workerScope.onmessage = (event) => {
  if (event.data.type === "start") {
    void run(event.data.readable);
  } else {
    stopped = true;
    void reader?.cancel().catch(() => undefined);
  }
};
