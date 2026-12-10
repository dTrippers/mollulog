import { describe, expect, it } from "@jest/globals";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { raidVideosToClassifyWhere, rankMatchedAtOnNewParties } from "~/db/postgres/raid-videos";

describe("rank match reset on new parties", () => {
  it("re-queues only videos without an exact match whose answer was not final", () => {
    const query = new PgDialect().sqlToQuery(rankMatchedAtOnNewParties(sql`TRUE`));
    expect(query.sql).toBe(
      'CASE WHEN (TRUE) AND "raid_videos"."rank_match" IS NULL AND "raid_videos"."rank_match_ranks_loaded" IS NOT NULL THEN NULL ELSE "raid_videos"."rank_matched_at" END',
    );
    expect(query.params).toEqual([]);
  });
});

describe("videos to classify", () => {
  it("takes videos after the cursor never classified or classified with another prompt version", () => {
    const query = new PgDialect().sqlToQuery(raidVideosToClassifyWhere(42, "v2")!);
    expect(query.sql).toBe(
      '("raid_videos"."id" > $1 and ("raid_videos"."classified_at" is null or "raid_videos"."classification"->>\'promptVersion\' IS DISTINCT FROM $2))',
    );
    expect(query.params).toEqual([42, "v2"]);
  });
});
