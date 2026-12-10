import { describe, expect, it } from "@jest/globals";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { rankMatchedAtOnNewParties } from "~/db/postgres/raid-videos";

describe("rank match reset on new parties", () => {
  it("re-queues only videos without an exact match whose answer was not final", () => {
    const query = new PgDialect().sqlToQuery(rankMatchedAtOnNewParties(sql`TRUE`));
    expect(query.sql).toBe(
      'CASE WHEN (TRUE) AND "raid_videos"."rank_match" IS NULL AND "raid_videos"."rank_match_ranks_loaded" IS NOT NULL THEN NULL ELSE "raid_videos"."rank_matched_at" END',
    );
    expect(query.params).toEqual([]);
  });
});
