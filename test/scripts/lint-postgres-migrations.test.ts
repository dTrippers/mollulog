import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "@jest/globals";

const temporaryDirectories: string[] = [];

type Fixture = {
  migrations?: Record<string, string>;
  schema?: string;
  existing?: { migrations?: string[]; schema?: string[] };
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
  writeFileSync(listFile, JSON.stringify({ migrations: existing.migrations ?? [], schema: existing.schema ?? [] }));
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
          "CREATE TABLE a (id integer PRIMARY KEY, b_id integer REFERENCES b(id), c_id integer REFERENCES c(id));",
          "CREATE TABLE d (e_id integer REFERENCES e(id));",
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
        "CREATE TABLE a (id integer PRIMARY KEY);\nCREATE TABLE b (a_id integer REFERENCES a(id));\n",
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
        "20261201000100_create.sql": "CREATE TABLE a (b_id integer REFERENCES b(id));\n",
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
  ])("rejects a Drizzle schema %s declaration", (_name, declaration, key) => {
    const result = lintFixture({ schema: couponsSchema + declaration });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("The Drizzle schema must not add foreign keys, CHECK constraints, triggers");
    expect(result.stderr).toContain(`- ${key} (`);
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
      migrations: { "20261201000100_create.sql": "CREATE TABLE a (b_id integer REFERENCES b(id));\n" },
      existing: { migrations: ["foreign key a(b_id) references b"] },
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("rejects a listed migration item that no longer exists", () => {
    const result = lintFixture({
      migrations: {
        "20261201000100_create.sql": "CREATE TABLE a (b_id integer REFERENCES b(id));\n",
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
});
