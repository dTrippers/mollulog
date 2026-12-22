import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { ActionFunctionArgs } from "react-router";
import { ApiInputError } from "~/domain/mollulog-api";

const mockAuth = { getActiveSensei: jest.fn<(...args: unknown[]) => Promise<unknown>>() };
const mockModel = {
  createPersonalApiKey: jest.fn(),
  getPersonalApiKeys: jest.fn(),
  revokePersonalApiKey: jest.fn(),
  updatePersonalApiKey: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
};
jest.mock("~/auth/authenticator.server", () => mockAuth);
jest.mock("~/models/mollulog-api", () => mockModel);

import { action } from "~/routes/developers.keys";

const context = { cloudflare: { env: {}, ctx: {} } } as ActionFunctionArgs["context"];
function args(fields: Array<[string, string]>): ActionFunctionArgs {
  const body = new FormData();
  for (const [key, value] of fields) body.append(key, value);
  return {
    context,
    request: new Request("http://127.0.0.1:8789/developers/keys", { method: "POST", body }),
    params: {},
    url: new URL("http://127.0.0.1:8789/developers/keys"),
    pattern: "/developers/keys",
  } as ActionFunctionArgs;
}
const updateFields: Array<[string, string]> = [
  ["intent", "update"],
  ["keyUid", "key-1"],
  ["name", "새 이름"],
  ["scope", "account:read"],
  ["scope", "account:write"],
  ["baseName", "옛 이름"],
  ["baseScope", "account:read"],
];

describe("API key update action", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.getActiveSensei.mockResolvedValue({ id: 5 });
  });

  it("updates the signed-in user's key with the submitted name and scopes and the values the form started from", async () => {
    mockModel.updatePersonalApiKey.mockResolvedValue({ uid: "key-1" });
    const result = await action(args(updateFields));
    expect(mockModel.updatePersonalApiKey).toHaveBeenCalledWith(
      {},
      5,
      "key-1",
      { name: "새 이름", scopes: ["account:read", "account:write"], baseName: "옛 이름", baseScopes: ["account:read"] },
      { ctx: {} },
    );
    expect(result).toMatchObject({
      data: { ok: true, intent: "update", keyUid: "key-1" },
      init: { headers: { "Cache-Control": "private, no-store" } },
    });
  });

  it("returns field errors for invalid input", async () => {
    mockModel.updatePersonalApiKey.mockRejectedValue(
      new ApiInputError("권한을 하나 이상 선택해주세요", [
        { field: "scopes", message: "권한을 하나 이상 선택해주세요" },
      ]),
    );
    const result = await action(args(updateFields));
    expect(result).toMatchObject({
      data: {
        ok: false,
        intent: "update",
        keyUid: "key-1",
        fields: [{ field: "scopes", message: "권한을 하나 이상 선택해주세요" }],
      },
      init: { status: 400 },
    });
  });

  it("reports a key that is deleted, expired, or someone else's as not found", async () => {
    mockModel.updatePersonalApiKey.mockResolvedValue(null);
    const result = await action(args(updateFields));
    expect(result).toMatchObject({
      data: { ok: false, intent: "update", keyUid: "key-1", message: "수정할 수 있는 API 키를 찾지 못했어요." },
      init: { status: 404 },
    });
  });

  it("hides internal failures behind a retry message", async () => {
    mockModel.updatePersonalApiKey.mockRejectedValue(new Error("Private backend detail"));
    const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const result = await action(args(updateFields));
      expect(result).toMatchObject({ data: { ok: false, intent: "update" }, init: { status: 500 } });
      expect(JSON.stringify(result)).not.toContain("Private backend detail");
    } finally {
      log.mockRestore();
    }
  });

  it("rejects a request without a key", async () => {
    const result = await action(
      args([
        ["intent", "update"],
        ["name", "이름"],
      ]),
    );
    expect(result).toMatchObject({ data: { ok: false, intent: "update", keyUid: null }, init: { status: 400 } });
    expect(mockModel.updatePersonalApiKey).not.toHaveBeenCalled();
  });

  it("blocks unauthenticated access before updating", async () => {
    mockAuth.getActiveSensei.mockResolvedValue(null);
    const result = await action(args(updateFields));
    expect(result).toBeInstanceOf(Response);
    expect(mockModel.updatePersonalApiKey).not.toHaveBeenCalled();
  });
});
