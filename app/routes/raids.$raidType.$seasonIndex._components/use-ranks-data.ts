import { useEffect, useState } from "react";

export type RanksDataState<T> =
  | { status: "loading"; data: T | null }
  | { status: "ready"; data: T }
  | { status: "error"; data: null; message: string };

// Reads Ranks API data in the browser for the given key. The previous data stays while the next key loads, so a filter
// change dims the screen instead of emptying it. A null key reads nothing. `initialData` is what the first render shows,
// for a crawler's document, which runs no effects.
export function useRanksData<T>(
  key: string | null,
  load: () => Promise<T>,
  initialData: T | null = null,
): RanksDataState<T> {
  const [state, setState] = useState<RanksDataState<T>>(
    initialData === null ? { status: "loading", data: null } : { status: "ready", data: initialData },
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: The key names everything `load` reads.
  useEffect(() => {
    if (key === null) {
      return;
    }
    let cancelled = false;
    setState((previous) => ({ status: "loading", data: previous.data }));
    load().then(
      (data) => {
        if (!cancelled) setState({ status: "ready", data });
      },
      (error: unknown) => {
        if (!cancelled) {
          setState({ status: "error", data: null, message: error instanceof Error ? error.message : String(error) });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key]);

  return state;
}
