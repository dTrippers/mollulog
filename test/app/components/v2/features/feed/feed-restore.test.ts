import { describe, expect, it } from "@jest/globals";
import { saveFeedPageDepth, takeFeedPageDepth } from "~/components/v2/features/feed/feed-restore";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    raw: () => values,
  };
}

describe("feed page depth", () => {
  it("returns the saved depth of a history entry once", () => {
    const storage = memoryStorage();
    saveFeedPageDepth(storage, "entry-a", 2);
    expect(takeFeedPageDepth(storage, "entry-a")).toBe(2);
    expect(takeFeedPageDepth(storage, "entry-a")).toBe(0);
  });

  it("keeps depths of different history entries apart, with and without a type filter", () => {
    const storage = memoryStorage();
    saveFeedPageDepth(storage, "/community", 1);
    saveFeedPageDepth(storage, "/community?type=youtube_video", 3);
    expect(takeFeedPageDepth(storage, "/community?type=youtube_video")).toBe(3);
    expect(takeFeedPageDepth(storage, "/community")).toBe(1);
  });

  it("saves nothing when no page was loaded after the first", () => {
    const storage = memoryStorage();
    saveFeedPageDepth(storage, "entry-a", 0);
    expect(takeFeedPageDepth(storage, "entry-a")).toBe(0);
    expect([...storage.raw().values()].every((value) => value === "[]")).toBe(true);
  });

  it("stores page counts only, never posts", () => {
    const storage = memoryStorage();
    saveFeedPageDepth(storage, "entry-a", 2);
    expect([...storage.raw().values()].join("")).toBe('[{"entryKey":"entry-a","extraPages":2}]');
  });

  it("ignores a broken or missing store", () => {
    const broken = { getItem: () => "{not json", setItem: () => {} };
    expect(takeFeedPageDepth(broken, "entry-a")).toBe(0);
    expect(takeFeedPageDepth(null, "entry-a")).toBe(0);
    expect(() => saveFeedPageDepth(null, "entry-a", 2)).not.toThrow();
  });

  it("keeps only the most recent entries", () => {
    const storage = memoryStorage();
    for (let index = 0; index < 40; index += 1) {
      saveFeedPageDepth(storage, `entry-${index}`, 1);
    }
    expect(takeFeedPageDepth(storage, "entry-0")).toBe(0);
    expect(takeFeedPageDepth(storage, "entry-39")).toBe(1);
  });
});
