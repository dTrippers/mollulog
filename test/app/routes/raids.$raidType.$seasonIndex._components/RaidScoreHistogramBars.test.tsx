/** @jest-environment jsdom */

import { beforeAll, describe, expect, it } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";
import {
  bandView,
  layoutDistribution,
  planDistribution,
  toDistributionModel,
  viewPieces,
} from "~/routes/raids.$raidType.$seasonIndex._components/raid-score-distribution-model";
import { RaidScoreHistogramBars } from "~/routes/raids.$raidType.$seasonIndex._components/RaidScoreHistogramBars";

const distribution = {
  axis: { minSec: 104, maxSec: 127, binWidthSec: 1, binCount: 0 },
  series: [],
  totalCount: 16970,
  timeBudgetSec: 3600,
  bands: [
    {
      difficulty: "torment",
      scorePerSecond: 2400,
      floorScore: 31708000,
      minSec: 104,
      maxSec: 127,
      minScore: 40044320,
      maxScore: 40099842,
      sampleCount: 16970,
    },
  ],
} as unknown as ClearTimeDistribution;

const model = toDistributionModel(distribution);
const layout = layoutDistribution(planDistribution(model, viewPieces(model, bandView(model, "torment"))), 600);
const counts = layout.bars.map((_, index) => ({ count: index + 1, rank: [index + 1, index + 1] as [number, number] }));

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia;
  // jsdom has no PointerEvent; a MouseEvent that carries the pointer type is enough here.
  window.PointerEvent = class extends MouseEvent {
    pointerType: string;
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerType = init.pointerType ?? "";
      this.pointerId = init.pointerId ?? 1;
    }
  } as unknown as typeof PointerEvent;
  HTMLElement.prototype.animate = function animate() {
    return { cancel() {}, onfinish: null } as unknown as Animation;
  };
});

function renderBars() {
  return render(
    <>
      <h2 id="title">점수 · 클리어 시간 분포</h2>
      <RaidScoreHistogramBars
        layerKey="torment"
        layout={layout}
        body={{ kind: "bars", counts }}
        motion={null}
        markerX={null}
        highlightDifficulty={null}
        titleId="title"
        onPlotWidth={() => {}}
        onCommitDrag={() => {}}
        onRetry={() => {}}
      />
    </>,
  );
}

const tooltipText = () =>
  Array.from(screen.getByRole("tooltip", { hidden: true }).children).map((line) => line.textContent);

describe("RaidScoreHistogramBars keyboard", () => {
  it("is one named tab stop", () => {
    renderBars();
    const plot = screen.getByRole("application", { name: "점수 · 클리어 시간 분포" });
    expect(plot.tabIndex).toBe(0);
    expect(plot.className).toContain("focus-visible:outline-2");
  });

  it("moves the tooltip with the arrow keys and announces its text", () => {
    renderBars();
    const plot = screen.getByRole("application");
    plot.focus();
    fireEvent.keyDown(plot, { key: "ArrowRight" });
    const first = tooltipText();
    expect(first[2]).toBe("1명");
    expect(first[3]).toBe("1위");
    const live = document.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe(first.join(", "));

    fireEvent.keyDown(plot, { key: "ArrowRight" });
    expect(tooltipText()[2]).toBe("2명");
    fireEvent.keyDown(plot, { key: "ArrowLeft" });
    fireEvent.keyDown(plot, { key: "ArrowLeft" });
    expect(tooltipText()[2]).toBe("1명");
    expect(live?.textContent).toBe(first.join(", "));
  });

  it("starts from the last bar with Left", () => {
    renderBars();
    const plot = screen.getByRole("application");
    fireEvent.keyDown(plot, { key: "ArrowLeft" });
    expect(tooltipText()[2]).toBe(`${layout.bars.length}명`);
  });

  it("hides the tooltip on Escape and on blur", () => {
    renderBars();
    const plot = screen.getByRole("application");
    const tooltip = screen.getByRole("tooltip", { hidden: true });
    fireEvent.keyDown(plot, { key: "ArrowRight" });
    expect(tooltip.className).toContain("opacity-100");
    fireEvent.keyDown(plot, { key: "Escape" });
    expect(tooltip.className).toContain("opacity-0");
    fireEvent.keyDown(plot, { key: "ArrowRight" });
    fireEvent.blur(plot);
    expect(tooltip.className).toContain("opacity-0");
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe("");
  });

  it("does not announce a pointer tooltip", () => {
    renderBars();
    const plot = screen.getByRole("application");
    fireEvent.pointerMove(plot, { pointerType: "mouse", clientX: 1 });
    expect(screen.getByRole("tooltip", { hidden: true }).className).toContain("opacity-100");
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe("");
  });
});
