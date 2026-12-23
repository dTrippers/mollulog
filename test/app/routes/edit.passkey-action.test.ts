import { beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/models/passkey", () => ({
  deletePasskey: jest.fn(),
  getPasskeysBySensei: jest.fn(),
  updatePasskeyMemo: jest.fn(),
}));

import { getActiveSensei } from "~/auth/authenticator.server";
import { deletePasskey, updatePasskeyMemo } from "~/models/passkey";
import type { Sensei } from "~/models/sensei";
import { action as passkeyAction } from "~/routes/edit.passkey.$uid";

describe("Passkey action", () => {
  const sensei = { id: 1 } as Sensei;
  const env = {} as Env;
  const ctx = {} as ExecutionContext;
  const run = (method: string, body?: FormData) =>
    passkeyAction({
      context: { cloudflare: { env, ctx } },
      params: { uid: "pk-old" },
      request: new Request("http://localhost/edit/passkey/pk-old", { method, body }),
    } as never);

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getActiveSensei).mockResolvedValue(sensei);
  });

  it("saves the submitted name of the signed-in person's passkey", async () => {
    const body = new FormData();
    body.set("memo", "iPad");

    expect(await run("PATCH", body)).toEqual({ success: true });
    expect(updatePasskeyMemo).toHaveBeenCalledWith(env, sensei, "pk-old", "iPad", { ctx });
    expect(deletePasskey).not.toHaveBeenCalled();
  });

  it("deletes the passkey, then goes to the list", async () => {
    const response = (await run("DELETE")) as Response;

    expect(deletePasskey).toHaveBeenCalledWith(env, sensei, "pk-old", { ctx });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/edit/passkey");
  });
});
