import { Squares2X2Icon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, Form, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { Button } from "~/components/v2/primitives/Button";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { getUserScopeSummary } from "~/domain/mollulog-api-spec";
import { getApiScopeText } from "~/locales/api-scope-messages";
import { formatInstant } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import { sanitizeErrorForLogging } from "~/lib/privacy-scrub";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { disconnectOAuthGrant, getOAuthConnections, type OAuthConnection } from "~/models/mollulog-oauth";

const messages = defineMessages({
  ko: {
    title: "연결된 애플리케이션",
    back: "프로필 관리",
    loadError: "연결된 애플리케이션을 불러오지 못했어요.",
    empty: "연결된 애플리케이션이 없어요",
    connected: (date: string) => `${date} 연결`,
    lastUsed: (date: string) => `마지막 사용 ${date}`,
    neverUsed: "아직 사용하지 않음",
    disconnect: "연결 해제",
    confirmLegend: (app: string) => `${app} 연결 해제 확인`,
    // Follows the application's name.
    confirmNotice: "에서 내 데이터에 더 이상 접근할 수 없어요.",
    cancel: "취소",
    disconnecting: "해제 중...",
    confirm: "해제",
    badRequest: "요청을 확인할 수 없어요.",
    notFound: "연결된 애플리케이션을 찾지 못했어요.",
    noConnection: "해제할 수 있는 연결을 찾지 못했어요.",
    failed: "연결을 해제하지 못했어요. 잠시 후 다시 시도해주세요.",
  },
  en: {
    title: "Connected Applications",
    back: "Edit Profile",
    loadError: "Couldn't load your connected applications.",
    empty: "No connected applications",
    connected: (date: string) => `Connected ${date}`,
    lastUsed: (date: string) => `Last used ${date}`,
    neverUsed: "Not used yet",
    disconnect: "Disconnect",
    confirmLegend: (app: string) => `Confirm disconnecting ${app}`,
    confirmNotice: " will no longer be able to access your data.",
    cancel: "Cancel",
    disconnecting: "Disconnecting...",
    confirm: "Disconnect",
    badRequest: "That request wasn't valid.",
    notFound: "Couldn't find the connected application.",
    noConnection: "Couldn't find a connection to disconnect.",
    failed: "Couldn't disconnect. Please try again in a moment.",
  },
});

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${messages[language].title} | ${SITE_NAMES[language]}` }];
};

const privateHeaders = { "Cache-Control": "private, no-store" };
export const headers: HeadersFunction = ({ parentHeaders }) => {
  const responseHeaders = new Headers(parentHeaders);
  responseHeaders.set("Cache-Control", privateHeaders["Cache-Control"]);
  return responseHeaders;
};

type ConnectionView = Omit<OAuthConnection, "connectedAt" | "lastUsedAt"> & {
  connectedAt: string;
  lastUsedAt: string | null;
};

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) return redirect("/unauthorized", { headers: privateHeaders });

  try {
    const connections = await getOAuthConnections(env, sensei.id, { ctx });
    return data({ connections: connections.map(toConnectionView), loadError: false }, { headers: privateHeaders });
  } catch (error) {
    console.error("[edit/connected-apps] failed to load OAuth connections", sanitizeErrorForLogging(error));
    return data({ connections: [] as ConnectionView[], loadError: true }, { headers: privateHeaders });
  }
}

type ConnectedAppsActionData = { error?: string };

export async function action({ context, request }: ActionFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) return redirect("/unauthorized", { headers: privateHeaders });

  const text = messages[parseSiteAddress(new URL(request.url).pathname).language];
  const form = await request.formData();
  if (form.get("intent") !== "disconnect") {
    return data<ConnectedAppsActionData>({ error: text.badRequest }, { status: 400, headers: privateHeaders });
  }
  const grantId = Number(form.get("grantId"));
  if (!Number.isSafeInteger(grantId) || grantId <= 0) {
    return data<ConnectedAppsActionData>({ error: text.notFound }, { status: 400, headers: privateHeaders });
  }

  try {
    const disconnected = await disconnectOAuthGrant(env, sensei.id, grantId, { ctx });
    if (!disconnected) {
      return data<ConnectedAppsActionData>({ error: text.noConnection }, { status: 404, headers: privateHeaders });
    }
    return redirect("/edit/connected-apps", { headers: privateHeaders });
  } catch (error) {
    console.error("[edit/connected-apps] failed to disconnect OAuth connection", sanitizeErrorForLogging(error));
    return data<ConnectedAppsActionData>({ error: text.failed }, { status: 500, headers: privateHeaders });
  }
}

function toConnectionView(connection: OAuthConnection): ConnectionView {
  return {
    ...connection,
    connectedAt: connection.connectedAt.toISOString(),
    lastUsedAt: connection.lastUsedAt?.toISOString() ?? null,
  };
}

export default function ConnectedApps() {
  const { connections, loadError } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const text = messages[useSiteLanguage()];

  return (
    <V2Page width="wide">
      <PageHeader title={text.title} back={{ title: text.back, to: "/edit" }} />
      <PageMain>
        <div className="@container space-y-v2-group-gap">
          {loadError ? (
            <StatusNotice tone="danger">{text.loadError}</StatusNotice>
          ) : connections.length === 0 ? (
            <section className="flex flex-col items-center justify-center gap-3 rounded-lg bg-v2-surface px-v2-block-p py-8 text-center">
              <Squares2X2Icon aria-hidden="true" className="size-8 text-v2-fg-tertiary" />
              <h2 className="text-base font-semibold">{text.empty}</h2>
            </section>
          ) : (
            <>
              {actionData?.error ? <StatusNotice tone="danger">{actionData.error}</StatusNotice> : null}
              <ul className="overflow-hidden rounded-lg bg-v2-surface">
                {connections.map((connection) => (
                  <ConnectedAppRow key={connection.id} connection={connection} />
                ))}
              </ul>
            </>
          )}
        </div>
      </PageMain>
    </V2Page>
  );
}

function ConnectedAppRow({ connection }: { connection: ConnectionView }) {
  const triggerId = `connected-app-disconnect-${connection.id}`;
  const displayTimeZone = useDisplayTimeZone();
  const confirmationRef = useRef<HTMLFieldSetElement>(null);
  const restoreTriggerFocusRef = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const language = useSiteLanguage();
  const text = messages[language];
  const userScopeSummary = getUserScopeSummary(connection.scopes, getApiScopeText(language).userLabel);

  useEffect(() => {
    if (confirming) {
      confirmationRef.current?.focus();
    } else if (restoreTriggerFocusRef.current) {
      document.getElementById(triggerId)?.focus();
      restoreTriggerFocusRef.current = false;
    }
  }, [confirming, triggerId]);

  function cancelConfirmation() {
    restoreTriggerFocusRef.current = true;
    setConfirming(false);
  }

  return (
    <li className="p-v2-block-p">
      <article className="min-w-0">
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
          <Squares2X2Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-v2-fg-tertiary" />
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="break-words text-base font-semibold">
              <ForeignText>{connection.applicationName}</ForeignText>
            </h2>
            <p className="break-words text-sm text-v2-fg-secondary">{userScopeSummary}</p>
            <p className="break-words text-xs text-v2-fg-tertiary tabular-nums">
              {text.connected(formatInstant(connection.connectedAt, { timeZone: displayTimeZone }))} ·{" "}
              {connection.lastUsedAt
                ? text.lastUsed(formatInstant(connection.lastUsedAt, { timeZone: displayTimeZone }))
                : text.neverUsed}
            </p>
          </div>
          <Button
            id={triggerId}
            type="button"
            size="sm"
            variant="danger"
            disabled={isSubmitting || confirming}
            onClick={() => setConfirming(true)}
          >
            <span className="sr-only">
              <ForeignText>{connection.applicationName}</ForeignText>{" "}
            </span>
            {text.disconnect}
          </Button>
        </div>
        {confirming ? (
          <fieldset
            ref={confirmationRef}
            tabIndex={-1}
            className="mt-v2-group-gap space-y-4 rounded-md bg-v2-inset p-4"
          >
            <legend className="sr-only">
              <ForeignText>{text.confirmLegend(connection.applicationName)}</ForeignText>
            </legend>
            <p className="break-keep text-sm">
              <ForeignText>{connection.applicationName}</ForeignText>
              {text.confirmNotice}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="text" disabled={isSubmitting} onClick={cancelConfirmation}>
                {text.cancel}
              </Button>
              <Form method="post">
                <input type="hidden" name="intent" value="disconnect" />
                <input type="hidden" name="grantId" value={connection.id} />
                <Button type="submit" variant="danger" disabled={isSubmitting}>
                  {isSubmitting ? text.disconnecting : text.confirm}
                </Button>
              </Form>
            </div>
          </fieldset>
        ) : null}
      </article>
    </li>
  );
}
