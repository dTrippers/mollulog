import { resolve } from "node:path";
import process from "node:process";
import {
  compareWithExistingItems,
  findDrizzleDatabaseLogic,
  findSqlDatabaseLogic,
  formatProblems,
  readExistingItems,
} from "./database-logic.mjs";

// Fails on a foreign key, CHECK constraint, trigger, function, procedure, or index or unique constraint with an
// expression, a WHERE clause or NULLS NOT DISTINCT that the migrations leave in the database or that the Drizzle schema
// declares, unless it is one of the existing items listed in the list file, and fails on a listed item that no longer
// exists.
export function lintPostgresMigrations({ migrationsDirectory, schemaFile, listFile }) {
  const existing = readExistingItems(listFile);
  return [
    ...formatProblems({
      source: "PostgreSQL migrations",
      listFile: `${listFile} (migrations)`,
      ...compareWithExistingItems(findSqlDatabaseLogic(migrationsDirectory), existing.migrations ?? []),
    }),
    ...formatProblems({
      source: "the Drizzle schema",
      listFile: `${listFile} (schema)`,
      ...compareWithExistingItems(findDrizzleDatabaseLogic(schemaFile), existing.schema ?? []),
    }),
  ];
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const problems = lintPostgresMigrations({
    migrationsDirectory: resolve(process.argv[2] ?? "db/postgres/migrations"),
    schemaFile: resolve(process.argv[3] ?? "app/db/postgres/schema.ts"),
    listFile: resolve(process.argv[4] ?? "db/postgres/existing-database-logic.json"),
  });
  if (problems.length > 0) {
    for (const line of problems) console.error(line);
    process.exitCode = 1;
  }
}
