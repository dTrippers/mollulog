import { redirect } from "react-router";
import {
  getActiveSensei,
  redirectTo,
  resolveProviderAuthentication,
  sessionStorage,
  setPendingRegistrationSession,
  setSignedInSession,
} from "~/auth/authenticator.server";
import {
  createAuthorizationRequest,
  exchangeAuthorizationCode,
  isOAuthRequestChecks,
} from "~/auth/oauth-client.server";
import { linkAuthIdentity } from "~/models/auth-identity";
import { sanitizeErrorForLogging } from "~/lib/privacy-scrub";
import { DEFAULT_SITE_LANGUAGE, localizedPath, parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import {
  DiscordIdentityAlreadyLinkedError,
  type PendingDiscordConnection,
  upsertPendingDiscordConnection,
} from "~/models/discord-notifications.server";

export const DISCORD_OAUTH_STATE_SESSION_KEY = "discord:oauthState";
export const DISCORD_OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export type DiscordOAuthIntent = "signin" | "link" | "notification-connect";

export type DiscordOAuthState = {
  state: string;
  codeVerifier: string;
  intent: DiscordOAuthIntent;
  userId?: number;
  /** The language of the page that started it. Discord answers at a Korean address, so the way back needs it. */
  language?: SiteLanguage;
  createdAt: number;
};

function getDiscordOAuthCallbackUrl(host: string): string {
  return new URL("/auth/discord/callback", host).toString();
}

function queueDiscordConnectionVerification(
  env: Env,
  connection: PendingDiscordConnection,
  ctx?: ExecutionContext,
): void {
  if (!env.DISCORD_NOTIFICATIONS_QUEUE || !ctx) return;
  ctx.waitUntil(
    env.DISCORD_NOTIFICATIONS_QUEUE.send({
      type: "connection-request",
      connectionUid: connection.connectionUid,
      connectionVersion: connection.connectionVersion,
    }).catch((error) => {
      console.error(
        "[discord-oauth] failed to queue immediate connection verification",
        sanitizeErrorForLogging(error),
      );
    }),
  );
}

function isOAuthIntent(value: unknown): value is DiscordOAuthIntent {
  return value === "signin" || value === "link" || value === "notification-connect";
}

export function isDiscordOAuthStateValid(
  value: unknown,
  returnedState: string | null,
  now = Date.now(),
): value is DiscordOAuthState {
  if (!Number.isSafeInteger(now)) return false;
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<DiscordOAuthState>;
  const createdAt = state.createdAt;
  if (
    !isOAuthRequestChecks({ state: state.state, codeVerifier: state.codeVerifier }, "discord") ||
    state.state !== returnedState ||
    !isOAuthIntent(state.intent) ||
    typeof createdAt !== "number" ||
    !Number.isSafeInteger(createdAt) ||
    now < createdAt ||
    now - createdAt > DISCORD_OAUTH_STATE_TTL_MS
  ) {
    return false;
  }
  if (state.intent === "signin") return state.userId === undefined;
  return Number.isSafeInteger(state.userId) && (state.userId as number) > 0;
}

function appendCookies(response: Response, cookies: Array<string | null | undefined>): Response {
  const headers = new Headers(response.headers);
  for (const cookie of cookies) {
    if (cookie) headers.append("Set-Cookie", cookie);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function redirectWithCookies(location: string, cookies: Array<string | null | undefined>): Response {
  return appendCookies(redirect(location), cookies);
}

function errorLocation(
  intent: DiscordOAuthIntent | undefined,
  code: "cancelled" | "failed" | "identity_in_use" | "signin_required",
) {
  if (intent === "link") return `/edit?discord_error=${code}#connected-services`;
  if (intent === "notification-connect") return `/notifications?discord_notice=${code}`;
  return `/?auth_error=${code}`;
}

export async function startDiscordOAuth(
  env: Env,
  request: Request,
  intent: DiscordOAuthIntent,
  userId?: number,
): Promise<Response> {
  if (intent !== "signin" && (!Number.isSafeInteger(userId) || (userId as number) <= 0)) {
    return redirect(errorLocation(intent, "signin_required"));
  }

  const { url: authorizeUrl, checks } = await createAuthorizationRequest(
    env,
    "discord",
    getDiscordOAuthCallbackUrl(env.HOST),
    {
      scope: intent === "notification-connect" ? "identify applications.commands" : "identify",
      ...(intent === "notification-connect" ? { integration_type: "1" } : {}),
    },
  );
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const state: DiscordOAuthState = {
    state: checks.state,
    codeVerifier: checks.codeVerifier,
    intent,
    ...(intent !== "signin" ? { userId } : {}),
    ...(language !== DEFAULT_SITE_LANGUAGE ? { language } : {}),
    createdAt: Date.now(),
  };
  const storage = sessionStorage(env);
  const session = await storage.getSession(request.headers.get("Cookie"));
  session.set(DISCORD_OAUTH_STATE_SESSION_KEY, state);

  return redirect(authorizeUrl.toString(), {
    headers: { "Set-Cookie": await storage.commitSession(session) },
  });
}

type DiscordOAuthSession = Awaited<ReturnType<ReturnType<typeof sessionStorage>["getSession"]>>;

async function consumeState(
  env: Env,
  request: Request,
): Promise<{ value: unknown; session: DiscordOAuthSession; storage: ReturnType<typeof sessionStorage> }> {
  const storage = sessionStorage(env);
  const session = await storage.getSession(request.headers.get("Cookie"));
  const value = session.get(DISCORD_OAUTH_STATE_SESSION_KEY);
  session.unset(DISCORD_OAUTH_STATE_SESSION_KEY);
  return { value, session, storage };
}

/**
 * Handles Discord sign-in, profile-link, and notification-connect callbacks.
 * Provider tokens stay local to this request and are never placed in cookies
 * or PostgreSQL.
 */
export async function handleDiscordOAuthCallback(
  env: Env,
  request: Request,
  ctx?: ExecutionContext,
): Promise<Response> {
  const url = new URL(request.url);
  let consumed: Awaited<ReturnType<typeof consumeState>>;
  try {
    consumed = await consumeState(env, request);
  } catch {
    return redirect(errorLocation(undefined, "failed"));
  }
  const { value, session, storage } = consumed;
  const stateIntent =
    value && typeof value === "object" && "intent" in value && isOAuthIntent(value.intent) ? value.intent : undefined;
  const returnedState = url.searchParams.get("state");

  if (!isDiscordOAuthStateValid(value, returnedState)) {
    return redirectWithCookies(errorLocation(stateIntent, "failed"), [await storage.commitSession(session)]);
  }
  const inLanguage = (sitePath: string) => localizedPath(sitePath, value.language ?? DEFAULT_SITE_LANGUAGE);

  if (url.searchParams.has("error")) {
    const code = url.searchParams.get("error") === "access_denied" ? "cancelled" : "failed";
    return redirectWithCookies(inLanguage(errorLocation(value.intent, code)), [await storage.commitSession(session)]);
  }

  const code = url.searchParams.get("code");
  if (!code) {
    return redirectWithCookies(inLanguage(errorLocation(value.intent, "failed")), [
      await storage.commitSession(session),
    ]);
  }

  try {
    if (value.intent === "link" || value.intent === "notification-connect") {
      const sensei = await getActiveSensei(env, request, ctx);
      if (!sensei || sensei.id !== value.userId) {
        return redirectWithCookies(inLanguage(errorLocation(value.intent, "signin_required")), [
          await storage.commitSession(session),
        ]);
      }
    }

    const callbackUrl = new URL(getDiscordOAuthCallbackUrl(env.HOST));
    callbackUrl.search = url.search;
    const discordUserId = await exchangeAuthorizationCode(env, "discord", callbackUrl, {
      state: value.state,
      codeVerifier: value.codeVerifier,
    });
    if (value.intent === "link") {
      const result = await linkAuthIdentity(env, value.userId as number, "discord", discordUserId, { ctx });
      if (!result.ok) {
        return redirectWithCookies(inLanguage(errorLocation("link", "identity_in_use")), [
          await storage.commitSession(session),
        ]);
      }
      return redirectWithCookies(inLanguage("/edit?discord_auth=linked#connected-services"), [
        await storage.commitSession(session),
      ]);
    }

    if (value.intent === "notification-connect") {
      const connection = await upsertPendingDiscordConnection(env, value.userId as number, discordUserId, { ctx });
      queueDiscordConnectionVerification(env, connection, ctx);
      return redirectWithCookies(inLanguage("/notifications?discord_notice=pending"), [
        await storage.commitSession(session),
      ]);
    }

    const resolution = await resolveProviderAuthentication(env, "discord", discordUserId, ctx);
    if (resolution.kind === "authenticated") {
      setSignedInSession(session, resolution.sensei);
      return redirectWithCookies(redirectTo(request) ?? inLanguage(`/@${resolution.sensei.username}`), [
        await storage.commitSession(session),
      ]);
    }

    setPendingRegistrationSession(session, resolution.registration.uid);
    return redirectWithCookies(inLanguage("/register"), [await storage.commitSession(session)]);
  } catch (error) {
    if (
      error instanceof DiscordIdentityAlreadyLinkedError ||
      (error instanceof Error && error.name === "DiscordOwnershipConflictError")
    ) {
      return redirectWithCookies(inLanguage(errorLocation(value.intent, "identity_in_use")), [
        await storage.commitSession(session),
      ]);
    }
    return redirectWithCookies(inLanguage(errorLocation(value.intent, "failed")), [
      await storage.commitSession(session),
    ]);
  }
}
