/**
 * @jest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  LiveScanProgressList,
  LiveScanResultList,
  orderLiveProgressEntries,
} from "~/routes/scanner.resource._components/LiveScan";
import type { LiveFrameCells, LiveResourceSummary } from "~/routes/scanner.resource._components/live-scan-session";
import { CellReviewPanel, type ReviewCell } from "~/routes/scanner.resource._components/resource-cell-review";
import { ResourceTypeEnum } from "~/graphql/graphql";

function liveCell(position: number, itemUid: string, quantity: number): LiveFrameCells["cells"][number] {
  return {
    position,
    imageContentKey: `k-${itemUid}`,
    status: "recognized",
    itemUid,
    quantity,
    quantityExact: true,
    quantityKnown: true,
  };
}

function resource(name: string, rarity: number): LiveResourceSummary {
  return { assetUid: `asset-${name}`, resourceType: ResourceTypeEnum.Item, name, rarity };
}

function reviewCell(position: number, itemUid: string, rarity: number, extra: Partial<ReviewCell> = {}): ReviewCell {
  return {
    imageIndex: 0,
    position,
    imageUid: "image-1",
    filename: "screen.png",
    imageContentKey: "a".repeat(64),
    width: 100,
    height: 100,
    bbox: null,
    status: "recognized",
    itemUid,
    resource: { uid: itemUid, assetUid: `asset-${itemUid}`, name: `item ${itemUid}`, rarity },
    currentQuantity: 0,
    quantity: 3,
    quantityExact: true,
    quantityKnown: true,
    candidates: [],
    reasons: [],
    ...extra,
  };
}

function rarityOf(element: Element | null): string | undefined {
  const match = element?.innerHTML.match(/bg-v2-item-rarity-(\d)/);
  return match?.[1];
}

// jsdom has no scrollIntoView; the live list calls it for each newly shown item.
const scrollIntoView = jest.fn();
const savedScroll = Element.prototype.scrollIntoView;
beforeEach(() => {
  scrollIntoView.mockReset();
  Element.prototype.scrollIntoView = scrollIntoView as unknown as typeof Element.prototype.scrollIntoView;
});
afterEach(() => {
  Element.prototype.scrollIntoView = savedScroll;
});

describe("screen-share item rarity", () => {
  it("shows each recognized item on its rarity's background while sharing", () => {
    const { container } = render(
      <LiveScanProgressList
        snapshot={{
          frames: [{ imageUid: "f1", cells: [liveCell(0, "100", 5), liveCell(1, "200", 2)] }],
          resources: { "100": resource("A", 2), "200": resource("B", 4) },
        }}
      />,
    );
    const items = container.querySelectorAll("li");
    expect([...items].map((item) => rarityOf(item))).toEqual(["2", "4"]);
  });

  it("shows the result's items on their rarity's background", () => {
    const cells = [
      reviewCell(0, "100", 3),
      // Two readings of one UID that disagree: picked in the undecided list.
      reviewCell(1, "200", 1, { quantity: 4 }),
      reviewCell(2, "200", 1, { quantity: 6, imageIndex: 1, imageUid: "image-2" }),
      // No quantity read: typed in the unread list.
      reviewCell(3, "300", 4, { quantity: null, quantityKnown: false, status: "quantity_failure" }),
    ];
    render(
      <LiveScanResultList
        cells={cells}
        currentQuantities={{}}
        quantityEdits={{}}
        picks={{}}
        disabled={false}
        onEditQuantity={() => undefined}
        onPick={() => undefined}
      />,
    );
    expect(rarityOf(screen.getByRole("button", { name: "item 100 수량 3개" }))).toBe("3");
    expect(rarityOf(screen.getByRole("group", { name: "item 200 수량 선택" }).parentElement)).toBe("1");
    expect(rarityOf(screen.getByRole("spinbutton", { name: "item 300 수량" }).parentElement)).toBe("4");
  });

  it("shows the screenshot review's recognized item, same-look item and candidates on their rarity's background", () => {
    const cells = [
      reviewCell(0, "100", 2),
      reviewCell(1, "", 0, {
        itemUid: null,
        resource: null,
        reasons: ["resource_visual_identity_ambiguous"],
        sameAppearanceCandidateCount: 2,
        sameAppearanceResource: { uid: "500", assetUid: "asset-500", rarity: 3 },
      }),
    ];
    const { container } = render(
      <CellReviewPanel
        jobUid="job-1"
        selectedImageUid={null}
        cells={cells}
        edits={{}}
        candidateDetails={{
          "0:0": {
            current: { uid: "100", assetUid: "asset-100", name: "item 100", rarity: 2, currentQuantity: 0 },
            candidates: [
              {
                uid: "600",
                assetUid: "asset-600",
                name: "item 600",
                resourceType: ResourceTypeEnum.Item,
                rarity: 4,
                currentQuantity: 0,
                score: 0.5,
                selectionSource: "ocr_candidate",
              },
            ],
          },
        }}
        disabled={false}
        onHighlightChange={() => undefined}
        onLoadCandidates={() => undefined}
        onEdit={() => undefined}
      />,
    );
    expect(container.innerHTML).toContain("bg-v2-item-rarity-2");
    expect(container.innerHTML).toContain("bg-v2-item-rarity-3");

    fireEvent.click(container.querySelector('button[aria-haspopup="dialog"]') as HTMLButtonElement);
    expect(rarityOf(screen.getByRole("button", { name: /item 600/ }))).toBe("4");
  });
});

describe("screen-share live list order", () => {
  it("keeps the order items were first shown and adds new ones at the end", () => {
    const first = orderLiveProgressEntries([{ itemUid: "b" }, { itemUid: "d" }], []);
    expect(first).toEqual({ entries: [{ itemUid: "b" }, { itemUid: "d" }], shown: ["b", "d"], newest: "d" });

    // "a" was read first but decided only now: the evaluation lists it first, the live list last.
    const next = orderLiveProgressEntries([{ itemUid: "a" }, { itemUid: "b" }, { itemUid: "d" }], first.shown);
    expect(next.entries.map((entry) => entry.itemUid)).toEqual(["b", "d", "a"]);
    expect(next.newest).toBe("a");
  });

  it("does not treat a changed quantity or a returning item as new", () => {
    const shown = ["b", "d", "a"];
    const changed = orderLiveProgressEntries(
      [
        { itemUid: "a", quantity: 9 },
        { itemUid: "b", quantity: 1 },
        { itemUid: "d", quantity: 2 },
      ],
      shown,
    );
    expect(changed.newest).toBeNull();
    expect(changed.shown).toEqual(shown);

    // "d" became undecided and was decided again: it keeps its place.
    const left = orderLiveProgressEntries([{ itemUid: "a" }, { itemUid: "b" }], shown);
    const back = orderLiveProgressEntries([{ itemUid: "a" }, { itemUid: "b" }, { itemUid: "d" }], left.shown);
    expect(back.entries.map((entry) => entry.itemUid)).toEqual(["b", "d", "a"]);
    expect(back.newest).toBeNull();
  });
});

describe("screen-share live list scroll", () => {
  const savedMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = savedMatchMedia;
  });

  function snapshot(frames: LiveFrameCells[]) {
    return { frames, resources: { "100": resource("A", 1), "200": resource("B", 1), "300": resource("C", 1) } };
  }

  it("brings each newly shown item into view, and not an item whose quantity changed", () => {
    const frame1 = { imageUid: "f1", cells: [liveCell(0, "100", 5)] };
    const { container, rerender } = render(<LiveScanProgressList snapshot={snapshot([frame1])} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);

    const frame2 = { imageUid: "f2", cells: [liveCell(0, "100", 5), liveCell(1, "200", 3)] };
    rerender(<LiveScanProgressList snapshot={snapshot([frame1, frame2])} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(container.querySelector('[data-item-uid="200"]'));
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest", behavior: "smooth" });

    // A third frame reads 100 again with another quantity: no new item, no scroll.
    const frame3 = { imageUid: "f3", cells: [liveCell(0, "100", 7)] };
    rerender(<LiveScanProgressList snapshot={snapshot([frame1, frame2, frame3])} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it("scrolls without animation when the user prefers reduced motion", () => {
    window.matchMedia = ((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
    })) as unknown as typeof window.matchMedia;
    render(<LiveScanProgressList snapshot={snapshot([{ imageUid: "f1", cells: [liveCell(0, "300", 1)] }])} />);
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest", behavior: "auto" });
  });
});
