import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "@jest/globals";

const temporaryDirectories: string[] = [];

type Fixture = {
  migrations?: Record<string, string>;
  schema?: string;
  existing?: { migrations?: string[]; schema?: string[]; standardColumns?: string[] };
};

function createFixture({ migrations = {}, schema = "", existing = {} }: Fixture) {
  const directory = mkdtempSync(join(tmpdir(), "mollulog-migration-lint-"));
  temporaryDirectories.push(directory);
  const migrationsDirectory = join(directory, "migrations");
  mkdirSync(migrationsDirectory);
  for (const [filename, source] of Object.entries(migrations)) {
    writeFileSync(join(migrationsDirectory, filename), source);
  }
  const schemaFile = join(directory, "schema.ts");
  writeFileSync(schemaFile, schema);
  const listFile = join(directory, "existing-database-logic.json");
  writeFileSync(
    listFile,
    JSON.stringify({
      migrations: existing.migrations ?? [],
      schema: existing.schema ?? [],
      standardColumns: existing.standardColumns ?? [],
    }),
  );
  return { migrationsDirectory, schemaFile, listFile };
}

function runMigrationLint(args: string[] = []) {
  return spawnSync(process.execPath, [join(process.cwd(), "scripts/lint-postgres-migrations.mjs"), ...args], {
    encoding: "utf8",
  });
}

function lintFixture(fixture: Fixture) {
  const { migrationsDirectory, schemaFile, listFile } = createFixture(fixture);
  return runMigrationLint([migrationsDirectory, schemaFile, listFile]);
}

const couponsSchema = `
export const pgCouponsTable = pgTable("coupons", {
  id: integer().primaryKey().generatedByDefaultAsIdentity(),
});
`;

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("PostgreSQL migration lint", () => {
  it("allows the repository with its listed existing items", () => {
    const result = runMigrationLint();
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it.each([
    [
      "an inline REFERENCES",
      "CREATE TABLE example (\n  id integer PRIMARY KEY,\n  coupon_id integer NOT NULL REFERENCES coupons(id)\n);\n",
      "foreign key example(coupon_id) references coupons",
    ],
    [
      "a FOREIGN KEY table constraint",
      "CREATE TABLE example (\n  a integer,\n  b integer,\n  FOREIGN KEY (a, b) REFERENCES other (x, y)\n);\n",
      "foreign key example(a, b) references other",
    ],
    [
      "an added FOREIGN KEY constraint",
      "ALTER TABLE example ADD CONSTRAINT example_coupon_fk FOREIGN KEY (coupon_id) REFERENCES coupons (id);\n",
      "foreign key example(coupon_id) references coupons",
    ],
    [
      "an added column with REFERENCES",
      "ALTER TABLE example\n  ADD COLUMN coupon_id integer\n    REFERENCES coupons (id) ON DELETE CASCADE;\n",
      "foreign key example(coupon_id) references coupons",
    ],
    [
      "a CHECK constraint",
      "ALTER TABLE example ADD CONSTRAINT example_positive CHECK (value > 0);\n",
      "check example.example_positive",
    ],
    [
      "a column CHECK",
      "CREATE TABLE example (\n  value integer NOT NULL CHECK (value > 0)\n);\n",
      "check example.example_value_check",
    ],
    [
      "a trigger",
      "CREATE TRIGGER example_before_insert\nBEFORE INSERT ON example\nFOR EACH ROW EXECUTE FUNCTION example_fill();\n",
      "trigger example_before_insert on example",
    ],
    [
      "a function",
      "CREATE OR REPLACE FUNCTION public.example_fill() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n  RETURN NEW;\nEND;\n$$;\n",
      "function example_fill",
    ],
    [
      "a procedure",
      "CREATE PROCEDURE example_cleanup() LANGUAGE sql AS $$ DELETE FROM example $$;\n",
      "procedure example_cleanup",
    ],
    [
      "a CHECK on a domain",
      "CREATE DOMAIN positive_integer AS integer CHECK (VALUE > 0);\n",
      "unparsed CHECK ( at 20261201000100_new.sql:1",
    ],
    [
      "a foreign key added inside a DO block",
      "DO $$\nBEGIN\n  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'example_coupon_fk') THEN\n    ALTER TABLE example ADD CONSTRAINT example_coupon_fk FOREIGN KEY (coupon_id) REFERENCES coupons (id);\n  END IF;\nEND $$;\n",
      "unparsed FOREIGN KEY at 20261201000100_new.sql:4",
    ],
  ])("rejects %s in a migration", (_name, sql, key) => {
    const result = lintFixture({ migrations: { "20261201000100_new.sql": sql } });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("PostgreSQL migrations must not add foreign keys, CHECK constraints, triggers");
    expect(result.stderr).toContain(`- ${key} (`);
  });

  it.each([
    [
      "an index with an expression",
      "CREATE INDEX example_lower_name_idx ON example (lower(name));\n",
      "index example.example_lower_name_idx [expression]",
    ],
    [
      "an index with a parenthesized expression",
      "CREATE INDEX example_order_idx ON example ((coalesce(shown_at, created_at)) DESC, id DESC);\n",
      "index example.example_order_idx [expression]",
    ],
    [
      "a partial index",
      "CREATE UNIQUE INDEX example_active_uidx ON example (user_id) WHERE archived_at IS NULL;\n",
      "index example.example_active_uidx [WHERE]",
    ],
    [
      "a NULLS NOT DISTINCT index",
      "CREATE UNIQUE INDEX example_pair_uidx ON example (a, b) NULLS NOT DISTINCT;\n",
      "index example.example_pair_uidx [NULLS NOT DISTINCT]",
    ],
    [
      "a NULLS NOT DISTINCT unique constraint",
      "ALTER TABLE example ADD CONSTRAINT example_pair_key UNIQUE NULLS NOT DISTINCT (a, b);\n",
      "index example.example_pair_key [NULLS NOT DISTINCT]",
    ],
    [
      "an unnamed NULLS NOT DISTINCT unique constraint",
      "CREATE TABLE example (\n  a integer,\n  b integer,\n  UNIQUE NULLS NOT DISTINCT (a, b)\n);\n",
      "index example.example_a_b_key [NULLS NOT DISTINCT]",
    ],
    [
      "an index with CASE, NULLS NOT DISTINCT and WHERE",
      [
        "CREATE UNIQUE INDEX example_content_run_uidx",
        "  ON timeline_contents (",
        "    content_type,",
        "    content_uid,",
        "    (CASE WHEN content_type = 'event' THEN run_type END),",
        "    (CASE WHEN content_type = 'mini_event' THEN occurrence END)",
        "  ) NULLS NOT DISTINCT",
        "  WHERE content_uid IS NOT NULL AND content_type <> 'pickup';",
        "",
      ].join("\n"),
      "index timeline_contents.example_content_run_uidx [expression, NULLS NOT DISTINCT, WHERE]",
    ],
    [
      "an index with a quoted method",
      'CREATE UNIQUE INDEX example_active_uidx ON example USING "btree" (user_id) WHERE archived_at IS NULL;\n',
      "index example.example_active_uidx [WHERE]",
    ],
    [
      "an index inside a DO block",
      "DO $$\nBEGIN\n  CREATE UNIQUE INDEX example_active_uidx ON example (user_id) WHERE archived_at IS NULL;\nEND $$;\n",
      "unparsed CREATE UNIQUE INDEX at 20261201000100_new.sql:3",
    ],
  ])("rejects %s in a migration", (_name, sql, key) => {
    const result = lintFixture({ migrations: { "20261201000100_new.sql": sql } });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("or indexes with an expression, a WHERE clause or NULLS NOT DISTINCT");
    expect(result.stderr).toContain(`- ${key} (`);
  });

  it("allows indexes and unique constraints over plain columns", () => {
    const result = lintFixture({
      migrations: {
        "20261201000100_create.sql": [
          "CREATE TABLE example (id integer PRIMARY KEY, created_at timestamptz, updated_at timestamptz, a text UNIQUE, b text, c text, UNIQUE (b, c));",
          "CREATE INDEX example_a_idx ON example (a DESC NULLS LAST, id);",
          'CREATE UNIQUE INDEX IF NOT EXISTS example_b_uidx ON ONLY example USING btree (b COLLATE "C" text_pattern_ops);',
          "CREATE INDEX CONCURRENTLY example_c_idx ON public.example (c) INCLUDE (a);",
          "",
        ].join("\n"),
      },
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("does not report indexes that a later migration drops, and follows a renamed index", () => {
    const result = lintFixture({
      migrations: {
        "20261201000100_create.sql": [
          "CREATE TABLE a (id integer, created_at timestamptz, updated_at timestamptz, b integer, c integer, CONSTRAINT a_pair_key UNIQUE NULLS NOT DISTINCT (b, c));",
          "CREATE INDEX a_b_idx ON a (b) WHERE b IS NOT NULL;",
          "CREATE INDEX a_c_idx ON a (lower(c::text));",
          "CREATE INDEX a_id_idx ON a (id) WHERE id > 0;",
          "CREATE TABLE d (id integer, created_at timestamptz, updated_at timestamptz);",
          "CREATE INDEX d_id_idx ON d (id) WHERE id > 0;",
          "",
        ].join("\n"),
        "20261201000200_drop.sql": [
          "ALTER TABLE a DROP CONSTRAINT a_pair_key;",
          "DROP INDEX IF EXISTS a_b_idx;",
          "ALTER TABLE a DROP COLUMN c;",
          "DROP TABLE d;",
          "ALTER INDEX a_id_idx RENAME TO a_positive_id_idx;",
          "",
        ].join("\n"),
      },
      existing: { migrations: ["index a.a_positive_id_idx"] },
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("ignores keywords inside comments, strings and function bodies", () => {
    const result = lintFixture({
      migrations: {
        "20261201000100_comment.sql":
          "-- CHECK (value > 0) REFERENCES coupons\n/* CREATE TRIGGER x */\nSELECT 'CHECK (1)';\nDO $$ BEGIN PERFORM 1 FROM example WHERE note = 'REFERENCES'; END $$;\n",
      },
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("does not report items that a later migration drops", () => {
    const { migrationsDirectory, schemaFile, listFile } = createFixture({
      migrations: {
        "20261201000100_create.sql": [
          "CREATE TABLE a (id integer PRIMARY KEY, created_at timestamptz, updated_at timestamptz, b_id integer REFERENCES b(id), c_id integer REFERENCES c(id));",
          "CREATE TABLE d (id integer, created_at timestamptz, updated_at timestamptz, e_id integer REFERENCES e(id));",
          "CREATE FUNCTION fill() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;",
          "CREATE TRIGGER fill_before_insert BEFORE INSERT ON a FOR EACH ROW EXECUTE FUNCTION fill();",
          "",
        ].join("\n"),
        "20261201000200_drop.sql": [
          "ALTER TABLE a DROP CONSTRAINT a_b_id_fkey;",
          "ALTER TABLE a DROP COLUMN c_id;",
          "DROP TABLE IF EXISTS d;",
          "DROP TRIGGER fill_before_insert ON a;",
          "DROP FUNCTION IF EXISTS fill();",
          "",
        ].join("\n"),
      },
      // The partial indexes of the real pair below, which stay.
      existing: {
        migrations: [
          "index timeline_content_recruitment_groups.timeline_content_recruitment_groups_group_uid_idx",
          "index timeline_content_recruitment_groups.timeline_content_recruitment_groups_content_group_uidx",
          "index timeline_content_forecast_students.timeline_content_forecast_students_group_student_uidx",
          "index timeline_content_forecast_students.timeline_content_forecast_students_given_student_uidx",
        ],
      },
    });
    // The real pair whose dropped constraint has a name PostgreSQL shortened to 63 characters.
    for (const filename of [
      "20261128150000_create_timeline_content_recruitment_groups.sql",
      "20261128170000_drop_timeline_content_forecast_student_group_foreign_key.sql",
    ]) {
      copyFileSync(join("db/postgres/migrations", filename), join(migrationsDirectory, filename));
    }

    const result = runMigrationLint([migrationsDirectory, schemaFile, listFile]);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("keeps a foreign key that references a dropped table unless the drop cascades", () => {
    const migrations = (drop: string) => ({
      "20261201000100_create.sql":
        "CREATE TABLE a (id integer PRIMARY KEY, created_at timestamptz, updated_at timestamptz);\nCREATE TABLE b (id integer, created_at timestamptz, updated_at timestamptz, a_id integer REFERENCES a(id));\n",
      "20261201000200_drop.sql": `${drop}\n`,
    });
    const kept = lintFixture({ migrations: migrations("DROP TABLE a;") });
    expect(kept.status).toBe(1);
    expect(kept.stderr).toContain("- foreign key b(a_id) references a (");

    const cascaded = lintFixture({ migrations: migrations("DROP TABLE a CASCADE;") });
    expect(cascaded.stderr).toBe("");
    expect(cascaded.status).toBe(0);
  });

  it("follows a renamed table", () => {
    const result = lintFixture({
      migrations: {
        "20261201000100_create.sql":
          "CREATE TABLE a (id integer, created_at timestamptz, updated_at timestamptz, b_id integer REFERENCES b(id));\n",
        "20261201000200_rename.sql":
          "ALTER TABLE a RENAME TO zzz_a;\nALTER TABLE zzz_a RENAME COLUMN b_id TO old_b_id;\n",
      },
      existing: { migrations: ["foreign key zzz_a(old_b_id) references b"] },
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it.each([
    [
      ".references()",
      `
export const pgCouponRegistrationsTable = pgTable(
  "coupon_registrations",
  {
    couponId: integer("coupon_id")
      .notNull()
      .references(() => pgCouponsTable.id, { onDelete: "cascade" }),
  },
);
`,
      "foreign key coupon_registrations(coupon_id) references coupons",
    ],
    [
      "foreignKey()",
      `
export const pgCouponRegistrationsTable = pgTable(
  "coupon_registrations",
  {
    couponId: integer("coupon_id").notNull(),
  },
  (table) => [foreignKey({ columns: [table.couponId], foreignColumns: [pgCouponsTable.id] })],
);
`,
      "foreign key coupon_registrations(coupon_id) references coupons",
    ],
    [
      "check()",
      `
export const pgCouponRegistrationsTable = pgTable(
  "coupon_registrations",
  { value: integer().notNull() },
  (table) => [check("coupon_registrations_positive", sql\`\${table.value} > 0\`)],
);
`,
      "check coupon_registrations.coupon_registrations_positive",
    ],
    [
      "raw trigger SQL",
      `
export const pgCouponRegistrationsTable = pgTable("coupon_registrations", { value: integer() });
export const trigger = sql\`CREATE TRIGGER coupon_fill BEFORE INSERT ON coupon_registrations\`;
`,
      "unparsed SQL CREATE TRIGGER at schema.ts:7",
    ],
    [
      "index with an sql expression",
      `
export const pgCouponRegistrationsTable = pgTable(
  "coupon_registrations",
  { name: text().notNull() },
  (table) => [index("coupon_registrations_name_idx").on(sql\`lower(\${table.name})\`)],
);
`,
      "index coupon_registrations.coupon_registrations_name_idx [expression]",
    ],
    [
      "partial index with a constant name",
      `
const ACTIVE_INDEX = "coupon_registrations_active_uidx";
export const pgCouponRegistrationsTable = pgTable(
  "coupon_registrations",
  { userId: integer("user_id"), archivedAt: timestamptz("archived_at") },
  (table) => [uniqueIndex(ACTIVE_INDEX).on(table.userId).where(sql\`\${table.archivedAt} is null\`)],
);
`,
      "index coupon_registrations.coupon_registrations_active_uidx [WHERE]",
    ],
    [
      "NULLS NOT DISTINCT unique constraint",
      `
export const pgCouponRegistrationsTable = pgTable(
  "coupon_registrations",
  { a: integer(), b: integer() },
  (table) => [unique("coupon_registrations_pair_key").on(table.a, table.b).nullsNotDistinct()],
);
`,
      "index coupon_registrations.coupon_registrations_pair_key [NULLS NOT DISTINCT]",
    ],
    [
      "column-level NULLS NOT DISTINCT unique",
      `
export const pgCouponRegistrationsTable = pgTable("coupon_registrations", {
  code: text().unique("coupon_registrations_code_key", { nulls: "not distinct" }),
});
`,
      "index coupon_registrations.coupon_registrations_code_key [NULLS NOT DISTINCT]",
    ],
    [
      "unnamed column-level NULLS NOT DISTINCT unique",
      `
export const pgCouponRegistrationsTable = pgTable("coupon_registrations", {
  couponCode: text("coupon_code").unique(undefined, { nulls: "not distinct" }),
});
`,
      "index coupon_registrations.coupon_registrations_coupon_code_unique [NULLS NOT DISTINCT]",
    ],
  ])("rejects a Drizzle schema %s declaration", (_name, declaration, key) => {
    const result = lintFixture({ schema: couponsSchema + declaration });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("The Drizzle schema must not add foreign keys, CHECK constraints, triggers");
    expect(result.stderr).toContain(`- ${key} (`);
  });

  it("allows Drizzle indexes and unique constraints over plain columns", () => {
    const result = lintFixture({
      schema: `${couponsSchema}
export const pgCouponRegistrationsTable = pgTable(
  "coupon_registrations",
  { uid: text().notNull().unique(), a: integer(), b: integer() },
  (table) => [
    index("coupon_registrations_a_idx").on(table.a.desc(), table.b),
    uniqueIndex("coupon_registrations_b_uidx").using("btree", table.b.op("int4_ops")),
    unique("coupon_registrations_pair_key").on(table.a, table.b),
  ],
);
`,
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("ignores Drizzle keywords inside comments", () => {
    const result = lintFixture({
      schema: `${couponsSchema}// .references(() => pgCouponsTable.id) and check("x", sql\`1\`)\n`,
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("allows a listed existing item", () => {
    const result = lintFixture({
      migrations: {
        "20261201000100_create.sql":
          "CREATE TABLE a (id integer, created_at timestamptz, updated_at timestamptz, b_id integer REFERENCES b(id));\n",
      },
      existing: { migrations: ["foreign key a(b_id) references b"] },
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("rejects a listed migration item that no longer exists", () => {
    const result = lintFixture({
      migrations: {
        "20261201000100_create.sql":
          "CREATE TABLE a (id integer, created_at timestamptz, updated_at timestamptz, b_id integer REFERENCES b(id));\n",
        "20261201000200_drop.sql": "ALTER TABLE a DROP CONSTRAINT a_b_id_fkey;\n",
      },
      existing: { migrations: ["foreign key a(b_id) references b"] },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("(migrations) lists items that are no longer in PostgreSQL migrations");
    expect(result.stderr).toContain("- foreign key a(b_id) references b");
  });

  it("rejects a listed schema item that no longer exists", () => {
    const result = lintFixture({
      schema: couponsSchema,
      existing: { schema: ["foreign key coupon_registrations(coupon_id) references coupons"] },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("(schema) lists items that are no longer in the Drizzle schema");
    expect(result.stderr).toContain("- foreign key coupon_registrations(coupon_id) references coupons");
  });

  describe("standard columns", () => {
    it("fails on a table without id, created_at or updated_at", () => {
      const result = lintFixture({
        migrations: {
          "20261201000100_create.sql": "CREATE TABLE logs (id integer PRIMARY KEY, created_at timestamptz);\n",
        },
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Every table needs id, created_at, updated_at:");
      expect(result.stderr).toContain("- table logs lacks updated_at (20261201000100_create.sql:1");
    });

    it("follows added, renamed and dropped columns and tables, and leaves out retired tables", () => {
      const result = lintFixture({
        migrations: {
          "20261201000100_create.sql":
            "CREATE TABLE a (id integer, created_at timestamptz, made_at timestamptz);\nCREATE TABLE b (value text);\nCREATE TABLE c (value text);\n",
          "20261201000200_alter.sql":
            "ALTER TABLE a RENAME COLUMN made_at TO updated_at;\nALTER TABLE b ADD COLUMN id integer, ADD COLUMN created_at timestamptz, ADD updated_at timestamptz, ADD CONSTRAINT b_id_key UNIQUE (id);\nALTER TABLE c RENAME TO zzz_c;\nCREATE TABLE d (value text);\nDROP TABLE d;\n",
        },
      });
      expect(result.stderr).toBe("");
      expect(result.status).toBe(0);
    });

    it("fails when a later migration drops a standard column", () => {
      const result = lintFixture({
        migrations: {
          "20261201000100_create.sql": "CREATE TABLE a (id integer, created_at timestamptz, updated_at timestamptz);\n",
          "20261201000200_alter.sql": "ALTER TABLE a DROP COLUMN updated_at;\n",
        },
      });
      expect(result.stderr).toContain("- table a lacks updated_at");
    });

    it("allows a listed existing table and fails on a listed table that no longer lacks the columns", () => {
      const listed = lintFixture({
        migrations: { "20261201000100_create.sql": "CREATE TABLE logs (id integer, created_at timestamptz);\n" },
        existing: { standardColumns: ["table logs lacks updated_at"] },
      });
      expect(listed.stderr).toBe("");
      expect(listed.status).toBe(0);

      const stale = lintFixture({
        migrations: {
          "20261201000100_create.sql":
            "CREATE TABLE logs (id integer, created_at timestamptz, updated_at timestamptz);\n",
        },
        existing: { standardColumns: ["table logs lacks updated_at"] },
      });
      expect(stale.status).toBe(1);
      expect(stale.stderr).toContain("(standardColumns) lists tables that no longer lack those columns");
    });
  });
});
