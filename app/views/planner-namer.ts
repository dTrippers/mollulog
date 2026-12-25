// The content and student names the planners show. A Korean page reads its names with the data itself, so it reads
// nothing here.
import { contentNameText, type EnglishContentNameRow, NAME_UNAVAILABLE } from "~/domain/english-content-name";
import type { SiteLanguage } from "~/lib/site-language";
import { createEnglishNameReader } from "~/models/english-content-namer";
import { englishStudentName } from "~/models/english-recruitment-name";

export type PlannerContentRow = {
  contentType: string;
  contentUid: string | null;
  /** The name a Korean page shows. */
  name: string;
  nameI18n?: EnglishContentNameRow["nameI18n"];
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

  const reader = createEnglishNameReader(env);
  const [contentResult, studentResult] = await Promise.allSettled([reader.everyNamer(), reader.students()]);
  const nameContent = contentResult.status === "fulfilled" ? contentResult.value : null;
  const students = studentResult.status === "fulfilled" ? studentResult.value : null;
  if (contentResult.status === "rejected") onError(contentResult.reason);
  if (studentResult.status === "rejected") onError(studentResult.reason);

  return {
    namer: {
      content: (row) => {
        if (!nameContent) return NAME_UNAVAILABLE;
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
        students ? englishStudentName(studentUid, koreanName, students).studentName : NAME_UNAVAILABLE,
    },
    namesUnavailable: !nameContent || !students,
  };
}
