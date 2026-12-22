import { describe, expect, it } from "@jest/globals";
import {
  formatProbability,
  getAxisTicks,
  getProbabilityTicks,
} from "~/components/v2/features/recruitment-simulator/simulator-format";

describe("formatProbability", () => {
  it("writes 0% only for what cannot happen, not for a small chance", () => {
    expect(formatProbability(0)).toBe("0%");
    expect(formatProbability(1 - 0.9999999999999996)).toBe("0%");
    expect(formatProbability(0.0002)).toBe("0.1% 미만");
    expect(formatProbability(0.47)).toBe("47%");
    expect(formatProbability(1)).toBe("100%");
  });
});

describe("getAxisTicks", () => {
  it("labels short axes on 50, 100 and 200 pulls", () => {
    expect(getAxisTicks(200)).toEqual([0, 50, 100, 150, 200]);
    expect(getAxisTicks(400)).toEqual([0, 100, 200, 300, 400]);
    expect(getAxisTicks(1000)).toEqual([0, 200, 400, 600, 800, 1000]);
  });

  it("widens the step on the axis of a long run, so the labels do not run into each other", () => {
    expect(getAxisTicks(3050)).toEqual([0, 1000, 2000, 3000]);
    expect(getAxisTicks(1400)).toEqual([0, 500, 1000]);
    expect(getAxisTicks(3000)).toEqual([0, 1000, 2000, 3000]);
    expect(getAxisTicks(12_000)).toEqual([0, 5000, 10_000]);
    for (let axisMax = 100; axisMax <= 40_000; axisMax += 50) {
      expect(getAxisTicks(axisMax).length).toBeLessThanOrEqual(axisMax > 1000 ? 5 : 7);
    }
  });
});

describe("getProbabilityTicks", () => {
  const percents = (tallest: number) => getProbabilityTicks(tallest).map((tick) => Number((tick * 100).toFixed(4)));

  it("uses round steps with at least one tick above zero", () => {
    expect(percents(0.28)).toEqual([0, 10, 20]);
    expect(percents(0.5)).toEqual([0, 20, 40]);
    expect(percents(0.07)).toEqual([0, 2, 4, 6]);
    expect(percents(0.0068)).toEqual([0, 0.2, 0.4, 0.6]);
    expect(percents(1)).toEqual([0, 50, 100]);
    for (let tallest = 0.0005; tallest <= 1; tallest += 0.0005) {
      expect(percents(tallest).length).toBeGreaterThanOrEqual(2);
      expect(percents(tallest).length).toBeLessThanOrEqual(4);
    }
  });
});
