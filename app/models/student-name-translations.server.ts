import { readStudentNameTranslations, type StudentNameTranslations } from "@dtrippers/mollulog-sdk";
import { withPostgresClient } from "~/lib/postgres.server";

/**
 * MolluLog's own English names of students and clubs, by BAQL uid, for those BAQL has no official English name of
 * (`readStudentNameTranslations` of `@dtrippers/mollulog-sdk`). Read on every call; a failure to read them is thrown.
 */
export async function getEnglishStudentNames(env: Env): Promise<StudentNameTranslations> {
  return withPostgresClient(env, (client) =>
    readStudentNameTranslations(async (text, params) => (await client.query(text, [...params])).rows, "en"),
  );
}
