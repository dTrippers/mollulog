// A back navigation to the feed returns to the same post, even one past the first page. The page has the loaded posts
// only in memory, so what is kept is how many further pages were open when the visitor left: the feed loads that many
// pages again from the server (as the visitor's own account), then the saved scroll offset applies. No post is stored.
// Storage is per tab session. A reload or a direct link finds nothing here, because the entry is saved only when the
// feed unmounts on a navigation inside the app, and it is taken (removed) when it is read.
const FEED_PAGE_DEPTH_KEY = "mllg:community-feed-page-depth";
const MAX_FEED_DEPTH_ENTRIES = 30;

type StorageLike = Pick<Storage, "getItem" | "setItem">;
type FeedDepthEntry = { entryKey: string; extraPages: number };

function isFeedDepthEntry(value: unknown): value is FeedDepthEntry {
  return (
    typeof value === "object" &&
    value !== null &&
    "entryKey" in value &&
    typeof value.entryKey === "string" &&
    "extraPages" in value &&
    typeof value.extraPages === "number" &&
    Number.isInteger(value.extraPages) &&
    value.extraPages > 0
  );
}

function readEntries(storage: StorageLike | null): FeedDepthEntry[] {
  if (!storage) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(storage.getItem(FEED_PAGE_DEPTH_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isFeedDepthEntry) : [];
  } catch {
    return [];
  }
}

function writeEntries(storage: StorageLike | null, entries: FeedDepthEntry[]): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(FEED_PAGE_DEPTH_KEY, JSON.stringify(entries.slice(-MAX_FEED_DEPTH_ENTRIES)));
  } catch {
    // A blocked or unavailable session store only costs the restored depth.
  }
}

// Remembers how many pages were loaded after the first one. Nothing is kept when there were none.
export function saveFeedPageDepth(storage: StorageLike | null, entryKey: string, extraPages: number): void {
  if (!entryKey) {
    return;
  }
  const others = readEntries(storage).filter((entry) => entry.entryKey !== entryKey);
  writeEntries(storage, extraPages > 0 ? [...others, { entryKey, extraPages: Math.floor(extraPages) }] : others);
}

// Reads the saved depth of a history entry and removes it, so it applies to one return only.
export function takeFeedPageDepth(storage: StorageLike | null, entryKey: string): number {
  const entries = readEntries(storage);
  const found = entries.find((entry) => entry.entryKey === entryKey);
  if (!found) {
    return 0;
  }
  writeEntries(
    storage,
    entries.filter((entry) => entry.entryKey !== entryKey),
  );
  return found.extraPages;
}

export function getFeedRestoreStorage(): StorageLike | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
