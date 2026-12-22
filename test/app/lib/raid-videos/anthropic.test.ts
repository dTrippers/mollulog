import { afterEach, describe, expect, it, jest } from "@jest/globals";
import type { AnthropicEnv } from "~/lib/anthropic.server";
import {
  createMessageBatch,
  fetchMessageBatchResults,
  messageUsage,
  parseMessageBatchResults,
  RAID_VIDEO_MODEL,
  retrieveMessageBatch,
  structuredOutputParams,
} from "~/lib/raid-videos/anthropic.server";

const env: AnthropicEnv = { ANTHROPIC_API_KEY: "test-anthropic" };
const params = structuredOutputParams({ system: "s", content: "c", schema: { type: "object" }, maxTokens: 10 });

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe("message batches", () => {
  it("creates a batch with each request's custom_id and today's request body", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ id: "msgbatch_1", processing_status: "in_progress", results_url: null }));

    await expect(createMessageBatch(env, [{ customId: "c0", params }])).resolves.toEqual({
      id: "msgbatch_1",
      processingStatus: "in_progress",
      resultsUrl: null,
    });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.anthropic.com/v1/messages/batches");
    expect(init?.method).toBe("POST");
    const headers = new Headers(init?.headers);
    expect(headers.get("x-api-key")).toBe("test-anthropic");
    expect(headers.get("anthropic-version")).toBe("2023-06-01");
    const body = JSON.parse(init!.body as string);
    expect(body.requests).toEqual([
      {
        custom_id: "c0",
        params: {
          model: RAID_VIDEO_MODEL,
          max_tokens: 10,
          system: "s",
          messages: [{ role: "user", content: "c" }],
          thinking: { type: "adaptive" },
          output_config: { effort: "low", format: { type: "json_schema", schema: { type: "object" } } },
        },
      },
    ]);
  });

  it("refuses a custom_id the API would reject and fails on an HTTP error", async () => {
    await expect(createMessageBatch(env, [{ customId: "bad id", params }])).rejects.toThrow("custom_id");
    jest.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({}, 529));
    await expect(retrieveMessageBatch(env, "msgbatch_1")).rejects.toThrow("batch status returned HTTP 529");
  });

  it("reads results by custom_id, whatever their order, with each failure kind", () => {
    const jsonl = [
      JSON.stringify({ custom_id: "c1", result: { type: "expired" } }),
      JSON.stringify({
        custom_id: "c2",
        result: { type: "errored", error: { type: "error", error: { type: "invalid_request_error", message: "bad" } } },
      }),
      JSON.stringify({ custom_id: "c0", result: { type: "succeeded", message: { id: "m" } } }),
      JSON.stringify({ custom_id: "c3", result: { type: "canceled" } }),
      "",
    ].join("\n");
    const results = parseMessageBatchResults(jsonl);
    expect(results.get("c0")).toEqual({ type: "succeeded", message: { id: "m" } });
    expect(results.get("c1")).toEqual({ type: "expired" });
    expect(results.get("c2")).toEqual({ type: "errored", errorType: "invalid_request_error", errorMessage: "bad" });
    expect(results.get("c3")).toEqual({ type: "canceled" });
  });

  it("fails on a malformed or repeated result line", () => {
    expect(() => parseMessageBatchResults("{")).toThrow("invalid JSON line");
    expect(() => parseMessageBatchResults(JSON.stringify({ result: { type: "expired" } }))).toThrow("malformed");
    const line = JSON.stringify({ custom_id: "c0", result: { type: "expired" } });
    expect(() => parseMessageBatchResults(`${line}\n${line}`)).toThrow("repeat c0");
    expect(() => parseMessageBatchResults(JSON.stringify({ custom_id: "c0", result: { type: "new" } }))).toThrow(
      "unknown type",
    );
  });

  it("sends the API key for results only to api.anthropic.com", async () => {
    const fetchMock = jest.spyOn(globalThis, "fetch");
    await expect(fetchMessageBatchResults(env, "https://example.com/results")).rejects.toThrow(
      "not on api.anthropic.com",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("counts a message's usage", () => {
    expect(messageUsage({ usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 5 } })).toEqual({
      requests: 1,
      inputTokens: 100,
      outputTokens: 20,
      cacheReadInputTokens: 5,
      cacheCreationInputTokens: 0,
    });
  });
});
