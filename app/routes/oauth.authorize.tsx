import {
  CheckIcon,
  CircleStackIcon,
  ExclamationCircleIcon,
  FlagIcon,
  UserCircleIcon,
  UsersIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, Form, Link, redirect, redirectDocument, useActionData, useLoaderData } from "react-router";
import { getAuthenticator, sessionStorage } from "~/auth/authenticator.server";
import { getPreference } from "~/auth/preference.server";
import SenseiAvatar from "~/components/features/profile/SenseiAvatar";
import { Button } from "~/components/v2/primitives/Button";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  API_SCOPE_REGISTRY,
  API_SCOPES,
  type ApiScope,
  apiScopesInclude,
  normalizeApiScopes,
  withoutImpliedReadScopes,
} from "~/domain/mollulog-api-spec";
import { isEnglishSiteOpen } from "~/lib/english-site";
import { defineMessages } from "~/lib/messages";
import { metaSiteLanguage, socialMeta } from "~/lib/seo";
import { isKoreanLanguageTag, localizedPath, parseSiteAddress } from "~/lib/site-language";
import { getApiScopeText } from "~/locales/api-scope-messages";
import {
  getActiveOAuthGrant,
  getOAuthApplicationForClient,
  issueOAuthAuthorizationCode,
  OAuthInvalidGrantError,
  validateOAuthRedirectUri,
} from "~/models/mollulog-oauth";
import { getSenseiById, type Sensei } from "~/models/sensei";

const messages = defineMessages({
  ko: {
    title: "몰루로그 계정으로 로그인",
    beforeLogo: "",
    afterLogo: "계정으로 로그인",
    developer: "개발자",
    redirectHost: "이동할 사이트",
    requestedPermissions: "요청 권한",
    alreadyAllowed: "이미 허용됨",
    cancel: "취소",
    allow: "허용하고 연결",
    signIn: "로그인하고 계속",
    invalidTitle: "연결할 수 없는 요청이에요",
    invalidReasons: {
      unknown_application: "애플리케이션 정보를 확인할 수 없어요.",
      unregistered_redirect: "앱에 등록되지 않은 이동 주소예요.",
      unverified_request: "요청을 확인할 수 없어요.",
      changed_scopes: "요청한 권한이 변경됐어요. 다시 확인해주세요.",
      changed_application: "앱 정보를 확인할 수 없어요.",
    },
    home: "몰루로그 홈",
    inactiveTitle: "이 계정으로는 연결할 수 없어요",
    back: "돌아가기",
  },
  en: {
    title: "Sign in with MolluLog",
    beforeLogo: "Sign in with",
    afterLogo: "",
    developer: "Developer",
    redirectHost: "Redirects to",
    requestedPermissions: "Requested permissions",
    alreadyAllowed: "Already allowed",
    cancel: "Cancel",
    allow: "Allow and connect",
    signIn: "Sign in and continue",
    invalidTitle: "This request can't be connected",
    invalidReasons: {
      unknown_application: "Couldn't verify the application.",
      unregistered_redirect: "The redirect address isn't registered for this app.",
      unverified_request: "Couldn't verify the request.",
      changed_scopes: "The requested permissions have changed. Please review them again.",
      changed_application: "Couldn't verify the app.",
    },
    home: "MolluLog Home",
    inactiveTitle: "This account can't be connected",
    back: "Go back",
  },
});

type InvalidReason = keyof (typeof messages)["ko"]["invalidReasons"];

const oauthHeaders = {
  "Cache-Control": "private, no-store",
  "Content-Security-Policy": "frame-ancestors 'none'",
  "X-Frame-Options": "DENY",
};

const csrfTokenSessionKey = "oauth:authorize:csrf";
const requestFingerprintSessionKey = "oauth:authorize:fingerprint";
const requestScopesSessionKey = "oauth:authorize:scopes";
const csrfUserIdSessionKey = "oauth:authorize:userId";

type OAuthParameters = {
  responseType: string | null;
  clientId: string | null;
  redirectUri: string | null;
  scope: string | null;
  state: string | null;
  codeChallenge: string | null;
  codeChallengeMethod: string | null;
  duplicateFields: string[];
};

type OAuthApplicationInfo = {
  id: number;
  uid: string;
  name: string;
  scopes: ApiScope[];
  ownerUsername: string;
};

type ConsentScreenData = {
  kind: "consent" | "signed_out";
  application: OAuthApplicationInfo;
  redirectHost: string;
  redirectUri: string;
  parameters: OAuthParameters;
  scopes: ApiScope[];
  grantedScopes: ApiScope[];
  username: string | null;
  profileStudentId: string | null;
  csrfToken?: string;
};

type AuthorizeScreenData =
  | ConsentScreenData
  | { kind: "invalid"; reason: InvalidReason }
  | { kind: "inactive"; username: string | null; profileStudentId: string | null };

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const { title } = messages[language];
  return [{ title }, ...socialMeta({ title, pathname: location.pathname, language })];
};

export const headers: HeadersFunction = ({ parentHeaders }) => {
  const responseHeaders = new Headers(parentHeaders);
  for (const [name, value] of Object.entries(oauthHeaders)) responseHeaders.set(name, value);
  return responseHeaders;
};

function readField(source: URLSearchParams | FormData, name: string): { value: string | null; duplicate: boolean } {
  const values = source.getAll(name);
  const first = values[0];
  return {
    value: typeof first === "string" ? first : null,
    duplicate: values.length > 1 || (values.length === 1 && typeof first !== "string"),
  };
}

function readOAuthParameters(source: URLSearchParams | FormData): OAuthParameters {
  const fields = [
    ["response_type", "responseType"],
    ["client_id", "clientId"],
    ["redirect_uri", "redirectUri"],
    ["scope", "scope"],
    ["state", "state"],
    ["code_challenge", "codeChallenge"],
    ["code_challenge_method", "codeChallengeMethod"],
  ] as const;
  const values = Object.fromEntries(fields.map(([name, key]) => [key, readField(source, name)])) as Record<
    (typeof fields)[number][1],
    { value: string | null; duplicate: boolean }
  >;

  return {
    responseType: values.responseType.value,
    clientId: values.clientId.value,
    redirectUri: values.redirectUri.value,
    scope: values.scope.value,
    state: values.state.value,
    codeChallenge: values.codeChallenge.value,
    codeChallengeMethod: values.codeChallengeMethod.value,
    duplicateFields: fields.filter(([name]) => readField(source, name).duplicate).map(([name]) => name),
  };
}

function fingerprintParameters(
  parameters: OAuthParameters,
  userId: number,
  scopes: readonly ApiScope[],
): Promise<string> {
  const value = JSON.stringify({
    responseType: parameters.responseType,
    clientId: parameters.clientId,
    redirectUri: parameters.redirectUri,
    scope: parameters.scope,
    state: parameters.state,
    codeChallenge: parameters.codeChallenge,
    codeChallengeMethod: parameters.codeChallengeMethod,
    userId,
    scopes: normalizeApiScopes(scopes),
  });
  return crypto.subtle
    .digest("SHA-256", new TextEncoder().encode(value))
    .then((hash) => [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join(""));
}

function randomToken(): string {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function errorRedirect(redirectUri: string, error: string, state: string | null): string {
  const callback = new URL(redirectUri);
  callback.searchParams.set("error", error);
  if (state !== null) callback.searchParams.set("state", state);
  return callback.toString();
}

function codeRedirect(redirectUri: string, code: string, state: string | null): string {
  const callback = new URL(redirectUri);
  callback.searchParams.set("code", code);
  if (state !== null) callback.searchParams.set("state", state);
  return callback.toString();
}

async function resolveAuthorizationRequest(
  env: Env,
  parameters: OAuthParameters,
  ctx?: ExecutionContext,
): Promise<
  | { kind: "invalid"; reason: InvalidReason }
  | { kind: "redirect_error"; redirectTo: string }
  | {
      kind: "valid";
      application: OAuthApplicationInfo;
      redirectUri: string;
      redirectHost: string;
      scopes: ApiScope[];
    }
> {
  if (!parameters.clientId || parameters.duplicateFields.includes("client_id")) {
    return { kind: "invalid", reason: "unknown_application" };
  }

  const client = await getOAuthApplicationForClient(env, parameters.clientId, { ctx });
  if (!client) return { kind: "invalid", reason: "unknown_application" };

  const application: OAuthApplicationInfo = {
    id: client.application.id,
    uid: client.application.uid,
    name: client.application.name,
    scopes: normalizeApiScopes(client.application.scopes),
    ownerUsername: client.ownerUsername,
  };

  const redirectUri = parameters.redirectUri;
  if (
    !redirectUri ||
    parameters.duplicateFields.includes("redirect_uri") ||
    !applicationRedirectUriIsRegistered(client.application.redirectUris, redirectUri)
  ) {
    return { kind: "invalid", reason: "unregistered_redirect" };
  }

  if (parameters.duplicateFields.length > 0) {
    return {
      kind: "redirect_error",
      redirectTo: errorRedirect(redirectUri, "invalid_request", parameters.state),
    };
  }

  if (parameters.responseType !== "code") {
    return {
      kind: "redirect_error",
      redirectTo: errorRedirect(redirectUri, "unsupported_response_type", parameters.state),
    };
  }

  if (parameters.scope !== null) {
    const requested = parameters.scope.trim() === "" ? [] : parameters.scope.trim().split(/\s+/);
    if (requested.some((scope) => !API_SCOPES.includes(scope as ApiScope))) {
      return { kind: "redirect_error", redirectTo: errorRedirect(redirectUri, "invalid_scope", parameters.state) };
    }
    const normalized = normalizeApiScopes(requested as ApiScope[]);
    if (normalized.join(" ") !== application.scopes.join(" ")) {
      return { kind: "redirect_error", redirectTo: errorRedirect(redirectUri, "invalid_scope", parameters.state) };
    }
  }

  const challengePresent = parameters.codeChallenge !== null;
  const methodPresent = parameters.codeChallengeMethod !== null;
  if (
    (challengePresent &&
      (parameters.codeChallengeMethod !== "S256" || !/^[A-Za-z0-9_-]{43,128}$/.test(parameters.codeChallenge ?? ""))) ||
    (!challengePresent && methodPresent)
  ) {
    return { kind: "redirect_error", redirectTo: errorRedirect(redirectUri, "invalid_request", parameters.state) };
  }

  return {
    kind: "valid",
    application,
    redirectUri,
    redirectHost: new URL(redirectUri).host,
    scopes: application.scopes,
  };
}

function applicationRedirectUriIsRegistered(registeredUris: readonly string[], redirectUri: string): boolean {
  return validateOAuthRedirectUri(redirectUri) && registeredUris.includes(redirectUri);
}

async function getCurrentSensei(
  env: Env,
  request: Request,
  ctx?: ExecutionContext,
): Promise<{ sessionUserId: number | null; sensei: Sensei | null }> {
  const sessionSensei = await getAuthenticator(env, ctx).isAuthenticated(request);
  if (!sessionSensei) return { sessionUserId: null, sensei: null };
  const sensei = await getSenseiById(env, sessionSensei.id, { ctx });
  return { sessionUserId: sessionSensei.id, sensei };
}

function invalidRequest(reason: InvalidReason) {
  return data<AuthorizeScreenData>({ kind: "invalid", reason }, { status: 400, headers: oauthHeaders });
}

/**
 * An application opens one address for everyone, so this page finds the reader's language itself: the one they chose for
 * the site, else the first one of their browser.
 */
async function prefersEnglish(env: Env, request: Request): Promise<boolean> {
  if (!isEnglishSiteOpen()) return false;
  const { siteLanguageSettled, siteLanguage } = await getPreference(env, request);
  if (siteLanguageSettled) return siteLanguage === "en";
  const [browserLanguage] = (request.headers.get("Accept-Language") ?? "").split(",");
  return /^[a-z]/i.test(browserLanguage) && !isKoreanLanguageTag(browserLanguage);
}

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const url = new URL(request.url);
  if (parseSiteAddress(url.pathname).language === "ko" && (await prefersEnglish(env, request))) {
    return redirectDocument(localizedPath(`${url.pathname}${url.search}`, "en"), { headers: oauthHeaders });
  }

  const parameters = readOAuthParameters(url.searchParams);
  const authorization = await resolveAuthorizationRequest(env, parameters, ctx);
  if (authorization.kind === "invalid") return data<AuthorizeScreenData>(authorization, { headers: oauthHeaders });
  if (authorization.kind === "redirect_error") return redirect(authorization.redirectTo, { headers: oauthHeaders });

  const { sessionUserId, sensei } = await getCurrentSensei(env, request, ctx);
  if (!sessionUserId) {
    return data<AuthorizeScreenData>(
      {
        kind: "signed_out",
        application: authorization.application,
        redirectHost: authorization.redirectHost,
        redirectUri: authorization.redirectUri,
        parameters,
        scopes: authorization.scopes,
        grantedScopes: [],
        username: null,
        profileStudentId: null,
      },
      { headers: oauthHeaders },
    );
  }
  if (!sensei?.active) {
    return data<AuthorizeScreenData>(
      {
        kind: "inactive",
        username: sensei?.username ?? null,
        profileStudentId: sensei?.profileStudentId ?? null,
      },
      { headers: oauthHeaders },
    );
  }

  const grant = await getActiveOAuthGrant(env, authorization.application.id, sensei.id, { ctx });
  let consentAuthorization = authorization;
  let grantedScopes = grant?.scopes ?? [];
  if (grant && apiScopesInclude(grantedScopes, authorization.scopes)) {
    try {
      const code = await issueOAuthAuthorizationCode(
        env,
        {
          applicationId: authorization.application.id,
          applicationUid: authorization.application.uid,
          applicationName: authorization.application.name,
          userId: sensei.id,
          redirectUri: authorization.redirectUri,
          scopes: authorization.scopes,
          codeChallenge: parameters.codeChallenge,
          expectedGrantId: grant.id,
        },
        { ctx },
      );
      return redirect(codeRedirect(authorization.redirectUri, code, parameters.state), { headers: oauthHeaders });
    } catch (error) {
      if (!(error instanceof OAuthInvalidGrantError)) throw error;
      const current = await getSenseiById(env, sensei.id, { ctx });
      if (!current?.active) {
        return data<AuthorizeScreenData>(
          {
            kind: "inactive",
            username: current?.username ?? null,
            profileStudentId: current?.profileStudentId ?? null,
          },
          { headers: oauthHeaders },
        );
      }
      const currentAuthorization = await resolveAuthorizationRequest(env, parameters, ctx);
      if (currentAuthorization.kind === "invalid") {
        return data<AuthorizeScreenData>(currentAuthorization, { headers: oauthHeaders });
      }
      if (currentAuthorization.kind === "redirect_error") {
        return redirect(currentAuthorization.redirectTo, { headers: oauthHeaders });
      }
      consentAuthorization = currentAuthorization;
      grantedScopes = [];
    }
  }

  const storage = sessionStorage(env);
  const session = await storage.getSession(request.headers.get("Cookie"));
  const csrfToken = randomToken();
  session.set(csrfTokenSessionKey, csrfToken);
  session.set(
    requestFingerprintSessionKey,
    await fingerprintParameters(parameters, sensei.id, consentAuthorization.scopes),
  );
  session.set(requestScopesSessionKey, consentAuthorization.scopes);
  session.set(csrfUserIdSessionKey, sensei.id);
  const responseHeaders = new Headers(oauthHeaders);
  responseHeaders.set("Set-Cookie", await storage.commitSession(session));

  return data<AuthorizeScreenData>(
    {
      kind: "consent",
      application: consentAuthorization.application,
      redirectHost: consentAuthorization.redirectHost,
      redirectUri: consentAuthorization.redirectUri,
      parameters,
      scopes: consentAuthorization.scopes,
      grantedScopes,
      username: sensei.username,
      profileStudentId: sensei.profileStudentId,
      csrfToken,
    },
    { headers: responseHeaders },
  );
}

export async function action({ context, request }: ActionFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return invalidRequest("unverified_request");
  }

  const parameters = readOAuthParameters(form);
  const csrfField = readField(form, "csrf");
  const decisionField = readField(form, "decision");

  if (decisionField.value === "deny" && !decisionField.duplicate) {
    if (parameters.duplicateFields.length > 0) return invalidRequest("unverified_request");
    const authorization = await resolveAuthorizationRequest(env, parameters, ctx);
    if (authorization.kind === "invalid") {
      return data<AuthorizeScreenData>(authorization, { status: 400, headers: oauthHeaders });
    }
    if (authorization.kind === "redirect_error") {
      return redirect(authorization.redirectTo, { headers: oauthHeaders });
    }
    return redirect(errorRedirect(authorization.redirectUri, "access_denied", parameters.state), {
      headers: oauthHeaders,
    });
  }

  const storage = sessionStorage(env);
  const session = await storage.getSession(request.headers.get("Cookie")).catch(() => null);
  if (!session) {
    return invalidRequest("unverified_request");
  }

  const { sessionUserId, sensei } = await getCurrentSensei(env, request, ctx);
  const expectedCsrf = session.get(csrfTokenSessionKey) as string | undefined;
  const expectedFingerprint = session.get(requestFingerprintSessionKey) as string | undefined;
  const expectedScopes = session.get(requestScopesSessionKey) as ApiScope[] | undefined;
  const expectedUserId = session.get(csrfUserIdSessionKey) as number | undefined;
  if (
    !csrfField.value ||
    csrfField.duplicate ||
    csrfField.value !== expectedCsrf ||
    !expectedFingerprint ||
    !Array.isArray(expectedScopes) ||
    expectedScopes.some((scope) => !API_SCOPES.includes(scope)) ||
    parameters.duplicateFields.length > 0 ||
    !sessionUserId ||
    sessionUserId !== expectedUserId ||
    expectedFingerprint !== (await fingerprintParameters(parameters, sessionUserId, expectedScopes))
  ) {
    return invalidRequest("unverified_request");
  }

  const authorization = await resolveAuthorizationRequest(env, parameters, ctx);
  if (authorization.kind === "invalid")
    return data<AuthorizeScreenData>(authorization, { status: 400, headers: oauthHeaders });
  if (authorization.kind === "redirect_error") return redirect(authorization.redirectTo, { headers: oauthHeaders });
  if (normalizeApiScopes(authorization.scopes).join(" ") !== normalizeApiScopes(expectedScopes).join(" ")) {
    return invalidRequest("changed_scopes");
  }
  if (!sensei?.active) {
    return data<AuthorizeScreenData>(
      { kind: "inactive", username: sensei?.username ?? null, profileStudentId: sensei?.profileStudentId ?? null },
      { headers: oauthHeaders },
    );
  }
  if (decisionField.duplicate || decisionField.value !== "allow") {
    return invalidRequest("unverified_request");
  }

  try {
    const code = await issueOAuthAuthorizationCode(
      env,
      {
        applicationId: authorization.application.id,
        applicationUid: authorization.application.uid,
        applicationName: authorization.application.name,
        userId: sensei.id,
        redirectUri: authorization.redirectUri,
        scopes: authorization.scopes,
        codeChallenge: parameters.codeChallenge,
      },
      { ctx },
    );
    session.unset(csrfTokenSessionKey);
    session.unset(requestFingerprintSessionKey);
    session.unset(requestScopesSessionKey);
    session.unset(csrfUserIdSessionKey);
    const responseHeaders = new Headers(oauthHeaders);
    responseHeaders.set("Set-Cookie", await storage.commitSession(session));
    return redirect(codeRedirect(authorization.redirectUri, code, parameters.state), { headers: responseHeaders });
  } catch (error) {
    if (!(error instanceof OAuthInvalidGrantError)) throw error;
    const current = await getSenseiById(env, sensei.id, { ctx });
    if (!current?.active) {
      return data<AuthorizeScreenData>(
        { kind: "inactive", username: current?.username ?? null, profileStudentId: current?.profileStudentId ?? null },
        { headers: oauthHeaders },
      );
    }
    return data<AuthorizeScreenData>(
      { kind: "invalid", reason: "changed_application" },
      { status: 400, headers: oauthHeaders },
    );
  }
}

export default function OAuthAuthorize() {
  const loaderData = useLoaderData<typeof loader>() as AuthorizeScreenData;
  const actionData = useActionData<typeof action>() as AuthorizeScreenData | undefined;
  const screen = actionData ?? loaderData;

  if (screen.kind === "invalid") return <InvalidRequestScreen reason={screen.reason} />;
  if (screen.kind === "inactive")
    return <InactiveAccountScreen username={screen.username} profileStudentId={screen.profileStudentId} />;
  if (screen.kind === "signed_out") return <ConsentScreen data={screen} />;
  return <ConsentScreen data={screen} />;
}

function ConsentScreen({ data: screen }: { data: ConsentScreenData }) {
  const { showSignIn } = useSignIn();
  const language = useSiteLanguage();
  const text = messages[language];
  const scopeText = getApiScopeText(language);
  const signedIn = screen.kind === "consent";
  const granted = new Set(screen.grantedScopes);

  return (
    <main className="min-h-dvh bg-v2-canvas px-4 pb-8 pt-8 text-v2-fg md:pt-[12vh]">
      <div className="mx-auto w-full max-w-md">
        <ConsentTopBar username={screen.username} profileStudentId={screen.profileStudentId} />
        <section className="mt-4 rounded-lg bg-v2-surface p-4 md:p-5">
          <h2 className="break-words text-lg font-semibold">{screen.application.name}</h2>
          <dl className="mt-3 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <dt className="text-v2-fg-tertiary">{text.developer}</dt>
            <dd className="min-w-0 break-words">{screen.application.ownerUsername}</dd>
            <dt className="text-v2-fg-tertiary">{text.redirectHost}</dt>
            <dd className="min-w-0 break-all">{screen.redirectHost}</dd>
          </dl>

          <ul aria-label={text.requestedPermissions} className="mt-4 space-y-3 rounded-lg bg-v2-inset p-3.5">
            {withoutImpliedReadScopes(screen.scopes).map((scope) => {
              const wasGranted = granted.has(scope);
              return (
                <li key={scope} className="flex min-w-0 items-start gap-3">
                  <ScopeIcon scope={scope} />
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-medium ${wasGranted ? "text-v2-fg-secondary" : "text-v2-fg"}`}>
                      {scopeText.userLabel(scope)}
                    </p>
                    <p className={`mt-0.5 text-xs ${wasGranted ? "text-v2-fg-secondary" : "text-v2-fg-tertiary"}`}>
                      {scopeText.userDescription(scope)}
                    </p>
                  </div>
                  {wasGranted ? (
                    <>
                      <CheckIcon className="mt-0.5 size-4 shrink-0 text-v2-success" aria-hidden="true" />
                      <span className="sr-only">{text.alreadyAllowed}</span>
                    </>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <Form method="post" action="/oauth/authorize" className="mt-4 flex items-center gap-2 md:justify-end">
            <AuthorizationFields parameters={screen.parameters} csrfToken={screen.csrfToken} />
            <Button type="submit" name="decision" value="deny" variant="secondary" className="shrink-0">
              {text.cancel}
            </Button>
            {signedIn ? (
              <Button
                type="submit"
                name="decision"
                value="allow"
                variant="primary"
                className="min-w-0 flex-1 md:flex-none"
              >
                {text.allow}
              </Button>
            ) : (
              <Button type="button" variant="primary" className="min-w-0 flex-1 md:flex-none" onClick={showSignIn}>
                {text.signIn}
              </Button>
            )}
          </Form>
        </section>
      </div>
    </main>
  );
}

function AuthorizationFields({ parameters, csrfToken }: { parameters: OAuthParameters; csrfToken?: string }) {
  return (
    <>
      {csrfToken !== undefined ? <input type="hidden" name="csrf" value={csrfToken} /> : null}
      <input type="hidden" name="response_type" value={parameters.responseType ?? ""} />
      <input type="hidden" name="client_id" value={parameters.clientId ?? ""} />
      <input type="hidden" name="redirect_uri" value={parameters.redirectUri ?? ""} />
      {parameters.scope !== null ? <input type="hidden" name="scope" value={parameters.scope} /> : null}
      {parameters.state !== null ? <input type="hidden" name="state" value={parameters.state} /> : null}
      {parameters.codeChallenge !== null ? (
        <input type="hidden" name="code_challenge" value={parameters.codeChallenge} />
      ) : null}
      {parameters.codeChallengeMethod !== null ? (
        <input type="hidden" name="code_challenge_method" value={parameters.codeChallengeMethod} />
      ) : null}
    </>
  );
}

function ConsentTopBar({ username, profileStudentId }: { username: string | null; profileStudentId: string | null }) {
  const text = messages[useSiteLanguage()];
  return (
    <header className="flex min-h-8 items-center justify-between gap-3">
      <h1 aria-label={text.title} className="flex min-w-0 items-center gap-2 text-sm font-medium">
        <span className="flex min-w-0 items-center gap-2" aria-hidden="true">
          {text.beforeLogo ? <span className="whitespace-nowrap text-v2-fg-secondary">{text.beforeLogo}</span> : null}
          <img src="/mollulog-full-light.png" alt="" className="h-5 w-auto dark:hidden" />
          <img src="/mollulog-full-dark.png" alt="" className="hidden h-5 w-auto dark:block" />
          {text.afterLogo ? <span className="whitespace-nowrap text-v2-fg-secondary">{text.afterLogo}</span> : null}
        </span>
      </h1>
      {username ? (
        <div className="flex shrink-0 items-center gap-2 text-sm text-v2-fg-secondary">
          <ProfileAvatar profileStudentId={profileStudentId} />
          <span className="max-w-28 truncate">{username}</span>
        </div>
      ) : null}
    </header>
  );
}

function ProfileAvatar({ profileStudentId }: { profileStudentId: string | null }) {
  return <SenseiAvatar profileStudentId={profileStudentId} imageSize={6} />;
}

const SCOPE_RESOURCE_ICONS = {
  profile: UserCircleIcon,
  account: CircleStackIcon,
  goals: FlagIcon,
  students: UsersIcon,
} as const satisfies Record<(typeof API_SCOPE_REGISTRY)[ApiScope]["resource"], unknown>;

function ScopeIcon({ scope }: { scope: ApiScope }) {
  const Icon = SCOPE_RESOURCE_ICONS[API_SCOPE_REGISTRY[scope].resource];
  return <Icon className="mt-0.5 size-5 shrink-0 text-v2-fg-secondary" aria-hidden="true" />;
}

function InvalidRequestScreen({ reason }: { reason: InvalidReason }) {
  const text = messages[useSiteLanguage()];
  return (
    <main className="min-h-dvh bg-v2-canvas px-4 pb-8 pt-8 text-v2-fg md:pt-[12vh]">
      <div className="mx-auto w-full max-w-md">
        <ConsentTopBar username={null} profileStudentId={null} />
        <section className="mt-6 rounded-lg bg-v2-surface p-4 md:p-5">
          <div className="flex items-start gap-2">
            <XCircleIcon className="mt-0.5 size-5 shrink-0 text-v2-danger" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold">{text.invalidTitle}</h2>
              <p className="mt-1 text-sm text-v2-fg-secondary">{text.invalidReasons[reason]}</p>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <Link to="/" className={consentButtonClassName("secondary")}>
              {text.home}
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

function InactiveAccountScreen({
  username,
  profileStudentId,
}: {
  username: string | null;
  profileStudentId: string | null;
}) {
  const text = messages[useSiteLanguage()];
  return (
    <main className="min-h-dvh bg-v2-canvas px-4 pb-8 pt-8 text-v2-fg md:pt-[12vh]">
      <div className="mx-auto w-full max-w-md">
        <ConsentTopBar username={username} profileStudentId={profileStudentId} />
        <section className="mt-6 rounded-lg bg-v2-surface p-4 md:p-5">
          <div className="flex items-start gap-2">
            <ExclamationCircleIcon className="mt-0.5 size-5 shrink-0 text-v2-fg-secondary" aria-hidden="true" />
            <h2 className="text-base font-semibold">{text.inactiveTitle}</h2>
          </div>
          <div className="mt-4 flex justify-end">
            <Link to="/" className={consentButtonClassName("secondary")}>
              {text.back}
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

function consentButtonClassName(variant: "primary" | "secondary") {
  return `inline-flex min-h-8 items-center justify-center rounded-md px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus ${
    variant === "primary"
      ? "bg-v2-accent-solid text-v2-on-accent-solid hover:opacity-90"
      : "bg-v2-inset text-v2-fg hover:bg-v2-filled-hover"
  }`;
}
