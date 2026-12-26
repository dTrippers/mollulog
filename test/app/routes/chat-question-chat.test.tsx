/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { V2Page } from "~/components/v2/layout";
import { TimeZoneProvider } from "~/contexts/TimeZoneProvider";
import type { ChatMessage } from "~/domain/chat-conversation";
import { ChatHeader } from "~/routes/chat._components/ChatHistoryPanel";
import type { AnswerFeedbackBinding } from "~/routes/chat._components/AnswerFeedback";
import { QuestionChat } from "~/routes/chat._components/QuestionChat";
import { installLayoutTestEnv, setLayoutWidth } from "../components/v2/layout/layout-test-env";

const loadedAt = new Date("2026-10-30T09:30:30.000Z");

function storedAnswer(uid: string): ChatMessage {
  return {
    uid,
    seq: 1,
    question: "저장된 질문",
    personalMode: false,
    status: "answered",
    answer: { text: "저장된 답변", blocks: [{ type: "plaintext", text: "저장된 답변" }], sources: [], limitations: [] },
    progress: null,
    failureCode: null,
    createdAt: loadedAt,
    updatedAt: loadedAt,
  };
}

type Props = Partial<Parameters<typeof QuestionChat>[0]>;

const unratedAnswer: AnswerFeedbackBinding = {
  rating: null,
  panel: null,
  sentLine: false,
  error: null,
  press: () => {},
  toggleReason: () => {},
  changeComment: () => {},
  send: () => {},
  close: () => {},
  edit: () => {},
};

function renderChat(props: Props = {}) {
  const onAsk = props.onAsk ?? (jest.fn() as unknown as NonNullable<Props["onAsk"]>);
  const onConsent = props.onConsent ?? jest.fn(async () => true);
  const router = createMemoryRouter([
    {
      path: "/",
      element: (
        <V2Page width="wide">
          <QuestionChat
            isSignedIn
            initialConsent={false}
            consentUnavailable={false}
            onConsent={onConsent}
            onAsk={onAsk}
            answerFeedback={{ bind: () => unratedAnswer, attach: () => () => {} }}
            initialConversationUid={null}
            initialMessages={[]}
            loadedAt={loadedAt}
            onConversationUid={() => {}}
            quota={{ limit: null, used: 12, resetsAt: "2026-11-01T19:00:00.000Z" }}
            {...props}
          />
        </V2Page>
      ),
    },
  ]);
  const page = (
    <TimeZoneProvider timeZone="Asia/Seoul">
      <RouterProvider router={router} />
    </TimeZoneProvider>
  );
  return { ...render(page), onAsk, onConsent };
}

describe("AI chat composer", () => {
  beforeEach(() => installLayoutTestEnv());

  it("always shows the 내 데이터 switch and has no plus button or options popover", () => {
    renderChat();

    const toggle = screen.getByRole("switch", { name: "내 데이터 함께 보내기" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(screen.queryByRole("button", { name: /질문 옵션/ })).toBeNull();
    expect(screen.getByRole("button", { name: "질문 보내기" })).toBeTruthy();
  });

  it("asks for consent when turned on and revokes it when turned off", async () => {
    const { onConsent } = renderChat();
    const toggle = screen.getByRole("switch", { name: "내 데이터 함께 보내기" });

    fireEvent.click(toggle);
    expect(await screen.findByText("질문과 함께 내 데이터를 보낼까요?")).toBeTruthy();
    expect(onConsent).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "동의하고 켜기" }));
    await waitFor(() => expect(onConsent).toHaveBeenCalledWith(true));
    await waitFor(() =>
      expect(screen.getByRole("switch", { name: "내 데이터 함께 보내기" }).getAttribute("aria-checked")).toBe("true"),
    );

    fireEvent.click(screen.getByRole("switch", { name: "내 데이터 함께 보내기" }));
    await waitFor(() => expect(onConsent).toHaveBeenLastCalledWith(false));
    await waitFor(() =>
      expect(screen.getByRole("switch", { name: "내 데이터 함께 보내기" }).getAttribute("aria-checked")).toBe("false"),
    );
  });

  it("disables the switch and shows the failure sentence as visible text when consent cannot be read", () => {
    renderChat({ consentUnavailable: true });

    const toggle = screen.getByRole("switch", { name: "내 데이터 함께 보내기" }) as HTMLButtonElement;
    expect(toggle.disabled).toBe(true);
    const visible = screen
      .getAllByText("설정을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.")
      .filter((element) => !element.closest(".sr-only"));
    expect(visible.length).toBeGreaterThan(0);
  });

  it("disables the switch for a signed-out visitor", () => {
    renderChat({ isSignedIn: false });
    expect((screen.getByRole("switch", { name: "내 데이터 함께 보내기" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("fills the draft from a suggestion, and the 내 데이터 one opens the consent dialog", async () => {
    renderChat();

    fireEvent.click(screen.getByRole("button", { name: /다음 픽업 학생, 뽑는 게 좋을까/ }));
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("다음 픽업 학생, 뽑는 게 좋을까?");

    fireEvent.click(screen.getByRole("button", { name: /내가 모집한 학생 중에 다음 총력전에 누구를 쓰면 좋을까/ }));
    expect(await screen.findByText("질문과 함께 내 데이터를 보낼까요?")).toBeTruthy();
  });
});

describe("AI chat weekly limit", () => {
  beforeEach(() => installLayoutTestEnv());
  const resetsAt = "2026-11-01T19:00:00.000Z";

  it("shows the remaining questions of the week, and nothing for an account without a limit", () => {
    const { unmount } = renderChat({ quota: { limit: 30, used: 12, resetsAt } });
    expect(screen.getByRole("progressbar", { name: "이번 주 남은 질문, 18 / 30" }).getAttribute("value")).toBe("18");
    unmount();

    renderChat();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("locks the composer and the suggestions when the limit is used up, and says when it resets", () => {
    const { onAsk } = renderChat({ quota: { limit: 30, used: 30, resetsAt } });
    const input = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(input.disabled).toBe(true);
    expect(screen.getByText("11/02(월) 04:00부터 가능")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onAsk).not.toHaveBeenCalled();
    expect((screen.getByText("지금 하는 이벤트에서 어떤 보상부터 챙겨야 해?").closest("button") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("AI chat answer reveal", () => {
  beforeEach(() => installLayoutTestEnv());

  it("marks the composer focused through the consent dialog and until the focus leaves or a question is sent", async () => {
    const onAsk = jest.fn(() => new Promise(() => {})) as unknown as NonNullable<Props["onAsk"]>;
    const { container } = renderChat({ onAsk });
    const focused = () => container.querySelector(".v2-chat-frame")?.getAttribute("data-focused");
    const input = screen.getByRole("textbox");
    expect(focused()).toBe("false");

    act(() => input.focus());
    expect(focused()).toBe("true");
    act(() => input.blur());
    expect(focused()).toBe("false");

    act(() => input.focus());
    fireEvent.click(screen.getByRole("switch", { name: "내 데이터 함께 보내기" }));
    fireEvent.click(await screen.findByRole("button", { name: "취소" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(focused()).toBe("true");

    fireEvent.change(input, { target: { value: "새 질문" } });
    fireEvent.click(screen.getByRole("button", { name: "질문 보내기" }));
    expect(focused()).toBe("false");
  });

  it("plays the reveal only for an answer that arrives live, not for a stored one", async () => {
    const onAsk = jest.fn(async () => ({
      ok: true as const,
      conversationUid: "c1",
      messageUid: "m-live",
      result: {
        status: "answered" as const,
        answer: {
          text: "라이브 답변",
          blocks: [{ type: "plaintext" as const, text: "라이브 답변" }],
          sources: [],
          limitations: [],
        },
      },
    }));
    const { unmount } = renderChat({ onAsk: onAsk as never });

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "새 질문" } });
    fireEvent.click(screen.getByRole("button", { name: "질문 보내기" }));
    expect((await screen.findByText("라이브 답변")).classList).toContain("v2-chat-enter");
    unmount();

    const opened = renderChat({ initialConversationUid: "c1", initialMessages: [storedAnswer("m-stored")] });
    expect(await screen.findByText("저장된 답변")).toBeTruthy();
    expect(opened.container.querySelector(".v2-chat-enter")).toBeNull();
  });
});

describe("AI chat header", () => {
  beforeEach(() => installLayoutTestEnv());

  function renderHeader(width: number, title: string | null) {
    const router = createMemoryRouter([
      {
        path: "/",
        element: (
          <V2Page width="wide">
            <ChatHeader title={title} onNewConversation={() => {}} />
          </V2Page>
        ),
      },
    ]);
    render(<RouterProvider router={router} />);
    act(() => setLayoutWidth(width));
  }

  it("shows the Arona Intelligence header with a single h1 when side by side", () => {
    renderHeader(1024, null);
    expect(screen.getByText("Arona Intelligence")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("AI 챗봇");
  });

  it("shows AI 챗봇 for a new conversation and the title for a saved one when stacked, with a single h1", () => {
    renderHeader(390, null);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("AI 챗봇");
  });

  it("shows the conversation title as the only h1 when stacked", () => {
    renderHeader(390, "미카 생일");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("미카 생일");
  });
});
