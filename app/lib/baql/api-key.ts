// BAQL issues keys as `baql_<prefix>_<secret>` from letters and digits; anything else cannot be sent as a header.
const BAQL_API_KEY_PATTERN = /^[0-9A-Za-z_]+$/;

/** `BAQL_API_KEY` holds something that is not a BAQL API key. The message never contains the value. */
export class BaqlApiKeyConfigurationError extends Error {
  constructor() {
    super("BAQL_API_KEY is not a valid BAQL API key: it may contain only letters, digits, and underscores.");
    this.name = "BaqlApiKeyConfigurationError";
  }
}

/**
 * The BAQL API key in a `BAQL_API_KEY` value: surrounding whitespace is trimmed, and an empty value means no key.
 * Throws BaqlApiKeyConfigurationError for any other value that is not a header-safe key.
 */
export function normalizeBaqlApiKey(value: string | undefined): string | undefined {
  const key = value?.trim();
  if (!key) return undefined;
  if (!BAQL_API_KEY_PATTERN.test(key)) throw new BaqlApiKeyConfigurationError();
  return key;
}

/** The Authorization header for a `BAQL_API_KEY` value; none when no key is configured. */
export function baqlAuthorizationHeaders(value: string | undefined): Record<string, string> {
  const key = normalizeBaqlApiKey(value);
  return key ? { Authorization: `Bearer ${key}` } : {};
}
