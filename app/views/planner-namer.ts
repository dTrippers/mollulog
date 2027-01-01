// The content and student names the planners show. A Korean page reads its names with the data itself, so it reads
// nothing here.
import { contentNameText, type ContentNameRow, NAME_UNAVAILABLE } from "~/domain/content-name";
import type { SiteLanguage } from "~/lib/site-language";
import { createNameReader } from "~/models/content-namer";
import { translatedStudentName } from "~/models/recruitment-name";

export type PlannerContentRow = {
  contentType: string;
  contentUid: string | null;
  /** The name a Korean page shows. */
  name: string;
  nameI18n?: ContentNameRow["nameI18n"];
  /** The boss of a raid row. */
  raidBossUid?: string | null;
};

export type PlannerNamer = {
  content: (row: PlannerContentRow) => string;
  student: (studentUid: string | null, koreanName: string) => string;
};

export const KOREAN_PLANNER_NAMER: PlannerNamer = {
  content: (row) => row.name,
  student: (_, koreanName) => koreanName,
};

/**
 * The namer of one request. On the English site a source that cannot be read leaves its names out, and
 * `namesUnavailable` says so, so the screen does not take them for names the game data does not have.
 */
export async function loadPlannerNamer(
  env: Env,
  language: SiteLanguage,
  onError: (error: unknown) => void,
): Promise<{ namer: PlannerNamer; namesUnavailable: boolean }> {
  if (language === "ko") return { namer: KOREAN_PLANNER_NAMER, namesUnavailable: false };

  const reader = createNameReader(env, language);
  let namesUnavailable = false;
  const onSourceError = (error: unknown) => {
    namesUnavailable = true;
    onError(error);
  };
  const [nameContent, students] = await Promise.all([
    reader.everyNamer(onSourceError),
    reader.students().catch((error) => {
      onSourceError(error);
      return null;
    }),
  ]);

  return {
    namer: {
      content: (row) => {
        const segments = nameContent({
          contentType: row.contentType,
          contentUid: row.contentUid,
          nameI18n: row.nameI18n ?? { ko: row.name },
          raidBossUid: row.raidBossUid,
        });
        // The planners show a name on one line, also where a title breaks into two.
        return contentNameText(segments).replace(/\s*\n\s*/g, " ");
      },
      student: (studentUid, koreanName) =>
        students ? translatedStudentName(studentUid, koreanName, students, language).studentName : NAME_UNAVAILABLE[language],
    },
    namesUnavailable,
  };
}
