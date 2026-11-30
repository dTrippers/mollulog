import hangul from "hangul-js";
import type { LoaderFunctionArgs } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getSearchableMenuItems } from "~/components/v2/layout/navigation/navigation-menu";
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

type SearchIndexEntry = {
  candidate: string;
  result: SearchResult;
};

type SearchIndexCache = {
  expiresAt: number;
  promise: Promise<SearchIndexEntry[]>;
};

const searchIndexCaches = new WeakMap<object, SearchIndexCache>();

function matchesSearch(candidate: string, query: string): boolean {
  return hangul.search(candidate, query) >= 0;
}

function isSearchableTimelineContent(
  content: TimelineContent,
): content is TimelineContent & { contentType: SearchableTimelineContentType } {
  return SEARCHABLE_TIMELINE_CONTENT_TYPES.includes(content.contentType as SearchableTimelineContentType);
}

function getMenuSearchIndexEntries(username?: string | null, isAdmin = false): SearchIndexEntry[] {
  return getSearchableMenuItems({
    currentUsername: username ?? null,
    isSignedIn: Boolean(username),
    isAdmin,
  }).map((item) => ({
    candidate: item.name,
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

  const studentEntries: SearchIndexEntry[] = students.map((student) => {
    const fullName = formatStudentFullName(student);
    return {
      candidate: fullName,
      result: {
        type: "student",
        name: fullName,
        uid: student.uid,
        to: `/students/${student.uid}`,
      },
    };
  });

  const eventEntries: SearchIndexEntry[] = deduplicateTimelineContentsByContentUid(timelineContents)
    .filter(isSearchableTimelineContent)
    .map((content) => ({
      candidate: content.name,
      result: {
        type: "event",
        name: content.name,
        uid: content.uid,
        to: `/events/${content.uid}`,
        contentType: content.contentType,
        startAt: content.startAt,
      },
    }));

  return [...studentEntries, ...eventEntries];
}

function searchIndex(index: SearchIndexEntry[], query: string): SearchResult[] {
  const results: SearchResult[] = [];

  for (const entry of index) {
    if (!matchesSearch(entry.candidate, query)) {
      continue;
    }

    results.push(entry.result);
    if (results.length >= SEARCH_RESULT_LIMIT) {
      break;
    }
  }

  return results;
}

export const loader = async ({ request, context }: LoaderFunctionArgs): Promise<SearchResponse> => {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (!q) {
    return { results: [] };
  }

  const { env, ctx } = context.cloudflare;
  const [index, sensei] = await Promise.all([getSearchIndex(env, ctx), getActiveSensei(env, request)]);
  const menuEntries = getMenuSearchIndexEntries(sensei?.username, sensei?.role === "admin");
  return { results: searchIndex([...menuEntries, ...index], q) };
};
