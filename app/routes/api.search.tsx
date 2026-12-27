import type { LoaderFunctionArgs } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getSearchableMenuItems } from "~/components/v2/layout/navigation/navigation-menu";
import {
  type GlobalSearchEntry,
  type PreparedGlobalSearchEntry,
  prepareGlobalSearchEntries,
  searchGlobalIndex,
  studentSearchTerms,
} from "~/domain/global-search";
import { type GameText, gameTextValue } from "~/lib/game-text";
import { getLogger } from "~/lib/observability.server";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";
import { getSenseiChatAccess, getSenseiTimelineExtractorAccess } from "~/models/sensei";
import { getAllStudents } from "~/models/student";
import { getStudentDirectoryStudents } from "~/models/student-directory";
import { formatStudentFullName } from "~/models/student-name";
import type { TimelineContent } from "~/models/timeline-content";
import { getAllTimelineContentsMeta } from "~/models/timeline-content.server";
import { applyTimelineDateRule } from "~/models/timeline-dates.server";

const SEARCHABLE_TIMELINE_CONTENT_TYPES = ["event", "main_story", "pickup"] as const;
const SEARCH_RESULT_LIMIT = 5;
const SEARCH_INDEX_TTL_MS = 10 * 60 * 1000;

type SearchableTimelineContentType = (typeof SEARCHABLE_TIMELINE_CONTENT_TYPES)[number];

type MenuSearchResult = {
  type: "menu";
  name: string;
  to: string;
};

type StudentSearchResult = {
  type: "student";
  /** Null when the student has no name in a language the page can show. */
  name: GameText | null;
  uid: string;
  to: string;
};

type EventSearchResult = {
  type: "event";
  name: GameText;
  uid: string;
  to: string;
  contentType: SearchableTimelineContentType;
  startAt: string;
};

export type SearchResult = MenuSearchResult | StudentSearchResult | EventSearchResult;

export type SearchResponse = {
  results: SearchResult[];
};

type SearchIndexEntry = PreparedGlobalSearchEntry<SearchResult>;

type SearchIndexCache = {
  expiresAt: number;
  promise: Promise<SearchIndexEntry[]>;
};

const searchIndexCaches: Record<SiteLanguage, WeakMap<object, SearchIndexCache>> = {
  ko: new WeakMap(),
  en: new WeakMap(),
};

function isSearchableTimelineContent(
  content: TimelineContent,
): content is TimelineContent & { contentType: SearchableTimelineContentType } {
  return SEARCHABLE_TIMELINE_CONTENT_TYPES.includes(content.contentType as SearchableTimelineContentType);
}

function getMenuSearchIndexEntries(
  username: string | null,
  isAdmin: boolean,
  canUseChat: boolean,
  canUseTimelineExtractor: boolean,
  language: SiteLanguage,
): GlobalSearchEntry<SearchResult>[] {
  return getSearchableMenuItems({
    currentUsername: username,
    isSignedIn: Boolean(username),
    isAdmin,
    canUseChat,
    canUseTimelineExtractor,
    language,
  }).map((item) => ({
    terms: { names: [item.name], longNames: [] },
    result: { type: "menu", name: item.name, to: item.to },
  }));
}

function deduplicateTimelineContentsByContentUid(contents: TimelineContent[]): TimelineContent[] {
  const contentsWithoutContentUid: TimelineContent[] = [];
  const latestContentByContentUid = new Map<string, TimelineContent>();

  for (const content of contents) {
    if (!content.contentUid) {
      contentsWithoutContentUid.push(content);
      continue;
    }

    const existing = latestContentByContentUid.get(content.contentUid);
    if (!existing || content.startAt > existing.startAt) {
      latestContentByContentUid.set(content.contentUid, content);
    }
  }

  return [...contentsWithoutContentUid, ...latestContentByContentUid.values()];
}

async function getSearchIndex(env: Env, language: SiteLanguage, ctx?: ExecutionContext): Promise<SearchIndexEntry[]> {
  const cacheKey = env.KV_CACHE;
  const caches = searchIndexCaches[language];
  const cached = caches.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.promise;
  }

  const nextCache: SearchIndexCache = {
    expiresAt: Number.POSITIVE_INFINITY,
    promise: language === "en" ? buildEnglishSearchIndex(env, ctx) : buildSearchIndex(env, ctx),
  };

  caches.set(cacheKey, nextCache);

  nextCache.promise.then(
    () => {
      if (caches.get(cacheKey) === nextCache) {
        nextCache.expiresAt = Date.now() + SEARCH_INDEX_TTL_MS;
      }
    },
    () => {
      if (caches.get(cacheKey) === nextCache) {
        caches.delete(cacheKey);
      }
    },
  );

  return nextCache.promise;
}

async function buildSearchIndex(env: Env, ctx?: ExecutionContext): Promise<SearchIndexEntry[]> {
  const [students, timelineContents] = await Promise.all([
    getAllStudents(env, true),
    // The latest row of a content and the shown start follow the rows' dates by the rule, read for the searchable
    // types only: the rule keeps a row's type, and no `content_uid` is shared with a type the index leaves out.
    getAllTimelineContentsMeta(env, { ctx }).then((contents) =>
      applyTimelineDateRule(env, contents.filter(isSearchableTimelineContent), { ctx }),
    ),
  ]);

  // Within a match tier, an original comes before its variants (a name with a label), then the earlier student by the
  // BAQL `order` the student lists sort by release with.
  const orderedStudents = [...students].sort(
    (a, b) => Number(a.name.includes("(")) - Number(b.name.includes("(")) || a.order - b.order,
  );
  const studentEntries: GlobalSearchEntry<SearchResult>[] = orderedStudents.map((student) => {
    const fullName = formatStudentFullName(student);
    return {
      terms: studentSearchTerms({ ...student, fullName }),
      result: {
        type: "student",
        name: fullName,
        uid: student.uid,
        to: `/students/${student.uid}`,
      },
    };
  });

  // Within a match tier, the latest content comes first.
  const eventEntries: GlobalSearchEntry<SearchResult>[] = deduplicateTimelineContentsByContentUid(timelineContents)
    .filter(isSearchableTimelineContent)
    .sort((a, b) => (a.startAt === b.startAt ? 0 : a.startAt < b.startAt ? 1 : -1))
    .map((content) => ({
      terms: { names: [content.name], longNames: [] },
      result: {
        type: "event",
        name: content.name,
        uid: content.uid,
        to: `/events/${content.uid}`,
        contentType: content.contentType,
        startAt: content.startAt,
      },
    }));

  return prepareGlobalSearchEntries([...studentEntries, ...eventEntries]);
}

/**
 * Letter case and the full-width forms of Japanese text do not matter in an English search. The single Korean letters
 * that the index is made of stay as they are, because NFKC would turn them into other characters.
 */
function foldEnglishSearchText(text: string): string {
  return text.replace(/[^\u3131-\u318e]+/g, (part) => part.normalize("NFKC")).toLowerCase();
}

function foldEnglishSearchEntry(entry: SearchIndexEntry): SearchIndexEntry {
  return {
    ...entry,
    names: entry.names.map(foldEnglishSearchText),
    longNames: entry.longNames.map(foldEnglishSearchText),
  };
}

/**
 * The index of the English pages. Students are named as in the English directory and are also found by their Korean
 * names. Contents only have Korean names, so they come from the Korean index.
 */
async function buildEnglishSearchIndex(env: Env, ctx?: ExecutionContext): Promise<SearchIndexEntry[]> {
  const [students, koreanIndex] = await Promise.all([
    getStudentDirectoryStudents(env, true, "en"),
    getSearchIndex(env, "ko", ctx),
  ]);
  const koreanStudentEntries = new Map(
    koreanIndex.flatMap((entry) => (entry.result.type === "student" ? [[entry.result.uid, entry] as const] : [])),
  );

  const isVariant = (name: GameText | null) => /[(（]/.test(gameTextValue(name) ?? "");
  const studentEntries = [...students]
    .sort((a, b) => Number(isVariant(a.name)) - Number(isVariant(b.name)) || a.order - b.order)
    .map((student): SearchIndexEntry => {
      const name = foldEnglishSearchText(gameTextValue(student.name) ?? "");
      const familyName = foldEnglishSearchText(student.familyName ?? "");
      const altNames = student.altNames.map(foldEnglishSearchText);
      const [english] = prepareGlobalSearchEntries([
        {
          terms: studentSearchTerms({
            name,
            familyName,
            // The outfit after a Japanese name is left out as for the other names, so an exact name ranks first.
            altNames: altNames.map((altName) => altName.split("(")[0]),
            fullName: formatStudentFullName({ uid: student.uid, name, familyName }),
          }),
          result: { type: "student" as const, name: student.name, uid: student.uid, to: `/students/${student.uid}` },
        },
      ]);
      const korean = koreanStudentEntries.get(student.uid);
      // Japanese writes the family name and the given name without a space. `altNames` has the Japanese given name first,
      // then the family name unless `familyName` already is the Japanese one.
      const [japaneseName = name, japaneseFamilyName = familyName] = altNames;
      return {
        // A student without a name has empty terms, which every search would find.
        names: [...english.names, ...(korean?.names ?? [])].filter(Boolean),
        longNames: [...english.longNames, ...altNames, `${japaneseFamilyName}${japaneseName}`, ...(korean?.longNames ?? [])].filter(Boolean),
        result: english.result,
      };
    });

  const eventEntries = koreanIndex.flatMap((entry): SearchIndexEntry[] => {
    const { result } = entry;
    if (result.type !== "event") return [];
    return [{ ...entry, result: { ...result, name: { value: gameTextValue(result.name), language: "ko" } } }];
  });

  return [...studentEntries, ...eventEntries].map(foldEnglishSearchEntry);
}

export const loader = async ({ request, context }: LoaderFunctionArgs): Promise<SearchResponse> => {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  // The language of the page that searches. Content names only exist in Korean.
  const language: SiteLanguage = searchParams.get("language") === "en" ? "en" : DEFAULT_SITE_LANGUAGE;
  if (!q) {
    return { results: [] };
  }

  const { env, ctx } = context.cloudflare;
  const [index, sensei] = await Promise.all([getSearchIndex(env, language, ctx), getActiveSensei(env, request)]);
  // Within a match tier, menus come first, then students, then contents.
  const search = (canUseChat: boolean, canUseTimelineExtractor: boolean) => {
    const menuEntries = getMenuSearchIndexEntries(
      sensei?.username ?? null,
      sensei?.role === "admin",
      canUseChat,
      canUseTimelineExtractor,
      language,
    );
    const preparedMenus = prepareGlobalSearchEntries(menuEntries);
    return language === "en"
      ? searchGlobalIndex(
          [...preparedMenus.map(foldEnglishSearchEntry), ...index],
          foldEnglishSearchText(q),
          SEARCH_RESULT_LIMIT,
        )
      : searchGlobalIndex([...preparedMenus, ...index], q, SEARCH_RESULT_LIMIT);
  };
  // The access to the chatbot and the extractor is read from the database, so only a search that finds one reads it.
  const results = search(sensei !== null, sensei !== null);
  const finds = (path: string) => results.some((result) => result.type === "menu" && result.to === path);
  const findsChat = finds("/chat");
  const findsExtractor = finds("/timeline-extractor");
  if (!sensei || (!findsChat && !findsExtractor)) return { results };
  // Many searches find these menus next to other results, which must not be lost with this read.
  const allowed = async (read: () => Promise<boolean>, message: string) => {
    try {
      return await read();
    } catch (error) {
      getLogger(env, ctx, { route: "api.search.loader" }).error(message, error);
      return false;
    }
  };
  const [canUseChat, canUseTimelineExtractor] = await Promise.all([
    findsChat &&
      allowed(
        async () => (await getSenseiChatAccess(env, sensei.id, { ctx })) !== null,
        "Failed to read AI chat access",
      ),
    findsExtractor &&
      allowed(
        () => getSenseiTimelineExtractorAccess(env, sensei.id, { ctx }),
        "Failed to read timeline extractor access",
      ),
  ]);
  if (canUseChat === findsChat && canUseTimelineExtractor === findsExtractor) return { results };
  return { results: search(canUseChat, canUseTimelineExtractor) };
};
