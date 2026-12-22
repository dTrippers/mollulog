// Picks still frames from a shared screen while the user scrolls. The rule and its defaults are the live-capture PoC's
// (aoi/poc/live_capture, measured on a real recording of the inventory): a 96 px wide luma diff marks motion above
// 2.0 and stillness below 0.8; a frame is picked once the screen has been still for 250 ms after moving, at most once
// per 300 ms. A still screen that was never seen moving is not picked again, so a screen left alone sends nothing.

export const LIVE_FRAME_ANALYSIS_WIDTH = 96;

export type LiveFramePickerConfig = {
  moveThreshold: number;
  stillThreshold: number;
  stableMs: number;
  minPickGapMs: number;
};

export const DEFAULT_LIVE_FRAME_PICKER_CONFIG: LiveFramePickerConfig = {
  moveThreshold: 2.0,
  stillThreshold: 0.8,
  stableMs: 250,
  minPickGapMs: 300,
};

export type LiveFrameAnalysis = {
  /** Mean absolute luma difference to the previous frame; infinite for the first frame. */
  diff: number;
  /** A black frame (a minimized or covered window on some systems) is never picked and changes no state. */
  black: boolean;
};

/** Luma of an RGBA image, and its mean and standard deviation. */
export function analyzeLiveFrame(
  rgba: ArrayLike<number>,
  pixelCount: number,
  previousLuma: Float32Array | null,
): LiveFrameAnalysis & { luma: Float32Array } {
  const luma = new Float32Array(pixelCount);
  let sum = 0;
  for (let i = 0, j = 0; j < pixelCount; i += 4, j += 1) {
    const value = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    luma[j] = value;
    sum += value;
  }
  const mean = sum / pixelCount;
  let variance = 0;
  let diff = 0;
  const comparable = previousLuma !== null && previousLuma.length === pixelCount;
  for (let j = 0; j < pixelCount; j += 1) {
    variance += (luma[j] - mean) ** 2;
    if (comparable) diff += Math.abs(luma[j] - (previousLuma as Float32Array)[j]);
  }
  const std = Math.sqrt(variance / pixelCount);
  return {
    luma,
    diff: comparable ? diff / pixelCount : Number.POSITIVE_INFINITY,
    black: mean < 8 && std < 4,
  };
}

export type LivePickerState = "moving" | "settling" | "picked";

export class LiveFramePicker {
  private moving = true;
  private stillSince: number | null = null;
  private pickedThisStill = false;
  private lastPickAt = 0;

  constructor(private readonly config: LiveFramePickerConfig = DEFAULT_LIVE_FRAME_PICKER_CONFIG) {}

  /**
   * What the picker waits for, read from the variables `offer` uses and never changing them: "moving" while the
   * screen changes, "settling" while it is still but not picked, "picked" once this still screen was picked.
   */
  get state(): LivePickerState {
    if (this.pickedThisStill) return "picked";
    if (this.stillSince === null) return "moving";
    return "settling";
  }

  /** True when the frame that arrived at `arrivalMs` with this analysis should be picked. */
  offer(analysis: LiveFrameAnalysis, arrivalMs: number): boolean {
    if (analysis.black) return false;
    if (analysis.diff > this.config.moveThreshold) {
      this.moving = true;
      this.stillSince = null;
      this.pickedThisStill = false;
      return false;
    }
    if (analysis.diff >= this.config.stillThreshold) {
      this.stillSince = null;
      return false;
    }
    this.stillSince ??= arrivalMs;
    if (!this.moving || this.pickedThisStill) return false;
    if (arrivalMs - this.stillSince < this.config.stableMs) return false;
    if (arrivalMs - this.lastPickAt < this.config.minPickGapMs) return false;
    this.pickedThisStill = true;
    this.moving = false;
    this.lastPickAt = arrivalMs;
    return true;
  }
}
