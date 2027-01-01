/**
 * @jest-environment jsdom
 */
import "../../components/v2/layout/layout-test-polyfills";
import { expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { installLayoutTestEnv } from "../../components/v2/layout/layout-test-env";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/models/relationship-level", () => ({
  getStudentStateWriteMode: jest.fn(),
  getRelationshipLevels: jest.fn(),
  removeRelationshipLevel: jest.fn(),
  upsertRelationshipLevel: jest.fn(),
}));
jest.mock("~/models/resource", () => ({ COMMON_FAVORITE_ITEM_UIDS: [], getAllStudentsFavoriteItems: jest.fn() }));
jest.mock("~/models/student", () => ({ getAllStudents: jest.fn() }));
jest.mock("~/models/user-resource-inventory", () => ({ getUserResourceInventoryMap: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({
  getLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));
jest.mock("~/lib/google-analytics-events.client", () => ({
  trackGoogleAnalyticsEvent: jest.fn(),
  trackGoogleAnalyticsEventOncePerPage: jest.fn(),
}));

import RelationshipUtil from "~/routes/utils.relationship";

it("preserves selection, edits made during saving, and other drafts across actual loader revalidation", async () => {
  installLayoutTestEnv();
  const OriginalRequest = globalThis.Request;
  class SubmissionRequest extends OriginalRequest {
    private readonly submittedBody: BodyInit | null | undefined;
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(input, init);
      this.submittedBody = init?.body;
    }
    async json() {
      if (typeof this.submittedBody !== "string") throw new Error("Expected a JSON submission body");
      return JSON.parse(this.submittedBody);
    }
  }
  globalThis.Request = SubmissionRequest;
  const students = ["a", "b"].map((id, order) => ({
    uid: `student-${id}`,
    name: `학생 ${id}`,
    order,
    currentLevel: 20,
    currentExp: null,
    targetLevel: 50,
    items: { [`gift-${id}`]: 1 } as Record<string, number>,
    hasSavedState: true,
  }));
  const gifts = ["a", "b"].map((id) => ({
    itemUid: `gift-${id}`,
    itemName: `선물 ${id}`,
    itemRarity: 3,
    favoriteLevels: { 3: { exp: 60, students: [{ uid: `student-${id}`, name: `학생 ${id}` }] } },
  }));
  let completeSave: () => void = () => undefined;
  const loader = jest.fn(async () => ({
    students: students.map((student) => ({ ...student, items: { ...student.items } })),
    allStudentsFavoriteItems: Promise.resolve({ status: "ready" as const, items: gifts }),
    writeMode: "legacy" as const,
    isAuthenticated: true,
    ownedQuantities: {},
  }));
  const action = jest.fn(async ({ request }: { request: Request }) => {
    const payload = (await request.json()) as Array<{ studentId: string; items: Record<string, number> }>;
    await new Promise<void>((resolve) => {
      completeSave = resolve;
    });
    for (const plan of payload) {
      const student = students.find((entry) => entry.uid === plan.studentId);
      if (student) student.items = { ...plan.items };
    }
    return { success: true };
  });
  const router = createMemoryRouter(
    [
      {
        path: "/utils/relationship",
        loader,
        action,
        Component: RelationshipUtil,
        HydrateFallback: () => null,
      },
    ],
    { initialEntries: ["/utils/relationship?mode=item"] },
  );
  const view = render(<RouterProvider router={router} />);
  try {
    await screen.findByText("선물을 선택해 주세요");
    const choose = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name},`) }));
    choose("선물 b");
    fireEvent.click(screen.getByRole("button", { name: "선물 개수 입력" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "학생 b 선물 b 수량" }), { target: { value: "9" } });
    choose("선물 a");
    fireEvent.click(screen.getByRole("button", { name: "선물 개수 입력" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "학생 a 선물 a 수량" }), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "변경 사항 저장" }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    await screen.findByText("저장 중...");
    fireEvent.change(screen.getByRole("spinbutton", { name: "학생 a 선물 a 수량" }), { target: { value: "5" } });
    await act(async () => {
      completeSave();
    });
    await waitFor(() => expect(loader.mock.calls.length).toBeGreaterThan(1));
    await waitFor(() => expect(router.state.revalidation).toBe("idle"));
    expect((screen.getByRole("spinbutton", { name: "학생 a 선물 a 수량" }) as HTMLInputElement).value).toBe("5");
    expect(screen.getByRole("heading", { name: "선물 a" })).toBeTruthy();
    expect(students[0]?.items["gift-a"]).toBe(3);
    choose("선물 b");
    fireEvent.click(screen.getByRole("button", { name: "선물 개수 입력" }));
    expect((screen.getByRole("spinbutton", { name: "학생 b 선물 b 수량" }) as HTMLInputElement).value).toBe("9");
    expect(students[1]?.items["gift-b"]).toBe(1);
  } finally {
    view.unmount();
    router.dispose();
    globalThis.Request = OriginalRequest;
  }
});
