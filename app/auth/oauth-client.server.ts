import * as oauth from "oauth4webapi";
import * as oidc from "openid-client";

/**
 * OAuth 2.0 / OpenID Connect client for the sign-in providers, built on
 * openid-client. Provider metadata is static so a sign-in never waits on a
 * discovery request. Every flow uses state and PKCE (S256); Google, the only
 * OpenID Connect provider, also binds a nonce and requires a valid ID token.
 */

export type OAuthProvider = "google" | "github" | "discord";

export const googleClientId = "129736193789-sqgen372tfq53l483j1v9br36uo4iuua.apps.googleusercontent.com";

const GITHUB_USER_AGENT = "MolluLog";

/**
 * Google documents both values for the ID token `iss` claim. openid-client
 * accepts one issuer, so a token issued as the legacy value is validated again
 * with oauth4webapi against that value (see exchangeAuthorizationCode).
 */
const GOOGLE_ISSUER = "https://accounts.google.com";
const GOOGLE_LEGACY_ISSUER = "accounts.google.com";

type ProviderDefinition = {
  metadata: oidc.ServerMetadata;
  clientId: (env: Env) => string;
  clientSecret: (env: Env) => string;
  openid: boolean;
};

const providers: Record<OAuthProvider, ProviderDefinition> = {
  google: {
    metadata: {
      issuer: GOOGLE_ISSUER,
      authorization_endpoint: "https://accounts.google.com/o/oauth2/v2/auth",
      token_endpoint: "https://oauth2.googleapis.com/token",
      userinfo_endpoint: "https://openidconnect.googleapis.com/v1/userinfo",
      jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
    },
    clientId: () => googleClientId,
    clientSecret: (env) => env.GOOGLE_CLIENT_SECRET,
    openid: true,
  },
  github: {
    metadata: {
      // The value GitHub sends as the callback's `iss` parameter (RFC 9207), which openid-client checks.
      issuer: "https://github.com/login/oauth",
      authorization_endpoint: "https://github.com/login/oauth/authorize",
      token_endpoint: "https://github.com/login/oauth/access_token",
    },
    clientId: (env) => env.GITHUB_CLIENT_ID,
    clientSecret: (env) => env.GITHUB_CLIENT_SECRET,
    openid: false,
  },
  discord: {
    metadata: {
      issuer: "https://discord.com",
      authorization_endpoint: "https://discord.com/oauth2/authorize",
      token_endpoint: "https://discord.com/api/v10/oauth2/token",
    },
    clientId: (env) => env.DISCORD_OAUTH_CLIENT_ID,
    clientSecret: (env) => env.DISCORD_OAUTH_CLIENT_SECRET,
    openid: false,
  },
};

/** Provider-specific authorization parameters, unchanged from the earlier strategies. */
const providerAuthorizationParameters: Record<"google" | "github", Record<string, string>> = {
  google: {
    scope: "openid https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email",
    prompt: "select_account",
    access_type: "online",
    include_granted_scopes: "false",
  },
  github: {
    scope: "read:user",
    allow_signup: "true",
  },
};

export class OAuthProviderError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "OAuthProviderError";
  }
}

function configuration(env: Env, provider: OAuthProvider): oidc.Configuration {
  const definition = providers[provider];
  return new oidc.Configuration(
    definition.metadata,
    definition.clientId(env),
    undefined,
    oidc.ClientSecretPost(definition.clientSecret(env)),
  );
}

/** The values the callback needs to check the provider's response; they stay in the signed session cookie. */
export type OAuthRequestChecks = {
  state: string;
  codeVerifier: string;
  nonce?: string;
};

export async function createAuthorizationRequest(
  env: Env,
  provider: OAuthProvider,
  redirectUri: string,
  parameters: Record<string, string> = {},
): Promise<{ url: URL; checks: OAuthRequestChecks }> {
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const checks: OAuthRequestChecks = {
    state: oidc.randomState(),
    codeVerifier,
    ...(providers[provider].openid ? { nonce: oidc.randomNonce() } : {}),
  };
  const url = oidc.buildAuthorizationUrl(configuration(env, provider), {
    ...(provider === "discord" ? {} : providerAuthorizationParameters[provider]),
    ...parameters,
    redirect_uri: redirectUri,
    response_type: "code",
    state: checks.state,
    code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: "S256",
    ...(checks.nonce ? { nonce: checks.nonce } : {}),
  });
  return { url, checks };
}

export function isOAuthRequestChecks(value: unknown, provider: OAuthProvider): value is OAuthRequestChecks {
  if (!value || typeof value !== "object") return false;
  const checks = value as Partial<OAuthRequestChecks>;
  if (typeof checks.state !== "string" || checks.state.length < 16) return false;
  // RFC 7636 verifiers are 43-128 characters; Discord rejects shorter ones.
  if (typeof checks.codeVerifier !== "string" || checks.codeVerifier.length < 43 || checks.codeVerifier.length > 128) {
    return false;
  }
  if (providers[provider].openid) return typeof checks.nonce === "string" && checks.nonce.length >= 16;
  return checks.nonce === undefined;
}

/**
 * Exchanges the authorization code in `callbackUrl` and returns the provider's
 * stable user ID. `callbackUrl` must be the registered redirect URI with the
 * callback's query, because its origin and path are sent as `redirect_uri`.
 * Throws when the state, issuer, PKCE verifier, nonce, or ID token does not
 * check out, or when the provider reports an error.
 */
export async function exchangeAuthorizationCode(
  env: Env,
  provider: OAuthProvider,
  callbackUrl: URL,
  checks: OAuthRequestChecks,
): Promise<string> {
  const config = configuration(env, provider);
  let tokenResponse: Response | undefined;
  if (provider === "google") {
    config[oidc.customFetch] = async (url, options) => {
      const response = await fetch(url, options as RequestInit);
      if (String(url) === providers.google.metadata.token_endpoint) tokenResponse = response.clone();
      return response;
    };
  }

  let tokens: oauth.TokenEndpointResponse & { claims?: () => oauth.IDToken | undefined };
  try {
    tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
      expectedState: checks.state,
      pkceCodeVerifier: checks.codeVerifier,
      ...(providers[provider].openid ? { expectedNonce: checks.nonce, idTokenExpected: true } : {}),
    });
  } catch (error) {
    if (
      provider !== "google" ||
      !tokenResponse ||
      (await unverifiedIdTokenIssuer(tokenResponse.clone())) !== GOOGLE_LEGACY_ISSUER
    ) {
      throw error;
    }
    return googleSubjectFromLegacyIssuer(env, tokenResponse, checks);
  }

  if (provider === "google") {
    const subject = tokens.claims?.()?.sub;
    if (typeof subject !== "string" || subject.length === 0) {
      throw new OAuthProviderError("Google ID token has no subject");
    }
    return subject;
  }
  if (provider === "github") return fetchGitHubUserId(tokens.access_token);
  return fetchDiscordUserId(tokens.access_token);
}

/** Reads `iss` from the ID token in a token response without trusting it; only used to pick the issuer to validate against. */
async function unverifiedIdTokenIssuer(response: Response): Promise<unknown> {
  try {
    const body = (await response.json()) as { id_token?: unknown };
    if (typeof body.id_token !== "string") return undefined;
    const payload = body.id_token.split(".")[1] ?? "";
    const json = new TextDecoder().decode(
      Uint8Array.from(atob(payload.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0)),
    );
    return (JSON.parse(json) as { iss?: unknown }).iss;
  } catch {
    return undefined;
  }
}

/** Validates a Google token response whose ID token uses the legacy issuer, with the same checks as openid-client. */
async function googleSubjectFromLegacyIssuer(
  env: Env,
  response: Response,
  checks: OAuthRequestChecks,
): Promise<string> {
  const result = await oauth.processAuthorizationCodeResponse(
    { ...providers.google.metadata, issuer: GOOGLE_LEGACY_ISSUER },
    { client_id: providers.google.clientId(env) },
    response,
    { expectedNonce: checks.nonce, requireIdToken: true },
  );
  const subject = oauth.getValidatedIdTokenClaims(result)?.sub;
  if (typeof subject !== "string" || subject.length === 0) {
    throw new OAuthProviderError("Google ID token has no subject");
  }
  return subject;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function fetchGitHubUserId(accessToken: string): Promise<string> {
  const response = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${accessToken}`,
      "User-Agent": GITHUB_USER_AGENT,
    },
  });
  const body = (await readJson(response)) as { id?: unknown } | null;
  if (!response.ok || typeof body?.id !== "number" || !Number.isSafeInteger(body.id) || body.id <= 0) {
    throw new OAuthProviderError("GitHub user request failed");
  }
  return body.id.toString();
}

async function fetchDiscordUserId(accessToken: string): Promise<string> {
  const response = await fetch("https://discord.com/api/v10/users/@me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body = (await readJson(response)) as { id?: unknown } | null;
  if (!response.ok || typeof body?.id !== "string" || !/^\d{2,32}$/.test(body.id)) {
    throw new OAuthProviderError("Discord user request failed");
  }
  return body.id;
}

/** True when the provider redirected back with an `error` the user caused, such as cancelling consent. */
export function isAccessDenied(error: unknown): boolean {
  return error instanceof oidc.AuthorizationResponseError && error.error === "access_denied";
}
