import { ChevronDownIcon, KeyIcon } from "@heroicons/react/24/outline";
import { useEffect, useId, useRef, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, Form, Link, redirect, useActionData, useLoaderData, useNavigation, useRevalidator } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { type CopyStatus, CopyStatusMessage, CopyTextButton } from "~/components/v2/features/developers/CopyTextButton";
import { PageMain } from "~/components/v2/layout/PageMain";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { Button } from "~/components/v2/primitives/Button";
import { ForeignText, foreignTextLang } from "~/components/v2/primitives/ForeignText";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { type ApiFieldError, ApiInputError } from "~/domain/mollulog-api";
import {
  API_SELECTABLE_SCOPES,
  type ApiScope,
  getDeveloperScopeLabels,
  normalizeApiScopes,
} from "~/domain/mollulog-api-spec";
import { getApiScopeText } from "~/locales/api-scope-messages";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { sanitizeErrorForLogging } from "~/lib/privacy-scrub";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { messages as apiKeyActionMessages } from "~/messages/developers/api-key-action";
import { messages as apiKeyMessages } from "~/messages/developers/api-key";
import {
  createPersonalApiKey,
  getPersonalApiKeys,
  type PersonalApiKey,
  revokePersonalApiKey,
  updatePersonalApiKey,
} from "~/models/mollulog-api";
import { ApplicationPermissionMatrix } from "./developers._components/ApplicationPermissionMatrix";
import { formatKeyExpiryRemaining } from "./developers._components/api-key-expiry";

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${apiKeyMessages[language].pageTitle} | ${SITE_NAMES[language]}` }];
};

const privateHeaders = { "Cache-Control": "private, no-store" };
export const headers: HeadersFunction = ({ parentHeaders }) => {
  const responseHeaders = new Headers(parentHeaders);
  responseHeaders.set("Cache-Control", privateHeaders["Cache-Control"]);
  return responseHeaders;
};

type PersonalApiKeyView = Omit<PersonalApiKey, "createdAt" | "expiresAt" | "lastUsedAt" | "revokedAt"> & {
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};

// The signed-in person's own API keys.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) return redirect("/unauthorized", { headers: privateHeaders });

  try {
    const keys = await getPersonalApiKeys(env, sensei.id, { ctx });
    return data(
      {
        keys: keys.map(toPersonalApiKeyView),
        loadError: false,
        loadedAt: Date.now(),
      },
      { headers: privateHeaders },
    );
  } catch (error) {
    console.error("[developers/keys] failed to load personal API keys", sanitizeErrorForLogging(error));
    return data(
      { keys: [] as PersonalApiKeyView[], loadError: true, loadedAt: Date.now() },
      { headers: privateHeaders },
    );
  }
}

type KeyActionData =
  | {
      ok: true;
      intent: "issue";
      token: string;
    }
  | { ok: true; intent: "revoke"; keyName: string }
  | { ok: true; intent: "update"; keyUid: string }
  | { ok: false; intent: "issue" | "revoke"; message: string; fields?: ApiFieldError[] }
  | { ok: false; intent: "update"; keyUid: string | null; message: string; fields?: ApiFieldError[] };

export async function action({ context, request }: ActionFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) return redirect("/unauthorized", { headers: privateHeaders });

  const language = parseSiteAddress(new URL(request.url).pathname).language;
  const m = apiKeyActionMessages[language];
  const form = await request.formData();
  const intent = form.get("intent");
  if (intent === "issue") {
    const name = form.get("name");
    if (typeof name !== "string") {
      return data<KeyActionData>(
        { ok: false, intent, message: m.nameRequired },
        { status: 400, headers: privateHeaders },
      );
    }

    try {
      const issued = await createPersonalApiKey(
        env,
        sensei.id,
        {
          name,
          scopes: form.getAll("scope").filter((value): value is string => typeof value === "string") as ApiScope[],
        },
        { ctx },
      );
      return data<KeyActionData>(
        {
          ok: true,
          intent,
          token: issued.token,
        },
        { status: 201, headers: privateHeaders },
      );
    } catch (error) {
      if (error instanceof ApiInputError) {
        return data<KeyActionData>(
          { ok: false, intent, ...inputErrorText(error, language) },
          { status: 400, headers: privateHeaders },
        );
      }
      console.error("[developers/keys] failed to issue personal API key", sanitizeErrorForLogging(error));
      return data<KeyActionData>(
        { ok: false, intent, message: m.issueFailed },
        { status: 500, headers: privateHeaders },
      );
    }
  }

  if (intent === "update") {
    const uid = form.get("keyUid");
    const name = form.get("name");
    const baseName = form.get("baseName");
    if (typeof uid !== "string" || uid.length === 0) {
      return data<KeyActionData>(
        { ok: false, intent, keyUid: null, message: m.updateTargetMissing },
        { status: 400, headers: privateHeaders },
      );
    }
    if (typeof name !== "string") {
      return data<KeyActionData>(
        { ok: false, intent, keyUid: uid, message: m.nameRequired },
        { status: 400, headers: privateHeaders },
      );
    }
    try {
      const updated = await updatePersonalApiKey(
        env,
        sensei.id,
        uid,
        {
          name,
          scopes: formScopes(form, "scope"),
          baseName: typeof baseName === "string" ? baseName : "",
          baseScopes: formScopes(form, "baseScope"),
        },
        { ctx },
      );
      if (!updated) {
        return data<KeyActionData>(
          { ok: false, intent, keyUid: uid, message: m.updateNotFound },
          { status: 404, headers: privateHeaders },
        );
      }
      return data<KeyActionData>({ ok: true, intent, keyUid: uid }, { headers: privateHeaders });
    } catch (error) {
      if (error instanceof ApiInputError) {
        return data<KeyActionData>(
          { ok: false, intent, keyUid: uid, ...inputErrorText(error, language) },
          { status: 400, headers: privateHeaders },
        );
      }
      console.error("[developers/keys] failed to update personal API key", sanitizeErrorForLogging(error));
      return data<KeyActionData>(
        { ok: false, intent, keyUid: uid, message: m.updateFailed },
        { status: 500, headers: privateHeaders },
      );
    }
  }

  if (intent === "revoke") {
    const uid = form.get("keyUid");
    if (typeof uid !== "string" || uid.length === 0) {
      return data<KeyActionData>(
        { ok: false, intent, message: m.revokeTargetMissing },
        { status: 400, headers: privateHeaders },
      );
    }
    const keyName = form.get("keyName");
    try {
      const revoked = await revokePersonalApiKey(env, sensei.id, uid, { ctx });
      if (!revoked) {
        return data<KeyActionData>(
          { ok: false, intent, message: m.revokeNotFound },
          { status: 404, headers: privateHeaders },
        );
      }
      return data<KeyActionData>(
        { ok: true, intent, keyName: typeof keyName === "string" ? keyName : "" },
        { headers: privateHeaders },
      );
    } catch (error) {
      console.error("[developers/keys] failed to revoke personal API key", sanitizeErrorForLogging(error));
      return data<KeyActionData>(
        { ok: false, intent, message: m.revokeFailed },
        { status: 500, headers: privateHeaders },
      );
    }
  }

  return data<KeyActionData>(
    { ok: false, intent: "issue", message: m.unknownRequest },
    { status: 400, headers: privateHeaders },
  );
}

/** What the screen says about refused input. The key model writes it in Korean, for the two fields it checks. */
function inputErrorText(error: ApiInputError, language: SiteLanguage): { message: string; fields: ApiFieldError[] } {
  if (language === "ko") return { message: error.message, fields: error.fields };
  const m = apiKeyActionMessages[language];
  const messageFor = (field: string | undefined) =>
    field === "name" ? m.nameLength : field === "scopes" ? m.scopeRequired : m.invalidInput;
  return {
    message: messageFor(error.fields[0]?.field),
    fields: error.fields.map(({ field }) => ({ field, message: messageFor(field) })),
  };
}

function formScopes(form: FormData, field: string): ApiScope[] {
  return form.getAll(field).filter((value): value is string => typeof value === "string") as ApiScope[];
}

function toPersonalApiKeyView(key: PersonalApiKey): PersonalApiKeyView {
  return {
    ...key,
    createdAt: key.createdAt.toISOString(),
    expiresAt: key.expiresAt.toISOString(),
    lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
    revokedAt: key.revokedAt?.toISOString() ?? null,
  };
}

const DEFAULT_KEY_SCOPES: ApiScope[] = ["account:read"];

export default function DevelopersKeys() {
  const { keys, loadError, loadedAt } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const language = useSiteLanguage();
  // Japanese has no space between the parts of a sentence.
  const space = language === "ja" ? null : " ";
  const t = apiKeyMessages[language];
  const [isIssueOpen, setIsIssueOpen] = useState(false);
  const [isRevealVisible, setIsRevealVisible] = useState(true);
  const [issueResponseDismissed, setIssueResponseDismissed] = useState(false);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<ApiScope[]>(DEFAULT_KEY_SCOPES);
  const [confirmingUid, setConfirmingUid] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [updateResponseDismissed, setUpdateResponseDismissed] = useState(false);
  const [now, setNow] = useState(loadedAt);
  const isSubmitting = navigation.state === "submitting";

  useEffect(() => {
    setNow(loadedAt);
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [loadedAt]);

  useEffect(() => {
    if (actionData?.ok && actionData.intent === "issue") {
      setIsRevealVisible(true);
      setIsIssueOpen(false);
      setIssueResponseDismissed(false);
      setName("");
      setScopes(DEFAULT_KEY_SCOPES);
    } else if (actionData && actionData.intent === "issue") {
      setIssueResponseDismissed(false);
      setIsIssueOpen(true);
    } else if (actionData?.ok && actionData.intent === "update") {
      setEditingUid(null);
    } else if (actionData && actionData.intent === "update") {
      setUpdateResponseDismissed(false);
    }
  }, [actionData]);

  const activeKeys = keys.filter((key) => key.revokedAt === null && new Date(key.expiresAt).getTime() > now);
  const inactiveKeys = keys.filter((key) => !activeKeys.includes(key));
  const reveal = actionData?.ok && actionData.intent === "issue" && isRevealVisible ? actionData : null;
  const issueError =
    actionData && !actionData.ok && actionData.intent === "issue" && !issueResponseDismissed ? actionData : null;
  const nameError = issueError?.fields?.find((field) => field.field === "name")?.message;
  const scopeError = issueError?.fields?.find((field) => field.field === "scopes")?.message;
  const hasFieldErrors = Boolean(issueError?.fields?.length);
  const updateError =
    actionData && !actionData.ok && actionData.intent === "update" && !updateResponseDismissed ? actionData : null;
  // A failure for a key whose form is no longer open (for example, it expired meanwhile) shows above the list.
  const isUpdateErrorInForm =
    updateError !== null &&
    updateError.keyUid === editingUid &&
    activeKeys.some((key) => key.uid === updateError.keyUid);

  function startEditing(uid: string) {
    setConfirmingUid(null);
    setUpdateResponseDismissed(true);
    setEditingUid(uid);
  }

  function cancelEditing() {
    setUpdateResponseDismissed(true);
    setEditingUid(null);
  }

  function resetIssueForm() {
    setName("");
    setScopes(DEFAULT_KEY_SCOPES);
    setIssueResponseDismissed(true);
    setIsIssueOpen(false);
  }

  return (
    <PageMain>
      <div className="@container space-y-v2-block-gap">
        <header className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold">{t.heading}</h2>
          <Button
            variant="primary"
            className="disabled:bg-v2-inset"
            disabled={isSubmitting || isIssueOpen || Boolean(reveal)}
            onClick={() => {
              setIsRevealVisible(false);
              setIssueResponseDismissed(true);
              setIsIssueOpen(true);
            }}
          >
            {t.newKey}
          </Button>
        </header>

        {isIssueOpen ? (
          <section aria-labelledby="api-key-issue-title" className="rounded-lg bg-v2-surface p-v2-block-p">
            <h3 id="api-key-issue-title" className="text-base font-semibold">
              {t.newKey}
            </h3>
            <Form
              method="post"
              className="mt-v2-group-gap space-y-v2-group-gap"
              onSubmit={() => setIssueResponseDismissed(false)}
            >
              <input type="hidden" name="intent" value="issue" />
              <div>
                <label htmlFor="api-key-name" className="block text-sm font-medium">
                  {t.name}
                </label>
                <input
                  id="api-key-name"
                  name="name"
                  type="text"
                  maxLength={80}
                  required
                  value={name}
                  placeholder={t.namePlaceholder}
                  autoComplete="off"
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? "api-key-name-error" : undefined}
                  onChange={(event) => setName(event.currentTarget.value)}
                  className="mt-2 min-h-v2-input-min w-full max-w-md rounded-md border border-v2-control-border bg-v2-surface px-3 text-sm text-v2-fg placeholder:text-v2-fg-tertiary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
                />
                {nameError ? (
                  <p id="api-key-name-error" className="mt-1 text-sm font-medium text-v2-danger">
                    {nameError}
                  </p>
                ) : null}
              </div>
              <ApplicationPermissionMatrix scopes={scopes} onChange={setScopes} error={scopeError} idPrefix="api-key" />
              <p className="text-sm text-v2-fg-secondary">
                {t.validityBefore}
                {space}
                <strong className="font-semibold text-v2-fg">{t.validityPeriod}</strong>
                {space}
                {t.validityAfter}
              </p>
              {issueError && !hasFieldErrors ? (
                <StatusNotice tone="danger">
                  <span className="font-semibold">{t.issueFailed}</span> {issueError.message}
                </StatusNotice>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="text" onClick={resetIssueForm} disabled={isSubmitting}>
                  {t.cancel}
                </Button>
                <Button type="submit" variant="primary" className="min-w-24" disabled={isSubmitting}>
                  {isSubmitting ? t.issuing : t.issue}
                </Button>
              </div>
            </Form>
          </section>
        ) : reveal ? (
          <section aria-labelledby="api-key-reveal-title" className="rounded-lg bg-v2-surface p-v2-block-p">
            <h3 id="api-key-reveal-title" className="text-base font-semibold">
              {t.issuedTitle}
            </h3>
            <div className="mt-v2-group-gap space-y-v2-group-gap">
              <StatusNotice tone="warning">
                <span className="block font-semibold">{t.onlyNow}</span>
              </StatusNotice>
              <RevealedTokenField key={reveal.token} token={reveal.token} />
              <footer className="flex flex-wrap items-center justify-end gap-4">
                <Link
                  to="/developers/docs"
                  className="text-sm font-medium text-v2-link underline underline-offset-4 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
                  {...getV2LinkTransitionProps("crossfade")}
                >
                  {t.viewDocs}
                </Link>
                <Button type="button" variant="secondary" onClick={() => setIsRevealVisible(false)}>
                  {t.done}
                </Button>
              </footer>
            </div>
          </section>
        ) : null}

        {actionData?.ok && actionData.intent === "revoke" ? (
          <StatusNotice tone="success">
            <span className="font-semibold">{t.revoked}</span>{" "}
            {actionData.keyName ? <ForeignText>{t.revokedNamed({ name: actionData.keyName })}</ForeignText> : t.revokedUnnamed}
          </StatusNotice>
        ) : null}

        {actionData?.ok && actionData.intent === "update" ? (
          <StatusNotice tone="success">{t.saved}</StatusNotice>
        ) : null}

        {updateError && !isUpdateErrorInForm ? (
          <StatusNotice tone="danger">
            <span className="font-semibold">{t.updateFailed}</span> {updateError.message}
          </StatusNotice>
        ) : null}

        {actionData && !actionData.ok && actionData.intent === "revoke" ? (
          <StatusNotice tone="danger">
            <span className="font-semibold">{t.revokeFailed}</span> {actionData.message}
          </StatusNotice>
        ) : null}

        {loadError ? (
          <section className="space-y-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p">
            <StatusNotice tone="danger">
              <span className="font-semibold">{t.loadFailed}</span>
            </StatusNotice>
            <Button
              type="button"
              variant="secondary"
              disabled={revalidator.state !== "idle"}
              onClick={() => revalidator.revalidate()}
            >
              {revalidator.state === "idle" ? t.reload : t.loading}
            </Button>
          </section>
        ) : (
          <>
            {activeKeys.length === 0 ? (
              <section className="flex flex-col items-center gap-3 rounded-lg bg-v2-surface px-v2-block-p py-8 text-center">
                <KeyIcon className="size-8 text-v2-fg-tertiary" aria-hidden="true" />
                <h3 className="font-semibold">{t.emptyTitle}</h3>
                <p className="max-w-prose text-sm text-v2-fg-secondary">{t.emptyDescription}</p>
              </section>
            ) : (
              <ul className="space-y-4" aria-label={t.activeList}>
                {activeKeys.map((key) => (
                  <KeyRow
                    key={key.uid}
                    keyRecord={key}
                    now={now}
                    confirming={confirmingUid === key.uid}
                    editing={editingUid === key.uid}
                    editDisabled={Boolean(reveal)}
                    updateError={isUpdateErrorInForm && updateError?.keyUid === key.uid ? updateError : null}
                    isSubmitting={isSubmitting}
                    onConfirm={() => {
                      setEditingUid(null);
                      setConfirmingUid(key.uid);
                    }}
                    onCancel={() => setConfirmingUid(null)}
                    onEdit={() => startEditing(key.uid)}
                    onCancelEdit={cancelEditing}
                    onSubmitEdit={() => setUpdateResponseDismissed(false)}
                  />
                ))}
              </ul>
            )}

            {inactiveKeys.length > 0 ? (
              <details className="group rounded-lg bg-v2-surface">
                <summary className="flex min-h-v2-row-min cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-v2-block-p py-v2-row-y font-semibold hover:bg-v2-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition">
                  <span>{t.inactiveSummary({ count: inactiveKeys.length })}</span>
                  <ChevronDownIcon
                    className="size-4 shrink-0 text-v2-fg-tertiary motion-safe:transition-transform motion-safe:duration-v2-base motion-safe:ease-v2-standard group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <ul className="space-y-4 px-v2-block-p pb-v2-block-p" aria-label={t.inactiveList}>
                  {inactiveKeys.map((key) => (
                    <KeyRow
                      key={key.uid}
                      keyRecord={key}
                      now={now}
                      confirming={false}
                      editing={false}
                      updateError={null}
                      isSubmitting={isSubmitting}
                      onConfirm={() => {}}
                      onCancel={() => {}}
                      onEdit={() => {}}
                      onCancelEdit={() => {}}
                      onSubmitEdit={() => {}}
                    />
                  ))}
                </ul>
              </details>
            ) : null}
          </>
        )}
      </div>
    </PageMain>
  );
}

// Returns focus to a card's trigger after its panel closes, unless the person already moved focus elsewhere (for
// example, to another card's panel).
function focusIfLost(id: string) {
  const active = document.activeElement;
  if (active === null || active === document.body) document.getElementById(id)?.focus();
}

type KeyUpdateError = { message: string; fields?: ApiFieldError[] };

function KeyRow({
  keyRecord,
  now,
  confirming,
  editing,
  editDisabled = false,
  updateError,
  isSubmitting,
  onConfirm,
  onCancel,
  onEdit,
  onCancelEdit,
  onSubmitEdit,
}: {
  keyRecord: PersonalApiKeyView;
  now: number;
  confirming: boolean;
  editing: boolean;
  /** While a newly issued token is shown, editing would replace that response and hide the token. */
  editDisabled?: boolean;
  updateError: KeyUpdateError | null;
  isSubmitting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSubmitEdit: () => void;
}) {
  const language = useSiteLanguage();
  const t = apiKeyMessages[language];
  const triggerId = useId();
  const editTriggerId = useId();
  const confirmationRef = useRef<HTMLFieldSetElement>(null);
  const wasConfirming = useRef(false);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (confirming) confirmationRef.current?.focus();
    else if (wasConfirming.current) focusIfLost(triggerId);
    wasConfirming.current = confirming;
  }, [confirming, triggerId]);
  useEffect(() => {
    if (!editing && wasEditing.current) focusIfLost(editTriggerId);
    wasEditing.current = editing;
  }, [editing, editTriggerId]);

  const isActive = keyRecord.revokedAt === null && new Date(keyRecord.expiresAt).getTime() > now;
  const scopeLabels = getDeveloperScopeLabels(keyRecord.scopes, getApiScopeText(language).names);
  const status = keyRecord.revokedAt ? t.statusRevoked : isActive ? t.statusActive : t.statusExpired;
  const lastUsedTime = keyRecord.lastUsedAt
    ? new Intl.DateTimeFormat("ko-KR", {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        timeZone: "Asia/Seoul",
      }).format(new Date(keyRecord.lastUsedAt))
    : null;

  if (editing && isActive) {
    return (
      <li>
        <KeyEditForm
          keyRecord={keyRecord}
          error={updateError}
          isSubmitting={isSubmitting}
          onCancel={onCancelEdit}
          onSubmit={onSubmitEdit}
        />
      </li>
    );
  }

  return (
    <li>
      <article className="space-y-5 rounded-lg bg-v2-surface p-v2-block-p">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-v2-media-gap">
            <KeyIcon
              className={
                isActive ? "mt-0.5 size-5 shrink-0 text-v2-fg-secondary" : "mt-0.5 size-5 shrink-0 text-v2-fg-tertiary"
              }
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-2">
              <h3 className={isActive ? "break-words font-semibold" : "break-words font-semibold text-v2-fg-tertiary"}>
                <ForeignText>{keyRecord.name}</ForeignText>
              </h3>
              <ul className="flex flex-wrap gap-1.5" aria-label={t.permissionList}>
                {scopeLabels.map((label) => (
                  <li key={label} className="rounded-md bg-v2-inset px-2.5 py-1 text-xs font-medium">
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <span
            className={
              isActive
                ? "shrink-0 rounded-full bg-v2-success-subtle px-2.5 py-1 text-xs font-medium text-v2-success"
                : "shrink-0 rounded-full bg-v2-inset px-2.5 py-1 text-xs font-medium text-v2-fg-secondary"
            }
          >
            {status}
          </span>
        </div>
        <dl className="grid grid-cols-2 gap-4 text-sm @xl:grid-cols-3">
          <div className="space-y-1">
            <dt className="text-xs text-v2-fg-tertiary">{t.issuedOn}</dt>
            <dd className="tabular-nums">{formatDate(keyRecord.createdAt)}</dd>
          </div>
          <div className="space-y-1">
            <dt className="text-xs text-v2-fg-tertiary">{keyRecord.revokedAt ? t.revokedOn : t.expiresOn}</dt>
            <dd className="flex flex-wrap items-baseline gap-x-1 tabular-nums">
              <span>{formatDate(keyRecord.revokedAt ?? keyRecord.expiresAt)}</span>
              {isActive ? (
                <span className="text-xs text-v2-fg-secondary">
                  ({formatKeyExpiryRemaining(keyRecord.expiresAt, now, language)})
                </span>
              ) : null}
            </dd>
          </div>
          <div className="col-span-2 space-y-1 @xl:col-span-1">
            <dt className="text-xs text-v2-fg-tertiary">{t.lastUsed}</dt>
            <dd className="tabular-nums">
              {keyRecord.lastUsedAt && lastUsedTime
                ? t.lastUsedAt({ date: formatDate(keyRecord.lastUsedAt), time: lastUsedTime })
                : t.neverUsed}
            </dd>
          </div>
        </dl>
        <footer className="flex flex-wrap items-center justify-end gap-4">
          <Link
            to="/data-history?filter=api"
            className="whitespace-nowrap text-sm font-medium text-v2-link underline underline-offset-4 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
            {...getV2LinkTransitionProps("crossfade")}
          >
            {t.history}
          </Link>
          {isActive ? (
            <Button
              id={editTriggerId}
              type="button"
              disabled={isSubmitting || confirming || editDisabled}
              onClick={onEdit}
            >
              <KeyActionLabel action={t.edit} keyName={keyRecord.name} />
            </Button>
          ) : null}
          {isActive ? (
            <Button
              id={triggerId}
              type="button"
              variant="danger"
              disabled={isSubmitting || confirming}
              onClick={onConfirm}
            >
              <KeyActionLabel action={t.remove} keyName={keyRecord.name} />
            </Button>
          ) : null}
        </footer>
        {confirming ? (
          <fieldset ref={confirmationRef} tabIndex={-1} className="space-y-4 rounded-md bg-v2-inset p-4">
            <legend className="sr-only">
              <ForeignText>{t.confirmLegend({ name: keyRecord.name })}</ForeignText>
            </legend>
            <p className="break-keep text-sm">{t.confirmDescription}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="text" onClick={onCancel} disabled={isSubmitting}>
                {t.cancel}
              </Button>
              <Form method="post">
                <input type="hidden" name="intent" value="revoke" />
                <input type="hidden" name="keyUid" value={keyRecord.uid} />
                <input type="hidden" name="keyName" value={keyRecord.name} />
                <Button type="submit" variant="danger" disabled={isSubmitting}>
                  <KeyActionLabel action={isSubmitting ? t.removing : t.confirmRemove} keyName={keyRecord.name} />
                </Button>
              </Form>
            </div>
          </fieldset>
        ) : null}
      </article>
    </li>
  );
}

/**
 * A button's visible text with the key it acts on named for screen readers: before the text in Korean and Japanese, after
 * it in English, as each language orders the two.
 */
function KeyActionLabel({ action, keyName }: { action: string; keyName: string }) {
  const language = useSiteLanguage();
  const { keyContext } = apiKeyMessages[language];
  if (language !== "en") {
    return (
      <>
        <span className="sr-only">
          <ForeignText>{keyName}</ForeignText>
          {` ${keyContext} `}
        </span>
        {action}
      </>
    );
  }
  return (
    <>
      {action}
      <span className="sr-only">
        {` ${keyContext} `}
        <ForeignText>{keyName}</ForeignText>
      </span>
    </>
  );
}

function KeyEditForm({
  keyRecord,
  error,
  isSubmitting,
  onCancel,
  onSubmit,
}: {
  keyRecord: PersonalApiKeyView;
  error: KeyUpdateError | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const language = useSiteLanguage();
  const t = apiKeyMessages[language];
  const idPrefix = `api-key-edit-${keyRecord.uid}`;
  const titleId = `${idPrefix}-title`;
  const nameInputId = `${idPrefix}-name`;
  const nameErrorId = `${idPrefix}-name-error`;
  const [name, setName] = useState(keyRecord.name);
  const [scopes, setScopes] = useState<ApiScope[]>(keyRecord.scopes);
  const nameInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  const nameError = error?.fields?.find((field) => field.field === "name")?.message;
  const scopeError = error?.fields?.find((field) => field.field === "scopes")?.message;
  const hasFieldErrors = Boolean(error?.fields?.length);
  // The values the form started from, captured once so a list reload does not move them. The matrix offers only
  // selectable scopes; legacy scopes the key holds are kept by the server.
  const [baseName] = useState(keyRecord.name);
  const [baseScopes] = useState(() =>
    normalizeApiScopes(keyRecord.scopes).filter((scope) => API_SELECTABLE_SCOPES.includes(scope)),
  );
  const isDirty =
    name.trim() !== baseName ||
    normalizeApiScopes(scopes)
      .filter((scope) => API_SELECTABLE_SCOPES.includes(scope))
      .join() !== baseScopes.join();

  return (
    <section aria-labelledby={titleId} className="rounded-lg bg-v2-surface p-v2-block-p">
      <h3 id={titleId} className="text-base font-semibold">
        {t.editTitle}
      </h3>
      <Form method="post" className="mt-v2-group-gap space-y-v2-group-gap" onSubmit={onSubmit}>
        <input type="hidden" name="intent" value="update" />
        <input type="hidden" name="keyUid" value={keyRecord.uid} />
        {/* The values the form started from: the server writes only the fields changed from them. */}
        <input type="hidden" name="baseName" value={baseName} />
        {baseScopes.map((scope) => (
          <input key={scope} type="hidden" name="baseScope" value={scope} />
        ))}
        <div>
          <label htmlFor={nameInputId} className="block text-sm font-medium">
            {t.name}
          </label>
          <input
            ref={nameInputRef}
            id={nameInputId}
            name="name"
            type="text"
            maxLength={80}
            required
            value={name}
            lang={foreignTextLang(name, language)}
            placeholder={t.namePlaceholder}
            autoComplete="off"
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? nameErrorId : undefined}
            onChange={(event) => setName(event.currentTarget.value)}
            className="mt-2 min-h-v2-input-min w-full max-w-md rounded-md border border-v2-control-border bg-v2-surface px-3 text-sm text-v2-fg placeholder:text-v2-fg-tertiary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
          />
          {nameError ? (
            <p id={nameErrorId} className="mt-1 text-sm font-medium text-v2-danger">
              {nameError}
            </p>
          ) : null}
        </div>
        <ApplicationPermissionMatrix scopes={scopes} onChange={setScopes} error={scopeError} idPrefix={idPrefix} />
        {error && !hasFieldErrors ? (
          <StatusNotice tone="danger">
            <span className="font-semibold">{t.updateFailed}</span> {error.message}
          </StatusNotice>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="text" onClick={onCancel} disabled={isSubmitting}>
            {t.cancel}
          </Button>
          <Button type="submit" variant="primary" className="min-w-24" disabled={!isDirty || isSubmitting}>
            {isSubmitting ? t.saving : t.save}
          </Button>
        </div>
      </Form>
    </section>
  );
}

function RevealedTokenField({ token }: { token: string }) {
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const t = apiKeyMessages[useSiteLanguage()];

  return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[14rem] flex-1">
          <label htmlFor="revealed-api-key" className="mb-2 block text-sm font-medium">
            {t.tokenLabel}
          </label>
          <input
            id="revealed-api-key"
            type="text"
            value={token}
            readOnly
            autoComplete="off"
            onFocus={(event) => event.currentTarget.select()}
            className="min-h-v2-input-min w-full rounded-md border border-v2-control-border bg-v2-surface px-3 font-mono text-xs text-v2-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
          />
        </div>
        <CopyTextButton
          value={token}
          variant="text"
          buttonVariant="secondary"
          accessibleContext={t.tokenLabel}
          onStatusChange={setCopyStatus}
        />
      </div>
      <CopyStatusMessage status={copyStatus} />
    </div>
  );
}

function formatDate(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Seoul",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}/${part("month")}/${part("day")}`;
}
