import { redirect } from "react-router";
import {
  authenticatorSessionKey,
  resolveProviderAuthentication,
  sessionStorage,
  setPendingRegistrationSession,
  setSignedInSession,
} from "~/auth/authenticator.server";
import {
  createAuthorizationRequest,
  exchangeAuthorizationCode,
  isOAuthRequestChecks,
  type OAuthRequestChecks,
} from "~/auth/oauth-client.server";
import { getLogger } from "~/lib/observability.server";
import { linkAuthIdentity } from "~/models/auth-identity";
import type { Sensei } from "~/models/sensei";
import { getSenseiById } from "~/models/sensei";

/**
 * Google and GitHub sign-in and profile linking. Discord has its own flow in
 * discord-oauth.server.ts because it also connects notifications.
 */

export type ProviderOAuthProvider = "google" | "github";
export type ProviderOAuthIntent = "signin" | "link";

export const PROVIDER_OAUTH_REQUEST_SESSION_KEY = "auth:oauthRequest";
export const PROVIDER_OAUTH_REQUEST_TTL_MS = 10 * 60 * 1000;
// Remix Auth's OAuth2 strategies kept their state here; drop them from old cookies.
const LEGACY_OAUTH_SESSION_KEYS = ["oauth2:state", "oauth2:codeVerifier"];

export type ProviderOAuthRequest = OAuthRequestChecks & {
  provider: ProviderOAuthProvider;
  intent: ProviderOAuthIntent;
  userId?: number;
  createdAt: number;
};

export function isProviderOAuthProvider(value: unknown): value is ProviderOAuthProvider {
  return value === "google" || value === "github";
}

export function providerOAuthCallbackUrl(host: string, provider: ProviderOAuthProvider, intent: ProviderOAuthIntent) {
  return new URL(intent === "link" ? `/auth/${provider}/link/callback` : `/auth/${provider}/callback`, host).toString();
}

// Sign-in failures go to "/" and link failures to the profile editor, as with the earlier strategies.
const SIGNIN_FAILURE_LOCATION = "/";
const SIGNIN_SUCCESS_LOCATION = "/register";

function linkLocation(code: "failed" | "identity_in_use" | "signin_required"): string {
  return `/edit?auth_error=${code}`;
}

function failureLocation(intent: ProviderOAuthIntent): string {
  return intent === "link" ? linkLocation("failed") : SIGNIN_FAILURE_LOCATION;
}

export function isProviderOAuthRequestValid(
  value: unknown,
  provider: ProviderOAuthProvider,
  intent: ProviderOAuthIntent,
  returnedState: string | null,
  now = Date.now(),
): value is ProviderOAuthRequest {
  if (!Number.isSafeInteger(now)) return false;
  if (!value || typeof value !== "object") return false;
  const request = value as Partial<ProviderOAuthRequest>;
  const createdAt = request.createdAt;
  if (
    request.provider !== provider ||
    request.intent !== intent ||
    !isOAuthRequestChecks(
      { state: request.state, codeVerifier: request.codeVerifier, nonce: request.nonce },
      provider,
    ) ||
    request.state !== returnedState ||
    typeof createdAt !== "number" ||
    !Number.isSafeInteger(createdAt) ||
    now < createdAt ||
    now - createdAt > PROVIDER_OAUTH_REQUEST_TTL_MS
  ) {
    return false;
  }
  if (intent === "signin") return request.userId === undefined;
  return Number.isSafeInteger(request.userId) && (request.userId as number) > 0;
}

/**
 * Starts a Google or GitHub authorization request. The state, PKCE verifier,
 * and (for Google) nonce stay in the signed session cookie until the callback
 * consumes them. Linking binds the request to the signed-in user.
 */
export async function startProviderOAuth(
  env: Env,
  request: Request,
  provider: ProviderOAuthProvider,
  intent: ProviderOAuthIntent,
): Promise<Response> {
  const storage = sessionStorage(env);
  const session = await storage.getSession(request.headers.get("Cookie"));

  let userId: number | undefined;
  if (intent === "link") {
    const sessionSensei = session.get(authenticatorSessionKey) as Sensei | undefined;
    if (!sessionSensei?.active || !Number.isSafeInteger(sessionSensei.id) || sessionSensei.id <= 0) {
      return redirect(linkLocation("signin_required"));
    }
    userId = sessionSensei.id;
  }

  const { url, checks } = await createAuthorizationRequest(
    env,
    provider,
    providerOAuthCallbackUrl(env.HOST, provider, intent),
  );
  const pending: ProviderOAuthRequest = {
    provider,
    intent,
    ...checks,
    ...(userId !== undefined ? { userId } : {}),
    createdAt: Date.now(),
  };
  for (const key of LEGACY_OAUTH_SESSION_KEYS) session.unset(key);
  session.set(PROVIDER_OAUTH_REQUEST_SESSION_KEY, pending);

  return redirect(url.toString(), {
    headers: { "Set-Cookie": await storage.commitSession(session) },
  });
}

/**
 * Handles the Google or GitHub callback. The stored request is removed before
 * anything else, so a callback URL works at most once. A sign-in either
 * creates the signed-in session or parks a pending registration for /register;
 * a link attaches the identity to the user who started it, or refuses it when
 * another Sensei already owns it.
 */
export async function handleProviderOAuthCallback(
  env: Env,
  request: Request,
  provider: ProviderOAuthProvider,
  intent: ProviderOAuthIntent,
  ctx?: ExecutionContext,
): Promise<Response> {
  const logger = getLogger(env, ctx, { scope: "provider-oauth", provider, intent });
  const storage = sessionStorage(env);
  let session: Awaited<ReturnType<typeof storage.getSession>>;
  try {
    session = await storage.getSession(request.headers.get("Cookie"));
  } catch (error) {
    logger.error("OAuth callback session could not be read", error);
    return redirect(failureLocation(intent));
  }
  const stored = session.get(PROVIDER_OAUTH_REQUEST_SESSION_KEY);
  session.unset(PROVIDER_OAUTH_REQUEST_SESSION_KEY);
  const respond = async (location: string) =>
    redirect(location, { headers: { "Set-Cookie": await storage.commitSession(session) } });

  const requestUrl = new URL(request.url);
  if (!isProviderOAuthRequestValid(stored, provider, intent, requestUrl.searchParams.get("state"))) {
    logger.warn("OAuth callback without a matching request", {
      hasStoredRequest: stored != null,
      hasError: requestUrl.searchParams.has("error"),
    });
    return respond(failureLocation(intent));
  }

  try {
    let linkingSenseiId: number | undefined;
    if (intent === "link") {
      // Check the session before redeeming the code: the identity goes only to the user who started the link.
      const sessionSensei = session.get(authenticatorSessionKey) as Sensei | undefined;
      if (!sessionSensei?.active || sessionSensei.id !== stored.userId) {
        return respond(linkLocation("signin_required"));
      }
      const sensei = await getSenseiById(env, sessionSensei.id, { ctx });
      if (!sensei?.active) {
        return respond(linkLocation("signin_required"));
      }
      linkingSenseiId = sensei.id;
    }

    // The registered redirect URI with the callback's query; openid-client sends its origin and path as redirect_uri.
    const callbackUrl = new URL(providerOAuthCallbackUrl(env.HOST, provider, intent));
    callbackUrl.search = requestUrl.search;
    const providerUserId = await exchangeAuthorizationCode(env, provider, callbackUrl, stored);

    if (linkingSenseiId !== undefined) {
      const result = await linkAuthIdentity(env, linkingSenseiId, provider, providerUserId, { ctx });
      return respond(result.ok ? "/edit?auth=linked" : linkLocation("identity_in_use"));
    }

    const resolution = await resolveProviderAuthentication(env, provider, providerUserId, ctx);
    if (resolution.kind === "authenticated") {
      setSignedInSession(session, resolution.sensei);
      return respond(SIGNIN_SUCCESS_LOCATION);
    }
    setPendingRegistrationSession(session, resolution.registration.uid);
    return respond("/register");
  } catch (error) {
    logger.error(intent === "link" ? "OAuth account link failed" : "OAuth login failed", error);
    return respond(failureLocation(intent));
  }
}
