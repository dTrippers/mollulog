// Autosave for the notification settings. Every change shows at once, and one request is in flight at a time. A change
// made while a request is running waits and goes out afterwards as one request with the latest state. Requests never
// overlap, so the stored settings are always the last state the user chose, whichever order the server would answer in.
// When a request fails, the screen returns to the last saved state and keeps the latest state the user chose for a
// retry. A failed request whose answer was lost may still have been stored, so when the user has gone back to the saved
// state by then, that state is sent once more, in order, to make the stored settings end as the user chose.

export type AutosaveSnapshot<T> = {
  // What the screen shows.
  value: T;
  saving: boolean;
  // A save just succeeded and nothing has changed since.
  saved: boolean;
  failed: boolean;
  // A retry has something to send. False when the server refused the save, which a second try would not change.
  retryable: boolean;
};

export type AutosaveQueueOptions<T> = {
  initial: T;
  // Starts one request for `value`. The answer comes back through `settle`.
  send: (value: T) => void;
  equals: (a: T, b: T) => boolean;
  // Runs once for each request that succeeded.
  onSaved?: (value: T) => void;
};

export class AutosaveQueue<T> {
  private readonly send: (value: T) => void;
  private readonly equals: (a: T, b: T) => boolean;
  private readonly onSaved?: (value: T) => void;
  private readonly listeners = new Set<() => void>();
  private savedValue: T;
  private draft: T;
  private inFlight: T | null = null;
  private failure: { retryValue: T | null } | null = null;
  private reasserting = false;
  private justSaved = false;
  private snapshot: AutosaveSnapshot<T>;

  constructor({ initial, send, equals, onSaved }: AutosaveQueueOptions<T>) {
    this.send = send;
    this.equals = equals;
    this.onSaved = onSaved;
    this.savedValue = initial;
    this.draft = initial;
    this.snapshot = this.buildSnapshot();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): AutosaveSnapshot<T> => this.snapshot;

  /** The user chose `next`. */
  change(next: T): void {
    this.draft = next;
    this.failure = null;
    this.justSaved = false;
    if (this.inFlight === null && !this.equals(next, this.savedValue)) this.start(next);
    this.publish();
  }

  /**
   * The request that `send` started has finished. `retry: false` says the server refused it, so nothing was stored and
   * a second try would be refused again.
   */
  settle(ok: boolean, { retry = true }: { retry?: boolean } = {}): void {
    const sent = this.inFlight;
    if (sent === null) return;
    this.inFlight = null;
    const reasserted = this.reasserting;
    this.reasserting = false;
    if (!ok) {
      const latest = this.draft;
      this.draft = this.savedValue;
      this.justSaved = false;
      if (!retry) {
        this.failure = { retryValue: null };
      } else if (!this.equals(latest, this.savedValue)) {
        this.failure = { retryValue: latest };
      } else if (!reasserted && !this.equals(sent, this.savedValue)) {
        // The user went back to the saved state while the request ran, but its answer was lost, so the server may hold
        // the state that was sent. Send the saved state again, so that the stored settings are what the user chose.
        this.reasserting = true;
        this.start(this.savedValue);
      } else {
        this.failure = { retryValue: this.savedValue };
      }
      this.publish();
      return;
    }
    this.savedValue = sent;
    if (!reasserted) this.onSaved?.(sent);
    if (this.equals(this.draft, this.savedValue)) {
      this.justSaved = true;
    } else {
      this.start(this.draft);
    }
    this.publish();
  }

  /** Tries the latest state the user chose again. */
  retry(): void {
    const retryValue = this.failure?.retryValue ?? null;
    if (retryValue === null || this.inFlight !== null) return;
    this.draft = retryValue;
    this.failure = null;
    this.justSaved = false;
    // Sending the saved state again is not a change of the user's, whether or not the server had stored the failed one.
    this.reasserting = this.equals(retryValue, this.savedValue);
    this.start(retryValue);
    this.publish();
  }

  /** Takes the state the server holds, unless a change of the user's own is still on its way. */
  adopt(server: T): void {
    if (this.inFlight !== null || !this.equals(this.draft, this.savedValue)) return;
    if (this.equals(server, this.savedValue)) return;
    this.savedValue = server;
    this.draft = server;
    this.failure = null;
    this.justSaved = false;
    this.publish();
  }

  private start(value: T): void {
    this.inFlight = value;
    this.send(value);
  }

  private buildSnapshot(): AutosaveSnapshot<T> {
    return {
      value: this.draft,
      saving: this.inFlight !== null,
      saved: this.justSaved,
      failed: this.failure !== null,
      retryable: this.failure?.retryValue != null,
    };
  }

  private publish(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) listener();
  }
}
