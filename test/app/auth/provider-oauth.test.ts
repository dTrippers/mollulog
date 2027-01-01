import { createSign, generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockResolveProviderAuthentication = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockLinkAuthIdentity = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetSenseiById = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockVerifyPasskeyAuthentication = jest.fn<(...args: unknown[]) => Promise<unknown>>();

jest.mock("~/auth/authenticator.server", () => {
  const actual = jest.requireActual<typeof import("~/auth/authenticator.server")>("~/auth/authenticator.server");
  return {
    ...actual,
    resolveProviderAuthentication: (...args: unknown[]) => mockResolveProviderAuthentication(...args),
  };
});
jest.mock("~/models/auth-identity", () => ({
  assertDiscordIdentityOwnership: jest.fn(),
  getSenseiByAuthIdentity: jest.fn(),
  linkAuthIdentity: (...args: unknown[]) => mockLinkAuthIdentity(...args),
}));
jest.mock("~/models/sensei", () => ({
  getSenseiById: (...args: unknown[]) => mockGetSenseiById(...args),
}));
jest.mock("~/models/passkey", () => ({
  verifyPasskeyAuthentication: (...args: unknown[]) => mockVerifyPasskeyAuthentication(...args),
}));
jest.mock("~/models/pending-sensei-registration", () => ({ createPendingSenseiRegistration: jest.fn() }));

import {
  getActiveSensei,
  getAuthenticator,
  PasskeyAuthenticationError,
  pendingSenseiRegistrationSessionKey,
  sessionStorage,
  signInWithPasskey,
} from "~/auth/authenticator.server";
import { googleClientId } from "~/auth/oauth-client.server";
import {
  handleProviderOAuthCallback,
  PROVIDER_OAUTH_REQUEST_SESSION_KEY,
  PROVIDER_OAUTH_REQUEST_TTL_MS,
  type ProviderOAuthIntent,
  type ProviderOAuthProvider,
  type ProviderOAuthRequest,
  startProviderOAuth,
} from "~/auth/provider-oauth.server";

const env = {
  HOST: "https://mollulog.example",
  SESSION_SECRET: "test-secret",
  GOOGLE_CLIENT_SECRET: "google-secret",
  GITHUB_CLIENT_ID: "github-client",
  GITHUB_CLIENT_SECRET: "github-secret",
} as unknown as Env;

const sensei = {
  id: 7,
  uid: "sensei-7",
  username: "teacher",
  friendCode: null,
  profileStudentId: null,
  bio: null,
  active: true,
  role: "guest" as const,
  profileVisibility: "public" as const,
};

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

function idToken(claims: Record<string, unknown>): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: "test" }));
  const payload = base64url(
    JSON.stringify({ iss: "https://accounts.google.com", aud: googleClientId, iat: now, exp: now + 300, ...claims }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  return `${header}.${payload}.${base64url(signer.sign(privateKey))}`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function cookieValue(setCookie: string | null): string {
  if (!setCookie) throw new Error("missing Set-Cookie");
  return setCookie.split(";", 1)[0];
}

async function sessionOf(cookie: string) {
  return sessionStorage(env).getSession(cookie);
}

async function cookieWith(values: Record<string, unknown>): Promise<string> {
  const storage = sessionStorage(env);
  const session = await storage.getSession();
  for (const [key, value] of Object.entries(values)) session.set(key, value);
  return cookieValue(await storage.commitSession(session));
}

function asResponse(value: unknown): Response {
  if (!(value instanceof Response)) throw new Error("expected a Response");
  return value;
}

async function start(provider: ProviderOAuthProvider, intent: ProviderOAuthIntent, cookie?: string, prefix = "") {
  const response = asResponse(
    await startProviderOAuth(
      env,
      new Request(`https://mollulog.example${prefix}/auth/${provider}/signin`, {
        method: "POST",
        headers: cookie ? { Cookie: cookie } : {},
      }),
      provider,
      intent,
    ),
  );
  const location = new URL(response.headers.get("Location") as string);
  const startCookie = cookieValue(response.headers.get("Set-Cookie"));
  const stored = (await sessionOf(startCookie)).get(PROVIDER_OAUTH_REQUEST_SESSION_KEY) as ProviderOAuthRequest;
  return { response, location, cookie: startCookie, stored };
}

function callback(
  provider: ProviderOAuthProvider,
  intent: ProviderOAuthIntent,
  query: string,
  cookie: string,
): Promise<Response> {
  const path = intent === "link" ? `/auth/${provider}/link/callback` : `/auth/${provider}/callback`;
  return handleProviderOAuthCallback(
    env,
    new Request(`https://mollulog.example${path}?${query}`, { headers: { Cookie: cookie } }),
    provider,
    intent,
  );
}

let fetchSpy: jest.SpiedFunction<typeof fetch>;

beforeEach(() => {
  jest.clearAllMocks();
  fetchSpy = jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("unexpected fetch"));
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  mockResolveProviderAuthentication.mockResolvedValue({ kind: "authenticated", sensei });
  mockLinkAuthIdentity.mockResolvedValue({ ok: true });
  mockGetSenseiById.mockResolvedValue(sensei);
});

afterEach(() => {
  jest.restoreAllMocks();
});

function mockGoogleTokens(nonce: string, claims: Record<string, unknown> = {}) {
  fetchSpy.mockResolvedValueOnce(
    json({
      access_token: "google-access",
      token_type: "Bearer",
      expires_in: 3599,
      id_token: idToken({ sub: "google-user-1", nonce, ...claims }),
    }),
  );
}

function mockGitHubTokensAndUser(id: unknown = 4242) {
  fetchSpy
    .mockResolvedValueOnce(json({ access_token: "github-access", token_type: "bearer", scope: "read:user" }))
    .mockResolvedValueOnce(json({ id, login: "teacher" }));
}

describe("authorization request", () => {
  it("sends state, PKCE, nonce, and the existing Google parameters", async () => {
    const { location, stored } = await start("google", "signin");

    expect(`${location.origin}${location.pathname}`).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(location.searchParams.get("client_id")).toBe(googleClientId);
    expect(location.searchParams.get("redirect_uri")).toBe("https://mollulog.example/auth/google/callback");
    expect(location.searchParams.get("response_type")).toBe("code");
    expect(location.searchParams.get("scope")).toBe(
      "openid https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email",
    );
    expect(location.searchParams.get("prompt")).toBe("select_account");
    expect(location.searchParams.get("state")).toBe(stored.state);
    expect(location.searchParams.get("nonce")).toBe(stored.nonce);
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    const challenge = Buffer.from(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(stored.codeVerifier)),
    ).toString("base64url");
    expect(location.searchParams.get("code_challenge")).toBe(challenge);
    expect(location.searchParams.has("client_secret")).toBe(false);
    expect(stored).toMatchObject({ provider: "google", intent: "signin" });
    expect(stored.userId).toBeUndefined();
  });

  it("sends state and PKCE without a nonce to GitHub", async () => {
    const { location, stored } = await start("github", "signin");

    expect(`${location.origin}${location.pathname}`).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("client_id")).toBe("github-client");
    expect(location.searchParams.get("redirect_uri")).toBe("https://mollulog.example/auth/github/callback");
    expect(location.searchParams.get("scope")).toBe("read:user");
    expect(location.searchParams.get("allow_signup")).toBe("true");
    expect(location.searchParams.get("state")).toBe(stored.state);
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.has("nonce")).toBe(false);
    expect(stored.nonce).toBeUndefined();
  });

  it("refuses to start a link without an active signed-in user", async () => {
    const response = asResponse(
      await startProviderOAuth(
        env,
        new Request("https://mollulog.example/auth/google/link", { method: "POST" }),
        "google",
        "link",
      ),
    );
    expect(response.headers.get("Location")).toBe("/edit?auth_error=signin_required");

    const inactive = await cookieWith({ user: { ...sensei, active: false } });
    const inactiveResponse = asResponse(
      await startProviderOAuth(
        env,
        new Request("https://mollulog.example/auth/google/link", { method: "POST", headers: { Cookie: inactive } }),
        "google",
        "link",
      ),
    );
    expect(inactiveResponse.headers.get("Location")).toBe("/edit?auth_error=signin_required");
  });

  it("binds a link to the signed-in user and its own callback", async () => {
    const { location, stored } = await start("github", "link", await cookieWith({ user: sensei }));
    expect(location.searchParams.get("redirect_uri")).toBe("https://mollulog.example/auth/github/link/callback");
    expect(stored).toMatchObject({ provider: "github", intent: "link", userId: 7 });
  });
});

describe("forged and replayed callbacks", () => {
  it("refuses a callback without a stored request and never redeems the code", async () => {
    const response = await callback("google", "signin", "state=forged-state-value-123&code=stolen", "");
    expect(response.headers.get("Location")).toBe("/");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockResolveProviderAuthentication).not.toHaveBeenCalled();
  });

  it("refuses a state mismatch without discarding the stored request", async () => {
    const started = await start("google", "signin");
    const response = await callback("google", "signin", "state=attacker-state-value-123&code=c", started.cookie);

    expect(response.headers.get("Location")).toBe("/");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect((await sessionOf(started.cookie)).get(PROVIDER_OAUTH_REQUEST_SESSION_KEY)).toEqual(started.stored);
  });

  it("refuses a callback with no state", async () => {
    const started = await start("github", "signin");
    const response = await callback("github", "signin", "code=c", started.cookie);
    expect(response.headers.get("Location")).toBe("/");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses a request started for another provider or intent", async () => {
    const google = await start("google", "signin");
    const crossProvider = await callback("github", "signin", `state=${google.stored.state}&code=c`, google.cookie);
    expect(crossProvider.headers.get("Location")).toBe("/");

    const signin = await start("github", "signin", await cookieWith({ user: sensei }));
    const crossIntent = await callback("github", "link", `state=${signin.stored.state}&code=c`, signin.cookie);
    expect(crossIntent.headers.get("Location")).toBe("/edit?auth_error=failed");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockLinkAuthIdentity).not.toHaveBeenCalled();
  });

  it("refuses an expired request", async () => {
    const started = await start("github", "signin");
    jest.spyOn(Date, "now").mockReturnValue(started.stored.createdAt + PROVIDER_OAUTH_REQUEST_TTL_MS + 1);
    const response = await callback("github", "signin", `state=${started.stored.state}&code=c`, started.cookie);
    expect(response.headers.get("Location")).toBe("/");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses to replay a callback against the session it already consumed", async () => {
    const started = await start("github", "signin");
    mockGitHubTokensAndUser();
    const first = await callback("github", "signin", `state=${started.stored.state}&code=c`, started.cookie);
    expect(first.headers.get("Location")).toBe("/register");

    fetchSpy.mockClear();
    const replay = await callback(
      "github",
      "signin",
      `state=${started.stored.state}&code=c`,
      cookieValue(first.headers.get("Set-Cookie")),
    );
    expect(replay.headers.get("Location")).toBe("/");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends a cancelled sign-in back home without redeeming anything", async () => {
    const started = await start("google", "signin");
    const response = await callback(
      "google",
      "signin",
      `state=${started.stored.state}&error=access_denied`,
      started.cookie,
    );
    expect(response.headers.get("Location")).toBe("/");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses a callback whose issuer is another provider", async () => {
    const started = await start("google", "signin");
    const response = await callback(
      "google",
      "signin",
      `state=${started.stored.state}&code=c&iss=${encodeURIComponent("https://evil.example")}`,
      started.cookie,
    );
    expect(response.headers.get("Location")).toBe("/");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("token validation", () => {
  it("sends the PKCE verifier, client credentials, and registered redirect URI to the token endpoint", async () => {
    const started = await start("google", "signin");
    mockGoogleTokens(started.stored.nonce as string);
    await callback("google", "signin", `state=${started.stored.state}&code=one-time`, started.cookie);

    const [url, init] = fetchSpy.mock.calls[0] as [string | URL, RequestInit];
    expect(String(url)).toBe("https://oauth2.googleapis.com/token");
    const body = new URLSearchParams(String(init.body));
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code")).toBe("one-time");
    expect(body.get("code_verifier")).toBe(started.stored.codeVerifier);
    expect(body.get("redirect_uri")).toBe("https://mollulog.example/auth/google/callback");
    expect(body.get("client_id")).toBe(googleClientId);
    expect(body.get("client_secret")).toBe("google-secret");
  });

  it.each([
    ["a nonce from another request", { nonce: "nonce-from-another-request" }],
    ["another audience", { aud: "someone-else.apps.googleusercontent.com" }],
    ["another issuer", { iss: "https://evil.example" }],
    ["an expired token", { exp: Math.floor(Date.now() / 1000) - 3600, iat: Math.floor(Date.now() / 1000) - 7200 }],
  ])("refuses a Google ID token with %s", async (_label, claims) => {
    const started = await start("google", "signin");
    mockGoogleTokens(started.stored.nonce as string, claims);
    const response = await callback("google", "signin", `state=${started.stored.state}&code=c`, started.cookie);

    expect(response.headers.get("Location")).toBe("/");
    expect(mockResolveProviderAuthentication).not.toHaveBeenCalled();
  });

  it("refuses a Google token response without an ID token", async () => {
    const started = await start("google", "signin");
    fetchSpy.mockResolvedValueOnce(json({ access_token: "a", token_type: "Bearer" }));
    const response = await callback("google", "signin", `state=${started.stored.state}&code=c`, started.cookie);
    expect(response.headers.get("Location")).toBe("/");
    expect(mockResolveProviderAuthentication).not.toHaveBeenCalled();
  });

  it("refuses a token endpoint error such as a PKCE mismatch", async () => {
    const started = await start("github", "signin");
    fetchSpy.mockResolvedValueOnce(json({ error: "invalid_grant", error_description: "bad verifier" }, 400));
    const response = await callback("github", "signin", `state=${started.stored.state}&code=c`, started.cookie);
    expect(response.headers.get("Location")).toBe("/");
    expect(mockResolveProviderAuthentication).not.toHaveBeenCalled();
  });

  it("refuses GitHub's HTTP 200 error body", async () => {
    const started = await start("github", "signin");
    fetchSpy.mockResolvedValueOnce(json({ error: "bad_verification_code" }));
    const response = await callback("github", "signin", `state=${started.stored.state}&code=c`, started.cookie);
    expect(response.headers.get("Location")).toBe("/");
    expect(mockResolveProviderAuthentication).not.toHaveBeenCalled();
  });

  it("refuses a GitHub user without a numeric ID", async () => {
    const started = await start("github", "signin");
    mockGitHubTokensAndUser("4242");
    const response = await callback("github", "signin", `state=${started.stored.state}&code=c`, started.cookie);
    expect(response.headers.get("Location")).toBe("/");
    expect(mockResolveProviderAuthentication).not.toHaveBeenCalled();
  });
});

describe("sign-in", () => {
  it("signs an existing Google user in with the session Remix Auth created", async () => {
    const started = await start("google", "signin", await cookieWith({ [pendingSenseiRegistrationSessionKey]: "old" }));
    mockGoogleTokens(started.stored.nonce as string);
    const response = await callback("google", "signin", `state=${started.stored.state}&code=c`, started.cookie);

    expect(mockResolveProviderAuthentication).toHaveBeenCalledWith(env, "google", "google-user-1", undefined);
    expect(response.headers.get("Location")).toBe("/register");
    const session = await sessionOf(cookieValue(response.headers.get("Set-Cookie")));
    expect(session.get("user")).toEqual(sensei);
    expect(session.get(pendingSenseiRegistrationSessionKey)).toBeUndefined();
    expect(session.get(PROVIDER_OAUTH_REQUEST_SESSION_KEY)).toBeUndefined();
  });

  it("signs an existing GitHub user in by the GitHub user ID", async () => {
    const started = await start("github", "signin");
    mockGitHubTokensAndUser(4242);
    // GitHub's callback query, with the RFC 9207 issuer it sends.
    const response = await callback(
      "github",
      "signin",
      `code=c&iss=${encodeURIComponent("https://github.com/login/oauth")}&state=${started.stored.state}`,
      started.cookie,
    );

    expect(mockResolveProviderAuthentication).toHaveBeenCalledWith(env, "github", "4242", undefined);
    const [userUrl, userInit] = fetchSpy.mock.calls[1] as [string, RequestInit];
    expect(userUrl).toBe("https://api.github.com/user");
    expect(new Headers(userInit.headers).get("Authorization")).toBe("Bearer github-access");
    expect(response.headers.get("Location")).toBe("/register");
    expect((await sessionOf(cookieValue(response.headers.get("Set-Cookie")))).get("user")).toEqual(sensei);
  });

  it("parks a new identity as a pending registration without signing in", async () => {
    mockResolveProviderAuthentication.mockResolvedValueOnce({
      kind: "pending",
      registration: { uid: "pending-1", provider: "github", providerUserId: "4242" },
    });
    const started = await start("github", "signin", await cookieWith({ user: sensei }));
    mockGitHubTokensAndUser(4242);
    const response = await callback("github", "signin", `state=${started.stored.state}&code=c`, started.cookie);

    expect(response.headers.get("Location")).toBe("/register");
    const session = await sessionOf(cookieValue(response.headers.get("Set-Cookie")));
    expect(session.get("user")).toBeUndefined();
    expect(session.get(pendingSenseiRegistrationSessionKey)).toBe("pending-1");
  });
});

describe("account linking", () => {
  async function startLink(provider: ProviderOAuthProvider = "github") {
    return start(provider, "link", await cookieWith({ user: sensei }));
  }

  it("links the identity to the user who started the link", async () => {
    const started = await startLink();
    mockGitHubTokensAndUser(4242);
    // GitHub's callback query, with the RFC 9207 issuer it sends.
    const response = await callback(
      "github",
      "link",
      `code=c&iss=${encodeURIComponent("https://github.com/login/oauth")}&state=${started.stored.state}`,
      started.cookie,
    );

    expect(response.headers.get("Location")).toBe("/edit?auth=linked");
    expect(mockLinkAuthIdentity).toHaveBeenCalledWith(env, 7, "github", "4242", { ctx: undefined });
    expect(mockResolveProviderAuthentication).not.toHaveBeenCalled();
    expect((await sessionOf(cookieValue(response.headers.get("Set-Cookie")))).get("user")).toEqual(sensei);
  });

  it("finishes a sign-in that started on an English page on the English site", async () => {
    const registered = await start("github", "signin", undefined, "/en");
    mockGitHubTokensAndUser();
    const signedIn = await callback("github", "signin", `code=c&state=${registered.stored.state}`, registered.cookie);
    expect(signedIn.headers.get("Location")).toBe("/en/register");

    mockResolveProviderAuthentication.mockResolvedValueOnce({ kind: "registration", registration: { uid: "pending" } });
    const unregistered = await start("github", "signin", undefined, "/en");
    mockGitHubTokensAndUser();
    const pending = await callback(
      "github",
      "signin",
      `code=c&state=${unregistered.stored.state}`,
      unregistered.cookie,
    );
    expect(pending.headers.get("Location")).toBe("/en/register");
  });

  it("returns to the English page the link started on", async () => {
    const started = await start("github", "link", await cookieWith({ user: sensei }), "/en");
    // The provider always answers at the registered address.
    expect(started.location.searchParams.get("redirect_uri")).toBe(
      "https://mollulog.example/auth/github/link/callback",
    );
    mockGitHubTokensAndUser(4242);
    const linked = await callback("github", "link", `code=c&state=${started.stored.state}`, started.cookie);
    expect(linked.headers.get("Location")).toBe("/en/edit?auth=linked");

    const cancelled = await callback(
      "github",
      "link",
      `error=access_denied&state=${started.stored.state}`,
      started.cookie,
    );
    expect(cancelled.headers.get("Location")).toBe("/en/edit?auth_error=failed");
  });

  it("refuses an identity another Sensei already owns", async () => {
    mockLinkAuthIdentity.mockResolvedValueOnce({ ok: false, reason: "conflict" });
    const started = await startLink("google");
    mockGoogleTokens(started.stored.nonce as string);
    const response = await callback("google", "link", `state=${started.stored.state}&code=c`, started.cookie);
    expect(response.headers.get("Location")).toBe("/edit?auth_error=identity_in_use");
  });

  it("refuses a link callback in another user's session before redeeming the code", async () => {
    const started = await startLink();
    const session = await sessionOf(started.cookie);
    session.set("user", { ...sensei, id: 8 });
    const swapped = cookieValue(await sessionStorage(env).commitSession(session));
    const response = await callback("github", "link", `state=${started.stored.state}&code=c`, swapped);

    expect(response.headers.get("Location")).toBe("/edit?auth_error=signin_required");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockLinkAuthIdentity).not.toHaveBeenCalled();
  });

  it("refuses a link for a user who is no longer active", async () => {
    mockGetSenseiById.mockResolvedValueOnce({ ...sensei, active: false });
    const started = await startLink();
    const response = await callback("github", "link", `state=${started.stored.state}&code=c`, started.cookie);
    expect(response.headers.get("Location")).toBe("/edit?auth_error=signin_required");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends a cancelled link back to the profile editor", async () => {
    const started = await startLink();
    const response = await callback(
      "github",
      "link",
      `state=${started.stored.state}&error=access_denied`,
      started.cookie,
    );
    expect(response.headers.get("Location")).toBe("/edit?auth_error=failed");
  });
});

describe("review round 1 regressions", () => {
  it("keeps the newest request when a stale callback from another tab arrives first", async () => {
    for (const provider of ["google", "github"] as const) {
      fetchSpy.mockReset().mockRejectedValue(new Error("unexpected fetch"));
      const firstTab = await start(provider, "signin");
      const secondTab = await start(provider, "signin", firstTab.cookie);
      expect(secondTab.stored.state).not.toBe(firstTab.stored.state);

      const stale = await callback(provider, "signin", `state=${firstTab.stored.state}&code=old`, secondTab.cookie);
      expect(stale.headers.get("Location")).toBe("/");
      expect(stale.headers.get("Set-Cookie")).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();

      if (provider === "google") mockGoogleTokens(secondTab.stored.nonce as string);
      else mockGitHubTokensAndUser(4242);
      const fresh = await callback(provider, "signin", `state=${secondTab.stored.state}&code=new`, secondTab.cookie);
      expect(fresh.headers.get("Location")).toBe("/register");
      expect((await sessionOf(cookieValue(fresh.headers.get("Set-Cookie")))).get("user")).toEqual(sensei);
    }
  });

  it("answers a Google sign-in from a signed-in session with the current user, as the Google strategy did", async () => {
    const cookie = await cookieWith({ user: sensei });
    const result = await startProviderOAuth(
      env,
      new Request("https://mollulog.example/auth/google/signin", { method: "POST", headers: { Cookie: cookie } }),
      "google",
      "signin",
    );
    expect(result).toEqual(sensei);

    const response = await callback("google", "signin", "state=whatever-state-value-123&code=c", cookie);
    expect(response.headers.get("Location")).toBe("/register");
    expect((await sessionOf(cookieValue(response.headers.get("Set-Cookie")))).get("user")).toEqual(sensei);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockResolveProviderAuthentication).not.toHaveBeenCalled();
  });

  it("starts GitHub sign-in from a signed-in session, as the GitHub strategy did", async () => {
    const { location, stored } = await start("github", "signin", await cookieWith({ user: sensei }));
    expect(`${location.origin}${location.pathname}`).toBe("https://github.com/login/oauth/authorize");
    expect(stored).toMatchObject({ provider: "github", intent: "signin" });
  });

  it("logs a failed ID token check without its claims", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const started = await start("google", "signin");
    mockGoogleTokens("nonce-from-another-request", { name: "Takanashi Hoshino", email: "hoshino@example.com" });
    const response = await callback("google", "signin", `state=${started.stored.state}&code=c`, started.cookie);

    expect(response.headers.get("Location")).toBe("/");
    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(logged).toContain("token_exchange");
    expect(logged).toContain("OAUTH_JWT_CLAIM_COMPARISON_FAILED");
    expect(logged).not.toContain("google-user-1");
    expect(logged).not.toContain("Hoshino");
    expect(logged).not.toContain("hoshino@example.com");
    expect(logged).not.toContain("nonce-from-another-request");
    expect(logged).not.toContain("claims");
  });

  it.each(["https://accounts.google.com", "accounts.google.com"])("accepts Google's issuer %s", async (iss) => {
    const started = await start("google", "signin");
    mockGoogleTokens(started.stored.nonce as string, { iss });
    const response = await callback("google", "signin", `state=${started.stored.state}&code=c`, started.cookie);
    expect(response.headers.get("Location")).toBe("/register");
    expect(mockResolveProviderAuthentication).toHaveBeenCalledWith(env, "google", "google-user-1", undefined);
  });

  it.each([
    "evil.example",
    "https://accounts.google.com.evil.example",
    "http://accounts.google.com",
  ])("refuses the issuer %s", async (iss) => {
    const started = await start("google", "signin");
    mockGoogleTokens(started.stored.nonce as string, { iss });
    const response = await callback("google", "signin", `state=${started.stored.state}&code=c`, started.cookie);
    expect(response.headers.get("Location")).toBe("/");
    expect(mockResolveProviderAuthentication).not.toHaveBeenCalled();
  });

  it("still checks the nonce of a legacy-issuer ID token", async () => {
    const started = await start("google", "signin");
    mockGoogleTokens("nonce-from-another-request", { iss: "accounts.google.com" });
    const response = await callback("google", "signin", `state=${started.stored.state}&code=c`, started.cookie);
    expect(response.headers.get("Location")).toBe("/");
    expect(mockResolveProviderAuthentication).not.toHaveBeenCalled();
  });

  it("changes nothing when a sign-in callback is replayed with the pre-callback cookie", async () => {
    const started = await start("github", "signin");
    const query = `state=${started.stored.state}&code=once`;
    mockGitHubTokensAndUser(4242);
    const first = await callback("github", "signin", query, started.cookie);
    expect(first.headers.get("Location")).toBe("/register");

    fetchSpy.mockResolvedValueOnce(json({ error: "invalid_grant", error_description: "code already used" }, 400));
    const replay = await callback("github", "signin", query, started.cookie);
    expect(replay.headers.get("Location")).toBe("/");
    expect(mockResolveProviderAuthentication).toHaveBeenCalledTimes(1);
    // The replay must not replace the session the first callback set.
    expect(replay.headers.get("Set-Cookie")).toBeNull();
  });

  it("links nothing again when a link callback is replayed with the pre-callback cookie", async () => {
    const started = await start("github", "link", await cookieWith({ user: sensei }));
    const query = `state=${started.stored.state}&code=once`;
    mockGitHubTokensAndUser(4242);
    const first = await callback("github", "link", query, started.cookie);
    expect(first.headers.get("Location")).toBe("/edit?auth=linked");

    fetchSpy.mockResolvedValueOnce(json({ error: "invalid_grant" }, 400));
    const replay = await callback("github", "link", query, started.cookie);
    expect(replay.headers.get("Location")).toBe("/edit?auth_error=failed");
    expect(mockLinkAuthIdentity).toHaveBeenCalledTimes(1);
    expect(replay.headers.get("Set-Cookie")).toBeNull();
  });
});

describe("passkey sign-in", () => {
  function passkeyRequest(body: string, cookie?: string) {
    return new Request("https://mollulog.example/auth/passkey/signin", {
      method: "POST",
      body,
      headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    });
  }

  it("creates the same session as an OAuth sign-in", async () => {
    mockVerifyPasskeyAuthentication.mockResolvedValueOnce(sensei);
    const response = await signInWithPasskey(
      env,
      passkeyRequest(JSON.stringify({ id: "key" }), await cookieWith({ [pendingSenseiRegistrationSessionKey]: "p" })),
    );

    expect(mockVerifyPasskeyAuthentication).toHaveBeenCalledWith(env, { id: "key" }, { ctx: undefined });
    expect(response.headers.get("Location")).toBe("/register");
    const session = await sessionOf(cookieValue(response.headers.get("Set-Cookie")));
    expect(session.get("user")).toEqual(sensei);
    expect(session.get(pendingSenseiRegistrationSessionKey)).toBeUndefined();
  });

  it("refuses an unmatched passkey with the existing message", async () => {
    mockVerifyPasskeyAuthentication.mockResolvedValueOnce(null);
    await expect(signInWithPasskey(env, passkeyRequest(JSON.stringify({ id: "key" })))).rejects.toEqual(
      new PasskeyAuthenticationError("Passkey not matched"),
    );
  });

  it("refuses an unreadable body or a failed verification", async () => {
    await expect(signInWithPasskey(env, passkeyRequest("not json"))).rejects.toBeInstanceOf(PasskeyAuthenticationError);
    mockVerifyPasskeyAuthentication.mockRejectedValueOnce(new Error("Unexpected authentication response challenge"));
    await expect(signInWithPasskey(env, passkeyRequest(JSON.stringify({ id: "key" })))).rejects.toThrow(
      "Unexpected authentication response challenge",
    );
  });
});

describe("session", () => {
  it("keeps a session written by Remix Auth signed in", async () => {
    const cookie = await cookieWith({ user: sensei, strategy: "google" });
    const request = new Request("https://mollulog.example/", { headers: { Cookie: cookie } });

    expect(await getAuthenticator(env).isAuthenticated(request)).toEqual(sensei);
    expect(await getActiveSensei(env, request)).toEqual(sensei);
  });

  it("treats an inactive account in the session as signed out", async () => {
    const cookie = await cookieWith({ user: { ...sensei, active: false } });
    const request = new Request("https://mollulog.example/", { headers: { Cookie: cookie } });
    expect(await getActiveSensei(env, request)).toBeNull();
    await expect(getActiveSensei(env, request, undefined, { failureRedirect: "/unauthorized" })).rejects.toMatchObject({
      status: 302,
    });
  });

  it("logs out by destroying the session cookie", async () => {
    const cookie = await cookieWith({ user: sensei });
    const thrown = await getAuthenticator(env)
      .logout(new Request("https://mollulog.example/signout", { headers: { Cookie: cookie } }), {
        redirectTo: "/",
        headers: { "Set-Cookie": "extra=1" },
      })
      .catch((value: unknown) => value);

    expect(thrown).toBeInstanceOf(Response);
    const response = thrown as Response;
    expect(response.headers.get("Location")).toBe("/");
    const cookies = response.headers.getSetCookie();
    expect(cookies[0]).toBe("extra=1");
    expect(cookies[1]).toMatch(/^__session=;.*Expires=Thu, 01 Jan 1970/);
    expect((await sessionOf(cookieValue(cookies[1]))).get("user")).toBeUndefined();
  });
});
