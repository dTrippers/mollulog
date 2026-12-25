import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetActiveSensei = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetState = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockUnlink = jest.fn<(...args: unknown[]) => Promise<void>>();
const mockSave = jest.fn<(...args: unknown[]) => Promise<unknown>>();

class MockValidationError extends Error {}
class MockUnavailableError extends Error {
  constructor() {
    super("Discord 연결을 완료한 뒤 알림 설정을 저장해주세요.");
  }
}

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: (...args: unknown[]) => mockGetActiveSensei(...args),
}));
jest.mock("~/models/discord-notifications.server", () => ({
  DiscordNotificationValidationError: MockValidationError,
  DiscordSettingsUnavailableError: MockUnavailableError,
  getDiscordNotificationState: (...args: unknown[]) => mockGetState(...args),
  parseDiscordNotificationSettingsForm: jest.requireActual<typeof import("~/models/discord-notifications.server")>(
    "~/models/discord-notifications.server",
  ).parseDiscordNotificationSettingsForm,
  saveDiscordNotificationSettings: (...args: unknown[]) => mockSave(...args),
  unlinkDiscordConnection: (...args: unknown[]) => mockUnlink(...args),
}));

import { action, loader } from "~/routes/notifications";

const env = { HYPERDRIVE: { connectionString: "postgres://unused" } } as unknown as Env;
const ctx = {} as ExecutionContext;
const sensei = { id: 7 };
const settings = {
  eventStartEnabled: true,
  eventEndEnabled: true,
  rewardExchangeEndEnabled: true,
  recruitmentStartEnabled: true,
  shopResetEnabled: true,
  couponExpiryEnabled: true,
  feedbackReplyEnabled: true,
  eventOpinionReplyEnabled: true,
  leadHours: 24,
};

function args(request: Request) {
  return { request, context: { cloudflare: { env, ctx } }, params: {} } as never;
}

function post(fields: Record<string, string>) {
  const body = new URLSearchParams(fields);
  return new Request("https://mollulog.test/notifications", { method: "POST", body });
}

beforeEach(() => {
  jest.resetAllMocks();
  mockGetActiveSensei.mockResolvedValue(sensei);
  mockGetState.mockResolvedValue({ connection: { status: "active" }, settings });
});

describe("notification settings loader", () => {
  it("sends a visitor who is not signed in away", async () => {
    mockGetActiveSensei.mockResolvedValue(null);

    const response = (await loader(args(new Request("https://mollulog.test/notifications")))) as Response;

    expect(response.headers.get("Location")).toBe("/unauthorized");
    expect(mockGetState).not.toHaveBeenCalled();
  });

  it.each([
    ["without a result", "", "active", null],
    ["pending, which the status already says", "?discord_notice=pending", "pending", null],
    ["pending after it has become active", "?discord_notice=pending", "active", null],
    [
      "a cancel while nothing is connected",
      "?discord_notice=cancelled",
      null,
      "Discord 알림 연결을 취소했어요. 다시 시도해주세요.",
    ],
    [
      "a failure of a failed connection",
      "?discord_notice=failed",
      "failed",
      "Discord 알림 연결에 실패했어요. 다시 시도해주세요.",
    ],
    ["an unlink", "?discord_notice=unlinked", null, "Discord 알림 연결을 해제했어요."],
    ["an unlink that was followed by a new connection", "?discord_notice=unlinked", "pending", null],
  ] as const)("reads the connection and the result for %s", async (_name, query, status, text) => {
    mockGetState.mockResolvedValue({ connection: status ? { status } : null, settings });

    const result = (await loader(args(new Request(`https://mollulog.test/notifications${query}`)))) as {
      state: unknown;
      notice: { text: string } | null;
    };

    expect(mockGetState).toHaveBeenCalledWith(env, 7, { ctx });
    expect(result.state).toEqual({ connection: status ? { status } : null, settings });
    expect(result.notice?.text ?? null).toBe(text);
  });
});

describe("notification settings action", () => {
  it("unlinks the connection and returns to the notification settings with the result", async () => {
    mockUnlink.mockResolvedValue();

    const response = (await action(args(post({ intent: "discord-unlink" })))) as Response;

    expect(mockUnlink).toHaveBeenCalledWith(env, 7, { ctx });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/notifications?discord_notice=unlinked");
  });

  it("tells when the unlink failed, without exposing the error", async () => {
    const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    mockUnlink.mockRejectedValue(new Error("connection string postgres://secret"));

    const result = (await action(args(post({ intent: "discord-unlink" })))) as {
      data: unknown;
      init: { status: number };
    };

    expect(result.init.status).toBe(500);
    expect(result.data).toEqual({ intent: "discord-unlink", error: "Discord 알림 연결을 해제하지 못했어요." });
    consoleSpy.mockRestore();
  });

  it("saves all fields at once and answers with the save time", async () => {
    mockSave.mockResolvedValue(settings);
    const fields = {
      intent: "save",
      eventStartEnabled: "true",
      eventEndEnabled: "false",
      rewardExchangeEndEnabled: "true",
      recruitmentStartEnabled: "false",
      shopResetEnabled: "true",
      couponExpiryEnabled: "false",
      feedbackReplyEnabled: "true",
      eventOpinionReplyEnabled: "false",
      leadHours: "12",
    };

    const result = (await action(args(post(fields)))) as { data: Record<string, unknown> };

    expect(mockSave).toHaveBeenCalledWith(
      env,
      7,
      {
        eventStartEnabled: true,
        eventEndEnabled: false,
        rewardExchangeEndEnabled: true,
        recruitmentStartEnabled: false,
        shopResetEnabled: true,
        couponExpiryEnabled: false,
        feedbackReplyEnabled: true,
        eventOpinionReplyEnabled: false,
        leadHours: 12,
      },
      { ctx },
    );
    expect(result.data).toMatchObject({ intent: "save", success: true, savedAt: expect.any(String) });
  });

  it("reads a field that is missing as off", async () => {
    mockSave.mockResolvedValue(settings);

    await action(args(post({ intent: "save", eventStartEnabled: "true", leadHours: "24" })));

    expect(mockSave.mock.calls[0]?.[2]).toMatchObject({
      eventStartEnabled: true,
      eventEndEnabled: false,
      eventOpinionReplyEnabled: false,
    });
  });

  it("refuses to save without an active connection and says why", async () => {
    mockSave.mockRejectedValue(new MockUnavailableError());

    const result = (await action(args(post({ intent: "save", leadHours: "24" })))) as {
      data: unknown;
      init: { status: number };
    };

    expect(result.init.status).toBe(400);
    expect(result.data).toEqual({
      intent: "save",
      error: "Discord 연결을 완료한 뒤 알림 설정을 저장해주세요.",
      connectionUnavailable: true,
    });
  });

  // A /notifications page opened before the deploy posts a form with checkboxes: a checked box sends "on", an unchecked
  // one sends nothing. It reads the answer as { intent, success, savedAt }.
  it("saves the form of a page opened before the deploy and answers as that page reads it", async () => {
    mockSave.mockResolvedValue(settings);

    const result = (await action(
      args(post({ intent: "save", eventStartEnabled: "on", couponExpiryEnabled: "on", leadHours: "6" })),
    )) as { data: { intent: string; success: boolean; savedAt: string } };

    expect(mockSave.mock.calls[0]?.[2]).toEqual({
      eventStartEnabled: true,
      eventEndEnabled: false,
      rewardExchangeEndEnabled: false,
      recruitmentStartEnabled: false,
      shopResetEnabled: false,
      couponExpiryEnabled: true,
      feedbackReplyEnabled: false,
      eventOpinionReplyEnabled: false,
      leadHours: 6,
    });
    expect(result.data).toMatchObject({ intent: "save", success: true });
    expect(typeof result.data.savedAt).toBe("string");
  });

  it("answers an unexpected save failure with a general message and logs it", async () => {
    const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    mockSave.mockRejectedValue(new Error("database is down"));

    const result = (await action(args(post({ intent: "save", leadHours: "24" })))) as {
      data: unknown;
      init: { status: number };
    };

    expect(result.init.status).toBe(500);
    expect(result.data).toEqual({ intent: "save", error: "알림 설정을 저장하지 못했어요." });
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("rejects an unknown intent and a visitor who is not signed in", async () => {
    const unknown = (await action(args(post({ intent: "something-else" })))) as { init: { status: number } };
    expect(unknown.init.status).toBe(400);

    mockGetActiveSensei.mockResolvedValue(null);
    const visitor = (await action(args(post({ intent: "save" })))) as Response;
    expect(visitor.headers.get("Location")).toBe("/unauthorized");
    expect(mockSave).not.toHaveBeenCalled();
    expect(mockUnlink).not.toHaveBeenCalled();
  });
});
