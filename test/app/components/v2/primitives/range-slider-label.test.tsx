/**
 * @jest-environment jsdom
 */
import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { RangeSlider } from "~/components/v2/primitives/RangeSlider";

describe("RangeSlider label", () => {
  it("shows its label beside the slider by default", () => {
    render(<RangeSlider label="모집 횟수" value={100} min={0} max={400} valueSuffix="회" onChange={jest.fn()} />);

    expect(screen.getByText("모집 횟수")).toBeTruthy();
    expect(screen.getByRole("slider", { name: "모집 횟수 100회" })).toBeTruthy();
  });

  it("leaves the visible label out and keeps the accessible name when asked to hide it", () => {
    render(<RangeSlider hideLabel label="모집 횟수" value={100} min={0} max={400} valueSuffix="회" onChange={jest.fn()} />);

    expect(screen.queryByText("모집 횟수")).toBeNull();
    expect(screen.getByRole("slider", { name: "모집 횟수 100회" })).toBeTruthy();
    expect(screen.getByText("100회")).toBeTruthy();
  });

  it("leaves the value out of the name when the caller says it with aria-valuetext", () => {
    render(<RangeSlider label="단계" accessibleLabel="심층상담 단계" value={22} min={0} max={45} aria-valuetext="22단계" onChange={jest.fn()} />);

    const slider = screen.getByRole("slider", { name: "심층상담 단계" });
    expect(slider.getAttribute("aria-valuetext")).toBe("22단계");
  });
});
