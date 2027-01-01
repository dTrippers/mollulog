import type { ActionFunctionArgs } from "react-router";
import { data } from "react-router";
import { getLogger } from "~/lib/observability.server";
import { isAuthorizedOcrMachineRequest } from "~/lib/ocr-machine-auth.server";

// What the extraction worker's routes share: the worker's bearer token, a JSON body read by `parse`, and the answer.

export class InvalidWorkerBodyError extends Error {}

export type WorkerBody = Record<string, unknown>;

export function requiredString(body: WorkerBody, key: string): string {
  const value = body[key];
  if (typeof value !== "string" || value.length === 0) throw new InvalidWorkerBodyError(`Invalid ${key}.`);
  return value;
}

export async function handleWorkerRequest<Input>(
  { context, request, params }: ActionFunctionArgs,
  route: string,
  parse: (body: WorkerBody, params: ActionFunctionArgs["params"]) => Input,
  run: (env: Env, input: Input, ctx: ExecutionContext) => Promise<Response | ReturnType<typeof data>>,
) {
  if (request.method !== "POST") return data({ error: "Method not allowed" }, { status: 405 });
  const { env, ctx } = context.cloudflare;
  if (!(await isAuthorizedOcrMachineRequest(request, env))) return data({ error: "Unauthorized" }, { status: 401 });
  const logger = getLogger(env, ctx, { route });

  let input: Input;
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new InvalidWorkerBodyError("The body is not an object.");
    }
    input = parse(body as WorkerBody, params);
  } catch (error) {
    logger.warn("Invalid timeline extraction worker request", {
      error: error instanceof Error ? error.message : String(error),
    });
    return data({ error: "Invalid request" }, { status: 400 });
  }

  try {
    return await run(env, input, ctx);
  } catch (error) {
    logger.error("Timeline extraction worker request failed", error);
    return data({ error: "Request failed" }, { status: 500 });
  }
}

/** The answer of a write that needs the worker's lease. */
export function leaseAnswer(written: boolean) {
  return written ? data({}) : data({ error: "Lease lost" }, { status: 409 });
}
