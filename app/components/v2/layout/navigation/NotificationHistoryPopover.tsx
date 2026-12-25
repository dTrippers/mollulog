import { BellAlertIcon, Cog6ToothIcon } from "@heroicons/react/24/outline";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { Button } from "~/components/v2/primitives/Button";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { NotificationHistoryItem, NotificationHistoryResponse } from "~/domain/notification-history";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../styles";

type NotificationHistoryPopoverProps = {
  placement: "desktop" | "rail" | "mobile";
  unreadCount: number;
  onUnreadCountChange?: (count: number) => void;
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
};

type PopoverPosition = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
};

type ReadResponse = {
  ok: true;
  unreadCount: number;
};

const messages = defineMessages({
  ko: {
    title: "알림",
    settings: "알림 설정",
    loadFailed: "알림을 불러오지 못했어요",
    readFailed: "읽음 처리하지 못했어요",
    openLabel: (unreadCount: number) => `알림, 읽지 않은 알림 ${unreadCount}개, 열기`,
    closeLabel: (unreadCount: number) => `알림, 읽지 않은 알림 ${unreadCount}개, 닫기`,
    retry: "다시 시도",
    empty: "도착한 알림이 없어요",
    list: "최근 알림",
    loadedCount: (count: number) => `최근 알림 ${count}개를 불러왔어요`,
    loading: "알림 불러오는 중",
    unread: "읽지 않음",
  },
  en: {
    title: "Notifications",
    settings: "Notification Settings",
    loadFailed: "Couldn't load notifications",
    readFailed: "Couldn't mark notifications as read",
    openLabel: (unreadCount: number) => `Open notifications (${unreadCount} unread)`,
    closeLabel: (unreadCount: number) => `Close notifications (${unreadCount} unread)`,
    retry: "Try again",
    empty: "No notifications yet",
    list: "Recent notifications",
    loadedCount: (count: number) => (count === 1 ? "Loaded 1 notification" : `Loaded ${count} notifications`),
    loading: "Loading notifications",
    unread: "Unread",
  },
});

export function shouldCloseNotificationPopoverOnFocusOut(
  root: Pick<Node, "contains">,
  relatedTarget: EventTarget | null,
): boolean {
  return relatedTarget === null || !root.contains(relatedTarget as Node);
}

export default function NotificationHistoryPopover({
  placement,
  unreadCount,
  onUnreadCountChange,
  isOpen: controlledIsOpen,
  onOpenChange,
}: NotificationHistoryPopoverProps) {
  const t = messages[useSiteLanguage()];
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const requestIdRef = useRef(0);
  const [uncontrolledIsOpen, setUncontrolledIsOpen] = useState(false);
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const [notifications, setNotifications] = useState<NotificationHistoryItem[]>([]);
  const [loadState, setLoadState] = useState<"idle" | "loading" | "loaded" | "error">("idle");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const location = useLocation();
  const popoverId = `notification-history-${useId().replaceAll(":", "")}`;
  const isOpen = controlledIsOpen ?? uncontrolledIsOpen;
  const locationKey = `${location.pathname}\n${location.search}\n${location.hash}`;
  const previousLocationKeyRef = useRef(locationKey);

  const setIsOpen = useCallback(
    (nextIsOpen: boolean) => {
      if (controlledIsOpen === undefined) {
        setUncontrolledIsOpen(nextIsOpen);
      }
      onOpenChange?.(nextIsOpen);
    },
    [controlledIsOpen, onOpenChange],
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === "undefined") {
      return;
    }

    const rect = trigger.getBoundingClientRect();
    const viewportPadding = 12;
    const width = Math.min(352, Math.max(0, window.innerWidth - viewportPadding * 2));
    const maxLeft = Math.max(viewportPadding, window.innerWidth - width - viewportPadding);
    const left =
      placement === "mobile"
        ? maxLeft
        : placement === "rail"
          ? Math.min(maxLeft, Math.max(viewportPadding, rect.right + 8))
          : Math.min(maxLeft, Math.max(viewportPadding, rect.left));
    const top =
      placement === "rail"
        ? Math.min(
            Math.max(viewportPadding, window.innerHeight - 420 - viewportPadding),
            Math.max(viewportPadding, rect.top),
          )
        : Math.max(viewportPadding, rect.bottom + 8);

    setPosition({
      top,
      left,
      width,
      maxHeight: Math.min(420, Math.max(0, window.innerHeight - top - viewportPadding)),
    });
  }, [placement]);

  useEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
    };
    const closeOnFocusOut = (event: FocusEvent) => {
      const root = rootRef.current;
      if (!root?.contains(event.target as Node)) {
        return;
      }
      if (shouldCloseNotificationPopoverOnFocusOut(root, event.relatedTarget)) {
        setIsOpen(false);
      }
    };

    window.addEventListener("mousedown", closeOnOutsideClick);
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("focusout", closeOnFocusOut);
    return () => {
      window.removeEventListener("mousedown", closeOnOutsideClick);
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("focusout", closeOnFocusOut);
    };
  }, [isOpen, setIsOpen]);

  const markSnapshotRead = useCallback(
    async (watermark: string, requestId: number) => {
      try {
        const response = await fetch("/api/notifications", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ intent: "mark-read", watermark }),
        });
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok || !isReadResponse(body)) {
          throw new Error(t.readFailed);
        }

        if (requestIdRef.current === requestId) {
          onUnreadCountChange?.(body.unreadCount);
        }
      } catch {
        if (requestIdRef.current === requestId) {
          setReadError(t.readFailed);
        }
      }
    },
    [onUnreadCountChange, t],
  );

  const loadNotifications = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoadState("loading");
    setLoadError(null);
    setReadError(null);
    setNotifications([]);

    try {
      const response = await fetch("/api/notifications", { credentials: "same-origin" });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || !isNotificationHistoryResponse(body)) {
        throw new Error(t.loadFailed);
      }

      if (requestIdRef.current !== requestId) {
        return;
      }
      setNotifications(body.notifications);
      setLoadState("loaded");

      if (body.snapshotMaxDeliveredAt) {
        void markSnapshotRead(body.snapshotMaxDeliveredAt, requestId);
      }
    } catch {
      if (requestIdRef.current !== requestId) {
        return;
      }
      setLoadState("error");
      setLoadError(t.loadFailed);
    }
  }, [markSnapshotRead, t]);

  useEffect(() => {
    if (isOpen) {
      void loadNotifications();
    }
  }, [isOpen, loadNotifications]);

  useEffect(() => {
    if (previousLocationKeyRef.current !== locationKey) {
      previousLocationKeyRef.current = locationKey;
      setIsOpen(false);
    }
  }, [locationKey, setIsOpen]);

  const triggerLabel = isOpen ? t.closeLabel(unreadCount) : t.openLabel(unreadCount);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          "relative inline-flex items-center justify-center rounded-md text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
          placement === "rail" ? "size-11 bg-transparent" : "size-9 bg-transparent",
          v2FocusRing,
        )}
        onClick={() => setIsOpen(!isOpen)}
        aria-label={triggerLabel}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-controls={isOpen ? popoverId : undefined}
      >
        <BellAlertIcon
          className={placement === "desktop" ? "size-[18px]" : "size-5"}
          strokeWidth={placement === "desktop" ? 1.75 : 2}
          aria-hidden="true"
        />
        {unreadCount > 0 ? (
          <span
            className="absolute -top-1 -right-1 min-w-4 rounded-full bg-v2-unread px-1 text-[10px] font-bold leading-4 text-v2-on-unread"
            aria-hidden="true"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <div
          id={popoverId}
          role="dialog"
          aria-label={t.title}
          className={cn(
            "fixed z-layer-navigation-menu flex flex-col overflow-hidden rounded-lg bg-v2-popover-surface shadow-v2-popover backdrop-blur-md",
            position ? "opacity-100" : "pointer-events-none opacity-0",
          )}
          style={
            position
              ? {
                  top: position.top,
                  left: position.left,
                  width: position.width,
                  maxHeight: position.maxHeight,
                }
              : undefined
          }
        >
          <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-3">
            <h2 className="text-base font-semibold text-v2-fg">{t.title}</h2>
            <Link
              to="/notifications"
              aria-label={t.settings}
              className={cn(
                "inline-flex size-9 shrink-0 items-center justify-center rounded-md text-v2-fg-tertiary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
                v2FocusRing,
              )}
              onClick={() => setIsOpen(false)}
            >
              <Cog6ToothIcon className="size-5" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>

          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {loadState === "loading" ? <NotificationHistoryLoading /> : null}
            {loadState === "error" ? (
              <StatusNotice
                tone="danger"
                className="m-3 items-center"
                action={
                  <Button size="sm" variant="text" onClick={() => void loadNotifications()}>
                    {t.retry}
                  </Button>
                }
              >
                {loadError ?? t.loadFailed}
              </StatusNotice>
            ) : null}
            {loadState === "loaded" && notifications.length === 0 ? (
              <p className="px-2 py-8 text-center text-sm text-v2-fg-secondary">{t.empty}</p>
            ) : null}
            {loadState === "loaded" && notifications.length > 0 ? (
              <ul className="space-y-1" aria-label={t.list}>
                {notifications.map((notification) => (
                  <NotificationHistoryRow
                    key={notification.uid}
                    notification={notification}
                    onAction={() => setIsOpen(false)}
                  />
                ))}
              </ul>
            ) : null}
            {readError ? (
              <StatusNotice tone="warning" className="px-2 py-2 text-xs">
                {readError}
              </StatusNotice>
            ) : null}
          </div>
        </div>
      ) : null}
      <span className="sr-only" role="status" aria-live="polite">
        {loadState === "loaded" ? t.loadedCount(notifications.length) : ""}
      </span>
    </div>
  );
}

function NotificationHistoryLoading() {
  const t = messages[useSiteLanguage()];
  return (
    <div className="space-y-v2-list-gap" role="status" aria-label={t.loading}>
      {["first", "second", "third", "fourth"].map((key) => (
        <div key={key} className="rounded-md px-3 py-3" aria-hidden="true">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-12" />
          </div>
          <Skeleton className="mt-2 h-3 w-full" />
          <Skeleton className="mt-1 h-3 w-2/3" />
        </div>
      ))}
    </div>
  );
}

function NotificationHistoryRow({
  notification,
  onAction,
}: {
  notification: NotificationHistoryItem;
  onAction: () => void;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <li className="rounded-md px-3 py-3 text-sm text-v2-fg">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          {notification.isUnread ? (
            <span className="size-1.5 shrink-0 rounded-full bg-v2-unread" aria-hidden="true" />
          ) : null}
          <span className={cn("truncate", notification.isUnread ? "font-semibold" : "font-medium")}>
            {notification.typeLabel}
          </span>
          {notification.isUnread ? <span className="sr-only">{t.unread}</span> : null}
        </div>
        <time
          dateTime={notification.deliveredAt}
          className="shrink-0 text-xs text-v2-fg-tertiary"
          title={notification.deliveredAt}
        >
          {notification.relativeTime}
        </time>
      </div>

      {notification.message.state === "available" ? (
        <p className="mt-2 whitespace-pre-line break-words text-v2-fg-secondary leading-relaxed">
          {notification.message.text}
        </p>
      ) : (
        <p className="mt-2 text-sm text-v2-fg-secondary">{notification.message.text}</p>
      )}

      {notification.action?.state === "available" ? (
        <Link
          to={notification.action.to}
          className={cn(
            "mt-2 inline-flex text-sm font-medium text-v2-link underline decoration-v2-link underline-offset-4",
            v2FocusRing,
          )}
          onClick={onAction}
        >
          {notification.action.label}
        </Link>
      ) : notification.action?.state === "unavailable" ? (
        <p className="mt-2 text-xs text-v2-fg-tertiary">{notification.action.text}</p>
      ) : null}
    </li>
  );
}

function isNotificationHistoryResponse(value: unknown): value is NotificationHistoryResponse {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const response = value as Partial<NotificationHistoryResponse>;
  return (
    Array.isArray(response.notifications) &&
    (response.snapshotMaxDeliveredAt === null || typeof response.snapshotMaxDeliveredAt === "string")
  );
}

function isReadResponse(value: unknown): value is ReadResponse {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const response = value as Partial<ReadResponse>;
  return (
    response.ok === true &&
    typeof response.unreadCount === "number" &&
    Number.isSafeInteger(response.unreadCount) &&
    response.unreadCount >= 0
  );
}
