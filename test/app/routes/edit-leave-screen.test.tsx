/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRoutesStub, data } from "react-router";

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: jest.fn(),
  getAuthenticator: jest.fn(),
  sessionCookieScope: jest.fn(),
  sessionStorage: jest.fn(),
  sessionValidationStorage: jest.fn(),
}));
jest.mock("~/models/account-security", () => ({ leaveAccount: jest.fn() }));
jest.mock("~/models/sensei", () => ({ getSenseiById: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => ({ error: jest.fn() }) }));
jest.mock("~/lib/analytics-redirect.server", () => ({ createAnalyticsEventsCookie: jest.fn() }));

import LeaveAccount from "~/routes/edit.leave";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function renderLeave(action: () => unknown) {
  const Stub = createRoutesStub([
    { id: "leave", path: "/edit/leave", loader: () => null, action: action as never, Component: LeaveAccount },
    { path: "/edit", Component: () => <p>프로필 화면</p> },
  ]);
  return render(<Stub initialEntries={["/edit/leave"]} />);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("account leave screen", () => {
  it("shows the notice, the leave button and the back link to the profile screen", async () => {
    renderLeave(() => null);

    expect(await screen.findByRole("heading", { name: "회원 탈퇴" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "회원 탈퇴를 진행할까요?" })).toBeTruthy();
    expect(screen.getByText("탈퇴하면 모든 데이터에 접근할 수 없고 복구할 수 없어요. 정말 진행할까요?")).toBeTruthy();
    expect(screen.getByRole("link", { name: /프로필 관리/ }).getAttribute("href")).toBe("/edit");
    expect((screen.getByRole("button", { name: "회원 탈퇴" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("disables the button and shows the processing label while the account is being left", async () => {
    const pending = deferred<null>();
    renderLeave(() => pending.promise);

    fireEvent.click(await screen.findByRole("button", { name: "회원 탈퇴" }));

    const processing = await screen.findByRole("button", { name: "탈퇴 처리 중..." });
    expect((processing as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      pending.resolve(null);
    });
    expect((await screen.findByRole("button", { name: "회원 탈퇴" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows the failure message and keeps the button usable for another try", async () => {
    renderLeave(() => data({ error: { form: "탈퇴 처리에 실패했어요. 잠시 후 다시 시도해주세요." } }, { status: 500 }));

    fireEvent.click(await screen.findByRole("button", { name: "회원 탈퇴" }));

    expect((await screen.findByRole("alert")).textContent).toBe("탈퇴 처리에 실패했어요. 잠시 후 다시 시도해주세요.");
    expect((screen.getByRole("button", { name: "회원 탈퇴" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
