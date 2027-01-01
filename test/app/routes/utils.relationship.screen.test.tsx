/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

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
jest.mock("~/lib/observability.server", () => ({ getLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }) }));
jest.mock("~/lib/google-analytics-events.client", () => ({
  trackGoogleAnalyticsEvent: jest.fn(),
  trackGoogleAnalyticsEventOncePerPage: jest.fn(),
}));

import RelationshipUtil from "~/routes/utils.relationship";

type SavedBody = { studentId: string; targetLevel: number | null; currentLevel: number | null };

const students = ["a", "b"].map((id, order) => ({
  uid: `student-${id}`,
  name: `학생 ${id}`,
  order,
  currentLevel: 20,
  currentExp: null,
  targetLevel: 50,
  items: {},
  hasSavedState: true,
}));

const originalFetch = global.fetch;
const OriginalRequest = globalThis.Request;

// jsdom's Request cannot read back a JSON body, so the submitted body is kept for the action to parse.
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

function renderRoute(action: (args: { request: Request }) => Promise<unknown>, searchParams = "") {
  const router = createMemoryRouter(
    [
      {
        path: "/utils/relationship",
        Component: RelationshipUtil,
        HydrateFallback: () => null,
        loader: () => ({
          students,
          allStudentsFavoriteItems: Promise.resolve({ status: "ready" as const, items: [] }),
          writeMode: "legacy" as const,
          isAuthenticated: true,
          ownedQuantities: {},
        }),
        action,
      },
    ],
    { initialEntries: [`/utils/relationship${searchParams}`] },
  );
  const view = render(<RouterProvider router={router} />);
  return { router, ...view };
}

const chooseStudent = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));
const targetRank = (name: string) => screen.getByRole("spinbutton", { name: `${name} 목표 랭크` }) as HTMLInputElement;

describe("RelationshipUtil screen", () => {
  beforeEach(() => {
    installLayoutTestEnv();
    globalThis.Request = SubmissionRequest;
    global.fetch = jest.fn<typeof fetch>(async (input) => {
      const uid = decodeURIComponent(String(input).split("/").at(-2) ?? "");
      return { ok: true, json: async () => ({ uid, name: uid, favoriteItems: [] }) } as Response;
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    globalThis.Request = OriginalRequest;
  });

  it("orders the screen as the student, the rank card, the result and the gift list", async () => {
    const { router, container } = renderRoute(async () => ({ success: true }), "?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });

    const sections = [...container.querySelectorAll(".v2-main section[aria-label]")].map((section) =>
      section.getAttribute("aria-label"),
    );
    expect(sections.indexOf("인연 랭크")).toBeGreaterThanOrEqual(0);
    expect(sections.slice(0, 3)).toEqual(["인연 랭크", "계산 결과", "선물 목록"]);
    expect(screen.getByRole("heading", { name: "학생 a" })).toBeTruthy();
    router.dispose();
  });

  it("saves once, 500 ms after the last edit", async () => {
    const action = jest.fn(async (_args: { request: Request }) => ({ success: true }));
    const { router } = renderRoute(action, "?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });

    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(action).not.toHaveBeenCalled();
    fireEvent.change(targetRank("학생 a"), { target: { value: "70" } });

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1), { timeout: 2000 });
    const body = (await action.mock.calls[0]?.[0].request.json()) as SavedBody;
    expect(body).toMatchObject({ studentId: "student-a", targetLevel: 70 });
    router.dispose();
  });

  it("flushes the pending edit when another student is chosen and keeps each student's draft", async () => {
    // The save never completes, so the drafts are the only place the edit lives.
    const action = jest.fn(
      (_args: { request: Request }) =>
        new Promise<unknown>(() => {
          /* pending */
        }),
    );
    const { router } = renderRoute(action, "?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });

    fireEvent.change(targetRank("학생 a"), { target: { value: "65" } });
    // Pressing a student leaves the field first.
    fireEvent.blur(targetRank("학생 a"));
    chooseStudent("학생 b");

    // Leaving the student submits the edit at once instead of waiting for the debounce.
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1), { timeout: 400 });
    const body = (await action.mock.calls[0]?.[0].request.json()) as SavedBody;
    expect(body).toMatchObject({ studentId: "student-a", targetLevel: 65 });

    await screen.findByRole("heading", { name: "학생 b" });
    expect(targetRank("학생 b").value).toBe("50");

    chooseStudent("학생 a");
    await screen.findByRole("heading", { name: "학생 a" });
    expect(targetRank("학생 a").value).toBe("65");
    router.dispose();
  });
});
