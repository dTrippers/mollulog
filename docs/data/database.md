# Database

MolluLog의 runtime persistence는 PostgreSQL을 canonical store로 사용하며 Workers SSR/BFF에서 Hyperdrive를 거쳐 operation-scoped client로 접근합니다.

## Stack

- Database: PostgreSQL
- Connection path: Workers → uncached Hyperdrive → PostgreSQL
- ORM: Drizzle ORM with `drizzle-orm/node-postgres`
- PostgreSQL schemas: `app/db/postgres/schema.ts`
- PostgreSQL schema migrations: `db/postgres/migrations/*.sql`
- Retired migrations from a former store: `db/migrations/*.sql` (do not add to or apply them)

## Where models are defined

Domain models and PostgreSQL repositories are separated by responsibility.

- `app/models/*.ts` preserves domain-facing API and user-visible behavior.
- `app/db/postgres/*.ts` owns PostgreSQL queries, transforms, and operation spans.
- `app/db/postgres/schema.ts` is the typed PostgreSQL schema source.
- `app/domain` contains pure calculations and validation without database I/O.

Database access uses `withPostgresClient` from `app/lib/postgres.server.ts`. A repository creates and releases its client inside one operation; clients are never kept in module or request-global state. A transaction may span only the statements owned by that operation.

## Schema and type rules

- Every table has a generated `id` identity, `created_at` and `updated_at`, even one whose rows are never changed, such as an audit or event log. `pnpm run lint:postgres-migrations` checks it; the tables that existed without one of them when the rule was set are listed under `standardColumns` in `db/postgres/existing-database-logic.json`, and adding the column to one means removing its entry.
- Use PostgreSQL-native `timestamptz`, `boolean`, `jsonb`, identity columns, indexes, and unique indexes.
- Keep user-visible JSON/domain types at the repository boundary. Malformed required data is an explicit failure, not a fake empty value.
- Keep natural-key uniqueness and ordering in the schema and query. Add an index for every repeated lookup/order path.
- Domain validation belongs in application code and tests. Structural constraints such as `PRIMARY KEY`, `NOT NULL`, and unique indexes over columns belong in the migration.
- The database holds no business logic: do not add `CHECK` constraints, foreign keys, triggers, functions or procedures, in a migration or in the Drizzle schema (`.references()`, `foreignKey()`, `check()`). Validate value ranges and domain rules in application code, keep a reference as a plain column, and delete dependent rows in the application code that deletes the parent. Plain and unique indexes over columns are fine; an index or unique constraint with an expression (such as `CASE` or `coalesce(...)`), a `WHERE` clause, or `NULLS NOT DISTINCT` is not (in Drizzle: an `sql` argument to `.on()`, `.where()`, `.nullsNotDistinct()`, or a column's `.unique(name, { nulls: "not distinct" })`).
- `pnpm run lint:postgres-migrations` enforces this. It replays the migrations, so an item that a later migration drops (or an index it drops or renames) no longer counts, and it also reads the Drizzle schema. The items that already exist are listed by name in `db/postgres/existing-database-logic.json`; the lint fails on an item that is not listed and on a listed item that no longer exists, so remove an entry in the change that removes the item.
- The approved Pyroxene receipt `v1:` UTF-8 base64url representation is stable and must not be changed by unrelated work.

## PostgreSQL migration procedure

For the shared local development DB, follow [Local development](../development.md).
Run `mise exec -- pnpm dev:db:migrate <new-file.sql>` for the task's selected SQL.
Existing untracked files have unknown application history and must not be replayed.
This local command is separate from the production procedure below.

A migration changes the schema only. One-off data scripts such as backfills and conversions are run by the owner and are not kept in the repository.

Migration files use `yyyymmddhhmmss_{name}.sql` and are applied through the repository's approved PostgreSQL migration process. Apply and verify every required migration before deploying code that depends on the new schema. Runtime deploy commands never apply schema migrations automatically.

## Student state tables

- The `nullable_semantics_enabled` value of the `default` row in `student_state_migration_control` selects how a student's current state and targets are written. Every writer runs inside `withStudentStateProjection` and branches on its `mode`.
- On (`nullable`): writers use only the canonical tables `student_states` and `student_targets`, and each change adds a `student_state_audits` row. Production runs in this mode, and turning it on cannot be undone: fix a problem with a compatible forward change, never by switching it off. The legacy tables `recruited_students`, `student_growth`, and `relationship_levels` no longer receive production writes, so new student state belongs in the canonical tables.
- Off (`legacy`): writers update the legacy tables and project them into the canonical tables. The shared local database runs in this mode.

## Retiring tables and columns

- Do not drop a table or column. A table that no code reads stays in place, and in `app/db/postgres/schema.ts`, until a later change retires it.
- Retire a table by renaming it with the `zzz_` prefix (`ALTER TABLE x RENAME TO zzz_x;`) in its own migration, applied after every running deployment has stopped reading and writing it. The same change removes the table from `schema.ts`. Earlier retirements follow this pattern, for example `20260929000100_rename_legacy_planner_tables_with_zzz_prefix.sql`.
- A `DROP` is acceptable only when a preceding step has already preserved all of that data intact elsewhere, for example a migration that copies every value into the new table or column before dropping the old one. A copy that keeps only some columns or converts values lossily does not qualify.

## Operational safety

- Do not print or persist database credentials. Read the approved 1Password fields individually and unset the variables after the operation.
- Run production schema changes in an explicitly approved operator window and verify the exact migration state before deploying dependent code.
- Keep credentials out of command arguments, logs, and repository files.
