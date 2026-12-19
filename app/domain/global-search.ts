import hangul from "hangul-js";

/**
 * The names a search entry is found by, compared letter by letter (jamo) so that a syllable still being typed matches.
 * `names` are the entry's own names: a student's given name without its variant label and their alternative names, or
 * a menu or content name. `longNames` lead with something else: a student's full name, with and without the label.
 */
export type GlobalSearchTerms = {
  names: readonly string[];
  longNames: readonly string[];
};

export type GlobalSearchEntry<T> = {
  terms: GlobalSearchTerms;
  result: T;
};

/** Search terms already split into jamo, built once per index instead of once per query. */
export type PreparedGlobalSearchEntry<T> = {
  names: string[];
  longNames: string[];
  result: T;
};

function toJamo(value: string): string {
  return hangul.disassemble(value).join("");
}

function withoutVariantLabel(name: string): string {
  return name.split("(")[0].trim();
}

/**
 * A student's search terms. The given name drops the variant label ("사키(수영복)" → "사키") and a family name that the
 * name already starts with ("하츠네 미쿠" → "미쿠"), so that the given name itself can match exactly.
 */
export function studentSearchTerms({
  name,
  familyName,
  altNames,
  fullName,
}: {
  name: string;
  familyName: string | null;
  altNames: readonly string[];
  fullName: string;
}): GlobalSearchTerms {
  const trimmedFamilyName = familyName?.trim();
  const baseName = withoutVariantLabel(name);
  const givenName =
    trimmedFamilyName && baseName.startsWith(`${trimmedFamilyName} `)
      ? baseName.slice(trimmedFamilyName.length + 1)
      : baseName;
  return {
    names: [givenName, ...altNames],
    longNames: [fullName, withoutVariantLabel(fullName)],
  };
}

export function prepareGlobalSearchEntries<T>(
  entries: readonly GlobalSearchEntry<T>[],
): PreparedGlobalSearchEntry<T>[] {
  return entries.map(({ terms, result }) => ({
    names: terms.names.map(toJamo),
    longNames: terms.longNames.map(toJamo),
    result,
  }));
}

/**
 * How well an entry matches, best first, or null when it does not match:
 * 0 a name or the full name is the query, 1 a name starts with it, 2 the full name (the family name) starts with it,
 * 3 a name contains it, 4 the full name contains it.
 */
export function globalSearchMatchTier(
  entry: Pick<PreparedGlobalSearchEntry<unknown>, "names" | "longNames">,
  jamoQuery: string,
): number | null {
  const { names, longNames } = entry;
  if (names.includes(jamoQuery) || longNames.includes(jamoQuery)) return 0;
  if (names.some((name) => name.startsWith(jamoQuery))) return 1;
  if (longNames.some((name) => name.startsWith(jamoQuery))) return 2;
  if (names.some((name) => name.includes(jamoQuery))) return 3;
  if (longNames.some((name) => name.includes(jamoQuery))) return 4;
  return null;
}

/**
 * The best `limit` matches for `query`. Entries of the same tier keep the order of `entries`, so the caller orders them
 * by kind and, within a kind, by how they should rank.
 */
export function searchGlobalIndex<T>(
  entries: readonly PreparedGlobalSearchEntry<T>[],
  query: string,
  limit: number,
): T[] {
  const jamoQuery = toJamo(query);
  if (!jamoQuery) return [];

  const matches: { tier: number; result: T }[] = [];
  for (const entry of entries) {
    const tier = globalSearchMatchTier(entry, jamoQuery);
    if (tier !== null) matches.push({ tier, result: entry.result });
  }

  // Array.prototype.sort is stable, so equal tiers keep the index order.
  return matches
    .sort((a, b) => a.tier - b.tier)
    .slice(0, limit)
    .map(({ result }) => result);
}
