/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import {
  createStudentItemsMap,
  updateStudentGiftPlanQuantity,
  type StudentItemsMap,
} from "~/domain/relationship-gift-plan";
import { STUDENT_STATE_STALE_MESSAGE } from "~/domain/student-state-errors";
import {
  RelationshipGiftDetails,
  type RelationshipGiftSaveStatus,
  type RelationshipGiftStudent,
} from "~/components/v2/features/relationship/RelationshipGiftDetails";
import { V2Page } from "~/components/v2/layout";
import type { AllStudentsFavoriteItems } from "~/models/resource";

const student: RelationshipGiftStudent = {
  uid: "student-a",
  name: "키사키(수영복)",
  currentLevel: 20,
  currentExp: null,
  targetLevel: 50,
  items: { "gift-a": 0 },
  order: 1,
};
const item: AllStudentsFavoriteItems = {
  itemUid: "gift-a",
  itemName: "테스트 선물",
  itemRarity: 3,
  favoriteLevels: { 3: { exp: 60, students: [{ uid: student.uid, name: student.name }] } },
};

type Handlers = {
  onSave: jest.Mock<(favoriteLevel: number, studentUids: string[]) => void>;
  onRetrySave: jest.Mock<(favoriteLevel: number) => void>;
  onDismissSaveStatus: jest.Mock<(favoriteLevel: number) => void>;
  onQuantityChange: jest.Mock<(studentUid: string, itemUid: string, quantity: number) => void>;
};

function GiftDetailsHarness({
  handlers,
  status,
  staleWriteBlocked = false,
  savedQuantity = 0,
}: {
  handlers: Handlers;
  status?: RelationshipGiftSaveStatus;
  staleWriteBlocked?: boolean;
  savedQuantity?: number;
}) {
  const [studentItemsMap, setStudentItemsMap] = useState<StudentItemsMap>(() =>
    createStudentItemsMap([{ uid: student.uid, items: { "gift-a": 2 } }]),
  );
  const [initialStudentItems] = useState(() => createStudentItemsMap([{ uid: student.uid, items: { "gift-a": savedQuantity } }]),
  );
  return (
    <RelationshipGiftDetails
      item={item}
      studentItemsMap={studentItemsMap}
      initialStudentItems={initialStudentItems}
      requiredQuantity={2}
      ownedQuantity={null}
      breakdown={[]}
      isAuthenticated
      staleWriteBlocked={staleWriteBlocked}
      commonItemUids={[]}
      saveStatuses={{ 3: status }}
      onQuantityChange={(studentUid, itemUid, quantity) => {
        handlers.onQuantityChange(studentUid, itemUid, quantity);
        setStudentItemsMap((current) => updateStudentGiftPlanQuantity(current, studentUid, itemUid, quantity));
      }}
      onSave={handlers.onSave}
      onRetrySave={handlers.onRetrySave}
      onDismissSaveStatus={handlers.onDismissSaveStatus}
    />
  );
}

function renderGiftDetails({
  status,
  staleWriteBlocked = false,
  // A running or failed save opens the editor by itself.
  openEditor = status === undefined || status.phase === "saved",
  savedQuantity = 0,
}: {
  status?: RelationshipGiftSaveStatus;
  staleWriteBlocked?: boolean;
  openEditor?: boolean;
  savedQuantity?: number;
} = {}) {
  const handlers: Handlers = {
    onSave: jest.fn(),
    onRetrySave: jest.fn(),
    onDismissSaveStatus: jest.fn(),
    onQuantityChange: jest.fn(),
  };
  render(
    <MemoryRouter>
      <div className="mllg-content-area">
        <V2Page width="wide">
          <GiftDetailsHarness
            handlers={handlers}
            status={status}
            staleWriteBlocked={staleWriteBlocked}
            savedQuantity={savedQuantity}
          />
        </V2Page>
      </div>
    </MemoryRouter>,
  );
  if (openEditor) fireEvent.click(screen.getByRole("button", { name: "선물 개수 입력" }));
  return handlers;
}

describe("RelationshipGiftDetails", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    jest.useRealTimers();
  });

  it("shows formatted student variants on separate lines in the read-only gift grid", () => {
    renderGiftDetails({ openEditor: false });

    expect(screen.getByText("키사키")).toBeTruthy();
    expect(screen.getByText("수영복")).toBeTruthy();
  });

  it("scrolls a focused edit row only by its measured overlap with the save bar", () => {
    const windowScrollBy = jest.spyOn(window, "scrollBy").mockImplementation(() => undefined);
    renderGiftDetails();

    const input = screen.getByRole("spinbutton", { name: "키사키(수영복) 테스트 선물 수량" });
    const row = input.closest("[data-gift-edit-row]");
    const scrollContainer = row?.closest<HTMLElement>(".mllg-content-area");
    const saveBar = screen.getByRole("button", { name: "취소" }).parentElement?.parentElement;
    if (!(row instanceof HTMLElement) || !scrollContainer || !(saveBar instanceof HTMLElement)) {
      throw new Error("Expected the gift edit row, scroll container, and save bar to be rendered");
    }
    const scrollBy = jest.fn();
    Object.defineProperty(scrollContainer, "scrollBy", { configurable: true, value: scrollBy });

    const rect = (top: number, bottom: number): DOMRect => ({
      x: 0,
      y: top,
      width: 100,
      height: bottom - top,
      top,
      right: 100,
      bottom,
      left: 0,
      toJSON: () => ({}),
    });
    const rowRect = jest.spyOn(row, "getBoundingClientRect").mockReturnValue(rect(618, 662));
    jest.spyOn(saveBar, "getBoundingClientRect").mockReturnValue(rect(658, 706));

    fireEvent.focusIn(input);
    expect(scrollBy).toHaveBeenCalledTimes(1);
    expect(scrollBy).toHaveBeenCalledWith({ top: 8, behavior: "instant" });

    rowRect.mockReturnValue(rect(600, 640));
    fireEvent.focusIn(input);
    expect(scrollBy).toHaveBeenCalledTimes(1);
    expect(windowScrollBy).not.toHaveBeenCalled();
  });

  it("asks for the changed students of the group to be saved", () => {
    const { onSave } = renderGiftDetails();

    fireEvent.click(screen.getByRole("button", { name: "변경 사항 저장" }));
    expect(onSave).toHaveBeenCalledWith(3, ["student-a"]);
  });

  it("opens the editor for a failed save with its message and retry, even when the editor was not opened", () => {
    const { onRetrySave } = renderGiftDetails({
      status: { phase: "failed", message: "저장하지 못했어요", retryable: true },
      openEditor: false,
    });

    expect(screen.getByText("저장하지 못했어요")).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "키사키(수영복) 테스트 선물 수량" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(onRetrySave).toHaveBeenCalledWith(3);
  });

  it("offers no retry for a failure that cannot be retried", () => {
    renderGiftDetails({ status: { phase: "failed", message: "값이 올바르지 않아요", retryable: false } });

    expect(screen.getByText("값이 올바르지 않아요")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
  });

  it("forgets the failure when the changes are cancelled", () => {
    const { onDismissSaveStatus, onQuantityChange } = renderGiftDetails({
      status: { phase: "failed", message: "저장하지 못했어요", retryable: true },
    });

    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(onQuantityChange).toHaveBeenCalledWith("student-a", "gift-a", 0);
    expect(onDismissSaveStatus).toHaveBeenCalledWith(3);
  });

  it("shows global stale recovery even when this gift has no local save error", () => {
    renderGiftDetails({ staleWriteBlocked: true });

    expect(screen.getByRole("alert").textContent).toBe(STUDENT_STATE_STALE_MESSAGE + "새로고침");
    expect(screen.getByRole("button", { name: "새로고침" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "변경 사항 저장" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
  });

  it("shows a running save and blocks a second one, then reports the saved state", () => {
    const view = renderGiftDetails({ status: { phase: "saving" } });

    expect(screen.getByText("저장 중...")).toBeTruthy();
    expect(screen.getByRole("button", { name: "변경 사항 저장" }).hasAttribute("disabled")).toBe(true);
    view.onSave.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "변경 사항 저장" }));
    expect(view.onSave).not.toHaveBeenCalled();
  });

  it("reports a saved state when nothing was entered after the save", () => {
    renderGiftDetails({ status: { phase: "saved" }, savedQuantity: 2 });

    expect(screen.getByText("저장 완료")).toBeTruthy();
  });

  it("does not announce a save while an amount entered after it is still unsaved", () => {
    renderGiftDetails({ status: { phase: "saved" } });

    expect(screen.queryByText("저장 완료")).toBeNull();
    expect(screen.getByText("1명 변경됨")).toBeTruthy();
  });

  it("keeps an emptied quantity as a draft until the field loses focus, then applies 0", () => {
    const { onQuantityChange } = renderGiftDetails();
    const input = screen.getByRole("spinbutton", { name: "키사키(수영복) 테스트 선물 수량" }) as HTMLInputElement;

    fireEvent.change(input, { target: { value: "" } });
    expect(onQuantityChange).not.toHaveBeenCalled();
    expect(input.value).toBe("");
    fireEvent.blur(input);
    expect(onQuantityChange).toHaveBeenCalledWith("student-a", "gift-a", 0);
  });
});
