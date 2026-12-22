import { graphql } from "~/graphql";
import { runQuery } from "~/lib/baql";
import type { RaidVideoStudentName } from "./description-parties.server";

// Student.name takes a Language enum (ja), unlike RaidBoss.name's string argument; ranks reads the same field.
const raidVideoStudentNamesQuery = graphql(`
  query RaidVideoStudentNames {
    students {
      uid
      name
      nameJa: name(lang: ja)
    }
  }
`);

/** Every BAQL student with its Japanese and Korean name. A failed query throws: the job step fails instead of guessing. */
export async function fetchRaidVideoStudentNames(): Promise<RaidVideoStudentName[]> {
  const result = await runQuery(raidVideoStudentNamesQuery, {});
  if (result.error) {
    throw result.error;
  }
  if (!result.data || !Array.isArray(result.data.students)) {
    throw new Error("BAQL student names response is missing students");
  }
  return result.data.students.flatMap((student) =>
    student.uid && student.nameJa ? [{ uid: student.uid, name: student.name ?? "", nameJa: student.nameJa }] : [],
  );
}
