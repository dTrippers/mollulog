// Structured-output requests to Claude for raid video collection, sent through the Message Batches API (half the
// price of single calls; a batch usually ends within an hour, at most a day). Raw fetch through ~/lib/anthropic.server,
// as in app/models/recruitment-opinion-classifier.server.ts.

import type { RaidVideoAnthropicUsage } from "~/domain/raid-video";
import {
  type AnthropicEnv,
  anthropicBindingErrorCode,
  anthropicFetch,
  hasAnthropicCredentials,
} from "~/lib/anthropic.server";

export const RAID_VIDEO_MODEL = "claude-haiku-5-5";

const ANTHROPIC_ORIGIN = "https://api.anthropic.com";
const ANTHROPIC_BATCHES_URL = `${ANTHROPIC_ORIGIN}/v1/messages/batches`;
const ANTHROPIC_TIMEOUT_MS = 20_000;
/** The Message Batches API's custom_id pattern. */
const CUSTOM_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const BATCH_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export class RaidVideoAnthropicError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function requireAnthropicCredentials(env: AnthropicEnv): void {
  if (!hasAnthropicCredentials(env)) {
    throw new RaidVideoAnthropicError("Anthropic credentials are required for raid video collection");
  }
}

/** Reads the JSON object a structured-output response carries; any incomplete or unexpected response throws. */
export function parseStructuredResponse(response: unknown, label: string): Record<string, unknown> {
  if (isRecord(response) && response.stop_reason === "max_tokens") {
    throw new RaidVideoAnthropicError(`Anthropic ${label} output limit exceeded`);
  }
  if (isRecord(response) && response.stop_reason === "refusal") {
    throw new RaidVideoAnthropicError(`Anthropic refused ${label}`);
  }
  if (!isRecord(response) || response.stop_reason !== "end_turn") {
    throw new RaidVideoAnthropicError(`Anthropic returned an incomplete ${label}`);
  }
  if (response.model !== RAID_VIDEO_MODEL || !Array.isArray(response.content)) {
    throw new RaidVideoAnthropicError(`Anthropic returned an unexpected ${label} response`);
  }
  const text: string[] = [];
  for (const block of response.content) {
    if (!isRecord(block)) throw new RaidVideoAnthropicError(`Anthropic returned an invalid ${label} content block`);
    if (block.type === "text" && typeof block.text === "string") text.push(block.text);
    else if (block.type !== "thinking" && block.type !== "redacted_thinking") {
      throw new RaidVideoAnthropicError(`Anthropic returned an unexpected ${label} content block`);
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.join(""));
  } catch {
    throw new RaidVideoAnthropicError(`Anthropic returned invalid ${label} JSON`);
  }
  if (!isRecord(parsed)) {
    throw new RaidVideoAnthropicError(`Anthropic returned an unexpected ${label} shape`);
  }
  return parsed;
}

export type StructuredOutputRequest = {
  system: string;
  content: string;
  schema: Record<string, unknown>;
  maxTokens: number;
};

/** The Messages API body of one structured-output request, as a batch request's `params`. */
export function structuredOutputParams({ system, content, schema, maxTokens }: StructuredOutputRequest) {
  return {
    model: RAID_VIDEO_MODEL,
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content }],
    thinking: { type: "adaptive" },
    output_config: { effort: "low", format: { type: "json_schema", schema } },
  };
}

/** Token usage of one message, as counts to add to a run's totals. */
export function messageUsage(message: unknown): RaidVideoAnthropicUsage {
  const usage = isRecord(message) && isRecord(message.usage) ? message.usage : {};
  const tokens = (key: string) => (typeof usage[key] === "number" ? (usage[key] as number) : 0);
  return {
    requests: 1,
    inputTokens: tokens("input_tokens"),
    outputTokens: tokens("output_tokens"),
    cacheReadInputTokens: tokens("cache_read_input_tokens"),
    cacheCreationInputTokens: tokens("cache_creation_input_tokens"),
  };
}

export function addUsage(total: RaidVideoAnthropicUsage, more: RaidVideoAnthropicUsage): RaidVideoAnthropicUsage {
  return {
    requests: total.requests + more.requests,
    inputTokens: total.inputTokens + more.inputTokens,
    outputTokens: total.outputTokens + more.outputTokens,
    cacheReadInputTokens: total.cacheReadInputTokens + more.cacheReadInputTokens,
    cacheCreationInputTokens: total.cacheCreationInputTokens + more.cacheCreationInputTokens,
  };
}

export function emptyUsage(): RaidVideoAnthropicUsage {
  return { requests: 0, inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 };
}

async function requestAnthropic(
  env: AnthropicEnv,
  url: string,
  label: string,
  init: { method: "GET" | "POST"; body?: string },
): Promise<Response> {
  requireAnthropicCredentials(env);
  let response: Response;
  try {
    response = await anthropicFetch(env, url, {
      method: init.method,
      headers: init.body ? { "content-type": "application/json" } : {},
      signal: AbortSignal.timeout(ANTHROPIC_TIMEOUT_MS),
      body: init.body,
    });
  } catch (error) {
    const reason = anthropicBindingErrorCode(error) ?? (error instanceof Error ? error.name : "error");
    throw new RaidVideoAnthropicError(`Anthropic ${label} failed: ${reason}`);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new RaidVideoAnthropicError(`Anthropic ${label} returned HTTP ${response.status}`);
  }
  return response;
}

export type MessageBatchStatus = {
  id: string;
  processingStatus: "in_progress" | "canceling" | "ended";
  resultsUrl: string | null;
};

function parseBatchStatus(body: unknown, label: string): MessageBatchStatus {
  if (
    !isRecord(body) ||
    typeof body.id !== "string" ||
    !BATCH_ID_PATTERN.test(body.id) ||
    (body.processing_status !== "in_progress" &&
      body.processing_status !== "canceling" &&
      body.processing_status !== "ended")
  ) {
    throw new RaidVideoAnthropicError(`Anthropic ${label} returned an unexpected body`);
  }
  return {
    id: body.id,
    processingStatus: body.processing_status,
    resultsUrl: typeof body.results_url === "string" ? body.results_url : null,
  };
}

export type MessageBatchRequest = { customId: string; params: ReturnType<typeof structuredOutputParams> };

export async function createMessageBatch(
  env: AnthropicEnv,
  requests: MessageBatchRequest[],
): Promise<MessageBatchStatus> {
  if (requests.length === 0) throw new Error("createMessageBatch needs at least one request");
  for (const request of requests) {
    if (!CUSTOM_ID_PATTERN.test(request.customId)) throw new Error(`Invalid batch custom_id ${request.customId}`);
  }
  const response = await requestAnthropic(env, ANTHROPIC_BATCHES_URL, "batch create", {
    method: "POST",
    body: JSON.stringify({
      requests: requests.map((request) => ({ custom_id: request.customId, params: request.params })),
    }),
  });
  return parseBatchStatus(await response.json(), "batch create");
}

export async function retrieveMessageBatch(env: AnthropicEnv, batchId: string): Promise<MessageBatchStatus> {
  if (!BATCH_ID_PATTERN.test(batchId)) throw new Error(`Invalid message batch id ${batchId}`);
  const response = await requestAnthropic(env, `${ANTHROPIC_BATCHES_URL}/${batchId}`, "batch status", {
    method: "GET",
  });
  return parseBatchStatus(await response.json(), "batch status");
}

export type MessageBatchResult =
  | { type: "succeeded"; message: unknown }
  | { type: "errored"; errorType: string; errorMessage: string }
  | { type: "canceled" }
  | { type: "expired" };

/** One result per custom_id, from the results JSONL; a malformed or repeated line throws. */
export function parseMessageBatchResults(jsonl: string): Map<string, MessageBatchResult> {
  const results = new Map<string, MessageBatchResult>();
  for (const line of jsonl.split("\n")) {
    if (!line.trim()) continue;
    let entry: unknown;
    try {
      entry = JSON.parse(line);
    } catch {
      throw new RaidVideoAnthropicError("Anthropic batch results have an invalid JSON line");
    }
    if (!isRecord(entry) || typeof entry.custom_id !== "string" || !isRecord(entry.result)) {
      throw new RaidVideoAnthropicError("Anthropic batch results have a malformed line");
    }
    if (results.has(entry.custom_id)) {
      throw new RaidVideoAnthropicError(`Anthropic batch results repeat ${entry.custom_id}`);
    }
    const result = entry.result;
    switch (result.type) {
      case "succeeded":
        results.set(entry.custom_id, { type: "succeeded", message: result.message });
        break;
      case "errored": {
        const error = isRecord(result.error) && isRecord(result.error.error) ? result.error.error : {};
        results.set(entry.custom_id, {
          type: "errored",
          errorType: typeof error.type === "string" ? error.type : "unknown",
          errorMessage: typeof error.message === "string" ? error.message : "",
        });
        break;
      }
      case "canceled":
      case "expired":
        results.set(entry.custom_id, { type: result.type });
        break;
      default:
        throw new RaidVideoAnthropicError(`Anthropic batch result ${entry.custom_id} has an unknown type`);
    }
  }
  return results;
}

export async function fetchMessageBatchResults(
  env: AnthropicEnv,
  resultsUrl: string,
): Promise<Map<string, MessageBatchResult>> {
  // Credentials go only to Anthropic's own origin.
  if (new URL(resultsUrl).origin !== ANTHROPIC_ORIGIN) {
    throw new RaidVideoAnthropicError("Anthropic batch results URL is not on api.anthropic.com");
  }
  const response = await requestAnthropic(env, resultsUrl, "batch results", { method: "GET" });
  return parseMessageBatchResults(await response.text());
}
