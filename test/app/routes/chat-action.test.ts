import { readFileSync } from "node:fs";
import { describe, expect, it, jest } from "@jest/globals";
import type { ChatMessage } from "~/domain/chat-conversation";
import type { MemberSnapshot, QuestionRequest, QuestionRunResult } from "~/models/al1s-question-contract";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/models/chat-conversation", () => ({
  startChatMessage: jest.fn(),
  retryChatMessage: jest.fn(),
  completeChatMessage: jest.fn(),
  saveChatAnswerFeedback: jest.fn(),
  removeChatAnswerFeedback: jest.fn(),
  listChatConversations: jest.fn(),
  readChatConversation: jest.fn(),
  readChatQuota: jest.fn(),
}));
jest.mock("~/models/sensei", () => ({
  getQuestionMemberDataConsentAt: jest.fn(),
  getSenseiChatAccess: jest.fn(),
  consentToQuestionMemberData: jest.fn(),
  revokeQuestionMemberDataConsent: jest.fn(),
}));

import { getActiveSensei } from "~/auth/authenticator.server";
import { runQuestion as callQuestionService } from "~/models/al1s-question.server";
import {
  completeChatMessage,
  listChatConversations,
  readChatConversation,
  readChatQuota,
  removeChatAnswerFeedback,
  saveChatAnswerFeedback,
  startChatMessage,
} from "~/models/chat-conversation";
import {
  consentToQuestionMemberData,
  getQuestionMemberDataConsentAt,
  getSenseiChatAccess,
  revokeQuestionMemberDataConsent,
} from "~/models/sensei";
import * as chatResourceRoute from "~/routes/api.chat";
import { type ChatActionDependencies, handleChatAction } from "~/routes/api.chat";
import * as chatPageRoute from "~/routes/chat";
import { loadChatPageData } from "~/routes/chat";

const now = new Date("2026-10-19T03:04:05.000Z");
const mockedGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockedGetSenseiChatAccess = getSenseiChatAccess as jest.MockedFunction<typeof getSenseiChatAccess>;
const mockedReadChatQuota = readChatQuota as jest.MockedFunction<typeof readChatQuota>;
const quota = { limit: 30, used: 3, resetsAt: "2026-10-25T19:00:00.000Z" };
const mockedGetQuestionMemberDataConsentAt = getQuestionMemberDataConsentAt as jest.MockedFunction<
  typeof getQuestionMemberDataConsentAt
>;
const mockedConsentToQuestionMemberData = consentToQuestionMemberData as jest.MockedFunction<
  typeof consentToQuestionMemberData
>;
const mockedStartChatMessage = startChatMessage as jest.MockedFunction<typeof startChatMessage>;
const mockedCompleteChatMessage = completeChatMessage as jest.MockedFunction<typeof completeChatMessage>;
const mockedSaveChatAnswerFeedback = saveChatAnswerFeedback as jest.MockedFunction<typeof saveChatAnswerFeedback>;
const mockedRemoveChatAnswerFeedback = removeChatAnswerFeedback as jest.MockedFunction<typeof removeChatAnswerFeedback>;
const mockedListChatConversations = listChatConversations as jest.MockedFunction<typeof listChatConversations>;
const mockedReadChatConversation = readChatConversation as jest.MockedFunction<typeof readChatConversation>;
const mockedRevokeQuestionMemberDataConsent = revokeQuestionMemberDataConsent as jest.MockedFunction<
  typeof revokeQuestionMemberDataConsent
>;
const answer: QuestionRunResult = {
  status: "answered",
  answer: { text: "Answer", blocks: [{ type: "plaintext", text: "Answer" }], sources: [], limitations: [] },
  run: {
    runId: "run-1",
    provider: "provider",
    model: "model",
    promptVersion: "prompt",
    artifactHash: "artifact",
    usage: {
      modelCalls: 1,
      toolCalls: 0,
      uncachedInputTokens: 0,
      cacheReadInputTokens: 0,
      cacheWriteInputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      complete: true,
    },
  },
};

function storedMessage(uid: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    uid,
    seq: 1,
    question: `question ${uid}`,
    personalMode: false,
    status: "answered",
    answer: {
      text: `answer ${uid}`,
      blocks: [{ type: "plaintext", text: `answer ${uid}` }],
      sources: [],
      limitations: [],
    },
    progress: null,
    failureCode: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function started(previousMessages: ChatMessage[] = [], question = "Question") {
  return {
    ok: true as const,
    started: { conversationUid: "conversation-1", messageUid: "message-1", question, previousMessages },
  };
}

function makeDependencies(overrides: Partial<ChatActionDependencies> = {}): ChatActionDependencies {
  return {
    getSensei: async () => ({ id: 7, username: "sensei", weeklyQuestionLimit: 30 }),
    readConsent: async () => new Date("2026-10-01T00:00:00.000Z"),
    consent: async () => new Date(),
    revokeConsent: async () => undefined,
    buildSnapshot: async () => ({
      version: 2 as const,
      students: [],
      favorites: [],
      formations: [],
      resources: null,
      accountLevel: null,
      recruitmentCheck: { status: "input_required" as const },
    }),
    runQuestion: async () => ({ ok: true, result: answer }),
    renderAnswer: (answer) => answer,
    startMessage: async (input) => started([], input.question),
    retryMessage: async () => started(),
    completeMessage: async () => undefined,
    readConversation: async () => null,
    saveFeedback: async () => true,
    removeFeedback: async () => undefined,
    limiter: { limit: async () => ({ success: true }) },
    now: () => now,
    ...overrides,
  };
}

function actionRequest(body: unknown, headers: Record<string, string> = { "CF-Connecting-IP": "203.0.113.9" }) {
  return new Request("https://mollulog.test/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function malformedActionRequest() {
  return new Request("https://mollulog.test/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{",
  });
}

function routeContext(env: Env) {
  return { cloudflare: { env, ctx: undefined } };
}

async function responseBody(response: Response) {
  if (response.headers.get("Content-Type")?.includes("application/x-ndjson")) {
    const lines = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    const result = lines.at(-1) as Record<string, unknown>;
    const { type: _type, ...body } = result;
    return body;
  }
  return response.json() as Promise<Record<string, unknown>>;
}

describe("AI chatbot page and resource action", () => {
  it("keeps JSON posts on the resource route", () => {
    const chatPageSource = readFileSync("app/routes/chat.tsx", "utf8");
    const chatClientSource = readFileSync("app/routes/chat._components/chat-client.ts", "utf8");
    expect("action" in chatPageRoute).toBe(false);
    expect("action" in chatResourceRoute).toBe(true);
    expect("default" in chatResourceRoute).toBe(false);
    expect(chatPageSource).not.toContain("require-admin.server");
    expect(chatClientSource).toContain('fetcher("/api/chat"');
    expect(chatClientSource).not.toContain('fetcher("/chat"');
  });

  it("reads consent fresh for the session account and starts enabled only for a saved timestamp", async () => {
    const readConsent = jest.fn(async (_senseiId: number) => new Date("2026-10-18T00:00:00.000Z"));
    const readChatData = jest.fn(async () => ({ conversations: [], selectedConversation: null, quota }));
    await expect(
      loadChatPageData(async () => ({ id: 18, weeklyQuestionLimit: 30 }), readConsent, readChatData, null),
    ).resolves.toMatchObject({ isSignedIn: true, initialConsent: true, consentUnavailable: false, conversations: [] });
    expect(readConsent).toHaveBeenCalledWith(18);
    await expect(loadChatPageData(async () => null, readConsent, readChatData, null)).rejects.toMatchObject({
      status: 404,
    });
    expect(readConsent).toHaveBeenCalledTimes(1);
  });

  it("keeps consent off and reports an unavailable setting when its fresh DB read fails", async () => {
    const report = jest.fn((_error: unknown) => undefined);
    await expect(
      loadChatPageData(
        async () => ({ id: 18, weeklyQuestionLimit: 30 }),
        async () => {
          throw new Error("database details stay server-side");
        },
        async () => ({ conversations: [], selectedConversation: null, quota }),
        null,
        report,
      ),
    ).resolves.toMatchObject({ isSignedIn: true, initialConsent: false, consentUnavailable: true, conversations: [] });
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("returns 404 from the /chat loader without a session or access, but loads the chat and its quota with access", async () => {
    const env = {} as Env;
    const args = {
      request: new Request("https://mollulog.test/chat"),
      context: routeContext(env),
      params: {},
    } as never;
    mockedGetQuestionMemberDataConsentAt.mockResolvedValue(new Date("2026-10-18T00:00:00.000Z"));
    mockedListChatConversations.mockResolvedValue([]);
    mockedReadChatConversation.mockResolvedValue(null);

    mockedGetActiveSensei.mockResolvedValue(null);
    await expect(chatPageRoute.loader(args)).rejects.toMatchObject({ status: 404 });
    // The session still says admin, but the database no longer gives access.
    mockedGetActiveSensei.mockResolvedValue({ id: 19, username: "former", role: "admin" } as never);
    mockedGetSenseiChatAccess.mockResolvedValue(null);
    await expect(chatPageRoute.loader(args)).rejects.toMatchObject({ status: 404 });
    expect(mockedGetQuestionMemberDataConsentAt).not.toHaveBeenCalled();

    mockedGetActiveSensei.mockResolvedValue({ id: 18, username: "sensei", role: "guest" } as never);
    mockedGetSenseiChatAccess.mockResolvedValue({ weeklyQuestionLimit: 30 });
    mockedReadChatQuota.mockResolvedValue(quota);
    await expect(chatPageRoute.loader(args)).resolves.toMatchObject({
      isSignedIn: true,
      initialConsent: true,
      consentUnavailable: false,
      conversations: [],
      selectedUid: null,
      selectedConversation: null,
      quota,
    });
    expect(mockedGetSenseiChatAccess).toHaveBeenLastCalledWith(env, 18, { ctx: undefined });
    expect(mockedReadChatQuota).toHaveBeenCalledWith(
      env,
      { senseiId: 18, weeklyQuestionLimit: 30, now: expect.any(Date) },
      { ctx: undefined },
    );
    expect(mockedGetQuestionMemberDataConsentAt).toHaveBeenCalledWith(env, 18, { ctx: undefined });
    expect(mockedListChatConversations).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ senseiId: 18, listDays: 30, now: expect.any(Date) }),
      { ctx: undefined },
    );
  });

  it("scopes selected conversation reads to the session and keeps missing IDs as not found", async () => {
    const env = {} as Env;
    const args = {
      request: new Request("https://mollulog.test/chat?c=private-id"),
      context: routeContext(env),
      params: {},
    } as never;
    mockedGetActiveSensei.mockResolvedValue({ id: 18, username: "sensei", role: "guest" } as never);
    mockedGetSenseiChatAccess.mockResolvedValue({ weeklyQuestionLimit: 30 });
    mockedReadChatQuota.mockResolvedValue(quota);
    mockedGetQuestionMemberDataConsentAt.mockResolvedValue(null);
    mockedListChatConversations.mockResolvedValue([]);
    mockedReadChatConversation.mockResolvedValue(null);

    await expect(chatPageRoute.loader(args)).resolves.toMatchObject({
      selectedUid: "private-id",
      selectedConversation: null,
    });
    expect(mockedReadChatConversation).toHaveBeenCalledWith(
      env,
      { senseiId: 18, conversationUid: "private-id" },
      { ctx: undefined },
    );
  });

  it("hands the stored feedback of the selected conversation's answers to the screen with the messages", async () => {
    const env = {} as Env;
    mockedGetActiveSensei.mockResolvedValue({ id: 18, username: "sensei", role: "guest" } as never);
    mockedGetSenseiChatAccess.mockResolvedValue({ weeklyQuestionLimit: 30 });
    mockedReadChatQuota.mockResolvedValue(quota);
    mockedGetQuestionMemberDataConsentAt.mockResolvedValue(null);
    mockedListChatConversations.mockResolvedValue([]);
    const feedback = { rating: "bad" as const, reasons: ["incomplete" as const], comment: "빠진 내용이 있어요" };
    mockedReadChatConversation.mockResolvedValue({
      uid: "c1",
      title: "제목",
      lastMessageAt: now,
      messages: [storedMessage("m1", { feedback }), storedMessage("m2", { seq: 2 })],
    });

    const data = await chatPageRoute.loader({
      request: new Request("https://mollulog.test/chat?c=c1"),
      context: routeContext(env),
      params: {},
    } as never);

    expect(data.selectedConversation?.messages[0]).toMatchObject({ uid: "m1", feedback });
    expect(data.selectedConversation?.messages[1]).not.toHaveProperty("feedback");
  });

  it.each([
    ["question", { intent: "question", question: "Question" }],
    ["consent", { intent: "consent" }],
    ["revoke", { intent: "revoke" }],
    ["feedback", { intent: "feedback", messageUid: "message-1", feedback: { rating: "good" } }],
    ["feedback removal", { intent: "feedback", messageUid: "message-1", feedback: null }],
  ])("hides the %s action from sessions without access", async (_intent, body) => {
    const limiter = { limit: jest.fn(async () => ({ success: true })) };
    const bindingRunQuestion = jest.fn(async (_question: QuestionRequest) => answer);
    const env = { QUESTION_RATE_LIMITER: limiter, AL1S: { runQuestion: bindingRunQuestion } } as unknown as Env;
    const args = (sensei: unknown) => {
      mockedGetActiveSensei.mockResolvedValue(sensei as never);
      return chatResourceRoute.action({
        request: actionRequest(body),
        context: routeContext(env),
        params: {},
      } as never);
    };

    mockedGetSenseiChatAccess.mockResolvedValue(null);
    for (const sensei of [null, { id: 19, username: "former", role: "admin" }]) {
      limiter.limit.mockClear();
      bindingRunQuestion.mockClear();
      mockedConsentToQuestionMemberData.mockClear();
      mockedRevokeQuestionMemberDataConsent.mockClear();
      mockedSaveChatAnswerFeedback.mockClear();
      mockedRemoveChatAnswerFeedback.mockClear();
      const response = await args(sensei);
      expect(response.status).toBe(404);
      expect(await response.text()).toBe("Not Found");
      expect(limiter.limit).not.toHaveBeenCalled();
      expect(bindingRunQuestion).not.toHaveBeenCalled();
      expect(mockedConsentToQuestionMemberData).not.toHaveBeenCalled();
      expect(mockedRevokeQuestionMemberDataConsent).not.toHaveBeenCalled();
      expect(mockedSaveChatAnswerFeedback).not.toHaveBeenCalled();
      expect(mockedRemoveChatAnswerFeedback).not.toHaveBeenCalled();
    }
  });

  it("returns the access 404 before parsing an unauthorized request body", async () => {
    mockedGetActiveSensei.mockResolvedValue(null);
    const response = await chatResourceRoute.action({
      request: malformedActionRequest(),
      context: routeContext({} as Env),
      params: {},
    } as never);

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not Found");
  });

  it("reports the service as unavailable when the access cannot be read", async () => {
    mockedGetActiveSensei.mockResolvedValue({ id: 18, username: "sensei", role: "guest" } as never);
    mockedGetSenseiChatAccess.mockRejectedValueOnce(new Error("database details stay server-side"));
    mockedStartChatMessage.mockClear();
    const response = await chatResourceRoute.action({
      request: actionRequest({ intent: "question", question: "Question" }),
      context: routeContext({} as Env),
      params: {},
    } as never);

    expect(await responseBody(response)).toEqual({ intent: "question", ok: false, code: "service_unavailable" });
    expect(mockedStartChatMessage).not.toHaveBeenCalled();
  });

  it("refuses a question over the weekly limit without calling AL1S and says when it resets", async () => {
    const runQuestion = jest.fn(makeDependencies().runQuestion);
    const refused = { ok: false as const, reason: "quota_exceeded" as const, resetsAt: quota.resetsAt };
    const dependencies = makeDependencies({
      runQuestion,
      startMessage: async () => refused,
      retryMessage: async () => refused,
    });
    for (const body of [
      { intent: "question", question: "Question" },
      { intent: "question", conversationUid: "conversation-1", retryMessageUid: "message-1" },
    ]) {
      const response = await handleChatAction(actionRequest(body), dependencies);
      expect(await responseBody(response)).toEqual({
        intent: "question",
        ok: false,
        code: "weekly_quota_exceeded",
        resetsAt: quota.resetsAt,
      });
    }
    expect(runQuestion).not.toHaveBeenCalled();
  });

  it("runs question, consent, and revoke normally for an account with access", async () => {
    const limiter = { limit: jest.fn(async (_options: { key: string }) => ({ success: true })) };
    const bindingRunQuestion = jest.fn(async (_question: QuestionRequest) => answer);
    const env = { QUESTION_RATE_LIMITER: limiter, AL1S: { runQuestion: bindingRunQuestion } } as unknown as Env;
    const context = routeContext(env);
    mockedGetActiveSensei.mockResolvedValue({ id: 18, username: "admin", role: "admin" } as never);
    mockedGetSenseiChatAccess.mockResolvedValue({ weeklyQuestionLimit: 30 });
    mockedConsentToQuestionMemberData.mockResolvedValue(now);
    mockedRevokeQuestionMemberDataConsent.mockResolvedValue(undefined);
    mockedStartChatMessage.mockResolvedValue(started());
    mockedCompleteChatMessage.mockResolvedValue(undefined);

    const questionResponse = await chatResourceRoute.action({
      request: actionRequest({ intent: "question", question: "Question" }),
      context,
      params: {},
    } as never);
    expect(questionResponse.status).toBe(200);
    expect(await responseBody(questionResponse)).toMatchObject({
      intent: "question",
      ok: true,
      conversationUid: "conversation-1",
      messageUid: "message-1",
    });
    expect(limiter.limit).toHaveBeenCalledWith({ key: "18" });
    expect(mockedStartChatMessage).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ senseiId: 18, conversationUid: null, question: "Question", personalMode: false }),
      { ctx: undefined },
    );
    expect(mockedCompleteChatMessage).toHaveBeenCalledWith(
      env,
      expect.objectContaining({
        messageUid: "message-1",
        outcome: {
          status: "answered",
          answer: { text: "Answer", blocks: [{ type: "plaintext", text: "Answer" }], sources: [], limitations: [] },
          runId: "run-1",
          progress: [],
        },
      }),
      { ctx: undefined },
    );
    expect(bindingRunQuestion).toHaveBeenCalledTimes(1);

    const consentResponse = await chatResourceRoute.action({
      request: actionRequest({ intent: "consent" }),
      context,
      params: {},
    } as never);
    expect(consentResponse.status).toBe(200);
    expect(await responseBody(consentResponse)).toEqual({ intent: "consent", ok: true });
    expect(mockedConsentToQuestionMemberData).toHaveBeenCalledWith(env, 18, { ctx: undefined });

    const revokeResponse = await chatResourceRoute.action({
      request: actionRequest({ intent: "revoke" }),
      context,
      params: {},
    } as never);
    expect(revokeResponse.status).toBe(200);
    expect(await responseBody(revokeResponse)).toEqual({ intent: "revoke", ok: true });
    expect(mockedRevokeQuestionMemberDataConsent).toHaveBeenCalledWith(env, 18, { ctx: undefined });
  });

  it("stores and revokes consent using only the session account", async () => {
    const consent = jest.fn(async (_senseiId: number) => now);
    const revokeConsent = jest.fn(async (_senseiId: number) => undefined);
    const getSensei = jest.fn(async () => ({ id: 42, username: "session-user", weeklyQuestionLimit: 30 }));
    const deps = makeDependencies({ getSensei, consent, revokeConsent });

    expect(
      await responseBody(await handleChatAction(actionRequest({ intent: "consent", senseiId: 999 }), deps)),
    ).toEqual({
      intent: "consent",
      ok: true,
    });
    expect(
      await responseBody(await handleChatAction(actionRequest({ intent: "revoke", senseiId: 999 }), deps)),
    ).toEqual({
      intent: "revoke",
      ok: true,
    });
    expect(consent).toHaveBeenCalledWith(42);
    expect(revokeConsent).toHaveBeenCalledWith(42);
  });

  it("builds a public request from server fields and stored history, ignoring client history", async () => {
    const runQuestion = jest.fn(async (_question: QuestionRequest) => ({ ok: true as const, result: answer }));
    const buildSnapshot = jest.fn(async (_senseiId: number) => ({
      version: 2 as const,
      resources: null,
      accountLevel: null,
      recruitmentCheck: { status: "input_required" as const },
      students: [],
      favorites: [],
      formations: [],
    }));
    const limit = jest.fn(async ({ key }: { key: string }) => {
      expect(key).toBe("14");
      return { success: true };
    });
    const startMessage = jest.fn(async (input: Parameters<ChatActionDependencies["startMessage"]>[0]) =>
      started(
        [
          storedMessage("old", { seq: 1 }),
          storedMessage("private", { seq: 2, personalMode: true }),
          storedMessage("failed", { seq: 3, status: "failed", answer: null, failureCode: "timeout" }),
        ],
        input.question,
      ),
    );
    const deps = makeDependencies({
      getSensei: async () => ({ id: 14, username: "signed-in", weeklyQuestionLimit: 30 }),
      runQuestion,
      buildSnapshot,
      startMessage,
      limiter: { limit },
      now: () => now,
    });

    const result = await responseBody(
      await handleChatAction(
        actionRequest({
          intent: "question",
          question: "  Public question  ",
          conversationUid: "conversation-1",
          history: [{ role: "user", text: "forged" }],
          personalMode: false,
          profile: "internal",
          member: { secret: "must-ignore" },
        }),
        deps,
      ),
    );

    expect(result).toMatchObject({ intent: "question", ok: true, conversationUid: "conversation-1" });
    expect(limit).toHaveBeenCalledTimes(1);
    expect(startMessage).toHaveBeenCalledWith({
      senseiId: 14,
      weeklyQuestionLimit: 30,
      conversationUid: "conversation-1",
      question: "Public question",
      personalMode: false,
      now,
    });
    expect(runQuestion.mock.calls[0]?.[0]).toEqual({
      question: "Public question",
      context: { region: "gl", asOf: now.toISOString() },
      history: [
        { role: "user", text: "question old" },
        { role: "assistant", text: "answer old" },
      ],
      profile: "public",
    });
    expect(buildSnapshot).not.toHaveBeenCalled();
  });

  it("retries the stored question of a message and requires its conversation", async () => {
    const runQuestion = jest.fn(async (_question: QuestionRequest) => ({ ok: true as const, result: answer }));
    const retryMessage = jest.fn(async (_input: Parameters<ChatActionDependencies["retryMessage"]>[0]) =>
      started([storedMessage("old")], "Stored question"),
    );
    const startMessage = jest.fn(async () => started());
    const deps = makeDependencies({ runQuestion, retryMessage, startMessage });

    expect(
      await responseBody(
        await handleChatAction(actionRequest({ intent: "question", retryMessageUid: "message-1" }), deps),
      ),
    ).toEqual({ intent: "question", ok: false, code: "invalid_request" });
    expect(retryMessage).not.toHaveBeenCalled();

    expect(
      await responseBody(
        await handleChatAction(
          actionRequest({
            intent: "question",
            question: "Edited text is ignored",
            conversationUid: "conversation-1",
            retryMessageUid: "message-1",
          }),
          deps,
        ),
      ),
    ).toMatchObject({ intent: "question", ok: true, messageUid: "message-1" });
    expect(retryMessage).toHaveBeenCalledWith({
      senseiId: 7,
      weeklyQuestionLimit: 30,
      conversationUid: "conversation-1",
      messageUid: "message-1",
      personalMode: false,
      now,
    });
    expect(startMessage).not.toHaveBeenCalled();
    expect(runQuestion.mock.calls[0]?.[0]).toMatchObject({ question: "Stored question" });
  });

  it.each([
    ["not_found", "conversation_not_found"],
    ["busy", "conversation_busy"],
    ["not_retryable", "invalid_request"],
  ] as const)("maps a %s start to %s without calling AL1S", async (reason, code) => {
    const runQuestion = jest.fn(async () => ({ ok: true as const, result: answer }));
    const deps = makeDependencies({ runQuestion, startMessage: async () => ({ ok: false, reason }) });
    expect(
      await responseBody(
        await handleChatAction(
          actionRequest({ intent: "question", question: "Question", conversationUid: "conversation-1" }),
          deps,
        ),
      ),
    ).toEqual({ intent: "question", ok: false, code });
    expect(runQuestion).not.toHaveBeenCalled();
  });

  it("renders the answer it returns, but stores the raw answer", async () => {
    const completeMessage = jest.fn(
      async (_input: Parameters<ChatActionDependencies["completeMessage"]>[0]) => undefined,
    );
    const rendered = { ...answer.answer, blocks: [{ type: "markdown" as const, text: "<p>Answer</p>" }] };
    const renderAnswer = jest.fn<ChatActionDependencies["renderAnswer"]>(() => rendered);
    const deps = makeDependencies({ completeMessage, renderAnswer });
    expect(
      await responseBody(await handleChatAction(actionRequest({ intent: "question", question: "Question" }), deps)),
    ).toMatchObject({ intent: "question", ok: true, result: { status: "answered", answer: rendered } });
    expect(renderAnswer).toHaveBeenCalledWith(answer.answer);
    expect(completeMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ outcome: expect.objectContaining({ answer: answer.answer }) }),
    );
  });

  it("stores failures after the message starts, but not rate-limited or invalid requests", async () => {
    const completeMessage = jest.fn(
      async (_input: Parameters<ChatActionDependencies["completeMessage"]>[0]) => undefined,
    );
    const startMessage = jest.fn(async () => started());
    const failedRun: QuestionRunResult = { status: "failed", error: { code: "timeout" }, run: answer.run };

    const failedDeps = makeDependencies({
      completeMessage,
      startMessage,
      runQuestion: async () => ({ ok: true, result: failedRun }),
    });
    expect(
      await responseBody(
        await handleChatAction(actionRequest({ intent: "question", question: "Question" }), failedDeps),
      ),
    ).toMatchObject({ intent: "question", ok: true, result: { status: "failed" }, messageUid: "message-1" });
    expect(completeMessage).toHaveBeenLastCalledWith({
      messageUid: "message-1",
      outcome: { status: "failed", failureCode: "timeout", runId: "run-1", progress: [] },
      now,
    });

    const unavailableDeps = makeDependencies({
      completeMessage,
      startMessage,
      runQuestion: async () => ({ ok: false, reason: "unavailable" }),
    });
    expect(
      await responseBody(
        await handleChatAction(actionRequest({ intent: "question", question: "Question" }), unavailableDeps),
      ),
    ).toEqual({
      intent: "question",
      ok: false,
      code: "service_unavailable",
      conversationUid: "conversation-1",
      messageUid: "message-1",
    });
    expect(completeMessage).toHaveBeenLastCalledWith({
      messageUid: "message-1",
      outcome: { status: "failed", failureCode: "service_unavailable", runId: null, progress: [] },
      now,
    });

    completeMessage.mockClear();
    startMessage.mockClear();
    const limited = makeDependencies({
      completeMessage,
      startMessage,
      limiter: { limit: async () => ({ success: false }) },
    });
    await handleChatAction(actionRequest({ intent: "question", question: "Question" }), limited);
    await handleChatAction(actionRequest({ intent: "question", question: "" }), limited);
    expect(startMessage).not.toHaveBeenCalled();
    expect(completeMessage).not.toHaveBeenCalled();
  });

  it("still returns the answer when saving it fails, and reports the failure", async () => {
    const reportError = jest.fn((_message: string, _error: unknown) => undefined);
    const deps = makeDependencies({
      reportError,
      completeMessage: async () => {
        throw new Error("database details stay server-side");
      },
    });
    expect(
      await responseBody(await handleChatAction(actionRequest({ intent: "question", question: "Question" }), deps)),
    ).toMatchObject({ intent: "question", ok: true, result: { status: "answered" } });
    expect(reportError).toHaveBeenCalledWith("Failed to save an AI chat message", expect.any(Error));
  });

  it("returns service_unavailable without calling AL1S when the message cannot be stored", async () => {
    const runQuestion = jest.fn(async () => ({ ok: true as const, result: answer }));
    const deps = makeDependencies({
      runQuestion,
      startMessage: async () => {
        throw new Error("database details stay server-side");
      },
    });
    expect(
      await responseBody(await handleChatAction(actionRequest({ intent: "question", question: "Question" }), deps)),
    ).toEqual({ intent: "question", ok: false, code: "service_unavailable" });
    expect(runQuestion).not.toHaveBeenCalled();
  });

  it("sends a member profile only after session, stored consent, and client opt-in all pass", async () => {
    const snapshot: MemberSnapshot = {
      version: 2,
      resources: null,
      accountLevel: null,
      recruitmentCheck: { status: "input_required" as const },
      students: [],
      favorites: [{ studentUid: "student-a", contentId: "pickup-a" }],
      formations: [
        {
          name: "Saved formation",
          raidType: null,
          seasonIndex: null,
          studentUids: [["student-a", null]],
        },
      ],
    };
    const bindingRunQuestion = jest.fn(async (_question: QuestionRequest) => answer);
    const deps = makeDependencies({
      getSensei: async () => ({ id: 21, username: "member", weeklyQuestionLimit: 30 }),
      readConsent: async () => new Date("2026-10-01T00:00:00.000Z"),
      buildSnapshot: async () => snapshot,
      runQuestion: (question) =>
        callQuestionService(
          {
            AL1S: { runQuestion: bindingRunQuestion },
          },
          question,
        ),
    });

    expect(
      await responseBody(
        await handleChatAction(
          actionRequest({
            intent: "question",
            question: "What do I own?",
            personalMode: true,
          }),
          deps,
        ),
      ),
    ).toMatchObject({ intent: "question", ok: true });
    expect(bindingRunQuestion.mock.calls[0]?.[0]).toEqual({
      question: "What do I own?",
      context: { region: "gl", asOf: now.toISOString() },
      history: [],
      member: snapshot,
      profile: "member",
    });
  });

  it("requires a session and persisted consent before building member data", async () => {
    const buildSnapshot = jest.fn(async (_senseiId: number) => ({
      version: 2 as const,
      resources: null,
      accountLevel: null,
      recruitmentCheck: { status: "input_required" as const },
      students: [],
      favorites: [],
      formations: [],
    }));
    const runQuestion = jest.fn(async () => ({ ok: true as const, result: answer }));
    const deps = makeDependencies({ getSensei: async () => null, buildSnapshot, runQuestion });
    expect(
      await responseBody(
        await handleChatAction(actionRequest({ intent: "question", question: "Private", personalMode: true }), deps),
      ),
    ).toEqual({ intent: "question", ok: false, code: "session_expired" });
    expect(buildSnapshot).not.toHaveBeenCalled();
    expect(runQuestion).not.toHaveBeenCalled();

    const limit = jest.fn(async (_options: { key: string }) => ({ success: true }));
    const noConsent = makeDependencies({
      getSensei: async () => ({ id: 5, username: "sensei", weeklyQuestionLimit: 30 }),
      readConsent: async () => null,
      buildSnapshot,
      runQuestion,
      limiter: { limit },
    });
    expect(
      await responseBody(
        await handleChatAction(
          actionRequest({ intent: "question", question: "Private", personalMode: true }),
          noConsent,
        ),
      ),
    ).toEqual({
      intent: "question",
      ok: false,
      code: "consent_required",
      conversationUid: "conversation-1",
      messageUid: "message-1",
    });
    expect(buildSnapshot).not.toHaveBeenCalled();
    expect(limit).toHaveBeenCalledWith({ key: "5" });
  });

  it("maps snapshot loading failure to the explicit member-data error", async () => {
    const runQuestion = jest.fn(async () => ({ ok: true as const, result: answer }));
    const deps = makeDependencies({
      getSensei: async () => ({ id: 5, username: "sensei", weeklyQuestionLimit: 30 }),
      buildSnapshot: async () => {
        throw new Error("do not expose this");
      },
      runQuestion,
    });
    expect(
      await responseBody(
        await handleChatAction(actionRequest({ intent: "question", question: "Private", personalMode: true }), deps),
      ),
    ).toEqual({
      intent: "question",
      ok: false,
      code: "member_data_unavailable",
      conversationUid: "conversation-1",
      messageUid: "message-1",
    });
    expect(runQuestion).not.toHaveBeenCalled();
  });

  it("rejects a snapshot above 128 KiB before the AL1S call", async () => {
    const oversized: MemberSnapshot = {
      version: 2,
      resources: null,
      accountLevel: null,
      recruitmentCheck: { status: "input_required" as const },
      students: [
        {
          studentUid: "x".repeat(131_073),
          star: 5,
          weaponStar: 0,
          level: null,
          skills: { ex: null, normal: null, enhanced: null, sub: null },
          equipmentTiers: [null, null, null],
          equipSpecial: null,
          relationshipLevel: null,
          eleph: null,
        },
      ],
      favorites: [],
      formations: [],
    };
    const runQuestion = jest.fn(async () => ({ ok: true as const, result: answer }));
    const deps = makeDependencies({
      getSensei: async () => ({ id: 5, username: "sensei", weeklyQuestionLimit: 30 }),
      buildSnapshot: async (_senseiId: number) => oversized,
      runQuestion,
    });
    expect(
      await responseBody(
        await handleChatAction(actionRequest({ intent: "question", question: "Private", personalMode: true }), deps),
      ),
    ).toEqual({
      intent: "question",
      ok: false,
      code: "snapshot_too_large",
      conversationUid: "conversation-1",
      messageUid: "message-1",
    });
    expect(runQuestion).not.toHaveBeenCalled();
  });

  it("returns safe errors for an unavailable limiter, limiter failure, and exhaustion", async () => {
    const payload = { intent: "question", question: "Question" };
    const noLimiter = makeDependencies({ limiter: undefined });
    expect(await responseBody(await handleChatAction(actionRequest(payload), noLimiter))).toEqual({
      intent: "question",
      ok: false,
      code: "service_unavailable",
    });

    const failedLimiter = makeDependencies({
      limiter: {
        limit: async () => {
          throw new Error("internal limiter detail");
        },
      },
    });
    expect(await responseBody(await handleChatAction(actionRequest(payload), failedLimiter))).toEqual({
      intent: "question",
      ok: false,
      code: "service_unavailable",
    });

    const exhaustedLimiter = makeDependencies({ limiter: { limit: async () => ({ success: false }) } });
    expect(await responseBody(await handleChatAction(actionRequest(payload), exhaustedLimiter))).toEqual({
      intent: "question",
      ok: false,
      code: "rate_limited",
    });
  });

  it("streams started and tool events before the result and saves the completed progress", async () => {
    const tasks: Promise<void>[] = [];
    const completeMessage = jest.fn(
      async (_input: Parameters<ChatActionDependencies["completeMessage"]>[0]) => undefined,
    );
    const deps = makeDependencies({
      completeMessage,
      waitUntil: (promise) => tasks.push(promise),
      runQuestion: async (_question, onEvent) => {
        onEvent?.({
          type: "tool_started",
          callId: "call-1",
          round: 1,
          toolName: "get_student",
          target: "미카",
          subject: { type: "student", uid: "101" },
        });
        onEvent?.({
          type: "tool_completed",
          callId: "call-1",
          round: 1,
          toolName: "get_student",
          ok: true,
          sources: [{ sourceId: "s1", kind: "student", label: "미카" }],
        });
        return { ok: true, result: answer };
      },
    });
    const response = await handleChatAction(actionRequest({ intent: "question", question: "Question" }), deps);
    expect(response.headers.get("Content-Type")).toContain("application/x-ndjson");
    const lines = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(lines.map((line) => line.type)).toEqual(["started", "event", "event", "result"]);
    expect(lines[0]).toEqual({ type: "started", conversationUid: "conversation-1", messageUid: "message-1" });
    expect(completeMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        messageUid: "message-1",
        outcome: expect.objectContaining({
          status: "answered",
          progress: [
            {
              callId: "call-1",
              round: 1,
              toolName: "get_student",
              target: "미카",
              subject: { type: "student", uid: "101" },
              ok: true,
              sourceCount: 1,
            },
          ],
        }),
      }),
    );
    await Promise.all(tasks);
  });

  it("continues the started message to storage after the response body is canceled", async () => {
    const tasks: Promise<void>[] = [];
    const completeMessage = jest.fn(
      async (_input: Parameters<ChatActionDependencies["completeMessage"]>[0]) => undefined,
    );
    const response = await handleChatAction(
      actionRequest({ intent: "question", question: "Question" }),
      makeDependencies({
        completeMessage,
        waitUntil: (promise) => tasks.push(promise),
        runQuestion: async () => ({ ok: true, result: answer }),
      }),
    );
    await response.body?.cancel();
    await Promise.all(tasks);
    expect(completeMessage).toHaveBeenCalledWith(
      expect.objectContaining({ messageUid: "message-1", outcome: expect.objectContaining({ status: "answered" }) }),
    );
  });
});

describe("AI chatbot answer feedback action", () => {
  const rate = (body: unknown, overrides: Partial<ChatActionDependencies> = {}) =>
    handleChatAction(
      actionRequest({ intent: "feedback", messageUid: "message-1", ...(body as object) }),
      makeDependencies(overrides),
    ).then(responseBody);

  it("stores a good rating for the session account's answer", async () => {
    const saveFeedback = jest.fn(async (_input: Parameters<ChatActionDependencies["saveFeedback"]>[0]) => true);
    expect(await rate({ feedback: { rating: "good" } }, { saveFeedback })).toEqual({ intent: "feedback", ok: true });
    expect(saveFeedback).toHaveBeenCalledWith({ senseiId: 7, messageUid: "message-1", feedback: { rating: "good" } });
  });

  it("stores a bad rating with its reasons in a fixed order and a trimmed comment, and an empty comment as null", async () => {
    const saveFeedback = jest.fn(async (_input: Parameters<ChatActionDependencies["saveFeedback"]>[0]) => true);
    await rate(
      { feedback: { rating: "bad", reasons: ["unclear", "incorrect", "unclear"], comment: "  틀린 숫자가 있어요  " } },
      { saveFeedback },
    );
    await rate({ feedback: { rating: "bad", reasons: [], comment: "   " } }, { saveFeedback });
    await rate({ feedback: { rating: "bad" } }, { saveFeedback });
    expect(saveFeedback.mock.calls.map(([input]) => input.feedback)).toEqual([
      { rating: "bad", reasons: ["incorrect", "unclear"], comment: "틀린 숫자가 있어요" },
      { rating: "bad", reasons: [], comment: null },
      { rating: "bad", reasons: [], comment: null },
    ]);
  });

  it("does not limit the length of the comment", async () => {
    const saveFeedback = jest.fn(async (_input: Parameters<ChatActionDependencies["saveFeedback"]>[0]) => true);
    const comment = "가".repeat(20_000);
    await rate({ feedback: { rating: "bad", reasons: [], comment } }, { saveFeedback });
    expect(saveFeedback.mock.calls[0][0].feedback).toEqual({ rating: "bad", reasons: [], comment });
  });

  it("takes a rating back for the session account and does nothing else", async () => {
    const removeFeedback = jest.fn(
      async (_input: Parameters<ChatActionDependencies["removeFeedback"]>[0]) => undefined,
    );
    const saveFeedback = jest.fn(async () => true);
    expect(await rate({ feedback: null, senseiId: 999 }, { removeFeedback, saveFeedback })).toEqual({
      intent: "feedback",
      ok: true,
    });
    expect(removeFeedback).toHaveBeenCalledWith({ senseiId: 7, messageUid: "message-1" });
    expect(saveFeedback).not.toHaveBeenCalled();
  });

  it.each([
    ["a missing message uid", { messageUid: undefined, feedback: { rating: "good" } }],
    ["an empty message uid", { messageUid: "", feedback: { rating: "good" } }],
    ["a message uid that is not text", { messageUid: 5, feedback: { rating: "good" } }],
    ["a message uid that is too long", { messageUid: "x".repeat(65), feedback: { rating: "good" } }],
    ["no feedback field", {}],
    ["an unknown rating", { feedback: { rating: "great" } }],
    ["a rating that is not an object", { feedback: "good" }],
    ["reasons that are not a list", { feedback: { rating: "bad", reasons: "incorrect" } }],
    ["an unknown reason", { feedback: { rating: "bad", reasons: ["incorrect", "rude"] } }],
    ["a reason that is not text", { feedback: { rating: "bad", reasons: [1] } }],
    ["a comment that is not text", { feedback: { rating: "bad", reasons: [], comment: 3 } }],
  ])("refuses %s without touching the store", async (_name, body) => {
    const saveFeedback = jest.fn(async () => true);
    const removeFeedback = jest.fn(async () => undefined);
    expect(await rate(body, { saveFeedback, removeFeedback })).toEqual({
      intent: "feedback",
      ok: false,
      code: "invalid_request",
    });
    expect(saveFeedback).not.toHaveBeenCalled();
    expect(removeFeedback).not.toHaveBeenCalled();
  });

  it("fails, never succeeds, when the account has no such answer", async () => {
    expect(await rate({ feedback: { rating: "good" } }, { saveFeedback: async () => false })).toEqual({
      intent: "feedback",
      ok: false,
      code: "not_found",
    });
  });

  it("reports an expired session and an unavailable store", async () => {
    expect(await rate({ feedback: { rating: "good" } }, { getSensei: async () => null })).toEqual({
      intent: "feedback",
      ok: false,
      code: "session_expired",
    });
    const reportError = jest.fn();
    const failing = {
      saveFeedback: async () => {
        throw new Error("database details stay server-side");
      },
      removeFeedback: async () => {
        throw new Error("database details stay server-side");
      },
      reportError,
    };
    expect(await rate({ feedback: { rating: "good" } }, failing)).toEqual({
      intent: "feedback",
      ok: false,
      code: "service_unavailable",
    });
    expect(await rate({ feedback: null }, failing)).toEqual({
      intent: "feedback",
      ok: false,
      code: "service_unavailable",
    });
    expect(reportError).toHaveBeenCalledTimes(2);
  });

  it("is not a question: it leaves the weekly quota and the question rate limit alone", async () => {
    const limit = jest.fn(async () => ({ success: false }));
    const startMessage = jest.fn(makeDependencies().startMessage);
    const runQuestion = jest.fn(makeDependencies().runQuestion);
    const getSensei = jest.fn(async () => ({ id: 7, username: "sensei", weeklyQuestionLimit: 0 }));
    expect(
      await rate({ feedback: { rating: "good" } }, { limiter: { limit }, startMessage, runQuestion, getSensei }),
    ).toEqual({ intent: "feedback", ok: true });
    expect(limit).not.toHaveBeenCalled();
    expect(startMessage).not.toHaveBeenCalled();
    expect(runQuestion).not.toHaveBeenCalled();
  });

  it("answers as JSON that is not cached", async () => {
    const response = await handleChatAction(
      actionRequest({ intent: "feedback", messageUid: "message-1", feedback: { rating: "good" } }),
      makeDependencies(),
    );
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("stores through the model with the session account on the real route", async () => {
    const env = {} as Env;
    mockedGetActiveSensei.mockResolvedValue({ id: 18, username: "sensei", role: "guest" } as never);
    mockedGetSenseiChatAccess.mockResolvedValue({ weeklyQuestionLimit: 30 });
    mockedSaveChatAnswerFeedback.mockResolvedValue(true);
    mockedRemoveChatAnswerFeedback.mockResolvedValue(undefined);
    const call = (body: unknown) =>
      chatResourceRoute.action({ request: actionRequest(body), context: routeContext(env), params: {} } as never);

    expect(
      await responseBody(await call({ intent: "feedback", messageUid: "message-1", feedback: { rating: "good" } })),
    ).toEqual({ intent: "feedback", ok: true });
    expect(mockedSaveChatAnswerFeedback).toHaveBeenCalledWith(
      env,
      { senseiId: 18, messageUid: "message-1", feedback: { rating: "good" } },
      { ctx: undefined },
    );
    expect(await responseBody(await call({ intent: "feedback", messageUid: "message-1", feedback: null }))).toEqual({
      intent: "feedback",
      ok: true,
    });
    expect(mockedRemoveChatAnswerFeedback).toHaveBeenCalledWith(
      env,
      { senseiId: 18, messageUid: "message-1" },
      { ctx: undefined },
    );
  });
});

describe("a stored AI chat answer", () => {
  const read = async (overrides: Partial<ChatActionDependencies>, body: Record<string, unknown> = {}) => {
    const response = await handleChatAction(
      new Request("https://example.com/api/chat", {
        method: "POST",
        body: JSON.stringify({ intent: "answer", conversationUid: "conversation-1", messageUid: "message-1", ...body }),
      }),
      makeDependencies(overrides),
    );
    return response.json();
  };
  const conversation = (message: ChatMessage) => ({ readConversation: async () => ({ messages: [message] }) });

  it("tells whether the question is still being answered, was lost, or has its rendered answer or failure", async () => {
    const pending = { status: "pending" as const, answer: null };
    expect(await read(conversation(storedMessage("message-1", pending)))).toEqual({
      intent: "answer",
      state: "pending",
    });
    const old = new Date(now.getTime() - 4 * 60 * 1000);
    expect(await read(conversation(storedMessage("message-1", { ...pending, updatedAt: old })))).toEqual({
      intent: "answer",
      state: "interrupted",
    });
    const stored = storedMessage("message-1");
    expect(
      await read({ ...conversation(stored), renderAnswer: (value) => ({ ...value, text: `rendered ${value.text}` }) }),
    ).toEqual({
      intent: "answer",
      state: "settled",
      outcome: {
        ok: true,
        result: { status: "answered", answer: { ...stored.answer, text: "rendered answer message-1" } },
      },
    });
    expect(
      await read(conversation(storedMessage("message-1", { status: "failed", answer: null, failureCode: "timeout" }))),
    ).toEqual({ intent: "answer", state: "settled", outcome: { ok: false, code: "timeout" } });
  });

  it("reads only the session account's conversation, and uses no quota, rate limit, or model run", async () => {
    const readConversation = jest.fn<ChatActionDependencies["readConversation"]>(async () => null);
    const limit = jest.fn(async () => ({ success: true }));
    const runQuestion = jest.fn(async () => ({ ok: true as const, result: answer }));
    const startMessage = jest.fn(async () => started());
    expect(await read({ readConversation, limiter: { limit }, runQuestion, startMessage }, { senseiId: 99 })).toEqual({
      intent: "answer",
      state: "error",
      code: "conversation_not_found",
    });
    expect(readConversation).toHaveBeenCalledWith({ senseiId: 7, conversationUid: "conversation-1" });
    for (const unused of [limit, runQuestion, startMessage]) expect(unused).not.toHaveBeenCalled();
  });

  it("reports a missing id, an expired session, and an unavailable store", async () => {
    expect(await read({}, { messageUid: null })).toMatchObject({ state: "error", code: "invalid_request" });
    expect(await read({ getSensei: async () => null })).toMatchObject({ state: "error", code: "session_expired" });
    const reportError = jest.fn();
    expect(await read({ reportError, readConversation: async () => Promise.reject(new Error("down")) })).toMatchObject({
      state: "error",
      code: "service_unavailable",
    });
    expect(reportError).toHaveBeenCalled();
  });
});
