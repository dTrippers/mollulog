// The translated texts of a student's pages. A Korean page reads its texts with the data itself, so it reads nothing here.
import type { TranslatedStudentDetailTexts, TranslatedStudentHeader } from "~/domain/student-translation";
import { graphql } from "~/graphql";
import type {
  StudentTranslatedDetailQuery,
  StudentTranslatedDetailQueryVariables,
  StudentTranslatedHeaderQuery,
  StudentTranslatedHeaderQueryVariables,
  StudentTranslatedRelationshipStoriesQuery,
  StudentTranslatedRelationshipStoriesQueryVariables,
} from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { GAME_TEXT_LANGUAGES, type GameText, toGameText } from "~/lib/game-text";
import type { TranslatedLanguage } from "~/lib/site-language";
import { getStudentDirectoryStudents } from "./student-directory";

const studentTranslationHeaderQuery = graphql(`
  query StudentTranslatedHeader($uid: String!, $languages: [Language!]!) {
    student(uid: $uid) {
      localizedName(languages: $languages) { language value }
      club { uid localizedName(languages: $languages) { language value } }
      interactionFurnitures { uid localizedName(languages: $languages) { language value } }
      character {
        studentVariants {
          primaryStudent { uid localizedName(languages: $languages) { language value } }
        }
      }
      catalog {
        localizedProfile(languages: $languages) {
          schoolYear { language value }
          age { language value }
          height { language value }
          hobby { language value }
        }
      }
    }
  }
`);

const studentTranslationDetailQuery = graphql(`
  query StudentTranslatedDetail($uid: String!, $languages: [Language!]!) {
    studentCatalog {
      equipment { uid localizedName(languages: $languages) { language value } }
    }
    student(uid: $uid) {
      localizedName(languages: $languages) { language value }
      catalog {
        weapon { localizedName(languages: $languages) { language value } }
        gear { localizedName(languages: $languages) { language value } }
      }
      skills(includeVariants: true) {
        uid
        localizedName(languages: $languages) { language value }
        localizedDescription(languages: $languages) {
          language
          value {
            template
            parameters {
              id emphasized
              values { level text }
            }
          }
        }
      }
    }
  }
`);

/**
 * The names a translated site gives students and clubs: BAQL's official ones, else MolluLog's own English ones, else the
 * Japanese ones. The student list has no forms other than a student's first.
 */
async function readDirectoryNames(env: Env, language: TranslatedLanguage) {
  const students = await getStudentDirectoryStudents(env, true, language);
  return {
    students: new Map<string, GameText | null>(students.map(({ uid, name }) => [uid, name])),
    clubs: new Map<string, GameText | null>(students.flatMap(({ club }) => (club ? [[club.uid, club.name]] : []))),
  };
}

/** BAQL's answer to `StudentTranslatedHeader`, as `views/student-page.server.ts` caches it. */
export async function fetchTranslatedStudentHeader(
  variables: StudentTranslatedHeaderQueryVariables,
): Promise<StudentTranslatedHeaderQuery | undefined> {
  const { data, error } = await runQuery(studentTranslationHeaderQuery, variables);
  if (error) throw error;
  return data;
}

/** `read` gives BAQL's answer: from BAQL itself, or from the cache of the student pages. */
export async function getTranslatedStudentHeader(
  env: Env,
  language: TranslatedLanguage,
  uid: string,
  read = fetchTranslatedStudentHeader,
): Promise<TranslatedStudentHeader> {
  const [data, names] = await Promise.all([
    read({ uid, languages: GAME_TEXT_LANGUAGES[language] }),
    readDirectoryNames(env, language),
  ]);
  const student = data?.student;
  if (!student) throw new Error(`BAQL returned no ${language} texts for student ${uid}`);

  const profile = student.catalog?.localizedProfile;
  const club = student.club;
  return {
    name: names.students.get(uid) ?? toGameText(student.localizedName, language),
    clubName: club ? (names.clubs.get(club.uid) ?? toGameText(club.localizedName, language)) : null,
    profile: {
      schoolYear: toGameText(profile?.schoolYear, language),
      age: toGameText(profile?.age, language),
      height: toGameText(profile?.height, language),
      hobby: toGameText(profile?.hobby, language),
    },
    furnitureNames: Object.fromEntries(
      student.interactionFurnitures.map((furniture) => [furniture.uid, toGameText(furniture.localizedName, language)]),
    ),
    variantNames: Object.fromEntries(
      student.character.studentVariants.map(({ primaryStudent }) => [
        primaryStudent.uid,
        names.students.get(primaryStudent.uid) ?? toGameText(primaryStudent.localizedName, language),
      ]),
    ),
  };
}

export type TranslatedSkillDescription = NonNullable<
  NonNullable<StudentTranslatedDetailQuery["student"]>["skills"][number]["localizedDescription"]
>["value"];

const studentTranslationRelationshipStoriesQuery = graphql(`
  query StudentTranslatedRelationshipStories($uid: String!, $languages: [Language!]!) {
    student(uid: $uid) {
      studentVariant {
        jp: relationshipStories(region: jp) {
          uid episode favorRank pyroxeneAmount memoryLobby
          localizedTitle(languages: $languages) { language value }
        }
        gl: relationshipStories(region: gl) {
          jpRelationshipStoryUid
          localizedTitle(languages: [en]) { language value }
        }
      }
    }
  }
`);

/** BAQL's answer to `StudentTranslatedRelationshipStories`, as `views/student-page.server.ts` caches it. */
export async function fetchTranslatedStudentRelationshipStories(
  variables: StudentTranslatedRelationshipStoriesQueryVariables,
): Promise<StudentTranslatedRelationshipStoriesQuery | undefined> {
  const { data, error } = await runQuery(studentTranslationRelationshipStoriesQuery, variables);
  if (error) throw error;
  return data;
}

/**
 * The relationship story rows of `getStudentRelationshipStoryRows` with translated titles. An episode's official
 * English title is on its row of the Global client; an episode that client does not have yet keeps the Japanese title,
 * which is on the row itself. `read` is as in `getTranslatedStudentHeader`.
 */
export async function getTranslatedStudentRelationshipStoryRows(
  language: TranslatedLanguage,
  uid: string,
  read = fetchTranslatedStudentRelationshipStories,
) {
  const data = await read({ uid, languages: GAME_TEXT_LANGUAGES[language] });
  if (!data) throw new Error("failed to fetch student relationship stories");
  if (!data.student) return null;
  const { jp, gl } = data.student.studentVariant;
  const globalTitles = new Map(
    (language === "en" ? gl : []).flatMap(({ jpRelationshipStoryUid, localizedTitle }) => {
      const title = toGameText(localizedTitle, language);
      return jpRelationshipStoryUid && title ? [[jpRelationshipStoryUid, title] as const] : [];
    }),
  );
  return jp.map(({ localizedTitle, ...row }) => ({
    ...row,
    title: globalTitles.get(row.uid) ?? toGameText(localizedTitle, language),
  }));
}

/** BAQL's answer to `StudentTranslatedDetail`, as `views/student-page.server.ts` caches it. */
export async function fetchTranslatedStudentDetail(
  variables: StudentTranslatedDetailQueryVariables,
): Promise<StudentTranslatedDetailQuery | undefined> {
  const { data, error } = await runQuery(studentTranslationDetailQuery, variables);
  if (error) throw error;
  return data;
}

/** `read` is as in `getTranslatedStudentHeader`. */
export async function getTranslatedStudentDetailTexts(
  env: Env,
  language: TranslatedLanguage,
  uid: string,
  read = fetchTranslatedStudentDetail,
): Promise<TranslatedStudentDetailTexts<TranslatedSkillDescription>> {
  const [data, names] = await Promise.all([
    read({ uid, languages: GAME_TEXT_LANGUAGES[language] }),
    readDirectoryNames(env, language),
  ]);
  const student = data?.student;
  const catalog = data?.studentCatalog;
  if (!student || !catalog) throw new Error(`BAQL returned no ${language} texts for student ${uid}`);

  return {
    name: names.students.get(uid) ?? toGameText(student.localizedName, language),
    weaponName: student.catalog?.weapon.localizedName,
    gearName: student.catalog?.gear?.localizedName,
    equipmentNames: new Map(catalog.equipment.map((equipment) => [equipment.uid, equipment.localizedName])),
    skills: new Map(
      student.skills.map((skill) => [
        skill.uid,
        { name: skill.localizedName, description: skill.localizedDescription },
      ]),
    ),
  };
}
