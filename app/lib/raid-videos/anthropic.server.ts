// Structured-output calls to Claude for raid video collection, in the same raw-fetch form as
// app/models/recruitment-opinion-classifier.server.ts.

export const RAID_VIDEO_MODEL = "claude-haiku-5-5";

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";

export class RaidVideoAnthropicError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function requireAnthropicApiKey(env: Pick<Env, "ANTHROPIC_API_KEY">): string {
  const key = env.ANTHROPIC_API_KEY?.trim();
  if (!key) {
    throw new RaidVideoAnthropicError("ANTHROPIC_API_KEY is required for raid video collection");
  }
  return key;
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

export async function requestStructuredOutput(
  env: Pick<Env, "ANTHROPIC_API_KEY">,
  {
    label,
    system,
    content,
    schema,
    maxTokens,
    timeoutMs,
  }: {
    label: string;
    system: string;
    content: string;
    schema: Record<string, unknown>;
    maxTokens: number;
    timeoutMs: number;
  },
): Promise<Record<string, unknown>> {
  const apiKey = requireAnthropicApiKey(env);
  const response = await fetch(ANTHROPIC_MESSAGES_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model: RAID_VIDEO_MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content }],
      thinking: { type: "adaptive" },
      output_config: { effort: "low", format: { type: "json_schema", schema } },
    }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new RaidVideoAnthropicError(`Anthropic ${label} request failed (HTTP ${response.status})`);
  }
  return parseStructuredResponse(await response.json(), label);
}
