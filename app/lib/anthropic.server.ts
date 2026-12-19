// Requests to api.anthropic.com. Deployed production Workers authenticate through the ANTHROPIC federated credential
// binding, which attaches a short-lived token; local development sends ANTHROPIC_API_KEY instead.

export type AnthropicEnv = Pick<Env, "ANTHROPIC" | "ANTHROPIC_API_KEY">;

export function hasAnthropicCredentials(env: AnthropicEnv): boolean {
  return env.ANTHROPIC !== undefined || Boolean(env.ANTHROPIC_API_KEY?.trim());
}

/** Sends the request with the Worker's credentials; callers check hasAnthropicCredentials first. */
export function anthropicFetch(env: AnthropicEnv, url: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("anthropic-version", "2023-06-01");
  if (env.ANTHROPIC) return env.ANTHROPIC.fetch(url, { ...init, headers });
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return Promise.reject(new Error("Anthropic credentials are not configured"));
  headers.set("x-api-key", apiKey);
  return fetch(url, { ...init, headers });
}

/** The binding refuses a request by throwing an Error whose message starts with a stable code. */
export function anthropicBindingErrorCode(error: unknown): string | undefined {
  return error instanceof Error ? /^anthropic_[a-z_]+/.exec(error.message)?.[0] : undefined;
}
