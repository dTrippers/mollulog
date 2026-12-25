/**
 * @jest-environment jsdom
 */
import "../../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { type Dispatch, type SetStateAction, useState } from "react";
import { MemoryRouter } from "react-router";
import { V2Page } from "~/components/v2/layout";
import { STUDENT_STATE_STALE_MESSAGE } from "~/domain/student-state-errors";
import {
  RelationshipStudentScreen,
  type RelationshipState,
} from "~/routes/utils.relationship._components/RelationshipStudentScreen";
import type { RelationshipGiftCalculationMode } from "~/routes/utils.relationship._components/relationship-types";
import { installLayoutTestEnv } from "../../components/v2/layout/layout-test-env";

const fetchMock = jest.fn<typeof fetch>();
const originalFetch = global.fetch;

function jsonResponse(value: unknown): Response {
  return { ok: true, json: async () => value } as Response;
}

const gift = (uid: string, name: string, favoriteLevel: number, exp: number, rarity = 3, favorited = true) => ({
  favorited,
  favoriteLevel,
  exp,
  item: { uid, name, rarity },
});

function giftsResponse(favoriteItems: ReturnType<typeof gift>[]) {
  return jsonResponse({ uid: "student-a", name: "테스트 학생", favoriteItems });
}

type Options = {
  relationship?: RelationshipState;
  nullableSemantics?: boolean;
  isAuthenticated?: boolean;
  giftCalculationMode?: RelationshipGiftCalculationMode;
  staleWriteBlocked?: boolean;
  saveError?: string | null;
  onRetry?: (() => void) | null;
  saveState?: "idle" | "pending" | "submitting" | "loading";
  saveSuccess?: boolean;
  canReset?: boolean;
  ownedQuantities?: Record<string, number> | null;
  requiredQuantities?: Record<string, number>;
  quantityBreakdowns?: Record<string, { studentUid: string; name: string; quantity: number }[]>;
  onSignIn?: () => void;
  onDelete?: () => void;
  onGiftExpChange?: (exp: number) => void;
};

function Harness({ options }: { options: Options }) {
  const [relationship, setRelationship] = useState<RelationshipState>(
    options.relationship ?? { currentLevel: 20, currentExp: null, targetLevel: 50, items: {} },
  );
  const [mode, setMode] = useState<RelationshipGiftCalculationMode>(options.giftCalculationMode ?? "manual");
  return (
    <V2Page width="wide">
      <RelationshipStudentScreen
        student={{ uid: "student-a", name: "테스트 학생" }}
        isAuthenticated={options.isAuthenticated ?? false}
        nullableSemantics={options.nullableSemantics ?? false}
        relationship={relationship}
        giftCalculationMode={mode}
        onGiftCalculationModeChange={setMode}
        saveState={options.saveState ?? "idle"}
        saveError={options.saveError ?? null}
        saveSuccess={options.saveSuccess ?? false}
        staleWriteBlocked={options.staleWriteBlocked ?? false}
        onRetry={options.onRetry ?? null}
        canReset={options.canReset ?? false}
        requiredQuantities={options.requiredQuantities ?? {}}
        quantityBreakdowns={options.quantityBreakdowns ?? {}}
        ownedQuantities={options.ownedQuantities ?? null}
        onRelationshipChange={setRelationship as Dispatch<SetStateAction<RelationshipState>>}
        onGiftExpChange={options.onGiftExpChange ?? (() => undefined)}
        onDelete={options.onDelete ?? (() => undefined)}
        onSignIn={options.onSignIn ?? (() => undefined)}
        onChooseAnotherStudent={() => undefined}
      />
    </V2Page>
  );
}

function renderStudentScreen(options: Options = {}) {
  return render(
    <MemoryRouter>
      <Harness options={options} />
    </MemoryRouter>,
  );
}

const resultSection = () => screen.getByRole("region", { name: "계산 결과" });
const requiredCells = () => [...resultSection().querySelectorAll("li")].map((cell) => cell.textContent ?? "");
const mode = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  installLayoutTestEnv();
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => new Promise<Response>(() => undefined));
  global.fetch = fetchMock;
});

afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

describe("RelationshipStudentScreen layout", () => {
  it("puts the rank card before the result and the result before the gift list", () => {
    const { container } = renderStudentScreen();
    const labels = [...container.querySelectorAll("section[aria-label]")].map((section) =>
      section.getAttribute("aria-label"),
    );

    expect(labels.indexOf("인연 랭크")).toBeLessThan(labels.findIndex((label) => label?.startsWith("계산 결과")));
    expect(labels.findIndex((label) => label?.startsWith("계산 결과"))).toBeLessThan(labels.indexOf("선물 목록"));
  });

  it("names the two ways to give gifts as chips ahead of the rank card", () => {
    renderStudentScreen();

    expect(mode("선물 수량 입력").getAttribute("aria-pressed")).toBe("true");
    expect(mode("보유한 모든 선물 주기").getAttribute("aria-pressed")).toBe("false");
  });
});

describe("RelationshipStudentScreen worked example", () => {
  it("shows the same result and eight cells for rank 34 to 50 with 10 gifts of 240 EXP and 5 of 180 EXP", async () => {
    fetchMock.mockResolvedValueOnce(giftsResponse([gift("g240", "선물 240", 4, 240, 4), gift("g180", "선물 180", 3, 180, 4)]));
    renderStudentScreen({
      relationship: { currentLevel: 34, currentExp: null, targetLevel: 50, items: { g240: 10, g180: 5 } },
    });

    await screen.findByRole("spinbutton", { name: "선물 240 수량" });
    expect(resultSection().textContent).toContain("16,845");
    expect(resultSection().textContent).toContain("다음 랭크까지 325 EXP");
    expect(requiredCells().map((text) => text.match(/[\d,]+[개번]$/)?.[0])).toEqual([
      "422개",
      "281개",
      "211개",
      "141개",
      "94개",
      "71개",
      "1,123번",
      "674번",
    ]);
  });

  it("recalculates from the quantity typed into a tile", async () => {
    fetchMock.mockResolvedValueOnce(giftsResponse([gift("g240", "선물 240", 4, 240, 4)]));
    renderStudentScreen({ relationship: { currentLevel: 34, currentExp: null, targetLevel: 50, items: {} } });

    fireEvent.change(await screen.findByRole("spinbutton", { name: "선물 240 수량" }), { target: { value: "10" } });
    await waitFor(() => expect(resultSection().textContent).toContain("17,745"));
  });

  it("states a reached target with the exceeding EXP and zero in every cell", async () => {
    fetchMock.mockResolvedValueOnce(giftsResponse([gift("g240", "선물 240", 4, 240, 4)]));
    renderStudentScreen({
      relationship: { currentLevel: 49, currentExp: null, targetLevel: 50, items: { g240: 20 } },
    });

    await screen.findByRole("spinbutton", { name: "선물 240 수량" });
    expect(resultSection().textContent).toContain("도달 완료");
    expect(resultSection().textContent).toMatch(/[\d,]+ EXP 초과/);
    expect(requiredCells().every((text) => /0[개번]$/.test(text))).toBe(true);
  });

  it("holds the calculation when a rank is empty and never reports a zero", async () => {
    fetchMock.mockResolvedValueOnce(giftsResponse([]));
    renderStudentScreen({
      nullableSemantics: true,
      relationship: { currentLevel: null, currentExp: null, targetLevel: 50, items: {} },
    });

    await screen.findByText("선물 정보가 없어요.");
    expect(resultSection().textContent).toContain("현재 랭크를 입력하면 계산할 수 있어요.");
    expect(resultSection().textContent).not.toContain("도달 랭크");
    expect(requiredCells().every((text) => text.endsWith("-"))).toBe(true);
  });

  it("names both ranks when neither is entered", async () => {
    fetchMock.mockResolvedValueOnce(giftsResponse([]));
    renderStudentScreen({
      nullableSemantics: true,
      relationship: { currentLevel: null, currentExp: null, targetLevel: null, items: {} },
    });

    await screen.findByText("선물 정보가 없어요.");
    expect(resultSection().textContent).toContain("현재 랭크와 목표 랭크를 입력하면 계산할 수 있어요.");
  });
});

describe("RelationshipStudentScreen gift data states", () => {
  it("replaces loading skeletons with an error and retries the student item request", async () => {
    fetchMock.mockRejectedValueOnce(new Error("private source failure"));
    fetchMock.mockResolvedValueOnce(giftsResponse([]));

    renderStudentScreen();
    expect(screen.getByLabelText("계산 결과 불러오는 중")).toBeTruthy();
    await screen.findByText("선물 목록을 불러오지 못했어요.");
    expect(screen.queryByLabelText("계산 결과 불러오는 중")).toBeNull();
    expect(resultSection().textContent).toContain("선물 정보를 불러오지 못해 계산할 수 없어요.");
    expect(document.body.textContent).not.toContain("private source failure");

    fireEvent.click(screen.getAllByRole("button", { name: "다시 시도" })[0] as HTMLElement);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await screen.findByText("선물 정보가 없어요.");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("exposes the favorite-only filter as an on/off switch", async () => {
    fetchMock.mockResolvedValueOnce(
      giftsResponse([gift("fav", "좋아하는 선물", 3, 60), gift("common", "공통 선물", 3, 60, 3, false)]),
    );
    renderStudentScreen();
    const favoriteOnly = screen.getByRole("switch", { name: "좋아하는 선물만 보기" });

    await screen.findByRole("spinbutton", { name: "좋아하는 선물 수량" });
    expect(favoriteOnly.getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByRole("spinbutton", { name: "공통 선물 수량" })).toBeNull();
    fireEvent.click(favoriteOnly);
    expect(screen.getByRole("switch", { name: "좋아하는 선물만 보기" }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("spinbutton", { name: "공통 선물 수량" })).toBeTruthy();
  });
});

describe("RelationshipStudentScreen quantities against plans and inventory", () => {
  const needed = gift("needed", "필요한 선물", 3, 60);
  const unneeded = gift("unneeded", "필요 없는 선물", 3, 60);

  it("dims the rows of a gift nobody needs and marks a short inventory", async () => {
    fetchMock.mockResolvedValueOnce(giftsResponse([needed, unneeded]));
    renderStudentScreen({
      isAuthenticated: true,
      ownedQuantities: { needed: 0, unneeded: 24 },
      requiredQuantities: { needed: 20 },
    });

    const neededInput = await screen.findByRole("spinbutton", { name: "필요한 선물 수량" });
    const unneededInput = screen.getByRole("spinbutton", { name: "필요 없는 선물 수량" });
    const tileOf = (input: HTMLElement) => input.closest("div.flex-col") as HTMLElement;
    const rowOf = (tile: HTMLElement, label: string) => {
      const row = [...tile.querySelectorAll("dl > div")].find((candidate) => candidate.textContent?.startsWith(label));
      if (!row) throw new Error(`Expected a ${label} row`);
      return row;
    };

    expect(rowOf(tileOf(unneededInput), "필요").className).toContain("opacity-45");
    expect(rowOf(tileOf(unneededInput), "보유").className).toContain("opacity-45");
    expect(rowOf(tileOf(neededInput), "필요").className).not.toContain("opacity-45");
    expect(rowOf(tileOf(neededInput), "보유").textContent).toBe("보유0 부족");
    expect(rowOf(tileOf(neededInput), "보유").querySelector(".text-v2-danger")).toBeTruthy();
  });

  it("does not show inventory comparisons to guests", async () => {
    fetchMock.mockResolvedValueOnce(giftsResponse([needed]));
    renderStudentScreen();

    await screen.findByRole("spinbutton", { name: "필요한 선물 수량" });
    expect(screen.queryByText("보유")).toBeNull();
    expect(screen.queryByText("필요")).toBeNull();
  });

  it("asks guests to sign in before choosing to give the owned gifts", () => {
    const onSignIn = jest.fn();
    renderStudentScreen({ onSignIn });

    fireEvent.click(mode("보유한 모든 선물 주기"));
    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(mode("선물 수량 입력").getAttribute("aria-pressed")).toBe("true");
    expect(mode("보유한 모든 선물 주기").getAttribute("aria-pressed")).toBe("false");
  });

  it("gives every owned gift and counts the EXP it earns", async () => {
    fetchMock.mockResolvedValueOnce(giftsResponse([needed]));
    renderStudentScreen({
      isAuthenticated: true,
      giftCalculationMode: "owned",
      ownedQuantities: { needed: 10 },
    });

    expect(await screen.findByText(/총 10개로 600 EXP를 얻을 수 있어요\./)).toBeTruthy();
    expect(screen.queryByRole("spinbutton", { name: "필요한 선물 수량" })).toBeNull();
  });

  it("subtracts what other students' plans hold and distinguishes the empty result", async () => {
    fetchMock.mockResolvedValueOnce(giftsResponse([needed]));
    renderStudentScreen({
      isAuthenticated: true,
      giftCalculationMode: "owned",
      ownedQuantities: { needed: 1 },
      requiredQuantities: { needed: 1 },
      quantityBreakdowns: { needed: [{ studentUid: "other", name: "다른 학생", quantity: 1 }] },
    });

    await screen.findByText(/총 1개로 60 EXP/);
    fireEvent.click(screen.getByRole("button", { name: "다른 학생 배정분 제외" }));
    expect(await screen.findByText("다른 학생 배정분을 제외하면 남은 선물이 없어요.")).toBeTruthy();
    // Nothing is left to give, so the whole 27,330 EXP is still missing.
    expect(resultSection().textContent).toContain("27,330");
  });

  it("counts the gifts actually left out, not what the other students planned", async () => {
    // Owned A 1 and B 2; the others planned A 10 and nothing of B. Only the 1 owned A is left out.
    fetchMock.mockResolvedValueOnce(giftsResponse([gift("a", "선물 a", 3, 60), gift("b", "선물 b", 3, 60)]));
    renderStudentScreen({
      isAuthenticated: true,
      giftCalculationMode: "owned",
      ownedQuantities: { a: 1, b: 2 },
      quantityBreakdowns: { a: [{ studentUid: "other", name: "다른 학생", quantity: 10 }] },
    });

    await screen.findByText(/총 3개로 180 EXP/);
    fireEvent.click(screen.getByRole("button", { name: "다른 학생 배정분 제외" }));
    expect(await screen.findByText(/총 2개로 120 EXP/)).toBeTruthy();
    expect(screen.getByText(/다른 학생 배정분 1개는 제외했어요\./)).toBeTruthy();
    expect(screen.queryByText(/배정분 10개/)).toBeNull();
  });

  it("leaves the excluded-gifts sentence out when nothing is excluded", async () => {
    // The other students planned a gift this student does not like and none of the owned ones.
    fetchMock.mockResolvedValueOnce(giftsResponse([gift("a", "선물 a", 3, 60)]));
    renderStudentScreen({
      isAuthenticated: true,
      giftCalculationMode: "owned",
      ownedQuantities: { a: 4 },
      quantityBreakdowns: { unrelated: [{ studentUid: "other", name: "다른 학생", quantity: 7 }] },
    });

    await screen.findByText(/총 4개로 240 EXP/);
    fireEvent.click(screen.getByRole("button", { name: "다른 학생 배정분 제외" }));
    await screen.findByText(/총 4개로 240 EXP/);
    expect(screen.queryByText(/제외했어요/)).toBeNull();
  });

  it("states when a signed-in user has no owned gifts", async () => {
    fetchMock.mockResolvedValueOnce(giftsResponse([needed]));
    renderStudentScreen({ isAuthenticated: true, giftCalculationMode: "owned", ownedQuantities: {} });

    expect(await screen.findByText("재화 플래너에 등록된 보유 선물이 없어요.")).toBeTruthy();
  });

  it("reports the gift EXP of the result for the usage event", async () => {
    fetchMock.mockResolvedValueOnce(giftsResponse([needed]));
    const onGiftExpChange = jest.fn();
    renderStudentScreen({
      relationship: { currentLevel: 20, currentExp: null, targetLevel: 50, items: { needed: 3 } },
      onGiftExpChange,
    });

    await waitFor(() => expect(onGiftExpChange).toHaveBeenLastCalledWith(180));
  });
});

describe("RelationshipStudentScreen save state", () => {
  it("keeps stale writes blocked and offers a refresh instead of a retry", () => {
    renderStudentScreen({ staleWriteBlocked: true });

    expect(screen.getByRole("alert").textContent).toContain(STUDENT_STATE_STALE_MESSAGE);
    expect(screen.getByRole("button", { name: "새로고침" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
  });

  it("exposes the existing retry callback after a save failure", () => {
    const onRetry = jest.fn();
    renderStudentScreen({ saveError: "저장하지 못했어요", onRetry });

    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows saving and saved states", () => {
    const { unmount } = renderStudentScreen({ saveState: "pending" });
    expect(screen.getByRole("status").textContent).toContain("저장 중");
    unmount();

    renderStudentScreen({ saveSuccess: true });
    expect(screen.getByRole("status").textContent).toContain("저장됨");
  });

  it("offers the reset only when something can be cleared and passes it on", () => {
    const onDelete = jest.fn();
    const { unmount } = renderStudentScreen({ canReset: false, onDelete });
    expect(screen.queryByRole("button", { name: "초기화" })).toBeNull();
    unmount();

    renderStudentScreen({ canReset: true, onDelete });
    fireEvent.click(screen.getByRole("button", { name: "초기화" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
