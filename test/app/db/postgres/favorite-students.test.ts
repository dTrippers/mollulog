import { describe, expect, it, jest } from "@jest/globals";
import type { Client } from "pg";
import {
  getPostgresFavoritedCounts,
  getPostgresProvisionalFavoriteGroups,
  getPostgresUserFavoritedStudents,
  movePostgresProvisionalFavorites,
  setPostgresFavoriteState,
} from "~/db/postgres/favorite-students";

function createClient(rowsFor: (sql: string) => unknown[][]) {
  const query = jest.fn(async (config: { text: string }, _values?: unknown[]) => ({
    rows: rowsFor(config.text),
    rowCount: 1,
  }));
  const client = {
    connect: jest.fn(async () => undefined),
    end: jest.fn(async () => undefined),
    query,
  } as unknown as Client;
  return { client, query };
}

const env = { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive };

describe("PostgreSQL favorite students", () => {
  it("reads signed-in favorites from canonical rows", async () => {
    const { client, query } = createClient(() => [["favorite-1", "student-1", "content-1"]]);

    await expect(
      getPostgresUserFavoritedStudents(env, 10, "content-1", { createClient: () => client }),
    ).resolves.toEqual([{ uid: "favorite-1", studentId: "student-1", contentId: "content-1" }]);

    const sql = (query.mock.calls[0]?.[0] as { text: string }).text;
    expect(sql).toContain('from "content_favorite_students"');
    expect(sql).toContain('"user_id" = $1');
    expect(sql).toContain('"student_uid"');
    expect(sql).toContain('"timeline_content_uid" = $2');
    expect(sql).not.toContain('"student_id"');
    expect(sql).not.toContain('"content_id"');
  });

  it("aggregates public counts directly from canonical rows", async () => {
    const { client, query } = createClient(() => [["student-1", "content-1", 3]]);

    await expect(
      getPostgresFavoritedCounts(env, ["student-1", "student-1"], { createClient: () => client }),
    ).resolves.toEqual([{ studentId: "student-1", contentId: "content-1", count: 3 }]);

    const sql = (query.mock.calls[0]?.[0] as { text: string }).text;
    expect(sql).toContain("count(*)");
    expect(sql).toContain('from "content_favorite_students"');
    expect(sql).toContain('"student_uid"');
    expect(sql).toContain('"timeline_content_uid"');
    expect(sql).not.toContain("content_favorite_counts");
    expect((query.mock.calls[0]?.[1] as unknown[]).filter((value) => value === "student-1")).toHaveLength(1);
  });

  it("keeps direct PostgreSQL favorite and unfavorite idempotent", async () => {
    const { client, query } = createClient(() => []);
    const options = { createClient: () => client };
    const key = { userId: 10, studentId: "student-1", contentId: "content-1" };

    await setPostgresFavoriteState(env, key, true, options);
    await setPostgresFavoriteState(env, key, false, options);

    const sqlTexts = query.mock.calls.map(([config]) => (config as { text: string }).text);
    expect(sqlTexts[0]).toContain("do nothing");
    expect(sqlTexts[1]).toContain('delete from "content_favorite_students"');
  });

  it("counts provisional favorites by content and key", async () => {
    const { client, query } = createClient(() => [["content-1", "provisional:s2hbca", "14"]]);

    await expect(getPostgresProvisionalFavoriteGroups(env, { createClient: () => client })).resolves.toEqual([
      { contentId: "content-1", provisionalKey: "provisional:s2hbca", favoriteRows: 14 },
    ]);

    const [config, values] = query.mock.calls[0] ?? [];
    expect((config as { text: string }).text).toContain('"student_uid" like $1');
    expect(values).toEqual(["provisional:%"]);
  });

  it("moves provisional favorites in one transaction, dropping a user's duplicate first", async () => {
    const query = jest.fn(async (config: string | { text: string }, _values?: unknown[]) => {
      const text = typeof config === "string" ? config : config.text;
      return { rows: [], rowCount: text.includes("DELETE") ? 1 : text.includes("UPDATE") ? 13 : 0 };
    });
    const client = {
      connect: jest.fn(async () => undefined),
      end: jest.fn(async () => undefined),
      query,
    } as unknown as Client;

    await expect(
      movePostgresProvisionalFavorites(
        env,
        { contentId: "content-1", provisionalKey: "provisional:s2hbca", targetUid: "10155" },
        { createClient: () => client },
      ),
    ).resolves.toEqual({ removedDuplicates: 1, moved: 13 });

    const texts = query.mock.calls.map(([config]) => (typeof config === "string" ? config : config.text));
    expect(texts[0]).toBe("begin");
    expect(texts[1]).toContain("DELETE FROM content_favorite_students");
    expect(texts[2]).toContain("UPDATE content_favorite_students");
    expect(texts[3]).toBe("commit");
    expect(query.mock.calls[1]?.[1]).toEqual(["provisional:s2hbca", "content-1", "10155"]);
    expect(query.mock.calls[2]?.[1]).toEqual(["10155", "provisional:s2hbca", "content-1"]);
  });
});
