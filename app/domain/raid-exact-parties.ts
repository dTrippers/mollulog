export const EXACT_PARTY_SEARCH_PARAM = "exactParty";

export function compactExactParties(parties: (string | null | undefined)[][]): string[][] {
  return parties
    .map((party) => party.filter((studentUid): studentUid is string => Boolean(studentUid)))
    .filter((party) => party.length > 0);
}

export function parseExactParties(searchParams: URLSearchParams): string[][] {
  return compactExactParties(
    searchParams
      .getAll(EXACT_PARTY_SEARCH_PARAM)
      .map((party) => party.split(",").map((studentUid) => studentUid.trim())),
  );
}

export function buildExactPartiesPath(path: string, exactParties: string[][]): string {
  const [pathname, search = ""] = path.split("?", 2);
  const searchParams = new URLSearchParams(search);
  searchParams.delete(EXACT_PARTY_SEARCH_PARAM);

  for (const party of compactExactParties(exactParties)) {
    searchParams.append(EXACT_PARTY_SEARCH_PARAM, party.join(","));
  }

  const nextSearch = searchParams.toString();
  return nextSearch ? `${pathname}?${nextSearch}` : pathname;
}

/**
 * Whether a record's parties hold every party of an exact formation. A party matches when it has the same students in
 * any order; the record may hold more parties than the formation.
 */
export function partiesContainExactParties(
  parties: (string | null | undefined)[][],
  exactParties: string[][],
): boolean {
  const keyOf = (party: string[]) => [...party].sort().join(",");
  const remaining = compactExactParties(parties).map(keyOf);
  for (const party of compactExactParties(exactParties)) {
    const index = remaining.indexOf(keyOf(party));
    if (index < 0) return false;
    remaining.splice(index, 1);
  }
  return true;
}
