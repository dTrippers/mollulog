// The English texts of a student's pages. A Korean page reads its texts with the data itself, so it reads nothing here.
import { type EnglishStudentDetailTexts, type EnglishStudentHeader, englishText } from "~/domain/student-english-texts";
import { graphql } from "~/graphql";
import type { StudentEnglishDetailQuery } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import type { GameText } from "~/lib/game-text";
import { getStudentDirectoryStudents } from "./student-directory";

const studentEnglishHeaderQuery = graphql(`
  query StudentEnglishHeader($uid: String!) {
    student(uid: $uid) {
      localizedName(languages: [en, ja]) { language value }
      club { uid localizedName(languages: [en, ja]) { language value } }
      interactionFurnitures { uid localizedName(languages: [en, ja]) { language value } }
      character {
        studentVariants {
          primaryStudent { uid localizedName(languages: [en, ja]) { language value } }
        }
      }
      catalog {
        localizedProfile(languages: [en, ja]) {
          schoolYear { language value }
          age { language value }
          height { language value }
          hobby { language value }
        }
      }
    }
  }
`);

const studentEnglishDetailQuery = graphql(`
  query StudentEnglishDetail($uid: String!) {
    studentCatalog {
      equipment { uid localizedName(languages: [en, ja]) { language value } }
    }
    student(uid: $uid) {
      localizedName(languages: [en, ja]) { language value }
      catalog {
        weapon { localizedName(languages: [en, ja]) { language value } }
        gear { localizedName(languages: [en, ja]) { language value } }
      }
      skills(includeVariants: true) {
        uid
        localizedName(languages: [en, ja]) { language value }
        localizedDescription(languages: [en, ja]) {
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
 * The names the English site gives students and clubs: BAQL's official ones, else MolluLog's own, else the Japanese
 * ones. The student list has no forms other than a student's first.
 */
async function readDirectoryNames(env: Env) {
  const students = await getStudentDirectoryStudents(env, true, "en");
  return {
    students: new Map<string, GameText | null>(students.map(({ uid, name }) => [uid, name])),
    clubs: new Map<string, GameText | null>(students.flatMap(({ club }) => (club ? [[club.uid, club.name]] : []))),
  };
}

export async function getEnglishStudentHeader(env: Env, uid: string): Promise<EnglishStudentHeader> {
  const [{ data, error }, names] = await Promise.all([
    runQuery(studentEnglishHeaderQuery, { uid }),
    readDirectoryNames(env),
  ]);
  if (error) throw error;
  const student = data?.student;
  if (!student) throw new Error(`BAQL returned no English texts for student ${uid}`);

  const profile = student.catalog?.localizedProfile;
  const club = student.club;
  return {
    name: names.students.get(uid) ?? englishText(student.localizedName),
    clubName: club ? (names.clubs.get(club.uid) ?? englishText(club.localizedName)) : null,
    profile: {
      schoolYear: englishText(profile?.schoolYear),
      age: englishText(profile?.age),
      height: englishText(profile?.height),
      hobby: englishText(profile?.hobby),
    },
    furnitureNames: Object.fromEntries(
      student.interactionFurnitures.map((furniture) => [furniture.uid, englishText(furniture.localizedName)]),
    ),
    variantNames: Object.fromEntries(
      student.character.studentVariants.map(({ primaryStudent }) => [
        primaryStudent.uid,
        names.students.get(primaryStudent.uid) ?? englishText(primaryStudent.localizedName),
      ]),
    ),
  };
}

export type EnglishSkillDescription = NonNullable<
  NonNullable<StudentEnglishDetailQuery["student"]>["skills"][number]["localizedDescription"]
>["value"];

const studentEnglishRelationshipStoriesQuery = graphql(`
  query StudentEnglishRelationshipStories($uid: String!) {
    student(uid: $uid) {
      studentVariant {
        jp: relationshipStories(region: jp) {
          uid episode favorRank pyroxeneAmount memoryLobby
          localizedTitle(languages: [en, ja]) { language value }
        }
        gl: relationshipStories(region: gl) {
          jpRelationshipStoryUid
          localizedTitle(languages: [en]) { language value }
        }
      }
    }
  }
`);

/**
 * The relationship story rows of `getStudentRelationshipStoryRows` with English titles. An episode's official English
 * title is on its row of the English client; an episode that client does not have yet keeps the Japanese title.
 */
export async function getEnglishStudentRelationshipStoryRows(uid: string) {
  const { data, error } = await runQuery(studentEnglishRelationshipStoriesQuery, { uid });
  if (error) throw error;
  if (!data) throw new Error("failed to fetch student relationship stories");
  if (!data.student) return null;
  const { jp, gl } = data.student.studentVariant;
  const englishTitles = new Map(
    gl.flatMap(({ jpRelationshipStoryUid, localizedTitle }) => {
      const title = englishText(localizedTitle);
      return jpRelationshipStoryUid && title ? [[jpRelationshipStoryUid, title] as const] : [];
    }),
  );
  return jp.map(({ localizedTitle, ...row }) => ({
    ...row,
    title: englishTitles.get(row.uid) ?? englishText(localizedTitle),
  }));
}

export async function getEnglishStudentDetailTexts(
  env: Env,
  uid: string,
): Promise<EnglishStudentDetailTexts<EnglishSkillDescription>> {
  const [{ data, error }, names] = await Promise.all([
    runQuery(studentEnglishDetailQuery, { uid }),
    readDirectoryNames(env),
  ]);
  if (error) throw error;
  const student = data?.student;
  const catalog = data?.studentCatalog;
  if (!student || !catalog) throw new Error(`BAQL returned no English texts for student ${uid}`);

  return {
    name: names.students.get(uid) ?? englishText(student.localizedName),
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
