import { ArrowPathIcon, ExclamationCircleIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useFetcher, useLocation, useNavigationType, useRevalidator } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  getContentScrollContainer,
  getContentScrollEntryKey,
  readContentScrollPosition,
  restoreContentScrollPosition,
} from "~/lib/content-scroll-restoration";
import type { UtcIsoString } from "~/lib/date-time";
import { nowUtcIso } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import { messages as feedMessages } from "~/messages/feed/feed";
import { Button } from "../../primitives/Button";
import { Skeleton } from "../../primitives/Skeleton";
import { StatusNotice } from "../../primitives/StatusNotice";
import { FeedPost, FeedPostGroup, type FeedPostItem, type FeedPostVariant, type FeedStudentsByUid } from "./FeedPost";
import { groupFeedPosts } from "./feed-model";
import { getFeedRestoreStorage, saveFeedPageDepth, takeFeedPageDepth } from "./feed-restore";

// One page of a feed, as the route loader returns it. `failed` means the page could not be loaded: the loader answers
// with it instead of throwing, so a failed "more" request can be shown at the end of the list.
export type FeedPageData = {
  page: number;
  totalPages: number;
  signedIn: boolean;
  studentsByUid: FeedStudentsByUid;
  posts: FeedPostItem[];
  failed: boolean;
  /** English only: some names of the game could not be read, so they are missing from this page's posts. */
  namesUnavailable?: boolean;
};

// What `getPageUrl` loads: the screen's own route loader, which returns the page under `feed`. The URL must target that
// route itself (with `?index` for an index route), not its parent layout. A route that streams its feed answers with a
// promise, which the feed waits for.
export type FeedPageLoaderData = { feed: FeedPageData | Promise<FeedPageData> };

type InfiniteFeedProps = FeedPageData & {
  emptyText: string;
  // Changes when the feed belongs to someone else, so the loaded pages start over.
  resetKey: string;
  getPageUrl: (page: number) => string;
  // "profile" is the compact list of a profile. "feed" is the community feed: runs by one person are grouped, times read
  // as ages, and a return by the back button reloads the pages that were open.
  variant?: FeedPostVariant;
  // The server's time, which the feed's times are first drawn with, so they match the server's HTML. The client's own
  // time replaces it right after.
  now?: UtcIsoString | null;
  // What a first page that could not load says.
  failedText?: string;
  // Shown above the posts when a loaded page has `namesUnavailable`.
  namesNotice?: ReactNode;
};

const FAILED_PAGE_PLACEHOLDER: FeedPageData = {
  page: 0,
  totalPages: 0,
  signedIn: false,
  posts: [],
  studentsByUid: {},
  failed: true,
};

// The age of a post moves on while the page stays open.
function useFeedNow(serverNow: UtcIsoString | null | undefined): UtcIsoString | null {
  const [now, setNow] = useState<UtcIsoString | null>(serverNow ?? null);
  useEffect(() => {
    if (!serverNow) {
      return;
    }
    setNow(nowUtcIso());
    const timer = window.setInterval(() => setNow(nowUtcIso()), 60_000);
    return () => window.clearInterval(timer);
  }, [serverNow]);
  return now;
}

const subscribeNothing = () => () => {};

// True while the server's HTML is being hydrated (the server snapshot is used then), false for a screen React draws on
// the client after a navigation inside the app. A reload or a direct link is hydrated.
function useIsHydrating(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => false,
    () => true,
  );
}

const USER_SCROLL_EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

const SKELETON_KEYS = ["first", "second", "third", "fourth", "fifth", "sixth"] as const;

function FeedSkeleton({ count }: { count: number }) {
  return (
    <div aria-hidden="true" className="divide-y divide-v2-divider">
      {SKELETON_KEYS.slice(0, count).map((key) => (
        <div
          key={key}
          className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 px-4 pt-4 pb-[1.125rem] md:gap-3.5 md:px-6 md:pt-5 md:pb-[1.375rem]"
        >
          <Skeleton className="size-10 rounded-full" />
          <div className="min-w-0 pt-1">
            <Skeleton className="h-3 w-[46%]" />
            <Skeleton className="mt-3.5 h-3 w-[70%]" />
            <Skeleton className="mt-3.5 h-3 w-[88%]" />
          </div>
        </div>
      ))}
    </div>
  );
}

const FEED_SURFACE_CLASS_NAME =
  "rounded-lg bg-v2-surface @max-[48rem]/page-available:-mx-(--v2-gutter) @max-[48rem]/page-available:rounded-none";

// The feed's place while its first page is on the way.
export function FeedLoading({ count = 3 }: { count?: number }) {
  const t = feedMessages[useSiteLanguage()];
  return (
    <div className={FEED_SURFACE_CLASS_NAME}>
      <FeedSkeleton count={count} />
      <p className="sr-only" role="status">
        {t.loading}
      </p>
    </div>
  );
}

// A first page that could not load: the list's place says so, with a retry that asks for the page again.
export function FeedFailed({ text, feed = false }: { text: string; feed?: boolean }) {
  const revalidator = useRevalidator();
  const t = feedMessages[useSiteLanguage()];
  return (
    <div
      className={cn(
        feed ? FEED_SURFACE_CLASS_NAME : "rounded-lg bg-v2-surface",
        feed ? "px-4 py-4 md:px-6" : "p-v2-block-p",
      )}
    >
      <StatusNotice
        tone="danger"
        Icon={ExclamationCircleIcon}
        action={
          <Button size="sm" onClick={() => revalidator.revalidate()} disabled={revalidator.state !== "idle"}>
            <ArrowPathIcon className="size-4" aria-hidden="true" />
            {t.retry}
          </Button>
        }
      >
        {text}
      </StatusNotice>
    </div>
  );
}

// The feed list: loaded pages stacked in one surface, then 더 보기 (it also loads when it scrolls near), a loading state, or
// a failure line with a retry. Already loaded posts stay when a later page fails.
export function InfiniteFeed({
  posts: initialPosts,
  signedIn,
  studentsByUid: initialStudentsByUid,
  page: initialPage,
  totalPages: initialTotalPages,
  failed: initialFailed,
  emptyText,
  resetKey,
  getPageUrl,
  variant = "profile",
  now: serverNow,
  failedText: ownFailedText,
  namesUnavailable: initialNamesUnavailable = false,
  namesNotice,
}: InfiniteFeedProps) {
  const t = feedMessages[useSiteLanguage()];
  const failedText = ownFailedText ?? t.loadFailed;
  const feedVariant = variant === "feed";
  const fetcher = useFetcher<FeedPageLoaderData>();
  const location = useLocation();
  const navigationType = useNavigationType();
  const now = useFeedNow(feedVariant ? serverNow : null);
  // Only a screen drawn after a navigation inside the app can be a return by the back button.
  const mountedByHydrationRef = useRef(useIsHydrating());
  const [posts, setPosts] = useState(initialPosts);
  const [studentsByUid, setStudentsByUid] = useState(initialStudentsByUid);
  const [page, setPage] = useState(initialPage);
  const [totalPages, setTotalPages] = useState(initialTotalPages);
  // Changes together with the page numbers above, so a restore never reads the failed page's numbers as a loaded list's.
  const [firstPageFailed, setFirstPageFailed] = useState(initialFailed);
  const [moreFailed, setMoreFailed] = useState(false);
  const [namesUnavailable, setNamesUnavailable] = useState(initialNamesUnavailable);
  // A page was asked for and has not been applied yet. It also covers a streamed answer that is still arriving.
  const [awaitingMore, setAwaitingMore] = useState(false);
  // Getting back to where the visitor left: the page to load up to and the scroll offset to apply once that page is on
  // screen. It stays through a failed page and its retry, and goes when the visitor scrolls or the restore is done.
  const [restore, setRestore] = useState<{ targetPage: number; offset: number | null } | null>(null);
  const restoreEntryRef = useRef<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const retryRef = useRef<HTMLButtonElement | null>(null);
  const lastAppliedPageRef = useRef(initialPage);
  const requestedResetKeyRef = useRef<string | null>(null);
  const pageRef = useRef(initialPage);
  const firstPageRef = useRef(initialPage);
  const entryKey = getContentScrollEntryKey(location);
  const loading = awaitingMore;
  const hasMore = page < totalPages;

  useEffect(() => {
    void resetKey;
    setPosts(initialPosts);
    setStudentsByUid(initialStudentsByUid);
    setPage(initialPage);
    setTotalPages(initialTotalPages);
    setFirstPageFailed(initialFailed);
    setNamesUnavailable(initialNamesUnavailable);
    setMoreFailed(false);
    setAwaitingMore(false);
    lastAppliedPageRef.current = initialPage;
    firstPageRef.current = initialPage;
    pageRef.current = initialPage;
    requestedResetKeyRef.current = null;
  }, [
    initialFailed,
    initialNamesUnavailable,
    initialPage,
    initialPosts,
    initialStudentsByUid,
    initialTotalPages,
    resetKey,
  ]);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  // Leaving the feed for another screen keeps how deep the visitor had gone, for a return by the back button.
  useEffect(() => {
    if (!feedVariant) {
      return;
    }
    return () => saveFeedPageDepth(getFeedRestoreStorage(), entryKey, pageRef.current - firstPageRef.current);
  }, [feedVariant, entryKey]);

  // Coming back by the back button, the pages that were open load again, one after the other, from the server. Each
  // history entry is handled once, so a second run of the effect (Strict Mode) does not undo the first.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new history entry starts a restore
  useEffect(() => {
    if (!feedVariant || navigationType !== "POP" || mountedByHydrationRef.current) {
      return;
    }
    if (restoreEntryRef.current === entryKey) {
      return;
    }
    restoreEntryRef.current = entryKey;
    const storage = getFeedRestoreStorage();
    const extraPages = takeFeedPageDepth(storage, entryKey);
    setRestore(
      extraPages > 0
        ? { targetPage: firstPageRef.current + extraPages, offset: readContentScrollPosition(storage, entryKey) }
        : null,
    );
  }, [entryKey]);

  // A restore never pulls the page back once the visitor scrolls on their own. While the first page has failed there is no
  // list to scroll, only the retry to press, so the restore waits for it.
  const restoring = restore !== null && !firstPageFailed;
  useEffect(() => {
    if (!restoring) {
      return;
    }
    const container = getContentScrollContainer();
    if (!container) {
      return;
    }
    // Pressing the retry of a failed page asks for the restore to go on, so it does not count as scrolling away.
    const dropRestore = (event: Event) => {
      if (!(event.target instanceof Node) || !retryRef.current?.contains(event.target)) {
        setRestore(null);
      }
    };
    for (const type of USER_SCROLL_EVENTS) {
      container.addEventListener(type, dropRestore, { passive: true });
    }
    return () => {
      for (const type of USER_SCROLL_EVENTS) {
        container.removeEventListener(type, dropRestore);
      }
    };
  }, [restoring]);

  const applyPage = useCallback((data: FeedPageData) => {
    setAwaitingMore(false);
    if (data.failed) {
      setMoreFailed(true);
      return;
    }
    if (data.page <= lastAppliedPageRef.current) {
      return;
    }
    lastAppliedPageRef.current = data.page;
    setMoreFailed(false);
    setPage(data.page);
    setTotalPages(data.totalPages);
    if (data.namesUnavailable) setNamesUnavailable(true);
    setStudentsByUid((previous) => ({ ...previous, ...data.studentsByUid }));
    setPosts((previous) => {
      const known = new Set(previous.map((post) => post.uid));
      return [...previous, ...data.posts.filter((post) => !known.has(post.uid))];
    });
  }, []);

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data || requestedResetKeyRef.current !== resetKey) {
      return;
    }
    let cancelled = false;
    Promise.resolve(fetcher.data.feed).then(
      (data) => {
        if (!cancelled) {
          applyPage(data);
        }
      },
      () => {
        if (!cancelled) {
          applyPage(FAILED_PAGE_PLACEHOLDER);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [fetcher.data, fetcher.state, resetKey, applyPage]);

  const loadNextPage = useCallback(() => {
    if (loading || !hasMore) {
      return;
    }
    requestedResetKeyRef.current = resetKey;
    setMoreFailed(false);
    setAwaitingMore(true);
    fetcher.load(getPageUrl(page + 1));
  }, [fetcher, getPageUrl, hasMore, loading, page, resetKey]);

  // Pages to restore load one after the other without a press. A failed page waits for its retry button.
  useEffect(() => {
    if (restore && page < restore.targetPage && hasMore && !loading && !moreFailed) {
      loadNextPage();
    }
  }, [restore, page, hasMore, loading, moreFailed, loadNextPage]);

  // Once the target page is on screen (or the list has no more pages), the saved scroll offset applies again: the shorter
  // list had clamped it. This runs after the render that holds the page, never before the pages have arrived.
  // A failed first page also says it is the last one, which is not the end of the list.
  const restoreReached = restore !== null && !firstPageFailed && (page >= restore.targetPage || !hasMore);
  useEffect(() => {
    if (!restore || !restoreReached || loading) {
      return;
    }
    setRestore(null);
    const container = getContentScrollContainer();
    if (container && restore.offset !== null && container.scrollTop < restore.offset - 1) {
      restoreContentScrollPosition(container, restore.offset);
    }
  }, [restore, restoreReached, loading]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    // A failed page waits for the retry button: scrolling must not request it again and again.
    if (!sentinel || !hasMore || moreFailed) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadNextPage();
        }
      },
      { rootMargin: "240px 0px 240px 0px", threshold: 0.1 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadNextPage, moreFailed]);

  const groups = useMemo(
    () => (feedVariant ? groupFeedPosts(posts) : posts.map((post) => [post])),
    [feedVariant, posts],
  );
  // On a phone the feed's list runs edge to edge, as the toolbar above it does.
  const surfaceClassName = feedVariant ? FEED_SURFACE_CLASS_NAME : "rounded-lg bg-v2-surface";

  if (initialFailed && posts.length === 0) {
    return <FeedFailed text={failedText} feed={feedVariant} />;
  }

  if (posts.length === 0) {
    return (
      <div className={cn(surfaceClassName, "px-v2-block-p py-10 text-center text-sm text-v2-fg-secondary")}>
        {emptyText}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-v2-block-gap">
      {namesUnavailable ? namesNotice : null}
      <div className={cn(surfaceClassName, "divide-y divide-v2-divider overflow-hidden")}>
        {groups.map((group) =>
          feedVariant ? (
            <FeedPostGroup
              key={group[0]?.uid}
              posts={group}
              signedIn={signedIn}
              studentsByUid={studentsByUid}
              now={now}
            />
          ) : (
            group.map((post) => (
              <FeedPost key={post.uid} post={post} signedIn={signedIn} studentsByUid={studentsByUid} />
            ))
          ),
        )}
        {feedVariant && loading ? <FeedSkeleton count={2} /> : null}
      </div>
      {loading ? (
        <p className="sr-only" role="status">
          {t.loading}
        </p>
      ) : null}
      {hasMore && !(feedVariant && loading) ? (
        <div ref={sentinelRef} className="flex flex-wrap items-center justify-center gap-2 py-2">
          {moreFailed ? (
            <StatusNotice tone="danger" Icon={ExclamationCircleIcon}>
              {t.loadMoreFailed}
            </StatusNotice>
          ) : null}
          <Button ref={retryRef} size={moreFailed ? "sm" : "md"} onClick={loadNextPage} disabled={loading}>
            {loading ? t.loading : moreFailed ? t.retry : t.loadMore}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
