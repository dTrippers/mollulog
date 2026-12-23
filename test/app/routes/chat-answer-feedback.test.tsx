/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { V2Page } from "~/components/v2/layout";
import { TimeZoneProvider } from "~/contexts/TimeZoneProvider";
import type { ChatMessage } from "~/domain/chat-conversation";
import type { ChatAnswerFeedback } from "~/domain/chat-feedback";
import { type ChatFeedbackOutcome, useChatAnswerFeedback } from "~/routes/chat._components/AnswerFeedback";
import { QuestionChat, SESSION_EXPIRED_COPY } from "~/routes/chat._components/QuestionChat";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

const loadedAt = new Date("2026-10-30T09:30:30.000Z");
const FAILED = "반영하지 못했어요. 잠시 후 다시 시도해 주세요.";

function message(uid: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    uid,
    seq: 1,
    question: `질문 ${uid}`,
    personalMode: false,
    status: "answered",
    answer: { text: `답변 ${uid}`, blocks: [{ type: "plaintext", text: `답변 ${uid}` }], sources: [], limitations: [] },
    progress: null,
    failureCode: null,
    createdAt: loadedAt,
    updatedAt: loadedAt,
    ...overrides,
  };
}

type Send = (messageUid: string, feedback: ChatAnswerFeedback | null) => Promise<ChatFeedbackOutcome>;
type Props = Partial<Parameters<typeof QuestionChat>[0]> & { onFeedback?: Send };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// Every request waits until the test settles it, so that the order and the overlap of requests can be checked.
function manualFeedback() {
  const requests: Array<{
    messageUid: string;
    feedback: ChatAnswerFeedback | null;
    settle: (outcome: ChatFeedbackOutcome) => Promise<void>;
  }> = [];
  let inFlight = 0;
  let overlapped = false;
  const send = jest.fn<Send>((messageUid, feedback) => {
    inFlight += 1;
    if (inFlight > 1) overlapped = true;
    const pending = deferred<ChatFeedbackOutcome>();
    requests.push({
      messageUid,
      feedback,
      settle: async (outcome) => {
        await act(async () => {
          inFlight -= 1;
          pending.resolve(outcome);
        });
      },
    });
    return pending.promise;
  });
  return { send, requests, overlapped: () => overlapped };
}

const ok: ChatFeedbackOutcome = { ok: true };

let setHostProps: (props: Props) => void = () => {};

function Host({ initial }: { initial: Props }) {
  const [{ onFeedback = async () => ok, ...props }, setProps] = useState(initial);
  const answerFeedback = useChatAnswerFeedback({ send: onFeedback, sessionExpiredCopy: SESSION_EXPIRED_COPY });
  setHostProps = (next) => setProps((current) => ({ ...current, ...next }));
  return (
    <QuestionChat
      isSignedIn
      initialConsent={false}
      consentUnavailable={false}
      onConsent={async () => true}
      onAsk={jest.fn() as unknown as NonNullable<Props["onAsk"]>}
      answerFeedback={answerFeedback}
      initialConversationUid="c1"
      initialMessages={[]}
      loadedAt={loadedAt}
      onConversationUid={() => {}}
      quota={{ limit: null, used: 0, resetsAt: "2026-11-01T19:00:00.000Z" }}
      {...props}
    />
  );
}

function renderChat(props: Props = {}) {
  const router = createMemoryRouter([
    {
      path: "/",
      element: (
        <V2Page width="wide">
          <Host initial={props} />
        </V2Page>
      ),
    },
  ]);
  return render(
    <TimeZoneProvider timeZone="Asia/Seoul">
      <RouterProvider router={router} />
    </TimeZoneProvider>,
  );
}

const good = () => screen.getByRole("button", { name: "좋아요" });
const bad = () => screen.getByRole("button", { name: "아쉬워요" });
const pressed = (button: HTMLElement) => button.getAttribute("aria-pressed");
const panel = () => screen.queryByRole("region", { name: "어떤 점이 아쉬웠나요?" });
const comment = () => screen.getByRole("textbox", { name: "자세한 의견" }) as HTMLTextAreaElement;
const sendButton = () => screen.getByRole("button", { name: "보내기" }) as HTMLButtonElement;
const chip = (name: string) => screen.getByRole("button", { name });
const announcement = (container: HTMLElement) => container.querySelector('[aria-live="polite"]')?.textContent;
// The live region repeats what is said on the screen, so look only at what a sighted person reads.
const shown = (text: string) => screen.queryAllByText(text).filter((element) => !element.closest(".sr-only"));
const type = (value: string) => fireEvent.change(comment(), { target: { value } });

describe("rating an AI chat answer", () => {
  beforeEach(() => installLayoutTestEnv());

  it("shows two buttons after the copy button on every answer with a result, and on no other turn", () => {
    renderChat({
      initialMessages: [
        message("answered"),
        message("clarify", { status: "needs_clarification", seq: 2 }),
        message("thin", { status: "insufficient_evidence", seq: 3 }),
        message("failed", { status: "failed", answer: null, failureCode: "timeout", seq: 4 }),
        message("pending", { status: "pending", answer: null, seq: 5, updatedAt: new Date(loadedAt.getTime() - 1000) }),
        message("interrupted", {
          status: "pending",
          answer: null,
          seq: 6,
          updatedAt: new Date(loadedAt.getTime() - 10 * 60 * 1000),
        }),
      ],
    });

    expect(screen.getAllByRole("button", { name: "좋아요" })).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: "아쉬워요" })).toHaveLength(3);
    const rows = screen.getAllByRole("button", { name: "답변 복사" }).map((copy) => copy.parentElement);
    for (const row of rows) {
      expect(within(row as HTMLElement).getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(
        ["답변 복사", "좋아요", "아쉬워요"],
      );
    }
    for (const title of ["좋아요", "아쉬워요"]) {
      expect(screen.getAllByRole("button", { name: title })[0].getAttribute("title")).toBe(title);
    }
    expect(screen.getByText("답변하지 못했어요")).toBeTruthy();
  });

  it("shows the stored rating of a past answer as pressed, and a good one has no panel", () => {
    renderChat({ initialMessages: [message("m1", { feedback: { rating: "good" } })] });
    expect(pressed(good())).toBe("true");
    expect(pressed(bad())).toBe("false");
    expect(panel()).toBeNull();
    expect(shown("의견을 보냈어요")).toHaveLength(0);
  });

  it("shows the folded line for a stored bad rating with reasons or a comment, and only the button without them", () => {
    const { unmount } = renderChat({
      initialMessages: [message("m1", { feedback: { rating: "bad", reasons: ["unclear"], comment: null } })],
    });
    expect(pressed(bad())).toBe("true");
    expect(shown("의견을 보냈어요")[0]).toBeTruthy();
    expect(screen.getByRole("button", { name: "수정" })).toBeTruthy();
    expect(panel()).toBeNull();
    unmount();

    const commentOnly = renderChat({
      initialMessages: [message("m1", { feedback: { rating: "bad", reasons: [], comment: "글" } })],
    });
    expect(shown("의견을 보냈어요")[0]).toBeTruthy();
    commentOnly.unmount();

    renderChat({ initialMessages: [message("m1", { feedback: { rating: "bad", reasons: [], comment: null } })] });
    expect(pressed(bad())).toBe("true");
    expect(shown("의견을 보냈어요")).toHaveLength(0);
    expect(panel()).toBeNull();
  });

  it("stores a good rating at once, shows it pressed before the server answers, and takes it back when pressed again", async () => {
    const { send, requests } = manualFeedback();
    const { container } = renderChat({ initialMessages: [message("m1")], onFeedback: send });

    fireEvent.click(good());
    expect(pressed(good())).toBe("true");
    expect(send).toHaveBeenCalledWith("m1", { rating: "good" });
    expect(announcement(container)).not.toBe("평가를 저장했어요");
    await requests[0].settle(ok);
    expect(announcement(container)).toBe("평가를 저장했어요");

    fireEvent.click(good());
    expect(pressed(good())).toBe("false");
    expect(send).toHaveBeenLastCalledWith("m1", null);
    await requests[1].settle(ok);
    expect(announcement(container)).toBe("평가를 취소했어요");
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("replaces a rating by the other button and drops sent reasons and the comment", async () => {
    const { send, requests } = manualFeedback();
    renderChat({
      initialMessages: [message("m1", { feedback: { rating: "bad", reasons: ["incorrect"], comment: "글" } })],
      onFeedback: send,
    });

    fireEvent.click(good());
    expect(pressed(good())).toBe("true");
    expect(pressed(bad())).toBe("false");
    expect(shown("의견을 보냈어요")).toHaveLength(0);
    expect(send).toHaveBeenCalledWith("m1", { rating: "good" });
    await requests[0].settle(ok);
    expect(shown("의견을 보냈어요")).toHaveLength(0);
  });

  it("opens the panel for 아쉬워요 with the title, the four reasons and a disabled 보내기, and stores the rating at once", async () => {
    const { send, requests } = manualFeedback();
    renderChat({ initialMessages: [message("m1")], onFeedback: send });

    fireEvent.click(bad());
    expect(pressed(bad())).toBe("true");
    expect(send).toHaveBeenCalledWith("m1", { rating: "bad", reasons: [], comment: null });
    expect(panel()).toBeTruthy();
    expect(screen.getByText("어떤 점이 아쉬웠나요?")).toBeTruthy();
    for (const name of ["사실과 달라요", "질문과 다른 답이에요", "내용이 부족해요", "이해하기 어려워요"]) {
      expect(pressed(chip(name))).toBe("false");
    }
    expect(comment().placeholder).toBe("어떤 부분이 문제였나요? (선택)");
    expect(sendButton().disabled).toBe(true);
    await requests[0].settle(ok);
    expect(panel()).toBeTruthy();
  });

  it("enables 보내기 for a reason or a comment with text, never for whitespace alone", () => {
    renderChat({ initialMessages: [message("m1")] });
    fireEvent.click(bad());

    type("   \n ");
    expect(sendButton().disabled).toBe(true);
    type("무언가");
    expect(sendButton().disabled).toBe(false);
    type("");
    expect(sendButton().disabled).toBe(true);
    fireEvent.click(chip("내용이 부족해요"));
    expect(sendButton().disabled).toBe(false);
    fireEvent.click(chip("내용이 부족해요"));
    expect(sendButton().disabled).toBe(true);
  });

  it("keeps the rating when the panel is closed without sending, and pressing 아쉬워요 then takes it back", async () => {
    const { send, requests } = manualFeedback();
    renderChat({ initialMessages: [message("m1")], onFeedback: send });
    fireEvent.click(bad());
    await requests[0].settle(ok);
    fireEvent.click(chip("사실과 달라요"));

    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(panel()).toBeNull();
    expect(pressed(bad())).toBe("true");
    expect(shown("의견을 보냈어요")).toHaveLength(0);
    expect(send).toHaveBeenCalledTimes(1);

    fireEvent.click(bad());
    expect(pressed(bad())).toBe("false");
    expect(send).toHaveBeenLastCalledWith("m1", null);
  });

  it("sends the reasons in a fixed order with a trimmed comment, and folds the panel only after the server confirmed it", async () => {
    const { send, requests } = manualFeedback();
    const { container } = renderChat({ initialMessages: [message("m1")], onFeedback: send });
    fireEvent.click(bad());
    await requests[0].settle(ok);

    fireEvent.click(chip("이해하기 어려워요"));
    fireEvent.click(chip("사실과 달라요"));
    type("  숫자가 달라요  ");
    fireEvent.click(sendButton());
    expect(sendButton().disabled).toBe(true);
    expect((screen.getByRole("button", { name: "닫기" }) as HTMLButtonElement).disabled).toBe(true);

    expect(send).toHaveBeenLastCalledWith("m1", {
      rating: "bad",
      reasons: ["incorrect", "unclear"],
      comment: "숫자가 달라요",
    });
    // Not confirmed yet: no folded line, the panel still holds what was typed.
    expect(shown("의견을 보냈어요")).toHaveLength(0);
    expect(comment().value).toBe("  숫자가 달라요  ");

    await requests[1].settle(ok);
    expect(panel()).toBeNull();
    expect(shown("의견을 보냈어요")[0]).toBeTruthy();
    expect(announcement(container)).toBe("의견을 보냈어요");
  });

  it("sends an empty comment as null", async () => {
    const { send, requests } = manualFeedback();
    renderChat({ initialMessages: [message("m1")], onFeedback: send });
    fireEvent.click(bad());
    await requests[0].settle(ok);
    fireEvent.click(chip("내용이 부족해요"));
    fireEvent.click(sendButton());
    expect(send).toHaveBeenLastCalledWith("m1", { rating: "bad", reasons: ["incomplete"], comment: null });
  });

  it("reopens the sent values with 수정, and closing that edit returns to the line with the values unchanged", async () => {
    const { send, requests } = manualFeedback();
    renderChat({
      initialMessages: [message("m1", { feedback: { rating: "bad", reasons: ["unclear"], comment: "어려워요" } })],
      onFeedback: send,
    });

    fireEvent.click(screen.getByRole("button", { name: "수정" }));
    expect(pressed(chip("이해하기 어려워요"))).toBe("true");
    expect(comment().value).toBe("어려워요");
    expect(shown("의견을 보냈어요")).toHaveLength(0);

    fireEvent.click(chip("사실과 달라요"));
    type("바꾼 글");
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(shown("의견을 보냈어요")[0]).toBeTruthy();
    expect(send).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "수정" }));
    expect(pressed(chip("사실과 달라요"))).toBe("false");
    expect(pressed(chip("이해하기 어려워요"))).toBe("true");
    expect(comment().value).toBe("어려워요");

    type("고친 글");
    fireEvent.click(sendButton());
    expect(send).toHaveBeenLastCalledWith("m1", { rating: "bad", reasons: ["unclear"], comment: "고친 글" });
    await requests[0].settle(ok);
    expect(shown("의견을 보냈어요")[0]).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "수정" }));
    expect(comment().value).toBe("고친 글");
  });

  it("removes the sent reasons and the comment, and the line, when the rating is changed or taken back", async () => {
    const { send, requests } = manualFeedback();
    renderChat({
      initialMessages: [message("m1", { feedback: { rating: "bad", reasons: ["unclear"], comment: null } })],
      onFeedback: send,
    });
    fireEvent.click(bad());
    expect(shown("의견을 보냈어요")).toHaveLength(0);
    expect(send).toHaveBeenLastCalledWith("m1", null);
    await requests[0].settle(ok);

    fireEvent.click(bad());
    expect(panel()).toBeTruthy();
    expect(pressed(chip("이해하기 어려워요"))).toBe("false");
    expect(comment().value).toBe("");
  });

  describe("when a request fails", () => {
    it("goes back to the stored rating, says so, and tells the failure to screen readers", async () => {
      const { send, requests } = manualFeedback();
      const { container } = renderChat({ initialMessages: [message("m1")], onFeedback: send });

      fireEvent.click(good());
      expect(pressed(good())).toBe("true");
      await requests[0].settle({ ok: false, sessionExpired: false });
      expect(pressed(good())).toBe("false");
      expect(shown(FAILED)[0]).toBeTruthy();
      expect(announcement(container)).toBe(FAILED);

      fireEvent.click(good());
      expect(shown(FAILED)).toHaveLength(0);
      await requests[1].settle(ok);
      expect(pressed(good())).toBe("true");
    });

    it("brings a failed cancel back as the stored rating, with its folded line", async () => {
      const { send, requests } = manualFeedback();
      renderChat({
        initialMessages: [message("m1", { feedback: { rating: "bad", reasons: ["unclear"], comment: null } })],
        onFeedback: send,
      });
      fireEvent.click(bad());
      expect(pressed(bad())).toBe("false");
      await requests[0].settle({ ok: false, sessionExpired: false });
      expect(pressed(bad())).toBe("true");
      expect(shown("의견을 보냈어요")[0]).toBeTruthy();
      expect(shown(FAILED)[0]).toBeTruthy();
    });

    it("keeps what was typed in the panel when sending fails, and never shows the sent line", async () => {
      const { send, requests } = manualFeedback();
      renderChat({ initialMessages: [message("m1")], onFeedback: send });
      fireEvent.click(bad());
      await requests[0].settle(ok);
      fireEvent.click(chip("사실과 달라요"));
      type("적은 글");
      fireEvent.click(sendButton());
      await requests[1].settle({ ok: false, sessionExpired: false });

      expect(shown("의견을 보냈어요")).toHaveLength(0);
      expect(panel()).toBeTruthy();
      expect(pressed(chip("사실과 달라요"))).toBe("true");
      expect(comment().value).toBe("적은 글");
      expect(shown(FAILED)[0]).toBeTruthy();

      fireEvent.click(sendButton());
      expect(send).toHaveBeenCalledTimes(3);
      await requests[2].settle(ok);
      expect(shown("의견을 보냈어요")[0]).toBeTruthy();
      expect(shown(FAILED)).toHaveLength(0);
    });

    it("keeps the typed text across a failed cancel of the rating it belongs to", async () => {
      const { send, requests } = manualFeedback();
      renderChat({ initialMessages: [message("m1")], onFeedback: send });
      fireEvent.click(bad());
      await requests[0].settle(ok);
      type("적은 글");
      fireEvent.click(bad());
      expect(panel()).toBeNull();
      await requests[1].settle({ ok: false, sessionExpired: false });
      expect(pressed(bad())).toBe("true");
      expect(comment().value).toBe("적은 글");
    });

    it("uses the screen's session sentence for an expired session", async () => {
      const { send, requests } = manualFeedback();
      renderChat({ initialMessages: [message("m1")], onFeedback: send });
      fireEvent.click(good());
      await requests[0].settle({ ok: false, sessionExpired: true });
      expect(shown("로그인이 만료됐어요. 다시 로그인한 뒤 질문해 주세요.")[0]).toBeTruthy();
    });

    it("treats a request that throws as a failure", async () => {
      const send = jest.fn<Send>(async () => {
        throw new Error("network");
      });
      renderChat({ initialMessages: [message("m1")], onFeedback: send });
      fireEvent.click(good());
      await waitFor(() => expect(shown(FAILED)[0]).toBeTruthy());
      expect(pressed(good())).toBe("false");
    });
  });

  describe("quick presses", () => {
    it("send one request at a time and end with the last choice: bad, then cancel", async () => {
      const { send, requests, overlapped } = manualFeedback();
      renderChat({ initialMessages: [message("m1")], onFeedback: send });

      fireEvent.click(bad());
      fireEvent.click(bad());
      expect(pressed(bad())).toBe("false");
      expect(send).toHaveBeenCalledTimes(1);
      await requests[0].settle(ok);
      expect(send).toHaveBeenCalledTimes(2);
      expect(send).toHaveBeenLastCalledWith("m1", null);
      expect(pressed(bad())).toBe("false");
      expect(panel()).toBeNull();
      await requests[1].settle(ok);
      expect(overlapped()).toBe(false);
      expect(pressed(bad())).toBe("false");
      expect(send).toHaveBeenCalledTimes(2);
    });

    it("end with the last choice: bad, then good", async () => {
      const { send, requests, overlapped } = manualFeedback();
      renderChat({ initialMessages: [message("m1")], onFeedback: send });

      fireEvent.click(bad());
      fireEvent.click(good());
      expect(pressed(good())).toBe("true");
      expect(panel()).toBeNull();
      await requests[0].settle(ok);
      expect(send).toHaveBeenLastCalledWith("m1", { rating: "good" });
      await requests[1].settle(ok);
      expect(pressed(good())).toBe("true");
      expect(pressed(bad())).toBe("false");
      expect(overlapped()).toBe(false);
      expect(requests.map((request) => request.feedback)).toEqual([
        { rating: "bad", reasons: [], comment: null },
        { rating: "good" },
      ]);
    });

    it("send the last choice also when the earlier one fails", async () => {
      const { send, requests } = manualFeedback();
      renderChat({ initialMessages: [message("m1")], onFeedback: send });

      fireEvent.click(bad());
      fireEvent.click(good());
      await requests[0].settle({ ok: false, sessionExpired: false });
      expect(send).toHaveBeenLastCalledWith("m1", { rating: "good" });
      expect(pressed(good())).toBe("true");
      expect(shown(FAILED)).toHaveLength(0);
      await requests[1].settle({ ok: false, sessionExpired: false });
      expect(send).toHaveBeenCalledTimes(2);
      expect(pressed(good())).toBe("false");
      expect(shown(FAILED)).toHaveLength(1);
    });

    it("send a cancel after a save whose answer was lost, because the save may have been stored", async () => {
      const { send, requests } = manualFeedback();
      renderChat({ initialMessages: [message("m1")], onFeedback: send });

      fireEvent.click(bad());
      fireEvent.click(bad());
      await requests[0].settle({ ok: false, sessionExpired: false });
      expect(send).toHaveBeenCalledTimes(2);
      expect(send).toHaveBeenLastCalledWith("m1", null);
      await requests[1].settle(ok);
      expect(send).toHaveBeenCalledTimes(2);
      expect(pressed(bad())).toBe("false");
      expect(shown(FAILED)).toHaveLength(0);
    });

    it("send nothing for a press that returns to what is stored, and keep the answers apart", async () => {
      const { send, requests } = manualFeedback();
      renderChat({
        initialMessages: [message("m1"), message("m2", { seq: 2 })],
        onFeedback: send,
      });
      const [goodOne, goodTwo] = screen.getAllByRole("button", { name: "좋아요" });
      fireEvent.click(goodOne);
      fireEvent.click(goodTwo);
      expect(send).toHaveBeenCalledTimes(2);
      expect(requests.map((request) => request.messageUid)).toEqual(["m1", "m2"]);
      fireEvent.click(goodOne);
      fireEvent.click(goodOne);
      await requests[0].settle(ok);
      await requests[1].settle(ok);
      expect(send).toHaveBeenCalledTimes(2);
      expect(pressed(goodOne)).toBe("true");
    });

    it("send the latest state after a send that is still waiting", async () => {
      const { send, requests } = manualFeedback();
      renderChat({ initialMessages: [message("m1")], onFeedback: send });
      fireEvent.click(bad());
      await requests[0].settle(ok);
      fireEvent.click(chip("사실과 달라요"));
      fireEvent.click(sendButton());
      fireEvent.click(good());
      expect(panel()).toBeNull();
      await requests[1].settle(ok);
      expect(send).toHaveBeenLastCalledWith("m1", { rating: "good" });
      await requests[2].settle(ok);
      expect(pressed(good())).toBe("true");
      expect(shown("의견을 보냈어요")).toHaveLength(0);
    });
  });

  describe("when the screen's data is replaced", () => {
    const liveAnswer = {
      ok: true as const,
      conversationUid: "c1",
      messageUid: "m-live",
      result: {
        status: "answered" as const,
        answer: { text: "라이브 답변", blocks: [{ type: "plaintext" as const, text: "라이브 답변" }], sources: [], limitations: [] },
      },
    };

    async function askLive(send: Send) {
      const onAsk = jest.fn(async () => liveAnswer) as unknown as NonNullable<Props["onAsk"]>;
      renderChat({ initialConversationUid: null, onAsk, onFeedback: send });
      fireEvent.change(screen.getByRole("textbox", { name: "질문" }), { target: { value: "새 질문" } });
      fireEvent.click(screen.getByRole("button", { name: "질문 보내기" }));
      await screen.findByText("라이브 답변");
    }

    it("keeps the rating, the open panel and its text when the stored message replaces a live turn", async () => {
      const { send, requests } = manualFeedback();
      await askLive(send);

      fireEvent.click(bad());
      await requests[0].settle(ok);
      fireEvent.click(chip("내용이 부족해요"));
      type("적는 중");
      const box = comment();
      box.focus();

      // The page data comes in with the stored message, which does not know the rating yet.
      act(() =>
        setHostProps({ initialConversationUid: "c1", initialMessages: [message("m-live", { question: "새 질문" })] }),
      );
      expect(screen.getByText("답변 m-live")).toBeTruthy();
      expect(pressed(bad())).toBe("true");
      expect(panel()).toBeTruthy();
      expect(pressed(chip("내용이 부족해요"))).toBe("true");
      expect(comment().value).toBe("적는 중");
      expect(comment()).toBe(box);
      expect(document.activeElement).toBe(box);
    });

    it("keeps a rating over a revalidation that read the page before the rating was saved", async () => {
      const { send, requests } = manualFeedback();
      renderChat({ initialMessages: [message("m1")], onFeedback: send });
      fireEvent.click(good());
      await requests[0].settle(ok);

      // A page read that began earlier arrives later and has no rating.
      act(() => setHostProps({ initialMessages: [message("m1")], loadedAt: new Date(loadedAt.getTime() + 1000) }));
      expect(pressed(good())).toBe("true");
    });

    it("keeps a rating that is still on its way over a revalidation", async () => {
      const { send, requests } = manualFeedback();
      renderChat({ initialMessages: [message("m1")], onFeedback: send });
      fireEvent.click(good());
      act(() => setHostProps({ initialMessages: [message("m1")], loadedAt: new Date(loadedAt.getTime() + 1000) }));
      expect(pressed(good())).toBe("true");
      await requests[0].settle(ok);
      expect(pressed(good())).toBe("true");
    });

    it("shows what the page says for an answer the person has not touched", () => {
      renderChat({ initialMessages: [message("m1")] });
      expect(pressed(good())).toBe("false");
      act(() => setHostProps({ initialMessages: [message("m1", { feedback: { rating: "good" } })] }));
      expect(pressed(good())).toBe("true");
    });
  });

  describe("on a phone", () => {
    const composer = (container: HTMLElement) => container.querySelector(".v2-chat-composer") as HTMLElement;

    it("steps the composer aside while the focus is in the panel and brings it back, with its draft, on blur", () => {
      const { container } = renderChat({ initialMessages: [message("m1")] });
      fireEvent.change(screen.getByRole("textbox", { name: "질문" }), { target: { value: "쓰던 질문" } });
      fireEvent.click(bad());
      expect(composer(container).getAttribute("data-feedback-focus")).toBe("false");

      act(() => comment().focus());
      expect(composer(container).getAttribute("data-feedback-focus")).toBe("true");
      act(() => comment().blur());
      expect(composer(container).getAttribute("data-feedback-focus")).toBe("false");
      expect((screen.getByRole("textbox", { name: "질문" }) as HTMLTextAreaElement).value).toBe("쓰던 질문");
    });

    it("scrolls a panel that opens under the composer up to its end", () => {
      const { container } = renderChat({ initialMessages: [message("m1")] });
      const rect = jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        return { top: 400, bottom: this === composer(container) ? 480 : 520, height: 80, width: 300 } as DOMRect;
      });
      const scrolled: Element[] = [];
      const original = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this);
      };
      try {
        fireEvent.click(bad());
        expect(scrolled).toEqual([panel()]);
      } finally {
        Element.prototype.scrollIntoView = original;
        rect.mockRestore();
      }
    });

    it("keeps the composer away while the focus moves between the panel's own controls", () => {
      const { container } = renderChat({ initialMessages: [message("m1")] });
      fireEvent.click(bad());
      act(() => comment().focus());
      act(() => chip("사실과 달라요").focus());
      expect(composer(container).getAttribute("data-feedback-focus")).toBe("true");
    });

    it("lets 보내기 work on the first tap: pressing it does not take the focus off the comment box", async () => {
      const { send, requests } = manualFeedback();
      const { container } = renderChat({ initialMessages: [message("m1")], onFeedback: send });
      fireEvent.click(bad());
      await requests[0].settle(ok);
      type("글");
      act(() => comment().focus());

      const press = createEvent.mouseDown(sendButton());
      fireEvent(sendButton(), press);
      expect(press.defaultPrevented).toBe(true);
      expect(composer(container).getAttribute("data-feedback-focus")).toBe("true");
      fireEvent.click(sendButton());
      expect(send).toHaveBeenLastCalledWith("m1", { rating: "bad", reasons: [], comment: "글" });
    });

    it("brings the composer back when the panel folds with the focus inside it", async () => {
      const { send, requests } = manualFeedback();
      const { container } = renderChat({ initialMessages: [message("m1")], onFeedback: send });
      fireEvent.click(bad());
      await requests[0].settle(ok);
      type("글");
      act(() => comment().focus());
      fireEvent.click(sendButton());
      await requests[1].settle(ok);
      expect(panel()).toBeNull();
      expect(composer(container).getAttribute("data-feedback-focus")).toBe("false");
    });
  });

  it("adds the evaluation sentence to the footnote and to the consent dialog", async () => {
    const { container } = renderChat({ initialMessages: [message("m1")] });
    const footnote = container.querySelector("p.text-center") as HTMLElement;
    expect(footnote.textContent).toBe(
      "AI 답변은 틀릴 수 있어요. 질문과 답변은 대화 기록에 저장돼요.답변을 평가하면 운영자가 대화 내용을 볼 수 있어요.",
    );
    expect(footnote.querySelector("br")).toBeTruthy();

    fireEvent.click(screen.getByRole("switch", { name: "내 데이터 함께 보내기" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(
        "전달한 정보는 질문, 답변과 함께 기록으로 저장돼요. 답변을 평가하면 운영자가 함께 보낸 내 데이터도 볼 수 있어요.",
      ),
    ).toBeTruthy();
  });
});
