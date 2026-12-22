import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { LiveFramePicker } from "~/routes/scanner.resource._components/live-frame-picker";
import {
  LIVE_GUIDE_CONFIRM_MS,
  LIVE_GUIDE_HOLD_MS,
  type LiveCaptureGuideState,
  LiveGuide,
} from "~/routes/scanner.resource._components/live-guide";

describe("screen-share picker state", () => {
  const config = { moveThreshold: 2, stillThreshold: 0.8, stableMs: 250, minPickGapMs: 300 };
  const moving = { diff: 5, black: false };
  const still = { diff: 0.1, black: false };

  it("reads moving, settling and picked from the picker without changing what it picks", () => {
    const picker = new LiveFramePicker(config);
    const twin = new LiveFramePicker(config);
    const frames: Array<[typeof moving, number]> = [
      [moving, 0],
      [still, 100],
      [still, 200],
      [still, 400],
      [still, 500],
      [moving, 600],
    ];
    const states: string[] = [];
    for (const [analysis, at] of frames) {
      const picked = picker.offer(analysis, at);
      expect(picked).toBe(twin.offer(analysis, at));
      states.push(picker.state);
    }
    expect(states).toEqual(["moving", "settling", "settling", "picked", "picked", "moving"]);
  });
});

describe("screen-share guide", () => {
  let shown: LiveCaptureGuideState[];
  let guide: LiveGuide;

  beforeEach(() => {
    jest.useFakeTimers();
    shown = [];
    guide = new LiveGuide((state) => shown.push(state));
  });

  afterEach(() => {
    guide.end();
    jest.useRealTimers();
  });

  it("asks to scroll from the first frame and while the screen moves", () => {
    guide.frame("moving");
    jest.advanceTimersByTime(1000);
    guide.frame("moving");
    expect(shown).toEqual(["next"]);
  });

  it("asks to hold once a still screen has lasted the hold time without a pick", () => {
    guide.frame("moving");
    guide.frame("settling");
    jest.advanceTimersByTime(LIVE_GUIDE_HOLD_MS - 1);
    expect(shown).toEqual(["next"]);
    jest.advanceTimersByTime(1);
    expect(shown).toEqual(["next", "hold"]);
  });

  it("shows no hold for a still dip shorter than the hold time during a scroll", () => {
    guide.frame("moving");
    for (let i = 0; i < 5; i += 1) {
      guide.frame("settling");
      jest.advanceTimersByTime(70);
      guide.frame("moving");
      jest.advanceTimersByTime(100);
    }
    expect(shown).toEqual(["next"]);
  });

  it("goes back to next when the screen moves while hold is shown", () => {
    guide.frame("moving");
    guide.frame("settling");
    jest.advanceTimersByTime(LIVE_GUIDE_HOLD_MS);
    guide.frame("moving");
    expect(shown).toEqual(["next", "hold", "next"]);
  });

  it("shows captured on a pick for the confirm time, then next", () => {
    guide.frame("moving");
    guide.frame("settling");
    jest.advanceTimersByTime(LIVE_GUIDE_HOLD_MS);
    guide.frame("picked");
    expect(shown).toEqual(["next", "hold", "captured"]);
    jest.advanceTimersByTime(LIVE_GUIDE_CONFIRM_MS - 1);
    expect(shown.at(-1)).toBe("captured");
    jest.advanceTimersByTime(1);
    expect(shown).toEqual(["next", "hold", "captured", "next"]);
  });

  it("keeps captured for the confirm time and then shows hold when the next screen is already still", () => {
    guide.frame("moving");
    guide.frame("settling");
    guide.frame("picked");
    jest.advanceTimersByTime(200);
    // A quick scroll to the next screen, which then stays still past the hold time while captured is shown.
    guide.frame("moving");
    guide.frame("settling");
    jest.advanceTimersByTime(LIVE_GUIDE_HOLD_MS + 10);
    expect(shown.at(-1)).toBe("captured");
    jest.advanceTimersByTime(LIVE_GUIDE_CONFIRM_MS);
    expect(shown).toEqual(["next", "captured", "hold"]);
  });

  it("stops its timers when the capture ends", () => {
    guide.frame("moving");
    guide.frame("settling");
    guide.end();
    jest.advanceTimersByTime(LIVE_GUIDE_HOLD_MS * 10);
    expect(shown).toEqual(["next"]);
  });
});
