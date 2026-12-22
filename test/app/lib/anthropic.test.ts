import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { anthropicBindingErrorCode, anthropicFetch, hasAnthropicCredentials } from "~/lib/anthropic.server";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("anthropicFetch", () => {
  it("sends through the binding without an API key when the binding is configured", async () => {
    const bindingFetch = jest.fn<AnthropicCredentialBinding["fetch"]>().mockResolvedValue(new Response("{}"));
    const globalFetch = jest.fn<typeof fetch>();
    globalThis.fetch = globalFetch;
    const env = { ANTHROPIC: { fetch: bindingFetch }, ANTHROPIC_API_KEY: "local-key" };

    await anthropicFetch(env, "https://api.anthropic.com/v1/messages", { method: "POST", body: "{}" });

    expect(globalFetch).not.toHaveBeenCalled();
    const [url, init] = bindingFetch.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    const headers = new Headers(init?.headers);
    expect(headers.get("anthropic-version")).toBe("2023-06-01");
    expect(headers.has("x-api-key")).toBe(false);
  });

  it("sends ANTHROPIC_API_KEY without a binding and rejects with neither", async () => {
    const globalFetch = jest.fn<typeof fetch>().mockResolvedValue(new Response("{}"));
    globalThis.fetch = globalFetch;

    await anthropicFetch({ ANTHROPIC_API_KEY: "local-key" }, "https://api.anthropic.com/v1/models", { method: "GET" });

    expect(new Headers(globalFetch.mock.calls[0][1]?.headers).get("x-api-key")).toBe("local-key");
    expect(hasAnthropicCredentials({ ANTHROPIC_API_KEY: " " })).toBe(false);
    await expect(anthropicFetch({}, "https://api.anthropic.com/v1/models", { method: "GET" })).rejects.toThrow(
      "Anthropic credentials are not configured",
    );
  });

  it("reads the stable code from a binding refusal", () => {
    expect(anthropicBindingErrorCode(new Error("anthropic_exchange_denied: rejected"))).toBe(
      "anthropic_exchange_denied",
    );
    expect(anthropicBindingErrorCode(new TypeError("fetch failed"))).toBeUndefined();
  });
});
