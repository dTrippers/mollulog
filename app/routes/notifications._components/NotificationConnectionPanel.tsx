import { ArrowPathIcon, CheckCircleIcon, ExclamationTriangleIcon, XCircleIcon } from "@heroicons/react/16/solid";
import { useId } from "react";
import { FaDiscord } from "react-icons/fa6";
import { Form } from "react-router";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { DiscordConnectionStatus } from "~/db/postgres/schema";
import { type DiscordNotificationNotice, discordConnectionStatusLabel } from "~/domain/discord-notification-view";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";

const messages = defineMessages({
  ko: {
    unlinkConfirmation: "연결을 끊으면 모든 알림을 받을 수 없어요. 정말 연결을 끊을까요?",
    heading: "알림 수단",
    cancelConnection: "연결 취소",
    disconnect: "연결 해제",
    retry: "다시 시도",
    connect: "연결",
    messageLanguage: "",
  },
  en: {
    unlinkConfirmation: "If you disconnect, you won't receive any notifications. Do you want to disconnect?",
    heading: "Notification Method",
    cancelConnection: "Cancel connection",
    disconnect: "Disconnect",
    retry: "Try again",
    connect: "Connect",
    messageLanguage: "Discord messages are sent in Korean for now.",
  },
});

export const DISCORD_UNLINK_CONFIRMATION = messages.ko.unlinkConfirmation;

type NotificationConnectionPanelProps = {
  status: DiscordConnectionStatus | null;
  notice: DiscordNotificationNotice | null;
  error?: string;
  busy: boolean;
};

function StatusLine({ status }: { status: DiscordConnectionStatus | null }) {
  const label = discordConnectionStatusLabel(status, useSiteLanguage());
  const toneClassName =
    status === "active"
      ? "text-v2-success"
      : status === "failed"
        ? "text-v2-danger"
        : status === "pending"
          ? "text-v2-fg-secondary"
          : "text-v2-warning";
  // The icon and the words carry the status together; the color only supports them.
  return (
    <p className={cn("flex items-center gap-1.5 text-xs font-medium", toneClassName)}>
      {status === "pending" ? (
        <ArrowPathIcon className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      ) : status === "active" ? (
        <CheckCircleIcon className="size-4 shrink-0" aria-hidden="true" />
      ) : status === "failed" ? (
        <XCircleIcon className="size-4 shrink-0" aria-hidden="true" />
      ) : (
        <ExclamationTriangleIcon className="size-4 shrink-0" aria-hidden="true" />
      )}
      {label}
    </p>
  );
}

function ConnectionAction({ status, busy }: Pick<NotificationConnectionPanelProps, "status" | "busy">) {
  const text = messages[useSiteLanguage()];
  if (status === "pending" || status === "active") {
    return (
      <Form
        method="post"
        onSubmit={(event) => {
          if (status === "active" && !window.confirm(text.unlinkConfirmation)) event.preventDefault();
        }}
      >
        <input type="hidden" name="intent" value="discord-unlink" />
        <Button type="submit" variant={status === "active" ? "danger-subtle" : "secondary"} disabled={busy}>
          {status === "pending" ? text.cancelConnection : text.disconnect}
        </Button>
      </Form>
    );
  }
  return (
    <Form method="post" action="/auth/discord/notifications/connect">
      <input type="hidden" name="intent" value="notification-connect" />
      <Button type="submit" variant="primary" disabled={busy}>
        {status === "failed" ? text.retry : text.connect}
      </Button>
    </Form>
  );
}

// The panel is rendered twice, in the Aside and in the stacked summary; CSS hides one of them, so its ids come from
// useId and nothing in the hidden copy is read out.
export function NotificationConnectionPanel({ status, notice, error, busy }: NotificationConnectionPanelProps) {
  const headingId = useId();
  const text = messages[useSiteLanguage()];
  return (
    <section aria-labelledby={headingId} className="min-w-0 rounded-lg bg-v2-surface p-5">
      <h2 id={headingId} className="text-base font-semibold text-v2-fg">
        {text.heading}
      </h2>
      <div className="mt-5 space-y-v2-block-gap">
        {notice ? (
          <StatusNotice tone={notice.tone === "success" ? "success" : "danger"} boxed>
            {notice.text}
          </StatusNotice>
        ) : null}
        {error ? (
          <StatusNotice tone="danger" boxed>
            {error}
          </StatusNotice>
        ) : null}
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-v2-inset">
            <FaDiscord className="size-5" color="#5865F2" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-v2-fg">Discord</p>
            <StatusLine status={status} />
          </div>
          <div className="shrink-0">
            <ConnectionAction status={status} busy={busy} />
          </div>
        </div>
        {text.messageLanguage ? <p className="text-xs text-v2-fg-tertiary">{text.messageLanguage}</p> : null}
      </div>
    </section>
  );
}
