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
import { getLogger } from "~/lib/observability.server";
import { getSenseiChatAccess } from "~/models/sensei";
import { getAllStudents } from "~/models/student";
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
  name: string;
  uid: string;
  to: string;
};

type EventSearchResult = {
  type: "event";
  name: string;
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

const searchIndexCaches = new WeakMap<object, SearchIndexCache>();

function isSearchableTimelineContent(
  content: TimelineContent,
): content is TimelineContent & { contentType: SearchableTimelineContentType } {
  return SEARCHABLE_TIMELINE_CONTENT_TYPES.includes(content.contentType as SearchableTimelineContentType);
}

function getMenuSearchIndexEntries(
  username: string | null,
  isAdmin: boolean,
  canUseChat: boolean,
): GlobalSearchEntry<SearchResult>[] {
  return getSearchableMenuItems({
    currentUsername: username,
    isSignedIn: Boolean(username),
    isAdmin,
    canUseChat,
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

async function getSearchIndex(env: Env, ctx?: ExecutionContext): Promise<SearchIndexEntry[]> {
  const cacheKey = env.KV_CACHE;
  const cached = searchIndexCaches.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.promise;
  }

  const nextCache: SearchIndexCache = {
    expiresAt: Number.POSITIVE_INFINITY,
    promise: buildSearchIndex(env, ctx),
  };

  searchIndexCaches.set(cacheKey, nextCache);

  nextCache.promise.then(
    () => {
      if (searchIndexCaches.get(cacheKey) === nextCache) {
        nextCache.expiresAt = Date.now() + SEARCH_INDEX_TTL_MS;
      }
    },
    () => {
      if (searchIndexCaches.get(cacheKey) === nextCache) {
        searchIndexCaches.delete(cacheKey);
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

export const loader = async ({ request, context }: LoaderFunctionArgs): Promise<SearchResponse> => {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (!q) {
    return { results: [] };
  }

  const { env, ctx } = context.cloudflare;
  const [index, sensei] = await Promise.all([getSearchIndex(env, ctx), getActiveSensei(env, request)]);
  // Within a match tier, menus come first, then students, then contents.
  const search = (canUseChat: boolean) => {
    const menuEntries = getMenuSearchIndexEntries(sensei?.username ?? null, sensei?.role === "admin", canUseChat);
    return searchGlobalIndex([...prepareGlobalSearchEntries(menuEntries), ...index], q, SEARCH_RESULT_LIMIT);
  };
  // The chatbot access is read from the database, so only a search that finds the chatbot reads it.
  const results = search(sensei !== null);
  const findsChat = results.some((result) => result.type === "menu" && result.to === "/chat");
  if (!sensei || !findsChat) return { results };
  let canUseChat = false;
  try {
    canUseChat = (await getSenseiChatAccess(env, sensei.id, { ctx })) !== null;
  } catch (error) {
    // Many searches find the chatbot next to other results, which must not be lost with this read.
    getLogger(env, ctx, { route: "api.search.loader" }).error("Failed to read AI chat access", error);
  }
  return { results: canUseChat ? results : search(false) };
};
