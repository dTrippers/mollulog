import { useEffect } from "react";
import type {
  ActionFunctionArgs,
  ClientActionFunctionArgs,
  LoaderFunctionArgs,
  MetaFunction,
  ShouldRevalidateFunction,
} from "react-router";
import {
  data,
  isRouteErrorResponse,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
  useRevalidator,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { PageAside, PageHeader, PageMain, PageStackedSummary, V2Page } from "~/components/v2/layout";
import { SaveToast } from "~/components/v2/primitives/SaveToast";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { discordConnectionStatusLabel, getDiscordNotificationNotice } from "~/domain/discord-notification-view";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { defineMessages } from "~/lib/messages";
import { sanitizeErrorForLogging } from "~/lib/privacy-scrub";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import {
  DiscordNotificationValidationError,
  DiscordSettingsUnavailableError,
  getDiscordNotificationState,
  parseDiscordNotificationSettingsForm,
  saveDiscordNotificationSettings,
  unlinkDiscordConnection,
} from "~/models/discord-notifications.server";
import { ENABLED_SETTING_KEYS, NotificationGroups } from "./notifications._components/NotificationGroups";
import { NotificationConnectionPanel } from "./notifications._components/NotificationConnectionPanel";
import { useNotificationAutosave } from "./notifications._components/useNotificationAutosave";

const messages = defineMessages({
  ko: {
    title: "알림 설정",
    description: "컨텐츠 일정을 잊지 않도록 알림으로 받아보세요",
    methodRequired: "알림 수단 등록 필요",
    nothingEnabled: "켜진 알림이 없어요",
    saveFailed: "알림 설정을 저장하지 못했어요.",
    unlinkFailed: "Discord 알림 연결을 해제하지 못했어요.",
    badRequest: "잘못된 요청이에요.",
  },
  en: {
    title: "Notification Settings",
    description: "Get notified so you don't miss anything on the content schedule.",
    methodRequired: "Set up a notification method",
    nothingEnabled: "No notifications are turned on",
    saveFailed: "Couldn't save your notification settings.",
    unlinkFailed: "Couldn't disconnect Discord notifications.",
    badRequest: "That request wasn't valid.",
  },
});

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${messages[language].title} | ${SITE_NAMES[language]}` }];
};

function requestLanguage(request: Request): SiteLanguage {
  return parseSiteAddress(new URL(request.url).pathname).language;
}

// The reasons a save is refused carry Korean messages, so the English page says its own for each kind.
function refusedSaveMessage(
  error: DiscordSettingsUnavailableError | DiscordNotificationValidationError,
  language: SiteLanguage,
): string {
  if (language === "ko") return error.message;
  if (error instanceof DiscordSettingsUnavailableError) return "Connect Discord before saving notification settings.";
  return error.message === "알림 시점은 1시간 전부터 24시간 전까지 선택할 수 있어요."
    ? "Choose a notification time from 1 to 24 hours before."
    : messages.en.saveFailed;
}

// The signed-in person's notification settings.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) return redirect("/unauthorized");

  const state = await getDiscordNotificationState(env, sensei.id, { ctx });
  const notice = getDiscordNotificationNotice(
    new URL(request.url).searchParams,
    state.connection?.status ?? null,
    requestLanguage(request),
  );
  return { state, notice };
};

type ActionData = {
  intent?: "save" | "discord-unlink";
  success?: boolean;
  savedAt?: string;
  error?: string;
  connectionUnavailable?: boolean;
};

export const action = async ({ request, context }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) return redirect("/unauthorized");

  const language = requestLanguage(request);
  const text = messages[language];
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "discord-unlink") {
    try {
      await unlinkDiscordConnection(env, sensei.id, { ctx });
      return redirect("/notifications?discord_notice=unlinked");
    } catch (error) {
      console.error("[notifications] failed to unlink Discord notification connection", sanitizeErrorForLogging(error));
      return data<ActionData>({ intent, error: text.unlinkFailed }, { status: 500 });
    }
  }

  if (intent !== "save") {
    return data<ActionData>({ error: text.badRequest }, { status: 400 });
  }

  try {
    const settings = parseDiscordNotificationSettingsForm(formData);
    await saveDiscordNotificationSettings(env, sensei.id, settings, { ctx });
    return data<ActionData>({ intent, success: true, savedAt: new Date().toISOString() });
  } catch (error) {
    const expectedError =
      error instanceof DiscordSettingsUnavailableError || error instanceof DiscordNotificationValidationError;
    if (!expectedError) {
      console.error("[notifications] failed to save Discord notification settings", sanitizeErrorForLogging(error));
    }
    return data<ActionData>(
      {
        intent,
        error: expectedError ? refusedSaveMessage(error, language) : text.saveFailed,
        ...(error instanceof DiscordSettingsUnavailableError ? { connectionUnavailable: true } : {}),
      },
      { status: expectedError ? 400 : 500 },
    );
  }
};

// A request that gets no answer at all (the device is offline) is answered here as the same failure data the server
// gives when it cannot save. Without it, the exception of the fetch replaces the whole screen with the error page, and
// the control would neither return to its saved value nor tell the user. A real answer that is an error response or a
// redirect (signed out, unlink) is not a lost connection and goes on as it was. The error status keeps React Router from
// reading the loaders of the other matched routes again: the root loader would fail offline as well.
export const clientAction = async ({ request, serverAction }: ClientActionFunctionArgs) => {
  const intent = await request
    .clone()
    .formData()
    .then((formData) => formData.get("intent"))
    .catch(() => null);
  try {
    return await serverAction();
  } catch (error) {
    if (error instanceof Response || isRouteErrorResponse(error)) throw error;
    const text = messages[requestLanguage(request)];
    return data<ActionData>(
      intent === "discord-unlink" ? { intent, error: text.unlinkFailed } : { intent: "save", error: text.saveFailed },
      { status: 503 },
    );
  }
};

// A failed answer changes nothing the loader reads, and reading it again while offline would fail the same way. There are
// two exceptions. A save refused because the connection is gone: the screen shows a connection that no longer exists, and
// React Router does not read the loader again after a 4xx answer by itself. And a save that fails while the redirect of an
// unlink is loading: React Router restarts that load with this answer, and skipping it would keep the old connection.
export const shouldRevalidate: ShouldRevalidateFunction = ({
  actionResult,
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}) => {
  const result = actionResult as ActionData | undefined;
  if (result?.connectionUnavailable) return true;
  if (!result?.error) return defaultShouldRevalidate;
  return result.intent === "save" && currentUrl.search !== nextUrl.search;
};

// Connection polling while Discord is verified.
const PENDING_POLL_MS = 3000;

export default function Notifications() {
  const { state, notice } = useLoaderData<typeof loader>();
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const language = useSiteLanguage();
  const text = messages[language];
  const status = state.connection?.status ?? null;
  const autosave = useNotificationAutosave(state.settings);
  const connectionIntent = navigation.state !== "idle" ? navigation.formData?.get("intent") : null;
  const connectionBusy = connectionIntent === "notification-connect" || connectionIntent === "discord-unlink";
  const unlinkError = actionData?.intent === "discord-unlink" ? actionData.error : undefined;

  useEffect(() => {
    if (status !== "pending") return;
    const intervalId = window.setInterval(() => {
      if (revalidator.state === "idle") revalidator.revalidate();
    }, PENDING_POLL_MS);
    return () => window.clearInterval(intervalId);
  }, [status, revalidator]);

  const active = status === "active";
  // The words beside the lock: the owner's text without a connection, the status itself while it is being checked or
  // failed.
  const unavailableReason = active
    ? null
    : status === null
      ? text.methodRequired
      : discordConnectionStatusLabel(status, language);
  const nothingEnabled = active && ENABLED_SETTING_KEYS.every((key) => !autosave.value[key]);
  const connectionPanel = (
    <NotificationConnectionPanel status={status} notice={notice} error={unlinkError} busy={connectionBusy} />
  );

  return (
    <V2Page width="reading">
      <PageHeader title={text.title} description={text.description} />
      <PageStackedSummary>{connectionPanel}</PageStackedSummary>
      <PageMain>
        <div className="flex flex-col gap-v2-block-gap">
          {nothingEnabled ? (
            <StatusNotice tone="neutral" boxed>
              {text.nothingEnabled}
            </StatusNotice>
          ) : null}
          <NotificationGroups
            settings={autosave.value}
            unavailableReason={unavailableReason}
            onChange={autosave.change}
          />
        </div>
      </PageMain>
      <PageAside>{connectionPanel}</PageAside>
      <SaveToast
        saving={autosave.saving}
        saved={autosave.savedNoticeVisible}
        failed={autosave.failed}
        onRetry={autosave.retry}
      />
    </V2Page>
  );
}
