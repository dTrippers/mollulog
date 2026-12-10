import { describe, expect, it } from "@jest/globals";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { rankMatchResetCondition } from "~/db/postgres/raid-videos";

describe("rank match reset on new parties", () => {
  it("re-queues only videos without an exact match whose answer was not final", () => {
    const query = new PgDialect().sqlToQuery(rankMatchResetCondition(["v1", "v1", "v2"]) as SQL);
    expect(query.sql).toContain('"raid_videos"."rank_match_ranks_loaded" is not null');
    expect(query.sql).toContain('NOT EXISTS (SELECT 1 FROM "raid_video_rank_matches"');
    expect(query.params).toEqual(["v1", "v2"]);
  });
});
