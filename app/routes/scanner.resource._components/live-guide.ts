// The guide the Picture-in-Picture window shows while the user shares a screen: what to do next for the picker, ported
// from the live-capture PoC (aoi/poc/live_capture/static/capture-worker.js, showGuide and guidePicker). It follows the
// user's cycle rather than the raw picker state, which flips for a frame or two while a scroll slows down:
//   next      from the first frame, and from a pick until a still screen lasts LIVE_GUIDE_HOLD_MS (also while moving:
//             scrolling is what the user should do);
//   hold      the screen has been still for LIVE_GUIDE_HOLD_MS and is not picked;
//   captured  on a pick, for LIVE_GUIDE_CONFIRM_MS, then next (or hold when the screen has stayed still meanwhile).
// The owner's 2026-12-05 run had still dips of 33-71 ms during scrolls and picks after 268-275 ms of stillness (picker
// stableMs 250); 120 ms is well above the dips and leaves about 150 ms of "hold" before a pick. The timers run in the
// capture worker: a hidden page (the game in front) throttles its own timers to about once a second.
import type { LivePickerState } from "./live-frame-picker";

export const LIVE_GUIDE_HOLD_MS = 120;
export const LIVE_GUIDE_CONFIRM_MS = 700;

/** The guide states the capture reports. The page adds waiting (no frame yet), finishing and done. */
export type LiveCaptureGuideState = "next" | "hold" | "captured";
export type LiveGuideState = "waiting" | LiveCaptureGuideState | "finishing" | "done";

type GuideTimers = {
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

export class LiveGuide {
  private pickerState: LivePickerState | null = null;
  private shown: LiveCaptureGuideState | null = null;
  private holdTimer: unknown = null;
  private confirmTimer: unknown = null;

  constructor(
    private readonly onShow: (state: LiveCaptureGuideState) => void,
    private readonly timers: GuideTimers = {
      setTimeout: (callback, ms) => setTimeout(callback, ms),
      clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    },
  ) {}

  /** The picker's state after a frame. Only a change of state moves the guide. */
  frame(state: LivePickerState): void {
    if (this.shown === null) this.show("next");
    if (state === this.pickerState) return;
    this.pickerState = state;
    this.clearHold();
    if (state === "settling") {
      this.holdTimer = this.timers.setTimeout(() => {
        this.holdTimer = null;
        // A confirmation runs its course first; it shows "hold" when it ends.
        if (this.pickerState === "settling" && this.shown !== "captured") this.show("hold");
      }, LIVE_GUIDE_HOLD_MS);
    } else if (state === "picked") {
      if (this.confirmTimer !== null) this.timers.clearTimeout(this.confirmTimer);
      this.show("captured");
      this.confirmTimer = this.timers.setTimeout(() => {
        this.confirmTimer = null;
        if (this.shown !== "captured") return;
        // Still for long enough already (the hold timer fired meanwhile)?
        this.show(this.pickerState === "settling" && this.holdTimer === null ? "hold" : "next");
      }, LIVE_GUIDE_CONFIRM_MS);
    } else if (this.shown === "hold") {
      // Never ask to keep still while the screen moves.
      this.show("next");
    }
  }

  /** Stops the timers when the capture ends. */
  end(): void {
    this.clearHold();
    if (this.confirmTimer !== null) this.timers.clearTimeout(this.confirmTimer);
    this.confirmTimer = null;
  }

  private clearHold() {
    if (this.holdTimer !== null) this.timers.clearTimeout(this.holdTimer);
    this.holdTimer = null;
  }

  private show(state: LiveCaptureGuideState) {
    if (state === this.shown) return;
    this.shown = state;
    this.onShow(state);
  }
}
