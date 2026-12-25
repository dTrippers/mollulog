import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import type { SessionStorage } from "react-router";
import { createCookieSessionStorage, redirect } from "react-router";
import { parseSiteAddress } from "~/lib/site-language";
import { type AuthProvider, assertDiscordIdentityOwnership, getSenseiByAuthIdentity } from "~/models/auth-identity";
import { verifyPasskeyAuthentication } from "~/models/passkey";
import { createPendingSenseiRegistration, type PendingSenseiRegistration } from "~/models/pending-sensei-registration";
import type { Sensei } from "~/models/sensei";

export const pendingSenseiRegistrationSessionKey = "pendingSenseiRegistrationUid";
export const authenticatorSessionKey = "user";
export const sessionValidationSessionKey = "auth:sessionValidation";

/** What the session cookies need from the environment: the signing secret, and where the cookies are valid. */
export type SessionCookieEnv = Pick<Env, "SESSION_SECRET"> & Partial<Pick<Env, "STAGE" | "HOST">>;

export type SessionCookieScope = { sessionName: string; validationName: string; domain?: string };

/**
 * Production session cookies belong to the exact host. On staging they also cover the subdomains of the staging host,
 * where branch builds run, so one sign-in on staging is valid on every branch build. Staging has its own cookie names:
 * a host-only cookie of the same name from an earlier build would be sent along and read first.
 */
export function sessionCookieScope(env: Partial<Pick<Env, "STAGE" | "HOST">>): SessionCookieScope {
  if (env.STAGE !== "staging" || !env.HOST) {
    return { sessionName: "__session", validationName: "__session_validation" };
  }
  return {
    sessionName: "__staging_session",
    validationName: "__staging_session_validation",
    domain: new URL(env.HOST).hostname,
  };
}

export function redirectTo(request: Request): string | null {
  const cookieHeader = request.headers.get("Cookie");
  const redirectTo = cookieHeader
    ?.split("; ")
    .find((row) => row.startsWith("redirectTo="))
    ?.split("=")[1];
  if (redirectTo) {
    let decodedURIComponent: string;
    try {
      decodedURIComponent = decodeURIComponent(redirectTo);
    } catch {
      return null;
    }
    try {
      const target = new URL(decodedURIComponent, "https://mollulog.invalid");
      const { sitePath } = parseSiteAddress(target.pathname);
      if (
        !decodedURIComponent.startsWith("/") ||
        decodedURIComponent.startsWith("//") ||
        target.origin !== "https://mollulog.invalid" ||
        // Without its language prefix this path would name another host.
        sitePath.startsWith("//") ||
        sitePath.startsWith("/unauthorized")
      ) {
        return null;
      }
      return `${target.pathname}${target.search}${target.hash}`;
    } catch {
      return null;
    }
  }
  return null;
}

export function sessionStorage(env: SessionCookieEnv): SessionStorage {
  const { sessionName, domain } = sessionCookieScope(env);
  return createCookieSessionStorage({
    cookie: {
      name: sessionName,
      domain,
      path: "/",
      httpOnly: true,
      secure: true,
      secrets: [env.SESSION_SECRET],
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60,
    },
  });
}

export function sessionValidationStorage(env: SessionCookieEnv): SessionStorage {
  const { validationName, domain } = sessionCookieScope(env);
  return createCookieSessionStorage({
    cookie: {
      name: validationName,
      domain,
      path: "/",
      httpOnly: true,
      secure: true,
      secrets: [env.SESSION_SECRET],
      sameSite: "lax",
      maxAge: 15 * 60,
    },
  });
}

export type SessionAuthenticator = {
  sessionKey: typeof authenticatorSessionKey;
  /** The signed-in user stored in the session cookie, or null. Activity is checked by the callers. */
  isAuthenticated(request: Request): Promise<Sensei | null>;
  /** Destroys the session cookie and throws a redirect. */
  logout(request: Request, options: { redirectTo: string; headers?: HeadersInit }): Promise<never>;
};

/**
 * Reads and clears the cookie session that sign-in flows create. Sessions keep
 * the shape Remix Auth wrote (`user` holds the signed-in Sensei), so existing
 * sessions stay valid.
 */
export function getAuthenticator(env: SessionCookieEnv, _ctx?: ExecutionContext): SessionAuthenticator {
  const storage = sessionStorage(env);
  return {
    sessionKey: authenticatorSessionKey,
    async isAuthenticated(request) {
      const session = await storage.getSession(request.headers.get("Cookie"));
      return (session.get(authenticatorSessionKey) as Sensei | undefined) ?? null;
    },
    async logout(request, options) {
      const session = await storage.getSession(request.headers.get("Cookie"));
      const headers = new Headers(options.headers);
      headers.append("Set-Cookie", await storage.destroySession(session));
      throw redirect(options.redirectTo, { headers });
    },
  };
}

type AuthSession = Awaited<ReturnType<SessionStorage["getSession"]>>;

/** Signs the user in: the same session a provider or passkey sign-in has always created. */
export function setSignedInSession(session: AuthSession, sensei: Sensei): void {
  session.set(authenticatorSessionKey, sensei);
  session.unset(pendingSenseiRegistrationSessionKey);
}

/** Parks an unregistered provider identity for /register without signing anyone in. */
export function setPendingRegistrationSession(session: AuthSession, registrationUid: string): void {
  session.unset(authenticatorSessionKey);
  session.set(pendingSenseiRegistrationSessionKey, registrationUid);
}

export class PasskeyAuthenticationError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "PasskeyAuthenticationError";
  }
}

/**
 * Verifies a passkey assertion and signs its owner in with the same session an
 * OAuth sign-in creates, then redirects to /register like the other sign-ins.
 * Throws PasskeyAuthenticationError when the body is unreadable or the
 * assertion does not match a passkey.
 */
export async function signInWithPasskey(env: Env, request: Request, ctx?: ExecutionContext): Promise<Response> {
  let sensei: Sensei | null;
  try {
    const authenticationResponse = await request.json<AuthenticationResponseJSON>();
    sensei = await verifyPasskeyAuthentication(env, authenticationResponse, { ctx });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new PasskeyAuthenticationError(message, { cause: error });
  }
  if (!sensei) {
    throw new PasskeyAuthenticationError("Passkey not matched");
  }

  const storage = sessionStorage(env);
  const session = await storage.getSession(request.headers.get("Cookie"));
  setSignedInSession(session, sensei);
  return redirect("/register", { headers: { "Set-Cookie": await storage.commitSession(session) } });
}

export async function getActiveSensei(
  env: Env,
  request: Request,
  ctx?: ExecutionContext,
  options: { successRedirect?: string; failureRedirect?: string; headers?: HeadersInit } = {},
): Promise<Sensei | null> {
  const sensei = await getAuthenticator(env, ctx).isAuthenticated(request);
  if (sensei?.active) {
    if (options.successRedirect) {
      throw redirect(options.successRedirect, { headers: options.headers });
    }
    return sensei;
  }

  if (options.failureRedirect) {
    throw redirect(options.failureRedirect, { headers: options.headers });
  }

  return null;
}

export async function getPendingSenseiRegistrationUid(env: Env, request: Request): Promise<string | null> {
  const session = await sessionStorage(env).getSession(request.headers.get("Cookie"));
  return session.get(pendingSenseiRegistrationSessionKey) ?? null;
}

export type ProviderAuthenticationResolution =
  | { kind: "authenticated"; sensei: Sensei }
  | { kind: "pending"; registration: PendingSenseiRegistration };

/**
 * Resolves an OAuth provider identity without mutating the browser session.
 * Discord additionally performs the cross-table ownership check before a
 * pending registration can be created.
 */
export async function resolveProviderAuthentication(
  env: Env,
  provider: AuthProvider,
  providerUserId: string,
  ctx?: ExecutionContext,
): Promise<ProviderAuthenticationResolution> {
  const options = { ctx };
  const sensei = await getSenseiByAuthIdentity(env, provider, providerUserId, options);
  if (sensei) {
    if (provider === "discord") {
      await assertDiscordIdentityOwnership(env, sensei.id, providerUserId, options);
    }
    return { kind: "authenticated", sensei };
  }

  if (provider === "discord") {
    // A notification-only connection is an ownership conflict, not a login
    // identity. Never turn it into a session or a pending registration.
    await assertDiscordIdentityOwnership(env, undefined, providerUserId, options);
  }

  return {
    kind: "pending",
    registration: await createPendingSenseiRegistration(env, provider, providerUserId, options),
  };
}
