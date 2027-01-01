/** @jest-environment jsdom */
import "../../layout/layout-test-polyfills";
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RelationshipGiftTile } from "~/components/v2/features/relationship/RelationshipGiftTile";
import type { StudentFavoriteGift } from "~/domain/relationship-gifts";

// jsdom has no PointerEvent, so the pointer type the tile reads would never arrive.
if (typeof window.PointerEvent === "undefined") {
  class PointerEventStub extends MouseEvent {
    readonly pointerType: string;
    constructor(type: string, init: MouseEventInit & { pointerType?: string } = {}) {
      super(type, init);
      this.pointerType = init.pointerType ?? "";
    }
  }
  Object.defineProperty(window, "PointerEvent", { configurable: true, value: PointerEventStub });
}

const gift: StudentFavoriteGift = {
  item: { uid: "5103", name: "선물", rarity: 4 },
  exp: 180,
  favoriteLevel: 3,
  favorited: true,
};

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

function rowOf(label: string): HTMLElement {
  const row = screen.getByText(label).closest("div");
  if (!row) throw new Error(`Expected a row for ${label}`);
  return row;
}

describe("RelationshipGiftTile quantities", () => {
  it("shows EXP, required and owned rows with a target input", () => {
    render(<RelationshipGiftTile gift={gift} quantity={4} requiredQuantity={10} ownedQuantity={12} />);

    expect(rowOf("EXP").textContent).toBe("EXP180");
    expect(rowOf("필요").textContent).toBe("필요10");
    expect(rowOf("보유").textContent).toBe("보유12");
    expect((screen.getByRole("spinbutton", { name: "선물 수량" }) as HTMLInputElement).value).toBe("4");
    expect(screen.getByText("목표")).toBeTruthy();
    expect(screen.getByAltText("선호 3단계")).toBeTruthy();
  });

  it("dims the required and owned rows when no student needs the gift", () => {
    render(<RelationshipGiftTile gift={gift} requiredQuantity={0} ownedQuantity={24} />);

    expect(rowOf("필요").className).toContain("opacity-45");
    expect(rowOf("보유").className).toContain("opacity-45");
    expect(rowOf("EXP").className).not.toContain("opacity-45");
  });

  it("keeps the rows at full strength while the gift is needed", () => {
    render(<RelationshipGiftTile gift={gift} requiredQuantity={3} ownedQuantity={24} />);

    expect(rowOf("필요").className).not.toContain("opacity-45");
    expect(rowOf("보유").className).not.toContain("opacity-45");
  });

  it("marks the owned quantity as short in the danger color and says so to assistive technology", () => {
    render(<RelationshipGiftTile gift={gift} requiredQuantity={20} ownedQuantity={0} />);

    const owned = rowOf("보유").querySelector("dd > span");
    expect(owned?.className).toContain("text-v2-danger");
    expect(owned?.textContent).toBe("0 부족");
    expect(owned?.querySelector(".sr-only")?.textContent).toBe(" 부족");
  });

  it("does not mark the owned quantity as short when it covers the requirement", () => {
    render(<RelationshipGiftTile gift={gift} requiredQuantity={5} ownedQuantity={5} />);

    const owned = rowOf("보유").querySelector("dd > span");
    expect(owned?.className).not.toContain("text-v2-danger");
    expect(owned?.textContent).toBe("5");
  });

  it("hides the comparison for a guest, who has no plans or inventory", () => {
    render(<RelationshipGiftTile gift={gift} showQuantityComparison={false} />);

    expect(screen.queryByText("필요")).toBeNull();
    expect(screen.queryByText("보유")).toBeNull();
    expect(screen.getByText("EXP")).toBeTruthy();
  });

  it("shows the used quantity instead of a target input when the owned gifts are given", () => {
    render(
      <RelationshipGiftTile
        gift={gift}
        ownedMode
        excludeOtherStudents
        quantity={7}
        ownedQuantity={10}
        allocatedQuantity={3}
      />,
    );

    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(rowOf("사용").textContent).toBe("사용7");
    expect(rowOf("보유").textContent).toBe("보유10");
    expect(rowOf("다른 학생").textContent).toBe("다른 학생3");
  });
});

describe("RelationshipGiftTile quantity input", () => {
  it("keeps an emptied quantity as a draft until the field loses focus, then applies 0", () => {
    const onQuantityChange = jest.fn();
    render(<RelationshipGiftTile gift={gift} quantity={3} onQuantityChange={onQuantityChange} />);
    const input = screen.getByRole("spinbutton") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "" } });
    expect(onQuantityChange).not.toHaveBeenCalled();
    expect(input.value).toBe("");
    fireEvent.blur(input);
    expect(onQuantityChange).toHaveBeenCalledWith(0);
  });
});

describe("RelationshipGiftTile breakdown", () => {
  const breakdown = [{ studentUid: "10000", name: "아루", quantity: 10 }];

  function renderTile() {
    render(
      <RelationshipGiftTile gift={gift} requiredQuantity={10} ownedQuantity={0} breakdown={breakdown} />,
    );
    return screen.getByRole("button", { name: /필요/ });
  }

  it("opens only from the required quantity and stays open while crossing to the popover", async () => {
    jest.useFakeTimers();
    const trigger = renderTile();
    const owned = screen.getByText("보유").parentElement as HTMLElement;
    expect(trigger.contains(owned)).toBe(false);
    fireEvent.pointerEnter(owned, { pointerType: "mouse" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.pointerEnter(trigger, { pointerType: "mouse" });
    const panel = await screen.findByRole("dialog", { name: "필요한 학생별 선물 수량" });
    expect(panel.textContent).toContain("아루");
    fireEvent.pointerLeave(trigger, { pointerType: "mouse" });
    fireEvent.pointerEnter(panel, { pointerType: "mouse" });
    act(() => jest.advanceTimersByTime(200));
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.pointerLeave(panel, { pointerType: "mouse" });
    act(() => jest.advanceTimersByTime(200));
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("keeps a click open after hover and closes on Escape with the focus returned", async () => {
    jest.useFakeTimers();
    const trigger = renderTile();
    fireEvent.pointerEnter(trigger, { pointerType: "mouse" });
    await screen.findByRole("dialog", { name: "필요한 학생별 선물 수량" });
    fireEvent.click(trigger);
    fireEvent.pointerLeave(trigger, { pointerType: "mouse" });
    act(() => jest.advanceTimersByTime(200));
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(trigger.getAttribute("aria-expanded")).toBe("false"));
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens on a tap without a mouse and closes on the next tap", () => {
    const trigger = renderTile();

    fireEvent.pointerEnter(trigger, { pointerType: "touch" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("dialog", { name: "필요한 학생별 선물 수량" }).textContent).toContain("10개");
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("is plain text without a breakdown", () => {
    render(<RelationshipGiftTile gift={gift} requiredQuantity={0} ownedQuantity={0} breakdown={[]} />);

    expect(screen.queryByRole("button", { name: /필요/ })).toBeNull();
    expect(screen.getByText("필요")).toBeTruthy();
  });
});
