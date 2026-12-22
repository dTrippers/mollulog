import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { parse } from "graphql";
import type { TypedDocumentNode } from "urql";
import { configureBaqlApiKey, runQuery } from "~/lib/baql";
import { BaqlApiKeyConfigurationError, baqlAuthorizationHeaders } from "~/lib/baql/api-key";

const query = parse("query BaqlAuthTest { __typename }") as unknown as TypedDocumentNode<
  { __typename: string },
  Record<string, never>
>;

describe("BAQL_API_KEY values", () => {
  it("trims surrounding whitespace, including a trailing newline", () => {
    expect(baqlAuthorizationHeaders("baql_test_key\n")).toEqual({ Authorization: "Bearer baql_test_key" });
  });

  it("sends no header for a missing, empty, or whitespace-only value", () => {
    for (const value of [undefined, "", " \n\t"]) expect(baqlAuthorizationHeaders(value)).toEqual({});
  });

  it("rejects a value with an inner newline or space without naming the value", () => {
    for (const value of ["baql_a\nb", "baql_a b"]) {
      let thrown: unknown;
      try {
        baqlAuthorizationHeaders(value);
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(BaqlApiKeyConfigurationError);
      expect((thrown as Error).message).toContain("BAQL_API_KEY");
      expect((thrown as Error).message).not.toContain("baql_a");
    }
  });
});

describe("runQuery BAQL authentication", () => {
  let fetchSpy: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(JSON.stringify({ data: { __typename: "Query" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    configureBaqlApiKey(undefined);
  });

  function sentHeaders(): Headers {
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    return new Headers(fetchSpy.mock.calls[0][1]?.headers);
  }

  it("sends the configured BAQL API key as a bearer token", async () => {
    configureBaqlApiKey("baql_test_key");

    const result = await runQuery(query, {});

    expect(result.data).toEqual({ __typename: "Query" });
    expect(sentHeaders().get("authorization")).toBe("Bearer baql_test_key");
    expect(sentHeaders().get("content-type")).toBe("application/json");
  });

  it("sends no Authorization header without a configured key", async () => {
    configureBaqlApiKey(undefined);

    const result = await runQuery(query, {});

    expect(result.data).toEqual({ __typename: "Query" });
    expect(sentHeaders().has("authorization")).toBe(false);
  });

  it("fails without a request when the key is not a valid BAQL API key", async () => {
    configureBaqlApiKey("baql_a b");

    await expect(runQuery(query, {})).rejects.toBeInstanceOf(BaqlApiKeyConfigurationError);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
