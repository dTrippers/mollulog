import { describe, expect, it } from "@jest/globals";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { PgDialect } from "drizzle-orm/pg-core";
import {
  raidVideoClassificationsStatement,
  raidVideosToClassifyWhere,
  rankMatchedAtOnNewParties,
} from "~/db/postgres/raid-videos";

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
    const query = new PgDialect().sqlToQuery(
      raidVideosToClassifyWhere({ afterId: 42, promptVersion: "v2", currentWithoutAuto: [] })!,
    );
    expect(query.sql).toBe(
      '("raid_videos"."id" > $1 and ("raid_videos"."classified_at" is null or "raid_videos"."classification"->>\'promptVersion\' IS DISTINCT FROM $2))',
    );
    expect(query.params).toEqual([42, "v2"]);
  });

  it("keeps a classification of an earlier version current while its auto is null", () => {
    const query = new PgDialect().sqlToQuery(
      raidVideosToClassifyWhere({ afterId: 0, promptVersion: "v3", currentWithoutAuto: ["v2"] })!,
    );
    expect(query.sql).toBe(
      '("raid_videos"."id" > $1 and ("raid_videos"."classified_at" is null or ("raid_videos"."classification"->>\'promptVersion\' IS DISTINCT FROM $2 and NOT COALESCE("raid_videos"."classification"->>\'promptVersion\' IN ($3) AND "raid_videos"."classification"->>\'auto\' IS NULL, false))))',
    );
    expect(query.params).toEqual([0, "v3", "v2"]);
  });
});

describe("classification save", () => {
  it("stores every video in one statement, filling only empty stored values", () => {
    const update = (youtubeId: string) => ({
      youtubeId,
      classification: { promptVersion: "v2" } as never,
      raidType: "",
      isMock: true,
      score: 123,
      approximateScore: null,
      terrain: "street",
      defenseType: "light",
    });
    const query = raidVideoClassificationsStatement(
      drizzle.mock(),
      Array.from({ length: 500 }, (_, i) => update(`v${i}`)),
      "2026-12-11T00:00:00.000Z",
    ).toSQL();
    expect(query.sql).toBe(
      'update "raid_videos" set "raid_type" = CASE WHEN "raid_videos"."raid_type" = \'\' AND u.raid_type IS NOT NULL THEN u.raid_type ELSE "raid_videos"."raid_type" END, "defense_type" = CASE WHEN "raid_videos"."defense_type" = \'unknown\' AND u.defense_type IS NOT NULL THEN u.defense_type ELSE "raid_videos"."defense_type" END, "terrain" = COALESCE("raid_videos"."terrain", u.terrain), "score" = COALESCE("raid_videos"."score", u.score), "approximate_score" = COALESCE("raid_videos"."approximate_score", u.approximate_score), "is_mock" = "raid_videos"."is_mock" OR u.is_mock, "classification" = u.classification, "classified_at" = $1, "updated_at" = now() from jsonb_to_recordset($2::jsonb) AS u(youtube_id text, classification jsonb, raid_type text, is_mock boolean, score bigint, approximate_score bigint, terrain text, defense_type text) where "raid_videos"."youtube_id" = u.youtube_id',
    );
    expect(query.params).toHaveLength(2);
    const rows = JSON.parse(query.params[1] as string);
    expect(rows).toHaveLength(500);
    expect(rows[0]).toEqual({
      youtube_id: "v0",
      classification: { promptVersion: "v2" },
      raid_type: null,
      is_mock: true,
      score: 123,
      approximate_score: null,
      terrain: "street",
      defense_type: "light",
    });
  });
});
