import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, Form, Link, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { CopyTextButton } from "~/components/v2/features/developers/CopyTextButton";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { Button } from "~/components/v2/primitives/Button";
import { ForeignText, foreignTextLang } from "~/components/v2/primitives/ForeignText";
import { IconButton } from "~/components/v2/primitives/IconButton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { normalizeApiScopes, type ApiScope } from "~/domain/mollulog-api-spec";
import { formatInstant } from "~/lib/date-time";
import { sanitizeErrorForLogging } from "~/lib/privacy-scrub";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import {
  deleteOwnedOAuthApplication,
  getOwnedOAuthApplication,
  OAuthApplicationInputError,
  regenerateOAuthClientSecret,
  updateOwnedOAuthApplication,
  type OAuthApplication,
} from "~/models/mollulog-oauth";
import { ApplicationPermissionMatrix } from "./developers._components/ApplicationPermissionMatrix";
import { applicationInputErrorsInEnglish, 
} from "./developers._components/developer-messages";
import { OAUTH_GUIDE_ANCHOR } from "./developers._components/OAuthGuide";
import { requireOAuthAppManager } from "./developers._components/requireOAuthAppManager";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { messages as applicationActionMessages } from "~/messages/developers/application-action";
import { messages as applicationMessages } from "~/messages/developers/application";

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${applicationMessages[language].detailTitle} | ${SITE_NAMES[language]}` }];
};

const privateHeaders = { "Cache-Control": "private, no-store" };
export const headers: HeadersFunction = ({ parentHeaders }) => {
  const responseHeaders = new Headers(parentHeaders);
  responseHeaders.set("Cache-Control", privateHeaders["Cache-Control"]);
  return responseHeaders;
};

type ApplicationView = Pick<OAuthApplication, "uid" | "name" | "clientId" | "redirectUris" | "scopes"> & {
  updatedAt: string;
  clientSecretIssuedAt: string;
};

// An OAuth application of the signed-in person only (`getOwnedOAuthApplication`).
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const access = await requireOAuthAppManager(env, request, ctx);
  if (access instanceof Response) return access;
  if (!params.uid) return redirect("/developers/applications", { headers: privateHeaders });

  try {
    const application = await getOwnedOAuthApplication(env, access, params.uid, { ctx });
    if (!application) return redirect("/developers/applications", { headers: privateHeaders });
    return data({ application: toApplicationView(application) }, { headers: privateHeaders });
  } catch (error) {
    console.error("[developers/applications/detail] failed to load OAuth application", sanitizeErrorForLogging(error));
    return redirect("/developers/applications", { headers: privateHeaders });
  }
}

type ApplicationActionData =
  | { ok: true; intent: "update" }
  | { ok: true; intent: "rotate"; clientSecret: string; issuedAt: string }
  | { ok: false; intent: "update" | "rotate" | "delete"; field?: "name" | "redirectUris" | "scopes"; index?: number; message: string };

export async function action({ context, request, params }: ActionFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const access = await requireOAuthAppManager(env, request, ctx);
  if (access instanceof Response) return access;
  const uid = params.uid;
  if (!uid) return redirect("/developers/applications", { headers: privateHeaders });

  const language = parseSiteAddress(new URL(request.url).pathname).language;
  const m = applicationActionMessages[language];
  const form = await request.formData();
  const intent = form.get("intent");
  if (intent === "update") {
    const name = form.get("name");
    const redirectUris = form.getAll("redirectUris");
    const scopes = form.getAll("scope");
    if (
      typeof name !== "string" ||
      redirectUris.some((value) => typeof value !== "string") ||
      scopes.some((value) => typeof value !== "string")
    ) {
      return data<ApplicationActionData>(
        { ok: false, intent, message: m.checkRequest },
        { status: 400, headers: privateHeaders },
      );
    }
    try {
      const application = await updateOwnedOAuthApplication(
        env,
        access,
        uid,
        { name, redirectUris: redirectUris as string[], scopes: scopes as string[] },
        { ctx },
      );
      if (!application) return redirect("/developers/applications", { headers: privateHeaders });
      return data<ApplicationActionData>({ ok: true, intent }, { headers: privateHeaders });
    } catch (error) {
      if (error instanceof OAuthApplicationInputError) {
        return data<ApplicationActionData>(
          {
            ok: false,
            intent,
            field: error.field,
            index: error.index,
            message: language === "ko" ? error.message : applicationInputErrorsInEnglish[error.reason],
          },
          { status: 400, headers: privateHeaders },
        );
      }
      console.error("[developers/applications/detail] failed to update OAuth application", sanitizeErrorForLogging(error));
      return data<ApplicationActionData>(
        { ok: false, intent, message: m.saveFailed },
        { status: 500, headers: privateHeaders },
      );
    }
  }

  if (intent === "rotate") {
    try {
      const result = await regenerateOAuthClientSecret(env, access, uid, { ctx });
      if (!result) return redirect("/developers/applications", { headers: privateHeaders });
      return data<ApplicationActionData>(
        { ok: true, intent, clientSecret: result.clientSecret, issuedAt: result.issuedAt.toISOString() },
        { headers: privateHeaders },
      );
    } catch (error) {
      console.error("[developers/applications/detail] failed to regenerate OAuth client secret", sanitizeErrorForLogging(error));
      return data<ApplicationActionData>(
        { ok: false, intent, message: m.regenerateFailed },
        { status: 500, headers: privateHeaders },
      );
    }
  }

  if (intent === "delete") {
    try {
      await deleteOwnedOAuthApplication(env, access, uid, { ctx });
      return redirect("/developers/applications", { headers: privateHeaders });
    } catch (error) {
      console.error("[developers/applications/detail] failed to delete OAuth application", sanitizeErrorForLogging(error));
      return data<ApplicationActionData>(
        { ok: false, intent, message: m.deleteFailed },
        { status: 500, headers: privateHeaders },
      );
    }
  }

  return data<ApplicationActionData>(
    { ok: false, intent: "update", message: m.unknownRequest },
    { status: 400, headers: privateHeaders },
  );
}

function toApplicationView(application: OAuthApplication): ApplicationView {
  return {
    uid: application.uid,
    name: application.name,
    clientId: application.clientId,
    redirectUris: application.redirectUris,
    scopes: application.scopes,
    updatedAt: application.updatedAt.toISOString(),
    clientSecretIssuedAt: application.clientSecretIssuedAt.toISOString(),
  };
}

function createRedirectUriRows(redirectUris: string[]) {
  return redirectUris.map((value) => ({ id: crypto.randomUUID(), value }));
}

export default function DeveloperApplicationDetail() {
  const { application } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const language = useSiteLanguage();
  const t = applicationMessages[language];
  const [name, setName] = useState(application.name);
  const [redirectUris, setRedirectUris] = useState(() => createRedirectUriRows(application.redirectUris));
  const [scopes, setScopes] = useState<ApiScope[]>(application.scopes);
  const [showRotatedSecret, setShowRotatedSecret] = useState(true);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const rotateConfirmRef = useRef<HTMLFieldSetElement>(null);
  const deleteConfirmRef = useRef<HTMLFieldSetElement>(null);
  const displayTimeZone = useDisplayTimeZone();

  useEffect(() => {
    setName(application.name);
    setRedirectUris(createRedirectUriRows(application.redirectUris));
    setScopes(application.scopes);
  }, [application]);

  useEffect(() => {
    if (actionData?.ok && actionData.intent === "rotate") {
      setShowRotatedSecret(true);
      setConfirmRotate(false);
    }
    if (actionData?.ok && actionData.intent === "update") setShowRotatedSecret(false);
  }, [actionData]);

  useEffect(() => {
    if (confirmRotate) rotateConfirmRef.current?.focus();
  }, [confirmRotate]);
  useEffect(() => {
    if (confirmDelete) deleteConfirmRef.current?.focus();
  }, [confirmDelete]);

  const baseline = JSON.stringify({ name: application.name, redirectUris: application.redirectUris, scopes: normalizeApiScopes(application.scopes) });
  const current = JSON.stringify({ name, redirectUris: redirectUris.map(({ value }) => value), scopes: normalizeApiScopes(scopes) });
  const isDirty = baseline !== current;
  const updateError = actionData && !actionData.ok && actionData.intent === "update" ? actionData : null;
  const rotateError = actionData && !actionData.ok && actionData.intent === "rotate" ? actionData.message : null;
  const deleteError = actionData && !actionData.ok && actionData.intent === "delete" ? actionData.message : null;
  const rotatedSecret = actionData?.ok && actionData.intent === "rotate" && showRotatedSecret ? actionData : null;

  function cancelRotate() {
    setConfirmRotate(false);
    document.getElementById("application-rotate-trigger")?.focus();
  }
  function cancelDelete() {
    setConfirmDelete(false);
    document.getElementById("application-delete-trigger")?.focus();
  }

  return (
    <PageMain>
      <PageHeader
        title={
          <span className="text-lg font-semibold leading-6 md:text-lg">
            <ForeignText>{application.name}</ForeignText>
          </span>
        }
        back={{ title: t.heading, to: "/developers/applications" }}
      />
      <div className="space-y-v2-block-gap">
        <section className="space-y-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p" aria-labelledby="application-credentials-title">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="application-credentials-title" className="text-base font-semibold">
              {t.credentials}
            </h2>
            <Link
              to={`/developers/applications#${OAUTH_GUIDE_ANCHOR}`}
              className="text-sm font-medium text-v2-link underline underline-offset-4 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
              {...getV2LinkTransitionProps("crossfade")}
            >
              {t.oauthGuide}
            </Link>
          </div>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <dt className="text-sm text-v2-fg-secondary sm:pt-1.5">Client ID</dt>
            <dd className="flex min-w-0 items-start justify-between gap-3">
              <code className="min-w-0 break-all pt-1 font-mono text-sm">{application.clientId}</code>
              <CopyTextButton value={application.clientId} variant="icon" accessibleContext="Client ID" onStatusChange={() => {}} />
            </dd>
            <dt id="application-secret-label" className="text-sm text-v2-fg-secondary sm:pt-1.5">Client Secret</dt>
            <dd className="min-w-0">
              {rotatedSecret ? (
                <div className="space-y-2">
                  <StatusNotice tone="warning" className="items-center">
                    <span className="font-semibold">{t.onlyNow}</span>
                  </StatusNotice>
                  <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start">
                    <input
                      id="rotated-client-secret"
                      type="text"
                      value={rotatedSecret.clientSecret}
                      readOnly
                      autoComplete="off"
                      aria-labelledby="application-secret-label"
                      onFocus={(event) => event.currentTarget.select()}
                      className="min-h-v2-input-min w-full min-w-0 rounded-md border border-v2-control-border bg-v2-surface px-3 font-mono text-xs text-v2-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus sm:flex-1"
                    />
                    <CopyTextButton
                      value={rotatedSecret.clientSecret}
                      accessibleContext="Client Secret"
                      buttonVariant="secondary"
                      className="shrink-0"
                      onStatusChange={() => {}}
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="button" variant="secondary" onClick={() => setShowRotatedSecret(false)}>
                      {t.done}
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm text-v2-fg-secondary tabular-nums">{t.secretIssued({ date: formatInstant(application.clientSecretIssuedAt, { timeZone: displayTimeZone }) })}</span>
                    <Button
                      id="application-rotate-trigger"
                      type="button"
                      disabled={isSubmitting || confirmRotate || confirmDelete}
                      onClick={() => setConfirmRotate(true)}
                    >
                      {t.regenerate}
                    </Button>
                  </div>
                  {confirmRotate ? (
                    <fieldset ref={rotateConfirmRef} tabIndex={-1} className="mt-v2-group-gap space-y-4 rounded-md bg-v2-inset p-4">
                      <legend className="sr-only">{t.confirmRegenerate}</legend>
                      <p className="break-keep text-sm">{t.regenerateDescription}</p>
                      {rotateError ? <StatusNotice tone="danger">{rotateError}</StatusNotice> : null}
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button type="button" variant="text" disabled={isSubmitting} onClick={cancelRotate}>
                          {t.cancel}
                        </Button>
                        <Form method="post">
                          <input type="hidden" name="intent" value="rotate" />
                          <Button type="submit" variant="primary" disabled={isSubmitting}>
                            {isSubmitting ? t.regenerating : t.regenerate}
                          </Button>
                        </Form>
                      </div>
                    </fieldset>
                  ) : null}
                </>
              )}
            </dd>
          </dl>
        </section>

        <section className="space-y-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p" aria-labelledby="application-settings-title">
          <h2 id="application-settings-title" className="text-base font-semibold">{t.settings}</h2>
          <Form method="post" className="space-y-v2-block-gap">
            <input type="hidden" name="intent" value="update" />
            <div>
              <label htmlFor="application-name" className="block text-sm font-medium">{t.name}</label>
              <input
                id="application-name"
                name="name"
                required
                maxLength={80}
                value={name}
                lang={foreignTextLang(name, language)}
                onChange={(event) => setName(event.currentTarget.value)}
                aria-invalid={updateError?.field === "name" ? true : undefined}
                aria-describedby={updateError?.field === "name" ? "application-name-error" : undefined}
                className="mt-2 min-h-v2-input-min w-full max-w-md rounded-md border border-v2-control-border bg-v2-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
              />
              {updateError?.field === "name" ? <p id="application-name-error" className="mt-1 text-sm text-v2-danger">{updateError.message}</p> : null}
            </div>
            <fieldset className="space-y-2" aria-describedby={updateError?.field === "redirectUris" && updateError.index === undefined ? "application-redirect-error" : undefined}>
              <legend className="flex w-full items-center justify-between gap-3 text-sm font-semibold">
                <span>Redirect URI</span>
                <span className="text-xs font-normal text-v2-fg-tertiary">{redirectUris.length}/5</span>
              </legend>
              <ul className="space-y-2">
                {redirectUris.map(({ id, value }, index) => {
                  const uriError = updateError?.field === "redirectUris" && updateError.index === index ? updateError.message : undefined;
                  return (
                    <li key={id} className="flex min-w-0 items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <label htmlFor={`application-redirect-uri-${index}`} className="sr-only">{t.redirectUriLabel({ number: index + 1 })}</label>
                        <input
                          id={`application-redirect-uri-${index}`}
                          name="redirectUris"
                          type="url"
                          required
                          value={value}
                          onChange={(event) => {
                            const value = event.currentTarget.value;
                            setRedirectUris((currentUris) => currentUris.map((row) => row.id === id ? { ...row, value } : row));
                          }}
                          aria-invalid={uriError ? true : undefined}
                          aria-describedby={uriError ? `application-redirect-error-${index}` : undefined}
                          className="min-h-v2-input-min w-full min-w-0 rounded-md border border-v2-control-border bg-v2-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
                        />
                        {uriError ? <p id={`application-redirect-error-${index}`} className="mt-1 text-sm text-v2-danger">{uriError}</p> : null}
                      </div>
                      <IconButton
                        icon={XMarkIcon}
                        label={t.removeRedirectUri({ number: index + 1 })}
                        disabled={redirectUris.length <= 1 || isSubmitting}
                        onClick={() => setRedirectUris((currentUris) => currentUris.filter((row) => row.id !== id))}
                      />
                    </li>
                  );
                })}
              </ul>
              {updateError?.field === "redirectUris" && updateError.index === undefined ? <p id="application-redirect-error" className="text-sm text-v2-danger">{updateError.message}</p> : null}
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="link"
                  disabled={redirectUris.length >= 5 || isSubmitting}
                  onClick={() => setRedirectUris((currentUris) => [...currentUris, { id: crypto.randomUUID(), value: "" }])}
                >
                  <PlusIcon className="size-4" aria-hidden="true" />
                  {t.addUri}
                </Button>
              </div>
            </fieldset>
            <ApplicationPermissionMatrix scopes={scopes} onChange={setScopes} error={updateError?.field === "scopes" ? updateError.message : undefined} />
            {updateError && !updateError.field ? <StatusNotice tone="danger">{updateError.message}</StatusNotice> : null}
            {actionData?.ok && actionData.intent === "update" ? <StatusNotice tone="success">{t.saved}</StatusNotice> : null}
            <div className="flex justify-end">
              <Button type="submit" variant="primary" disabled={!isDirty || isSubmitting}>
                {t.save}
              </Button>
            </div>
          </Form>
        </section>

        <section className="space-y-v2-group-gap" aria-label={t.deleteApplication}>
          <Button
            id="application-delete-trigger"
            type="button"
            variant="danger"
            disabled={isSubmitting || confirmDelete || confirmRotate}
            onClick={() => setConfirmDelete(true)}
          >
            {t.deleteApplication}
          </Button>
          {confirmDelete ? (
            <fieldset ref={deleteConfirmRef} tabIndex={-1} className="space-y-4 rounded-md bg-v2-inset p-4">
              <legend className="sr-only">{t.confirmDelete}</legend>
              <p className="break-keep text-sm">{t.deleteDescription}</p>
              {deleteError ? <StatusNotice tone="danger">{deleteError}</StatusNotice> : null}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="text" disabled={isSubmitting} onClick={cancelDelete}>
                  {t.cancel}
                </Button>
                <Form method="post">
                  <input type="hidden" name="intent" value="delete" />
                  <Button type="submit" variant="danger" disabled={isSubmitting}>
                    {isSubmitting ? t.deleting : t.remove}
                  </Button>
                </Form>
              </div>
            </fieldset>
          ) : null}
        </section>
      </div>
    </PageMain>
  );
}

