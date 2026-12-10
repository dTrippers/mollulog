// TL Search (kina-ko-m-ochi.net) boss pages, ported from ranks internal/video/tlsearch_source.go with the same scope,
// URL, parsing and request rate (one request at a time). A 403 or 429 stops collection: there is no retry.

const TL_SEARCH_BASE_URL = "https://kina-ko-m-ochi.net/tlsearch/boss";
const TL_SEARCH_USER_AGENT = "baql-ranks-collector/1.0";
const TL_SEARCH_TIMEOUT_MS = 20_000;
const TL_SEARCH_FALLBACK_TITLE = "<title>TLサーチ |";

const LD_JSON_PATTERN = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
const YOUTUBE_ID_PATTERN = /(?:[?&]v=|\/embed\/)([a-zA-Z0-9_-]{5,})/;
const CHARACTER_NAME_PATTERN = /character-name">([^<]+)<\/div>/g;
const VIDEO_NAME_PATTERN = /"name"\s*:\s*("(?:\\.|[^"\\])*")/;
const THUMBNAIL_URL_PATTERN = /"thumbnailUrl"\s*:\s*("(?:\\.|[^"\\])*")/;
const CONTENT_URL_PATTERN = /"contentUrl"\s*:\s*("(?:\\.|[^"\\])*")/;
const VIDEO_CARD_BOUNDARY = '<div class="video-card">';
const TEAM_CONTAINER_BOUNDARY = '<div class="team-container">';

const TL_SEARCH_BOSS_ALIASES: Record<string, string> = {
  shirokuro: "シロ＆クロ",
  set: "セト",
};

export type TlSearchVariant = { armorId: string; defenseType: string };

// TL Search's armor_id filter → our defense type. armor_id 6 ("special & light") maps to special as in ranks.
export const TL_SEARCH_ARMOR_VARIANTS: TlSearchVariant[] = [
  { armorId: "4", defenseType: "light" },
  { armorId: "3", defenseType: "heavy" },
  { armorId: "2", defenseType: "special" },
  { armorId: "1", defenseType: "elastic" },
  { armorId: "6", defenseType: "special" },
];
const TL_SEARCH_NO_ARMOR_FILTER: TlSearchVariant[] = [{ armorId: "", defenseType: "" }];

/** "" is a boss with both total assault and elimination seasons. */
export function tlSearchVariantsFor(raidType: string): TlSearchVariant[] {
  switch (raidType) {
    case "":
    case "total_assault":
    case "elimination":
      return TL_SEARCH_ARMOR_VARIANTS;
    case "unlimit":
      return TL_SEARCH_NO_ARMOR_FILTER;
    default:
      return [];
  }
}

export type TlSearchBoss = {
  uid: string;
  nameJa: string;
  /** "" when the boss has both total assault and elimination seasons in scope. */
  raidType: string;
  terrain: string | null;
  /** The earliest start among the boss's schedules in scope. */
  startsAt: string;
};

export function tlSearchBossName(boss: Pick<TlSearchBoss, "uid" | "nameJa">): string {
  return TL_SEARCH_BOSS_ALIASES[boss.uid] ?? boss.nameJa.replaceAll("&", "＆");
}

// Go's url.PathEscape: keeps A-Z a-z 0-9 - _ . ~ and $ & + : = @, escapes everything else.
export function goPathEscape(value: string): string {
  return encodeURIComponent(value)
    .replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%(24|26|2B|3A|3D|40)/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
}

// Go's url.Values.Encode: keys sorted, application/x-www-form-urlencoded values.
function goQueryEncode(params: Record<string, string>): string {
  return Object.keys(params)
    .sort()
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(params[key]!).replace(/%20/g, "+")}`)
    .join("&");
}

export function buildTlSearchUrl(boss: TlSearchBoss, armorId: string): string {
  const params: Record<string, string> = {
    sort_order: "score_desc",
    include_keywords_operator: "OR",
    exclude_keywords_operator: "OR",
  };
  if (armorId) params.armor_id = armorId;
  if (boss.startsAt) params.posted_after = formatUtcDate(boss.startsAt);
  return `${TL_SEARCH_BASE_URL}/${goPathEscape(tlSearchBossName(boss))}/?${goQueryEncode(params)}`;
}

// Go's time.Format("2006-01-02") on BAQL's schedule time, which ranks parses as UTC.
function formatUtcDate(instant: string): string {
  return new Date(instant).toISOString().slice(0, 10);
}

export type TlSearchVideo = {
  youtubeId: string;
  title: string;
  thumbnailUrl: string;
  defenseType: string;
  searchQuery: string;
  /** JA character names per team, in document order; empty when the card count did not line up. */
  formations: string[][];
};

function decodeJsonString(raw: string): string | null {
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

function decodeVideoObject(raw: string): { name: string; thumbnailUrl: string; contentUrl: string } | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      return {
        name: typeof record.name === "string" ? record.name : "",
        thumbnailUrl: typeof record.thumbnailUrl === "string" ? record.thumbnailUrl : "",
        contentUrl: typeof record.contentUrl === "string" ? record.contentUrl : "",
      };
    }
  } catch {
    // TL Search emits some descriptions with raw newlines; read only the fields used, as ranks does.
  }
  const name = raw.match(VIDEO_NAME_PATTERN)?.[1];
  const thumbnailUrl = raw.match(THUMBNAIL_URL_PATTERN)?.[1];
  const contentUrl = raw.match(CONTENT_URL_PATTERN)?.[1];
  const decodedName = name ? decodeJsonString(name) : null;
  const decodedThumbnail = thumbnailUrl ? decodeJsonString(thumbnailUrl) : null;
  const decodedContent = contentUrl ? decodeJsonString(contentUrl) : null;
  if (decodedName === null || decodedThumbnail === null || decodedContent === null) return null;
  return { name: decodedName, thumbnailUrl: decodedThumbnail, contentUrl: decodedContent };
}

function parseCharacterFormations(cardHtml: string): string[][] {
  const teamChunks = cardHtml.split(TEAM_CONTAINER_BOUNDARY);
  if (teamChunks.length <= 1) return [];
  const teams: string[][] = [];
  for (const chunk of teamChunks.slice(1)) {
    const names = [...chunk.matchAll(CHARACTER_NAME_PATTERN)].map((match) => match[1]!.trim());
    if (names.length > 0) teams.push(names);
  }
  return teams;
}

export function parseTlSearchVideos(body: string, defenseType: string, searchQuery: string): TlSearchVideo[] {
  const ldMatches = [...body.matchAll(LD_JSON_PATTERN)];
  const cardChunks = body.split(VIDEO_CARD_BOUNDARY);
  const formationsByIndex =
    cardChunks.length - 1 === ldMatches.length ? cardChunks.slice(1).map(parseCharacterFormations) : null;

  const videos: TlSearchVideo[] = [];
  ldMatches.forEach((match, index) => {
    const object = decodeVideoObject(match[1]!);
    if (!object?.contentUrl) return;
    const youtubeId = object.contentUrl.match(YOUTUBE_ID_PATTERN)?.[1];
    if (!youtubeId) return;
    videos.push({
      youtubeId,
      title: object.name,
      thumbnailUrl: object.thumbnailUrl,
      defenseType,
      searchQuery,
      formations: formationsByIndex?.[index] ?? [],
    });
  });
  return videos;
}

export class TlSearchError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export function isTlSearchBlockStatus(status: number | undefined): boolean {
  return status === 403 || status === 429;
}

/** One TL Search boss page. */
export async function fetchTlSearchVariant(boss: TlSearchBoss, variant: TlSearchVariant): Promise<TlSearchVideo[]> {
  const url = buildTlSearchUrl(boss, variant.armorId);
  const response = await fetch(url, {
    headers: { "User-Agent": TL_SEARCH_USER_AGENT },
    signal: AbortSignal.timeout(TL_SEARCH_TIMEOUT_MS),
  });
  // The status decides a 403/429 block before the body is read, so a body that fails to arrive cannot hide it.
  if (response.status !== 200) {
    await response.body?.cancel().catch(() => undefined);
    throw new TlSearchError(`TL Search returned status ${response.status} for ${url}`, response.status);
  }
  const body = await response.text();
  if (body.includes(TL_SEARCH_FALLBACK_TITLE)) {
    throw new TlSearchError(`TL Search returned the generic search page for boss ${boss.nameJa}`);
  }
  return parseTlSearchVideos(body, variant.defenseType, url);
}

/** ranks' mergeVideos for one boss across armor variants: the first value wins, an unknown defense type is filled. */
export function mergeTlSearchVideo(existing: TlSearchVideo, candidate: TlSearchVideo): TlSearchVideo {
  return {
    youtubeId: existing.youtubeId,
    title: existing.title || candidate.title,
    thumbnailUrl: existing.thumbnailUrl || candidate.thumbnailUrl,
    defenseType: existing.defenseType && existing.defenseType !== "unknown" ? existing.defenseType : candidate.defenseType,
    searchQuery: existing.searchQuery || candidate.searchQuery,
    formations: existing.formations.length > 0 ? existing.formations : candidate.formations,
  };
}

/**
 * Every TL Search name of each team resolved to a student uid, or null when any name is unknown or a team is empty
 * (ranks resolveFormationUIDs: a partial formation can match the wrong rank entry).
 */
export function resolveTlSearchFormations(formations: string[][], uidByJaName: Map<string, string>): string[][] | null {
  if (formations.length === 0 || uidByJaName.size === 0) return null;
  const resolved: string[][] = [];
  for (const team of formations) {
    if (team.length === 0) return null;
    const uids: string[] = [];
    for (const name of team) {
      const uid = uidByJaName.get(name);
      if (!uid) return null;
      uids.push(uid);
    }
    resolved.push(uids);
  }
  return resolved;
}
