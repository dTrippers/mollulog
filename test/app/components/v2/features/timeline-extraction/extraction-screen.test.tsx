/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { TimelineExtractionScreen } from "~/components/v2/features/timeline-extraction/TimelineExtractionScreen";
import type { TimelineExtraction } from "~/domain/timeline-extraction";
import { extraction, extractionCast, extractionParty } from "../../../../../helpers/timeline-extraction-fixtures";
import { installLayoutTestEnv } from "../../layout/layout-test-env";

const bosses = [
  { uid: "binah", name: "비나", terrains: ["outdoor" as const], defenseTypes: ["heavy" as const] },
  { uid: "chesed", name: "헤세드", terrains: ["indoor" as const], defenseTypes: ["light" as const] },
];
const unknownRaid = { raidType: null, bossUid: null, terrain: null, defenseType: null, difficulty: null };

function openScreen(overrides: Partial<TimelineExtraction>, savedTimelinePath: string | null = null) {
  const onRaidAnswersChange = jest.fn();
  const element = (
    <TimelineExtractionScreen
      extraction={extraction(overrides)}
      studentsByUid={new Map()}
      bosses={bosses}
      raidAnswers={{}}
      onRaidAnswersChange={onRaidAnswersChange}
      onSave={jest.fn()}
      savedTimelinePath={savedTimelinePath}
    />
  );
  const { container } = render(<RouterProvider router={createMemoryRouter([{ path: "/", element }])} />);
  return { container, onRaidAnswersChange };
}

beforeEach(() => {
  installLayoutTestEnv();
  Element.prototype.scrollIntoView = jest.fn();
});

describe("the extraction screen", () => {
  it("plays the EX picked with the keyboard", () => {
    const casts = [10, 60, 200].map((videoSec) => extractionCast({ videoSec }));
    const { container } = openScreen({
      result: { durationSec: 240, casts, parties: [extractionParty([["s1", 5]])] },
    });
    const strip = screen.getByRole("button", { name: "영상 시점 고르기" });

    fireEvent.keyDown(strip, { key: "End" });
    // A browser turns Enter and Space into a click without a pointer.
    fireEvent.click(strip, { detail: 0 });

    expect(container.querySelector("iframe")?.src).toContain("start=199");
  });

  it.each(["queued", "running"] as const)("asks for the unknown raid conditions while %s", (status) => {
    const { onRaidAnswersChange } = openScreen({ status, result: null, raid: unknownRaid });

    fireEvent.click(screen.getByRole("button", { name: "토먼트" }));

    expect(onRaidAnswersChange).toHaveBeenCalledWith({ difficulty: "torment" });
    expect(screen.queryByRole("button", { name: "타임라인으로 저장" })).toBeNull();
  });

  it("links to the timeline that was already saved instead of saving another", () => {
    openScreen({ raid: unknownRaid, savedTimelineUid: "t1" }, "/timelines/t1");

    expect(screen.getByRole("link", { name: "저장한 타임라인 보기" }).getAttribute("href")).toBe("/timelines/t1");
    expect(screen.queryByRole("button", { name: "타임라인으로 저장" })).toBeNull();
    expect(screen.queryByText("영상의 보스를 골라 주세요")).toBeNull();
  });
});
