import type { AnyVariables, OperationResult, TypedDocumentNode } from "urql";
import { createClient, fetchExchange } from "urql";
import { baqlAuthorizationHeaders } from "~/lib/baql/api-key";
import { getIoWatchdogContext, watchIo } from "~/lib/io-watchdog";
import { RUNTIME_TIMEOUTS } from "~/lib/runtime-timeouts";
import { isTimeoutError, TimeoutError } from "~/lib/with-timeout";

const BAQL_TIMEOUT_MS = RUNTIME_TIMEOUTS.baql.query;

// The Worker's `BAQL_API_KEY` secret, handed over by each Worker entry module (`workers/app.ts`, `workers/cron.ts`)
// when it loads. This module is also reachable from browser code, so it must not read the Worker env itself.
let configuredApiKey: { value: string | undefined } | null = null;

/** Sets the `BAQL_API_KEY` value every BAQL request sends; an empty or missing value sends requests without a key. */
export function configureBaqlApiKey(value: string | undefined): void {
  configuredApiKey = { value };
}

function authHeaders(): Record<string, string> {
  if (configuredApiKey === null) throw new Error("The BAQL API key was not configured by the Worker entry module.");
  return baqlAuthorizationHeaders(configuredApiKey.value);
}

export async function runQuery<Data = unknown, Variables extends AnyVariables = AnyVariables>(
  query: TypedDocumentNode<Data, Variables>,
  variables: Variables,
): Promise<OperationResult<Data, Variables>> {
  const url = import.meta.env?.VITE_BAQL_URL || "https://api.baql.net/graphql";
  const operation = getOperationName(query);
  const context = {
    operation,
    variableKeys: Object.keys(variables ?? {}).sort(),
    url,
  };
  const headers = authHeaders();
  const controller = new AbortController();
  const client = createClient({
    url,
    exchanges: [fetchExchange],
    fetchOptions: () => ({ signal: controller.signal, headers }),
    preferGetMethod: false,
  });
  let timeoutError: TimeoutError | null = null;
  const queryPromise = client.query<Data, Variables>(query, variables).toPromise();
  const timeout = new Promise<never>((_resolve, reject) => {
    const timer = setTimeout(() => {
      timeoutError = new TimeoutError("baql.query", BAQL_TIMEOUT_MS);
      controller.abort();
      reject(timeoutError);
    }, BAQL_TIMEOUT_MS);

    queryPromise.then(
      () => clearTimeout(timer),
      () => clearTimeout(timer),
    );
  });

  try {
    return await watchIo("baql.query", Promise.race([queryPromise, timeout]), context);
  } catch (error) {
    if (timeoutError) {
      console.error(
        "[io-watchdog] timeout",
        getIoWatchdogContext({ label: "baql.query", timeoutMs: BAQL_TIMEOUT_MS, ...context }),
      );
      throw timeoutError;
    }

    if (isTimeoutError(error)) {
      console.error(
        "[io-watchdog] timeout",
        getIoWatchdogContext({ label: "baql.query", timeoutMs: BAQL_TIMEOUT_MS, ...context }),
      );
    }
    throw error;
  }
}

function getOperationName<Data, Variables extends AnyVariables>(query: TypedDocumentNode<Data, Variables>) {
  const definitions =
    (query as unknown as { definitions?: readonly { kind?: string; name?: { value?: string } }[] }).definitions ?? [];
  return definitions.find((definition) => definition.kind === "OperationDefinition")?.name?.value ?? "anonymous";
}
