/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import dayjs from "dayjs";
import { createRoutesStub } from "react-router";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/models/passkey", () => ({
  deletePasskey: jest.fn(),
  getPasskeysBySensei: jest.fn(),
  updatePasskeyMemo: jest.fn(),
}));
jest.mock("@simplewebauthn/browser", () => ({ startRegistration: jest.fn() }));

import { startRegistration } from "@simplewebauthn/browser";
import EditPasskeyLayout from "~/routes/edit.passkey";
import EditPasskeyDetail from "~/routes/edit.passkey.$uid";
import EditPasskeyIndex from "~/routes/edit.passkey._index";

const passkeys = [
  { uid: "pk-today", memo: "MacBook", createdAt: new Date().toISOString() },
  { uid: "pk-old", memo: "iPhone", createdAt: dayjs().subtract(12, "day").toISOString() },
];

type Handlers = {
  loader?: () => unknown;
  action?: (args: { request: { method: string } }) => unknown;
};

function renderPasskeys(path: string, { loader, action }: Handlers = {}) {
  const Stub = createRoutesStub([
    {
      id: "passkey",
      path: "/edit/passkey",
      Component: EditPasskeyLayout,
      children: [
        { id: "passkey-index", index: true, loader: loader ?? (() => ({ passkeys })), Component: EditPasskeyIndex },
        {
          id: "passkey-detail",
          path: ":uid",
          loader: () => ({ passkey: passkeys[1] }),
          action: action as never,
          Component: EditPasskeyDetail,
        },
      ],
    },
    { path: "/edit", Component: () => <p>프로필 화면</p> },
  ]);
  return render(<Stub initialEntries={[path]} />);
}

type FetchReply = { ok: boolean; json: () => Promise<unknown> };

function mockFetch(...replies: FetchReply[]) {
  const fetchMock = jest.fn<(url: string, init?: RequestInit) => Promise<FetchReply>>();
  for (const reply of replies) fetchMock.mockResolvedValueOnce(reply);
  Object.defineProperty(globalThis, "fetch", { value: fetchMock, configurable: true, writable: true });
  return fetchMock;
}

function reply(ok: boolean, body: unknown = {}): FetchReply {
  return { ok, json: async () => body };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

describe("Passkey list", () => {
  it("shows each passkey with its age, a link to its page, and the back link to the profile screen", async () => {
    renderPasskeys("/edit/passkey");

    expect(await screen.findByRole("heading", { name: "Passkey 관리" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /프로필 관리/ }).getAttribute("href")).toBe("/edit");
    expect(screen.getByRole("link", { name: /MacBook/ }).getAttribute("href")).toBe("/edit/passkey/pk-today");
    expect(screen.getByText("오늘")).toBeTruthy();
    expect(screen.getByRole("link", { name: /iPhone/ }).getAttribute("href")).toBe("/edit/passkey/pk-old");
    expect(screen.getByText("12일 전")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Passkey 추가" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows only the add button when there are no passkeys", async () => {
    renderPasskeys("/edit/passkey", { loader: () => ({ passkeys: [] }) });

    expect(await screen.findByRole("button", { name: "Passkey 추가" })).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("shows one error line when the registration options request fails", async () => {
    mockFetch(reply(false));
    renderPasskeys("/edit/passkey");

    fireEvent.click(await screen.findByRole("button", { name: "Passkey 추가" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Passkey를 추가하는 중 오류가 발생했어요.");
    expect(startRegistration).not.toHaveBeenCalled();
  });

  it("shows the error when the browser registration is rejected, then clears it on the next try", async () => {
    const fetchMock = mockFetch(reply(true, { challenge: "c" }));
    jest.mocked(startRegistration).mockRejectedValueOnce(new Error("cancelled"));
    renderPasskeys("/edit/passkey");

    fireEvent.click(await screen.findByRole("button", { name: "Passkey 추가" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Passkey를 추가하는 중 오류가 발생했어요.");

    jest.mocked(startRegistration).mockResolvedValueOnce({ id: "new" } as never);
    fetchMock.mockResolvedValueOnce(reply(true, { challenge: "c" }));
    fetchMock.mockResolvedValueOnce(reply(true));
    fireEvent.click(screen.getByRole("button", { name: "Passkey 추가" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/auth/passkey/register",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ id: "new" }) }),
    );
  });

  it("shows the error when the server answers a registration with an error body", async () => {
    mockFetch(reply(true, { challenge: "c" }), reply(true, { error: "bad" }));
    jest.mocked(startRegistration).mockResolvedValueOnce({ id: "new" } as never);
    renderPasskeys("/edit/passkey");

    fireEvent.click(await screen.findByRole("button", { name: "Passkey 추가" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Passkey를 추가하는 중 오류가 발생했어요.");
  });
});

describe("Passkey page", () => {
  it("goes back to the list from a passkey, keeping the title", async () => {
    renderPasskeys("/edit/passkey/pk-old", { action: () => ({ success: true }) });

    expect(await screen.findByRole("heading", { name: "Passkey 관리" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Passkey 관리/ }).getAttribute("href")).toBe("/edit/passkey");
    expect((screen.getByLabelText("이름") as HTMLInputElement).value).toBe("iPhone");
  });

  it("saves the name with PATCH, shows the saving state, then the saved message", async () => {
    const pending = deferred<{ success: true }>();
    const methods: string[] = [];
    const action = jest.fn(async ({ request }: { request: { method: string } }) => {
      methods.push(request.method);
      return pending.promise;
    });
    renderPasskeys("/edit/passkey/pk-old", { action });

    const nameInput = (await screen.findByLabelText("이름")) as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: "iPad" } });
    expect(new FormData(nameInput.form as HTMLFormElement).get("memo")).toBe("iPad");
    expect(screen.queryByText("Passkey 이름을 저장했어요.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "이름 저장" }));

    const saving = await screen.findByRole("button", { name: "저장 중..." });
    expect((saving as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "이 Passkey 삭제" }) as HTMLButtonElement).disabled).toBe(true);

    await act(async () => {
      pending.resolve({ success: true });
    });
    expect((await screen.findByRole("status")).textContent).toBe("Passkey 이름을 저장했어요.");
    expect((screen.getByRole("button", { name: "이름 저장" }) as HTMLButtonElement).disabled).toBe(false);
    expect(methods).toEqual(["PATCH"]);
  });

  it("asks before deleting, and cancelling sends nothing and returns focus to the delete button", async () => {
    const action = jest.fn(() => ({ success: true }));
    renderPasskeys("/edit/passkey/pk-old", { action });

    const trigger = await screen.findByRole("button", { name: "이 Passkey 삭제" });
    fireEvent.click(trigger);
    expect(screen.getByText("정말 삭제할까요? 삭제된 Passkey는 복구할 수 없어요.")).toBeTruthy();
    expect((trigger as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(document.activeElement?.tagName).toBe("FIELDSET"));
    expect(action).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(screen.queryByText("정말 삭제할까요? 삭제된 Passkey는 복구할 수 없어요.")).toBeNull();
    expect((trigger as HTMLButtonElement).disabled).toBe(false);
    expect(action).not.toHaveBeenCalled();
  });

  it("deletes with DELETE after confirmation, showing the deleting state and leaving both buttons disabled", async () => {
    const pending = deferred<null>();
    const methods: string[] = [];
    const action = jest.fn(async ({ request }: { request: { method: string } }) => {
      methods.push(request.method);
      return pending.promise;
    });
    renderPasskeys("/edit/passkey/pk-old", { action });

    fireEvent.click(await screen.findByRole("button", { name: "이 Passkey 삭제" }));
    fireEvent.click(screen.getByRole("button", { name: "삭제" }));

    const deleting = await screen.findByRole("button", { name: "삭제 중..." });
    expect((deleting as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "이름 저장" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "이 Passkey 삭제" }) as HTMLButtonElement).disabled).toBe(true);
    expect(methods).toEqual(["DELETE"]);

    await act(async () => {
      pending.resolve(null);
    });
    expect((await screen.findByRole("button", { name: "삭제" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("keeps the confirmation locked until the list has loaded after a delete", async () => {
    const list = deferred<{ passkeys: typeof passkeys }>();
    // jsdom has no Response, so this is the shape React Router reads a redirect from.
    const headers = new Map([["Location", "/edit/passkey"]]);
    const action = jest.fn(() => ({ status: 302, statusText: "", headers, body: null }));
    renderPasskeys("/edit/passkey/pk-old", { action, loader: () => list.promise });

    fireEvent.click(await screen.findByRole("button", { name: "이 Passkey 삭제" }));
    fireEvent.click(screen.getByRole("button", { name: "삭제" }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const deleting = screen.getByRole("button", { name: "삭제 중..." }) as HTMLButtonElement;
    expect(deleting.disabled).toBe(true);
    expect((screen.getByRole("button", { name: "이름 저장" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(deleting);

    await act(async () => {
      list.resolve({ passkeys: [passkeys[0]] });
    });
    expect(await screen.findByRole("link", { name: /MacBook/ })).toBeTruthy();
    expect(action).toHaveBeenCalledTimes(1);
  });
});
