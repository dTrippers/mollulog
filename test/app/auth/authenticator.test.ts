import { describe, expect, it, jest } from "@jest/globals";

import { getAuthenticator, redirectTo, sessionStorage } from "~/auth/authenticator.server";

describe("redirectTo", () => {
  it("returns a same-site path from the redirect cookie", () => {
    const request = new Request("https://mollulog.net/oauth/authorize", {
      headers: { Cookie: "redirectTo=%2Foauth%2Fauthorize%3Fclient_id%3Dapp" },
    });

    expect(redirectTo(request)).toBe("/oauth/authorize?client_id=app");
  });

  it.each([
    "https%3A%2F%2Fevil.example%2F",
    "%2F%2Fevil.example%2F",
    "%2F%5C%5Cevil.example%2F",
    "%2Fen%2F%2Fevil.example%2F",
    "%2Fen%2F%5Cevil.example%2F",
  ])("rejects a non-local redirect target", (encodedTarget) => {
    const request = new Request("https://mollulog.net/", {
      headers: { Cookie: `redirectTo=${encodedTarget}` },
    });

    expect(redirectTo(request)).toBeNull();
  });
});

describe("session cookies", () => {
  const sensei = { id: 7, uid: "sensei-uid", username: "sensei", active: true };

  async function signedInCookie(env: Parameters<typeof sessionStorage>[0]): Promise<string> {
    const storage = sessionStorage(env);
    const session = await storage.getSession();
    session.set("user", sensei);
    return storage.commitSession(session);
  }

  it("belong to the exact host in production", async () => {
    const cookie = await signedInCookie({ SESSION_SECRET: "secret", STAGE: "prod", HOST: "https://mollulog.net" });

    expect(cookie).toMatch(/^__session=/);
    expect(cookie).not.toContain("Domain=");
  });

  it("cover the subdomains of the staging host, where a branch build reads the same sign-in", async () => {
    const env = { SESSION_SECRET: "secret", STAGE: "staging" as const, HOST: "https://staging.mollulog.net" };
    const cookie = await signedInCookie(env);

    expect(cookie).toMatch(/^__staging_session=/);
    expect(cookie).toContain("Domain=staging.mollulog.net");
    const request = new Request("https://some-branch.staging.mollulog.net/", {
      headers: { Cookie: cookie.split(";")[0] },
    });
    await expect(getAuthenticator(env).isAuthenticated(request)).resolves.toEqual(sensei);
  });
});
