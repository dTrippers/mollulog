import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type BlockerFunction, useBlocker, useFetcher } from "react-router";
import type { DiscordNotificationSettingsInput } from "~/domain/discord-notifications";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { AutosaveQueue, type AutosaveSnapshot } from "./notification-autosave";

export type NotificationSaveResult = {
  intent?: string;
  success?: boolean;
  savedAt?: string;
  error?: string;
  // The save was refused because there is no active connection (it was removed elsewhere), so a retry cannot work.
  connectionUnavailable?: boolean;
};

const SAVED_NOTICE_MS = 1800;
// The longest a save may hold the user on the screen.
const LEAVE_HOLD_MS = 5000;

const SETTING_FIELDS = [
  "eventStartEnabled",
  "eventEndEnabled",
  "rewardExchangeEndEnabled",
  "recruitmentStartEnabled",
  "shopResetEnabled",
  "couponExpiryEnabled",
  "feedbackReplyEnabled",
  "eventOpinionReplyEnabled",
] as const satisfies readonly (keyof DiscordNotificationSettingsInput)[];

export function areNotificationSettingsEqual(a: DiscordNotificationSettingsInput, b: DiscordNotificationSettingsInput) {
  return a.leadHours === b.leadHours && SETTING_FIELDS.every((field) => a[field] === b[field]);
}

// The action reads a missing field as off, so every field is always sent.
export function notificationSettingsToForm(settings: DiscordNotificationSettingsInput): Record<string, string> {
  const form: Record<string, string> = { intent: "save", leadHours: String(settings.leadHours) };
  for (const field of SETTING_FIELDS) form[field] = String(settings[field]);
  return form;
}

function pickSettings(settings: DiscordNotificationSettingsInput): DiscordNotificationSettingsInput {
  return Object.fromEntries(
    [...SETTING_FIELDS, "leadHours"].map((key) => [key, settings[key as keyof typeof settings]]),
  ) as DiscordNotificationSettingsInput;
}

export type NotificationAutosave = AutosaveSnapshot<DiscordNotificationSettingsInput> & {
  // The "saved" notice, shown briefly after a save.
  savedNoticeVisible: boolean;
  change: (next: DiscordNotificationSettingsInput) => void;
  // Missing when there is nothing a retry could send.
  retry: (() => void) | undefined;
};

/** Saves the settings as they change. `server` is what the loader holds. */
export function useNotificationAutosave(server: DiscordNotificationSettingsInput): NotificationAutosave {
  const fetcher = useFetcher<NotificationSaveResult>();
  const submitRef = useRef(fetcher.submit);
  submitRef.current = fetcher.submit;
  const [queue] = useState(
    () =>
      new AutosaveQueue<DiscordNotificationSettingsInput>({
        initial: pickSettings(server),
        send: (value) => {
          // An explicit path, so a save that is sent while the screen is going away still goes to this route's action.
          void submitRef.current(notificationSettingsToForm(value), { method: "post", action: "/notifications" });
        },
        equals: areNotificationSettingsEqual,
        onSaved: () => trackGoogleAnalyticsEvent("notification_preference_saved"),
      }),
  );
  const snapshot = useSyncExternalStore(queue.subscribe, queue.getSnapshot, queue.getSnapshot);

  // The answer of the request that is running, once, when the fetcher has finished with it.
  const settledRef = useRef<unknown>(null);
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data || fetcher.data === settledRef.current) return;
    settledRef.current = fetcher.data;
    queue.settle(fetcher.data.success === true, { retry: fetcher.data.connectionUnavailable !== true });
  }, [fetcher.state, fetcher.data, queue]);

  // A new state of the server, such as the seeded settings after the connection became active.
  const serverKey = JSON.stringify(pickSettings(server));
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key stands for the server value
  useEffect(() => queue.adopt(pickSettings(server)), [serverKey, queue]);

  // A request that is running when the screen goes away is cancelled by React Router, and a change waiting behind it is
  // never sent. So leaving the screen waits until the queue is empty, which keeps the requests in order and ends with the
  // last state the user chose. If that last request fails, the user stays, with the failure shown.
  const blocker = useBlocker(
    useCallback<BlockerFunction>(
      ({ currentLocation, nextLocation }) =>
        queue.getSnapshot().saving && currentLocation.pathname !== nextLocation.pathname,
      [queue],
    ),
  );
  useEffect(() => {
    if (blocker.state !== "blocked" || snapshot.saving) return;
    if (snapshot.failed) blocker.reset();
    else blocker.proceed();
  }, [blocker, snapshot.saving, snapshot.failed]);
  // A request that never answers must not trap the user, so the leave goes on after a while without its answer.
  const blockerRef = useRef(blocker);
  blockerRef.current = blocker;
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    const timer = window.setTimeout(() => {
      if (blockerRef.current.state === "blocked") blockerRef.current.proceed();
    }, LEAVE_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [blocker.state]);
  // Closing the tab or reloading cannot be held, so the browser asks first while something is still on its way.
  useEffect(() => {
    if (!snapshot.saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [snapshot.saving]);

  const [savedNoticeVisible, setSavedNoticeVisible] = useState(false);
  useEffect(() => {
    if (!snapshot.saved) {
      setSavedNoticeVisible(false);
      return;
    }
    setSavedNoticeVisible(true);
    const timer = window.setTimeout(() => setSavedNoticeVisible(false), SAVED_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [snapshot.saved]);

  return {
    ...snapshot,
    savedNoticeVisible,
    change: (next) => queue.change(next),
    retry: snapshot.retryable ? () => queue.retry() : undefined,
  };
}
