import { buildStudentDeepCounsel, type StudentDeepCounsel } from "~/domain/student-deep-counsel";
import { graphql } from "~/graphql";
import type { StudentDeepCounselQuery, StudentDeepCounselQueryVariables } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { GAME_TEXT_LANGUAGES } from "~/lib/game-text";
import { isTranslatedLanguage, type SiteLanguage } from "~/lib/site-language";

// Read apart from `StudentDetail`, so that a BAQL without these fields, or a failure of them, fails only the readers
// that show them. The names are read in both languages the English site can show; the Korean site uses `name`.
const studentDeepCounselQuery = graphql(`
  query StudentDeepCounsel($uid: String!, $languages: [Language!]!) {
    student(uid: $uid) {
      catalog {
        deepCounsel {
          steps {
            step
            modifiers { stat kind value }
            cost {
              items { amount item { uid name rarity localizedName(languages: $languages) { language value } } }
              currencies { amount currency { uid name localizedName(languages: $languages) { language value } } }
            }
          }
          exSkillUnlock {
            cost {
              items { amount item { uid name rarity localizedName(languages: $languages) { language value } } }
              currencies { amount currency { uid name localizedName(languages: $languages) { language value } } }
            }
          }
        }
      }
    }
  }
`);

/** BAQL's answer to `StudentDeepCounsel`, as `views/student-page.server.ts` caches it. */
export async function fetchStudentDeepCounsel(
  variables: StudentDeepCounselQueryVariables,
): Promise<StudentDeepCounselQuery | undefined> {
  const { data, error } = await runQuery(studentDeepCounselQuery, variables);
  if (error) throw error;
  return data;
}

/**
 * The 심층상담 tree of a student, named in the language of the page, or `null` for a student without one (BAQL's
 * `deepCounsel` is null, or the student has no catalog). A GraphQL error, a transport failure, or a tree the screen
 * cannot use throws, never `null`, so a failed read never reads as a student without a tree. `read` gives BAQL's answer:
 * from BAQL itself, or from the cache of the student pages.
 */
export async function getStudentDeepCounsel(
  uid: string,
  language: SiteLanguage,
  read = fetchStudentDeepCounsel,
): Promise<StudentDeepCounsel | null> {
  const data = await read({
    uid,
    // The Korean page shows the Korean names, which the query reads for every page.
    languages: isTranslatedLanguage(language) ? GAME_TEXT_LANGUAGES[language] : GAME_TEXT_LANGUAGES.en,
  });
  if (!data) throw new Error("failed to fetch student deep counsel");
  // StudentDetail returned the student, so a missing student here is an inconsistent BAQL read, not absent data.
  if (!data.student) throw new Error("deep counsel read returned no student");
  const deepCounsel = data.student.catalog?.deepCounsel;
  if (!deepCounsel) return null;
  return buildStudentDeepCounsel(
    {
      steps: deepCounsel.steps,
      exSkillUnlock: deepCounsel.exSkillUnlock,
    },
    language,
  );
}
