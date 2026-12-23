/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { TextDecoder, TextEncoder } from "node:util";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/models/chat-conversation", () => ({ listChatConversations: jest.fn(), readChatConversation: jest.fn(), readChatQuota: jest.fn() }));
jest.mock("~/models/sensei", () => ({ getQuestionMemberDataConsentAt: jest.fn(), getSenseiChatAccess: jest.fn() }));

import type { ChatConversation, ChatMessage } from "~/domain/chat-conversation";
import type { ChatQuota } from "~/domain/chat-quota";
import ChatRoute from "~/routes/chat";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

const quota = (used: number, resetsAt = "2100-01-03T19:00:00.000Z"): ChatQuota => ({ limit: 30, used, resetsAt });

const answer = {
  text: "라이브 답변",
  blocks: [{ type: "plaintext" as const, text: "라이브 답변" }],
  sources: [],
  limitations: [],
};

function message(uid: string, question: string, status: "pending" | "answered"): ChatMessage {
  const now = new Date();
  return {
    uid,
    seq: 1,
    question,
    personalMode: false,
    status,
    answer: status === "answered" ? answer : null,
    progress: null,
    failureCode: null,
    createdAt: now,
    updatedAt: now,
  };
}

// One question to /api/chat whose stream the test writes line by line.
type Ask = {
  body: { conversationUid: string | null; question: string; retryMessageUid?: string };
  write: (line: unknown) => Promise<void>;
  disconnect: () => Promise<void>;
};

function setUp(readQuota: () => ChatQuota = () => quota(0)) {
  const conversations = new Map<string, ChatConversation>();
  const asks: Ask[] = [];
  // Ratings go to the same address as questions, as JSON.
  const ratings: Array<{ intent: string; messageUid: string; feedback: unknown }> = [];
  const ratingResponse = { current: { ok: true, status: 200, json: async () => ({ intent: "feedback", ok: true }) } as unknown };
  // What the store says of a question whose stream was lost; a function throws or answers each read.
  const storedAnswer = { current: (): unknown => ({ intent: "answer", state: "pending" }) };
  const storedReads: Array<{ conversationUid: string; messageUid: string }> = [];
  let gate: Promise<void> = Promise.resolve();
  const encoder = new TextEncoder();

  globalThis.TextDecoder = TextDecoder as typeof globalThis.TextDecoder;
  globalThis.fetch = jest.fn(async (_url: unknown, init?: { body?: unknown }) => {
    const submitted = JSON.parse(String(init?.body));
    if (submitted.intent === "feedback") {
      ratings.push(submitted);
      return ratingResponse.current;
    }
    if (submitted.intent === "answer") {
      storedReads.push({ conversationUid: submitted.conversationUid, messageUid: submitted.messageUid });
      return { ok: true, status: 200, json: async () => storedAnswer.current() };
    }
    const chunks: Uint8Array[] = [];
    let closed = false;
    let wake: (() => void) | null = null;
    asks.push({
      body: JSON.parse(String(init?.body)),
      write: (line) =>
        act(async () => {
          chunks.push(encoder.encode(`${JSON.stringify(line)}\n`));
          wake?.();
          await new Promise((resolve) => setTimeout(resolve, 20));
        }),
      disconnect: () =>
        act(async () => {
          closed = true;
          wake?.();
          await new Promise((resolve) => setTimeout(resolve, 20));
        }),
    });
    const read = async () => {
      while (chunks.length === 0) {
        if (closed) throw new TypeError("network error");
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
      return { value: chunks.shift(), done: false };
    };
    return { ok: true, status: 200, body: { getReader: () => ({ read }) } };
  }) as unknown as typeof fetch;

  const router = createMemoryRouter(
    [
      {
        path: "/chat",
        element: <ChatRoute />,
        loader: async ({ request }) => {
          const uid = new URL(request.url).searchParams.get("c");
          await gate;
          return {
            isSignedIn: true,
            initialConsent: false,
            consentUnavailable: false,
            conversations: [...conversations.values()].map((conversation) => ({
              uid: conversation.uid,
              title: conversation.title,
              lastMessageAt: new Date(),
              questionCount: conversation.messages.length,
              latestMessage: { status: conversation.messages[0].status, updatedAt: new Date() },
            })),
            selectedUid: uid,
            selectedConversation: uid ? (conversations.get(uid) ?? null) : null,
            quota: readQuota(),
            loadedAt: new Date(),
          };
        },
      },
    ],
    { initialEntries: ["/chat"] },
  );
  return {
    router,
    asks,
    ratings,
    ratingResponse,
    storedAnswer,
    storedReads,
    store: (uid: string, question: string, status: "pending" | "answered") =>
      conversations.set(uid, { uid, title: question, messages: [message(`${uid}-m1`, question, status)] } as ChatConversation),
    // Page data requested from now on waits until the returned function is called.
    holdPageData: () => {
      let open = () => {};
      gate = new Promise<void>((resolve) => {
        open = resolve;
      });
      return () =>
        act(async () => {
          open();
          await new Promise((resolve) => setTimeout(resolve, 20));
        });
    },
  };
}

const started = (uid: string) => ({ type: "started", conversationUid: uid, messageUid: `${uid}-m1` });
const answered = (uid: string) => ({
  type: "result",
  intent: "question",
  ok: true,
  conversationUid: uid,
  messageUid: `${uid}-m1`,
  result: { status: "answered", answer },
});

async function ask(question: string) {
  fireEvent.change(await screen.findByRole("textbox"), { target: { value: question } });
  fireEvent.click(screen.getByRole("button", { name: "질문 보내기" }));
}
const bubble = (question: string) =>
  [...document.querySelectorAll("article p")].find((element) => element.textContent === question);
const greeting = () => screen.queryByText("블루 아카이브에 대해 궁금한 점을 물어보세요");

describe("AI chat page", () => {
  const originalFetch = globalThis.fetch;
  const originalTextDecoder = globalThis.TextDecoder;

  beforeEach(() => {
    installLayoutTestEnv();
    Element.prototype.scrollIntoView = () => {};
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    globalThis.TextDecoder = originalTextDecoder;
  });

  it("keeps the first question on the screen while the conversation's page data is slow, and reveals its answer", async () => {
    const { router, asks, store, holdPageData } = setUp();
    render(<RouterProvider router={router} />);
    await ask("첫 질문");
    const element = bubble("첫 질문");
    expect(element).toBeTruthy();

    store("a", "첫 질문", "pending");
    const releasePageData = holdPageData();
    await asks[0].write(started("a"));
    expect(bubble("첫 질문")).toBe(element);
    expect(greeting()).toBeNull();

    store("a", "첫 질문", "answered");
    await asks[0].write(answered("a"));
    expect(screen.getByText("라이브 답변").classList).toContain("v2-chat-enter");
    expect(bubble("첫 질문")).toBe(element);

    await releasePageData();
    await waitFor(() => expect(router.state.location.search).toBe("?c=a"));
    expect(bubble("첫 질문")).toBe(element);
    expect(screen.getByText("라이브 답변").classList).toContain("v2-chat-enter");
  });

  it("rates a live answer through /api/chat without asking a question, and keeps the rating over the stored message and a revalidation", async () => {
    const { router, asks, ratings, store } = setUp();
    render(<RouterProvider router={router} />);
    await ask("첫 질문");
    store("a", "첫 질문", "pending");
    await asks[0].write(started("a"));
    store("a", "첫 질문", "answered");
    await asks[0].write(answered("a"));
    await waitFor(() => expect(router.state.location.search).toBe("?c=a"));

    fireEvent.click(screen.getByRole("button", { name: "좋아요" }));
    await waitFor(() => expect(ratings).toHaveLength(1));
    expect(ratings[0]).toEqual({ intent: "feedback", messageUid: "a-m1", feedback: { rating: "good" } });
    expect(asks).toHaveLength(1);

    // The stored conversation does not know the rating: the page data read again must not take it back.
    await act(async () => {
      await router.revalidate();
    });
    expect(screen.getByRole("button", { name: "좋아요" }).getAttribute("aria-pressed")).toBe("true");
    expect(ratings).toHaveLength(1);
  });

  it("keeps the order of an answer's ratings over leaving the conversation, and reads the stored one when it opens again", async () => {
    const { router, store, holdPageData } = setUp();
    const stored = store("a", "대화 A", "answered");
    store("b", "대화 B", "answered");
    const requests: Array<{ feedback: ChatMessage["feedback"]; finish: () => Promise<void> }> = [];
    globalThis.fetch = jest.fn((_url: unknown, init?: { body?: unknown }) => {
      const { feedback } = JSON.parse(String(init?.body));
      return new Promise<Response>((resolve) => {
        requests.push({
          feedback,
          finish: () =>
            act(async () => {
              stored.get("a")!.messages[0].feedback = feedback;
              resolve({ ok: true, status: 200, json: async () => ({ intent: "feedback", ok: true }) } as Response);
            }),
        });
      });
    }) as unknown as typeof fetch;
    const open = (uid: string) => act(async () => { await router.navigate(`/chat?c=${uid}`); });
    const rating = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed");

    await router.navigate("/chat?c=a");
    render(<RouterProvider router={router} />);
    fireEvent.click(await screen.findByRole("button", { name: "아쉬워요" }));
    await open("b");
    expect(rating("아쉬워요")).toBe("false");
    await open("a");
    expect(rating("아쉬워요")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "좋아요" }));
    expect(requests).toHaveLength(1);
    await requests[0].finish();
    expect(requests.map(({ feedback }) => feedback)).toEqual([{ rating: "bad", reasons: [], comment: null }, { rating: "good" }]);
    await requests[1].finish();
    expect(rating("좋아요")).toBe("true");

    // Confirmed after the returning page data was read: the older data must not hide it.
    fireEvent.click(screen.getByRole("button", { name: "아쉬워요" }));
    await open("b");
    const release = holdPageData();
    await act(async () => { void router.navigate("/chat?c=a"); });
    await requests[2].finish();
    stored.get("a")!.messages[0].feedback = { rating: "good" };
    await release();
    expect(rating("아쉬워요")).toBe("true");
    stored.get("a")!.messages[0].feedback = { rating: "bad", reasons: [], comment: null };

    // Rated again elsewhere in the meantime.
    await open("b");
    stored.get("a")!.messages[0].feedback = { rating: "good" };
    await open("a");
    expect(rating("좋아요")).toBe("true");
    expect(rating("아쉬워요")).toBe("false");
  });

  it("says the session expired when a rating gets the 404 of a signed-out request, and takes the rating back", async () => {
    const { router, ratings, ratingResponse, store } = setUp();
    store("a", "저장된 질문", "answered");
    ratingResponse.current = { ok: false, status: 404, json: async () => ({}) };
    await act(async () => {
      await router.navigate("/chat?c=a");
    });
    render(<RouterProvider router={router} />);
    fireEvent.click(await screen.findByRole("button", { name: "아쉬워요" }));
    await waitFor(() => expect(ratings).toHaveLength(1));
    await waitFor(() =>
      expect(
        screen
          .getAllByText("로그인이 만료됐어요. 다시 로그인한 뒤 질문해 주세요.")
          .filter((element) => !element.closest(".sr-only")),
      ).toHaveLength(1),
    );
    expect(screen.getByRole("button", { name: "아쉬워요" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("starts a new conversation from the empty chat that one step back shows", async () => {
    const { router, asks, store } = setUp();
    render(<RouterProvider router={router} />);
    await ask("첫 질문");
    store("a", "첫 질문", "pending");
    await asks[0].write(started("a"));
    store("a", "첫 질문", "answered");
    await asks[0].write(answered("a"));
    await waitFor(() => expect(router.state.location.search).toBe("?c=a"));

    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => expect(router.state.location.search).toBe(""));
    await waitFor(() => expect(greeting()).toBeTruthy());

    await ask("두 번째 질문");
    await waitFor(() => expect(asks).toHaveLength(2));
    expect(asks[1].body).toMatchObject({ question: "두 번째 질문", conversationUid: null });
  });

  it("carries nothing from a new chat into a conversation that an earlier chat started", async () => {
    const { router, asks, store } = setUp();
    render(<RouterProvider router={router} />);
    await ask("첫 질문");
    fireEvent.click(screen.getAllByRole("button", { name: "새 대화" })[0]);
    await waitFor(() => expect(greeting()).toBeTruthy());
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "쓰던 글" } });

    store("a", "첫 질문", "pending");
    await asks[0].write(started("a"));
    expect(router.state.location.search).toBe("");
    store("a", "첫 질문", "answered");
    await asks[0].write(answered("a"));

    await act(async () => {
      await router.navigate("/chat?c=a");
    });
    await screen.findByText("라이브 답변");
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
    await ask("이어서 질문");
    await waitFor(() => expect(asks).toHaveLength(2));
    expect(asks[1].body).toMatchObject({ question: "이어서 질문", conversationUid: "a" });
  });

  const settled = { intent: "answer", state: "settled", outcome: { ok: true, result: { status: "answered", answer } } };

  it("keeps waiting when the connection drops after the question started, and shows the answer the server stored", async () => {
    const { router, asks, store, storedAnswer, storedReads } = setUp();
    render(<RouterProvider router={router} />);
    await ask("첫 질문");
    store("a", "첫 질문", "pending");
    await asks[0].write(started("a"));
    await waitFor(() => expect(router.state.location.search).toBe("?c=a"));
    const element = bubble("첫 질문");
    let offline = true;
    storedAnswer.current = () => {
      if (offline) throw new TypeError("network error");
      return { intent: "answer", state: "pending" };
    };
    await asks[0].disconnect();

    // The server still works on the question, so the reloaded page data has it as pending.
    await act(async () => {
      await router.revalidate();
    });
    expect(screen.getByText("답변을 준비하고 있어요", { selector: ".v2-chat-pulse" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(true);

    offline = false;
    store("a", "첫 질문", "answered");
    storedAnswer.current = () => settled;
    expect((await screen.findByText("라이브 답변", undefined, { timeout: 4000 })).classList).toContain("v2-chat-enter");
    expect(storedReads.every((read) => read.conversationUid === "a" && read.messageUid === "a-m1")).toBe(true);
    expect(asks).toHaveLength(1);
    expect(bubble("첫 질문")).toBe(element);
    await waitFor(() => expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(false));
  });

  it("offers a retry of the stored message when the server lost the question too", async () => {
    const { router, asks, store, storedAnswer } = setUp();
    render(<RouterProvider router={router} />);
    await ask("첫 질문");
    store("a", "첫 질문", "pending");
    await asks[0].write(started("a"));
    await waitFor(() => expect(router.state.location.search).toBe("?c=a"));
    storedAnswer.current = () => ({ intent: "answer", state: "interrupted" });
    await asks[0].disconnect();

    fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(asks).toHaveLength(2));
    expect(asks[1].body).toMatchObject({ conversationUid: "a", retryMessageUid: "a-m1" });
    expect(document.querySelectorAll("article")).toHaveLength(1);
  });

  it("shows the stored answer when a retry is refused because the question has one by now", async () => {
    const { router, asks, store, storedAnswer } = setUp();
    render(<RouterProvider router={router} />);
    await ask("첫 질문");
    store("a", "첫 질문", "pending");
    await asks[0].write(started("a"));
    await waitFor(() => expect(router.state.location.search).toBe("?c=a"));
    storedAnswer.current = () => ({ intent: "answer", state: "interrupted" });
    await asks[0].disconnect();
    fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(asks).toHaveLength(2));

    store("a", "첫 질문", "answered");
    storedAnswer.current = () => settled;
    await asks[1].write({ type: "result", intent: "question", ok: false, code: "invalid_request" });
    expect(await screen.findByText("라이브 답변")).toBeTruthy();
    expect(screen.queryByText("답변하지 못했어요")).toBeNull();
  });

  it("waits for the stored answer on a page opened while the answer is on its way", async () => {
    const { router, asks, store, storedAnswer, storedReads } = setUp();
    store("a", "첫 질문", "pending");
    await router.navigate("/chat?c=a");
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("답변을 준비하고 있어요", { selector: ".v2-chat-pulse" })).toBeTruthy();
    await waitFor(() => expect(storedReads).toEqual([{ conversationUid: "a", messageUid: "a-m1" }]));
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(true);

    store("a", "첫 질문", "answered");
    storedAnswer.current = () => settled;
    expect(await screen.findByText("라이브 답변", undefined, { timeout: 4000 })).toBeTruthy();
    await waitFor(() => expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(false));
    expect(asks).toHaveLength(0);
  });

  it("says when questions are available again over the weekly limit and offers no retry", async () => {
    // The page data is from before the other questions of the week were asked in another tab.
    let used = 29;
    const { router, asks } = setUp(() => quota(used));
    render(<RouterProvider router={router} />);
    await ask("한도를 넘긴 질문");
    used = 30;
    await asks[0].write({
      type: "result",
      intent: "question",
      ok: false,
      code: "weekly_quota_exceeded",
      resetsAt: "2026-12-27T19:00:00.000Z",
    });
    await screen.findAllByText(/월요일 오전 4시\(한국 시간\)부터/);
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
    await screen.findByText("0 / 30");
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(true);
  });

  it.each(["the page is shown again", "the page stays open"])(
    "opens the composer again after a used-up limit has questions again and %s",
    async (how) => {
      jest.useFakeTimers({ doNotFake: ["setTimeout", "clearTimeout", "Date", "performance", "nextTick", "queueMicrotask", "setImmediate", "clearImmediate", "requestAnimationFrame", "cancelAnimationFrame"] });
      try {
        // The last question lost its connection, so the server counts it until it gives the place back.
        let used = 30;
        const { router } = setUp(() => quota(used));
        render(<RouterProvider router={router} />);
        await screen.findByText("0 / 30");
        expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(true);

        used = 29;
        await act(async () => {
          if (how === "the page is shown again") document.dispatchEvent(new Event("visibilitychange"));
          else jest.advanceTimersByTime(60 * 1000);
          await new Promise((resolve) => setTimeout(resolve, 20));
        });
        expect(screen.queryByText("1 / 30")).not.toBeNull();
        expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(false);
      } finally {
        jest.useRealTimers();
      }
    },
  );

  it("shows the new week when a page from the last week is shown again", async () => {
    let current = quota(12, new Date(Date.now() - 1000).toISOString());
    const { router } = setUp(() => current);
    render(<RouterProvider router={router} />);
    await screen.findByText("18 / 30");
    current = quota(0);
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await screen.findByText("30 / 30");
  });

  it("keeps the typed draft when a failed question is retried", async () => {
    const { router, asks } = setUp();
    render(<RouterProvider router={router} />);
    await ask("첫 질문");
    await asks[0].write({ type: "result", intent: "question", ok: false, code: "service_unavailable" });
    const retry = await screen.findByRole("button", { name: "다시 시도" });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "다음 질문" } });
    fireEvent.click(retry);
    await waitFor(() => expect(asks).toHaveLength(2));
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("다음 질문");
  });

  it("keeps the screen of the current question when an earlier question starts late", async () => {
    const { router, asks, store, holdPageData } = setUp();
    render(<RouterProvider router={router} />);
    await ask("첫 질문");
    fireEvent.click(screen.getAllByRole("button", { name: "새 대화" })[0]);
    await waitFor(() => expect(greeting()).toBeTruthy());
    await ask("두 번째 질문");
    const element = bubble("두 번째 질문");
    expect(element).toBeTruthy();

    store("b", "두 번째 질문", "pending");
    const releasePageData = holdPageData();
    await asks[1].write(started("b"));
    store("a", "첫 질문", "pending");
    await asks[0].write(started("a"));
    store("b", "두 번째 질문", "answered");
    await asks[1].write(answered("b"));
    await releasePageData();

    await waitFor(() => expect(router.state.location.search).toBe("?c=b"));
    expect(bubble("두 번째 질문")).toBe(element);
    expect(screen.getByText("라이브 답변").classList).toContain("v2-chat-enter");
  });
});
