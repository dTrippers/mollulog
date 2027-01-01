import { describe, expect, it } from "@jest/globals";
import { hasLongTimelineMarker } from "~/components/v2/features/walkthroughs/walkthrough-parts";

const step = (value?: string) => ({ marker: value === undefined ? undefined : { kind: "manual" as const, value } });

describe("hasLongTimelineMarker", () => {
  it("is true once one step has a remaining time with a cost", () => {
    expect(hasLongTimelineMarker([step("03:52.967"), step("03:51.967 · 2코")])).toBe(true);
  });

  it("is false for short timings and steps without one", () => {
    expect(hasLongTimelineMarker([step("03:52.967"), step("즉시"), step()])).toBe(false);
  });
});
