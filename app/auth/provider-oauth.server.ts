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
import { DEFAULT_SITE_LANGUAGE, localizedPath, parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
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
  /** The language of the page that started it. The provider answers at a Korean address, so the way back needs it. */
  language?: SiteLanguage;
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
/**
 * Remix Auth's Google strategy (remix-auth-oauth2 1.x) answered a sign-in from
 * a session that already holds a user with that user instead of starting a new
 * authorization; its GitHub strategy (remix-auth-oauth2 2.x) had no such check.
 * Kept as it was.
 */
function keepsSignedInUser(provider: ProviderOAuthProvider, intent: ProviderOAuthIntent): boolean {
  return provider === "google" && intent === "signin";
}

export async function startProviderOAuth(
  env: Env,
  request: Request,
  provider: ProviderOAuthProvider,
  intent: ProviderOAuthIntent,
): Promise<Response | Sensei> {
  const storage = sessionStorage(env);
  const session = await storage.getSession(request.headers.get("Cookie"));

  const signedIn = session.get(authenticatorSessionKey) as Sensei | undefined;
  if (signedIn && keepsSignedInUser(provider, intent)) {
    // As before: the sign-in action returns the current user and nothing is redirected.
    return signedIn;
  }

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
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const pending: ProviderOAuthRequest = {
    provider,
    intent,
    ...checks,
    ...(userId !== undefined ? { userId } : {}),
    ...(language !== DEFAULT_SITE_LANGUAGE ? { language } : {}),
    createdAt: Date.now(),
  };
  for (const key of LEGACY_OAUTH_SESSION_KEYS) session.unset(key);
  session.set(PROVIDER_OAUTH_REQUEST_SESSION_KEY, pending);

  return redirect(url.toString(), {
    headers: { "Set-Cookie": await storage.commitSession(session) },
  });
}

type CallbackStep = "session" | "request" | "link_session" | "token_exchange" | "account";

/** Error name and machine-readable codes only: provider errors can carry ID token claims in `cause`. */
function failureContext(error: unknown): Record<string, string> {
  if (!(error instanceof Error)) return { errorName: typeof error };
  const { code, error: oauthError } = error as { code?: unknown; error?: unknown };
  return {
    errorName: error.name,
    ...(typeof code === "string" ? { errorCode: code } : {}),
    ...(typeof oauthError === "string" ? { oauthError } : {}),
  };
}

/**
 * Handles the Google or GitHub callback. The stored request is removed only
 * when this callback answers it (same provider, purpose, and state), so a
 * stale callback from another tab cannot discard the newest request. A
 * sign-in either creates the signed-in session or parks a pending
 * registration for /register; a link attaches the identity to the user who
 * started it, or refuses it when another Sensei already owns it.
 *
 * One-time use of a callback relies on the provider: the cookie that held the
 * request can be sent again, but the provider redeems an authorization code
 * only once and refuses it after that (invalid_grant).
 */
export async function handleProviderOAuthCallback(
  env: Env,
  request: Request,
  provider: ProviderOAuthProvider,
  intent: ProviderOAuthIntent,
  ctx?: ExecutionContext,
): Promise<Response> {
  const logger = getLogger(env, ctx, { scope: "provider-oauth", provider, intent });
  let step: CallbackStep = "session";
  const fail = (error: unknown) => {
    logger.error(intent === "link" ? "OAuth account link failed" : "OAuth login failed", undefined, {
      step,
      ...failureContext(error),
    });
  };

  const storage = sessionStorage(env);
  let session: Awaited<ReturnType<typeof storage.getSession>>;
  try {
    session = await storage.getSession(request.headers.get("Cookie"));
  } catch (error) {
    fail(error);
    return redirect(failureLocation(intent));
  }
  const respond = async (location: string) =>
    redirect(location, { headers: { "Set-Cookie": await storage.commitSession(session) } });

  const signedIn = session.get(authenticatorSessionKey) as Sensei | undefined;
  if (signedIn && keepsSignedInUser(provider, intent)) {
    // As before: an already signed-in session stays as it is and goes to /register.
    return respond(SIGNIN_SUCCESS_LOCATION);
  }

  step = "request";
  const requestUrl = new URL(request.url);
  const returnedState = requestUrl.searchParams.get("state");
  const stored = session.get(PROVIDER_OAUTH_REQUEST_SESSION_KEY) as Partial<ProviderOAuthRequest> | undefined;
  const answersStoredRequest =
    stored != null &&
    stored.provider === provider &&
    stored.intent === intent &&
    typeof stored.state === "string" &&
    stored.state === returnedState;
  if (!answersStoredRequest) {
    // Leave the stored request alone: it may belong to a newer sign-in in another tab.
    logger.warn("OAuth callback without a matching request", {
      hasStoredRequest: stored != null,
      hasError: requestUrl.searchParams.has("error"),
    });
    return redirect(failureLocation(intent));
  }
  session.unset(PROVIDER_OAUTH_REQUEST_SESSION_KEY);
  const inLanguage = (sitePath: string) => localizedPath(sitePath, stored.language ?? DEFAULT_SITE_LANGUAGE);
  if (!isProviderOAuthRequestValid(stored, provider, intent, returnedState)) {
    logger.warn("OAuth callback for an expired or malformed request", {
      hasError: requestUrl.searchParams.has("error"),
    });
    return respond(inLanguage(failureLocation(intent)));
  }

  try {
    let linkingSenseiId: number | undefined;
    if (intent === "link") {
      step = "link_session";
      // Check the session before redeeming the code: the identity goes only to the user who started the link.
      const sessionSensei = session.get(authenticatorSessionKey) as Sensei | undefined;
      if (!sessionSensei?.active || sessionSensei.id !== stored.userId) {
        return respond(inLanguage(linkLocation("signin_required")));
      }
      const sensei = await getSenseiById(env, sessionSensei.id, { ctx });
      if (!sensei?.active) {
        return respond(inLanguage(linkLocation("signin_required")));
      }
      linkingSenseiId = sensei.id;
    }

    step = "token_exchange";
    // The registered redirect URI with the callback's query; openid-client sends its origin and path as redirect_uri.
    const callbackUrl = new URL(providerOAuthCallbackUrl(env.HOST, provider, intent));
    callbackUrl.search = requestUrl.search;
    const providerUserId = await exchangeAuthorizationCode(env, provider, callbackUrl, stored);

    step = "account";
    if (linkingSenseiId !== undefined) {
      const result = await linkAuthIdentity(env, linkingSenseiId, provider, providerUserId, { ctx });
      return respond(inLanguage(result.ok ? "/edit?auth=linked" : linkLocation("identity_in_use")));
    }

    const resolution = await resolveProviderAuthentication(env, provider, providerUserId, ctx);
    if (resolution.kind === "authenticated") {
      setSignedInSession(session, resolution.sensei);
      return respond(inLanguage(SIGNIN_SUCCESS_LOCATION));
    }
    setPendingRegistrationSession(session, resolution.registration.uid);
    return respond(inLanguage("/register"));
  } catch (error) {
    fail(error);
    // No Set-Cookie: a callback sent twice with the pre-callback cookie fails here (the provider refuses the
    // redeemed code), and re-sending that cookie would replace the session the first callback just created.
    // The request left in the old cookie expires on its own and is refused by the provider if sent again.
    return redirect(inLanguage(failureLocation(intent)));
  }
}
