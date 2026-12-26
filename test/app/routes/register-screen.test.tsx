/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRoutesStub } from "react-router";

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: jest.fn(),
  getAuthenticator: jest.fn(),
  getPendingSenseiRegistrationUid: jest.fn(),
  pendingSenseiRegistrationSessionKey: "pendingRegistration",
  redirectTo: jest.fn(),
  sessionStorage: jest.fn(),
}));
jest.mock("~/models/auth-identity", () => ({ createSenseiWithAuthIdentity: jest.fn(), getSenseiByAuthIdentity: jest.fn() }));
jest.mock("~/models/pending-sensei-registration", () => ({
  getPendingSenseiRegistration: jest.fn(),
  deletePendingSenseiRegistration: jest.fn(),
}));
jest.mock("~/models/sensei", () => ({ getSenseiById: jest.fn(), getSenseiByUsername: jest.fn() }));
jest.mock("~/models/student", () => ({ getAllStudents: jest.fn() }));
const mockRememberPendingAuthEvent = jest.fn();
jest.mock("~/lib/google-analytics-events.client", () => ({
  rememberPendingAuthEvent: (...args: unknown[]) => mockRememberPendingAuthEvent(...args),
}));

import Register from "~/routes/register";

const allStudents = [
  { uid: "10000", name: "호시노", order: 1 },
  { uid: "10001", name: "호시노(수영복)", order: 2 },
  { uid: "10002", name: "아리스", order: 3 },
];

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function renderRegister(action: () => unknown = () => null) {
  const Stub = createRoutesStub([
    {
      id: "register",
      path: "/register",
      loader: () => ({ authEvent: "sign_up", authMethod: "google", allStudents }),
      action: action as never,
      Component: Register as never,
    },
  ]);
  return render(<Stub initialEntries={["/register"]} />);
}

const usernameInput = () => screen.getByLabelText("닉네임") as HTMLInputElement;
const friendCodeInput = () => screen.getByLabelText("친구 코드") as HTMLInputElement;
const bioInput = () => screen.getByLabelText("자기소개") as HTMLTextAreaElement;
const submitButton = (name = "선생님 등록하기") => screen.getByRole("button", { name }) as HTMLButtonElement;

beforeEach(() => {
  jest.clearAllMocks();
});

describe("register screen", () => {
  it("shows the four fields with their hints, tags and placeholders under one page header", async () => {
    renderRegister();

    expect(await screen.findByRole("heading", { level: 1, name: "선생님 등록" })).toBeTruthy();
    expect(screen.getByText("프로필 정보는 다른 사람에게 표시돼요")).toBeTruthy();
    // The form has no section heading of its own.
    expect(screen.getAllByRole("heading")).toHaveLength(1);

    expect(usernameInput().placeholder).toBe("닉네임 입력");
    expect(usernameInput().required).toBe(true);
    expect(screen.getByText("4~20글자의 영숫자 및 _ 기호")).toBeTruthy();
    expect(friendCodeInput().placeholder).toBe("[소셜] > [친구] > [ID 카드]에서 확인");
    expect(screen.getByText("8자리 영문자")).toBeTruthy();
    expect(bioInput().placeholder).toBe("자기소개 입력");
    expect(screen.getByText("100글자까지")).toBeTruthy();
    expect(screen.getByRole("button", { name: /프로필 학생/ }).textContent).toContain("프로필 학생 선택");
    // 닉네임 is required, the other three are optional.
    expect(screen.getAllByText("필수")).toHaveLength(1);
    expect((screen.getByLabelText("닉네임") as HTMLInputElement).required).toBe(true);
    expect(screen.queryByText("선택")).toBeNull();
    expect(submitButton().disabled).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("remembers the pending sign-up event for analytics", async () => {
    renderRegister();
    await screen.findByRole("heading", { level: 1 });

    expect(mockRememberPendingAuthEvent).toHaveBeenCalledWith("sign_up", "google");
  });

  it("disables the button and shows the submitting label while the registration runs", async () => {
    const pending = deferred<null>();
    renderRegister(() => pending.promise);
    await screen.findByRole("heading", { level: 1 });

    fireEvent.change(usernameInput(), { target: { value: "teacher" } });
    fireEvent.click(submitButton());

    const submitting = await screen.findByRole("button", { name: "등록 중..." });
    expect((submitting as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      pending.resolve(null);
    });
    await waitFor(() => expect(submitButton().disabled).toBe(false));
  });

  it("shows a taken nickname once at the field, marks the field and moves the focus to it", async () => {
    renderRegister(() => ({
      error: { username: "이미 사용 중인 닉네임이에요." },
      values: { username: "teacher", profileStudentId: null, friendCode: "ABCDEFGH", bio: "안녕하세요" },
    }));
    await screen.findByRole("heading", { level: 1 });

    fireEvent.change(usernameInput(), { target: { value: "teacher" } });
    fireEvent.change(friendCodeInput(), { target: { value: "ABCDEFGH" } });
    fireEvent.change(bioInput(), { target: { value: "안녕하세요" } });
    fireEvent.click(submitButton());

    const message = await screen.findByText("이미 사용 중인 닉네임이에요.");
    expect(screen.getAllByText("이미 사용 중인 닉네임이에요.")).toHaveLength(1);
    expect(usernameInput().getAttribute("aria-invalid")).toBe("true");
    expect(usernameInput().getAttribute("aria-describedby")?.split(" ")).toContain(message.id);
    await waitFor(() => expect(document.activeElement).toBe(usernameInput()));
    // The other fields are not marked.
    expect(friendCodeInput().getAttribute("aria-invalid")).toBeNull();
    expect(bioInput().getAttribute("aria-invalid")).toBeNull();
    // Everything entered stays.
    expect(usernameInput().value).toBe("teacher");
    expect(friendCodeInput().value).toBe("ABCDEFGH");
    expect(bioInput().value).toBe("안녕하세요");
  });

  it("keeps the chosen profile student after a failed registration", async () => {
    let submitted: Record<string, unknown> = {};
    renderRegister(() => {
      // The Request of the test environment has no body, so read what the form would send.
      submitted = Object.fromEntries(new FormData(document.querySelector("form") as HTMLFormElement));
      return { error: { friendCode: "친구 코드는 알파벳 8글자예요." }, values: submitted };
    });
    await screen.findByRole("heading", { level: 1 });

    fireEvent.change(usernameInput(), { target: { value: "teacher" } });
    fireEvent.click(screen.getByRole("button", { name: /프로필 학생/ }));
    fireEvent.click(await screen.findByRole("option", { name: "아리스" }));
    fireEvent.change(friendCodeInput(), { target: { value: "ABC" } });
    fireEvent.click(submitButton());

    await screen.findByText("친구 코드는 알파벳 8글자예요.");
    expect(submitted).toEqual({ username: "teacher", profileStudentId: "10002", friendCode: "ABC", bio: "" });
    expect(screen.getByRole("button", { name: "프로필 학생 아리스" })).toBeTruthy();
    expect(
      (document.querySelector('input[name="profileStudentId"]') as HTMLInputElement).value,
    ).toBe("10002");
    await waitFor(() => expect(document.activeElement).toBe(friendCodeInput()));
    expect(friendCodeInput().getAttribute("aria-invalid")).toBe("true");
  });

  it("puts the focus on the first field in screen order when several fields fail", async () => {
    renderRegister(() => ({
      error: { friendCode: "친구 코드는 알파벳 8글자예요.", bio: "100글자 이하로 작성해주세요." },
      values: { username: "teacher", profileStudentId: null, friendCode: "ABC", bio: "가".repeat(101) },
    }));
    await screen.findByRole("heading", { level: 1 });

    fireEvent.change(usernameInput(), { target: { value: "teacher" } });
    fireEvent.click(submitButton());

    await screen.findByText("100글자 이하로 작성해주세요.");
    await waitFor(() => expect(document.activeElement).toBe(friendCodeInput()));
    expect(bioInput().getAttribute("aria-invalid")).toBe("true");
  });

  it("shows a registration failure once, next to the button, and keeps the values", async () => {
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderRegister(() => ({
      error: { form: "선생님 등록에 실패했어요." },
      values: { username: "teacher", profileStudentId: null, friendCode: "", bio: "" },
    }));
    await screen.findByRole("heading", { level: 1 });

    fireEvent.change(usernameInput(), { target: { value: "teacher" } });
    fireEvent.click(submitButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("선생님 등록에 실패했어요.");
    // No field has an error to focus, so the notice is brought into view instead.
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect(scrollIntoView.mock.contexts[0]).toBe(alert);
    expect(screen.getAllByText("선생님 등록에 실패했어요.")).toHaveLength(1);
    expect(usernameInput().value).toBe("teacher");
    expect(usernameInput().getAttribute("aria-invalid")).toBeNull();
    expect(submitButton().disabled).toBe(false);
    // The notice sits right above the button that retries.
    expect(alert.nextElementSibling?.contains(submitButton())).toBe(true);
  });

  it("moves the focus again when the same error comes back on a second try", async () => {
    renderRegister(() => ({
      error: { username: "이미 사용 중인 닉네임이에요." },
      values: { username: "teacher", profileStudentId: null, friendCode: "", bio: "" },
    }));
    await screen.findByRole("heading", { level: 1 });

    fireEvent.change(usernameInput(), { target: { value: "teacher" } });
    fireEvent.click(submitButton());
    await waitFor(() => expect(document.activeElement).toBe(usernameInput()));

    bioInput().focus();
    fireEvent.click(submitButton());

    await waitFor(() => expect(document.activeElement).toBe(usernameInput()));
    expect(within(document.body).getAllByText("이미 사용 중인 닉네임이에요.")).toHaveLength(1);
  });
});
