import type * as WithTimeoutModule from "~/lib/with-timeout";

type InflightWait = { cut: () => void };

let waits: InflightWait[] = [];

/**
 * Stands in for the rule of the Workers runtime that a promise settles only in the request that created it: once that
 * request ends, the runtime rejects the waits of the other requests with a plain `Error`, while the promise itself
 * stays pending. Use it as the factory of `jest.mock("~/lib/with-timeout", …)`. Only the waits on a shared cache read
 * can be cut; every other call goes to the real module.
 */
export function withCuttableInflightWaits(actual: typeof WithTimeoutModule): typeof WithTimeoutModule {
  return {
    ...actual,
    withTimeout: <T>(promise: Promise<T>, timeoutMs: number, label?: string) => {
      if (label !== "cache.inflight") return actual.withTimeout(promise, timeoutMs, label);
      const ended = new Promise<never>((_resolve, reject) => {
        waits.push({ cut: () => reject(new Error("the request that created this promise has ended")) });
      });
      return actual.withTimeout(Promise.race([promise, ended]), timeoutMs, label);
    },
  };
}

/** How many waits on a shared read have started since the last cut or reset. */
export const inflightWaitCount = () => waits.length;

/** Ends the request every wait so far depends on. */
export function cutInflightWaits() {
  const cut = waits;
  waits = [];
  for (const wait of cut) wait.cut();
}

export function resetInflightWaits() {
  waits = [];
}
