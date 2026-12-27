import type { StudentNameTranslations } from "@dtrippers/mollulog-sdk";
import { isStudentReleased } from "~/domain/student-release";
import { graphql } from "~/graphql";
import type { StudentDirectoryQuery, StudentTerrainAdaptationRank } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchSourceCached } from "~/lib/cache";
import { toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { type GameText, gameTextValue, localizedFieldVariables, toGameText } from "~/lib/game-text";
import type { SiteLanguage, TranslatedLanguage } from "~/lib/site-language";
import { getForecastReleaseDates, koreanReleaseAt } from "~/models/forecast-release-dates.server";
import { getEnglishStudentNames } from "~/models/student-name-translations.server";
import type { Student } from "./student";

/**
 * The public fields that the student directory is allowed to request and
 * expose. Keep this contract separate from the all-students query because the
 * directory can grow without changing the shared list used by other screens.
 */
export type StudentDirectoryProfile<Text extends GameText = GameText> = {
  age: Text | null;
  schoolYear: Text | null;
  height: Text | null;
};

export type StudentDirectoryTerrainAdaptations = {
  street: StudentTerrainAdaptationRank;
  outdoor: StudentTerrainAdaptationRank;
  indoor: StudentTerrainAdaptationRank;
};

type DirectoryStudent<Text extends GameText, Name extends Text | null> = Omit<Student, "name"> & {
  name: Name;
  releaseAt: string | null;
  weaponType: string | null;
  acquisitionType: string | null;
  canUseCover: boolean | null;
  skillEffectTags: string[] | null;
  club: { uid: string; name: Text | null } | null;
  studentVariant: { primaryStudent: { uid: string } } | null;
  catalog: {
    profile: StudentDirectoryProfile<Text>;
    terrainAdaptations: StudentDirectoryTerrainAdaptations;
  } | null;
};

/** A student in the texts of any site language. */
export type StudentDirectoryStudent = DirectoryStudent<GameText, GameText | null>;

/** A student in Korean texts, which are plain strings with a name that is always there. */
export type KoreanDirectoryStudent = DirectoryStudent<string, string>;

/**
 * What each language's directory holds. A translated one has BAQL's official texts in its language. Where an English one
 * is missing, a name is MolluLog's own English name; any other text, and a name MolluLog has none of, is Japanese, and
 * null without that.
 */
type DirectoryStudents = { ko: KoreanDirectoryStudent; en: StudentDirectoryStudent; ja: StudentDirectoryStudent };

const studentDirectoryQuery = graphql(`
  query StudentDirectory($translated: Boolean!, $languages: [Language!]!) {
    students {
      uid
      name @skip(if: $translated)
      familyName @skip(if: $translated)
      altNames @skip(if: $translated)
      localizedName(languages: $languages) @include(if: $translated) { language value }
      localizedFamilyName(languages: $languages) @include(if: $translated) { language value }
      japaneseName: localizedName(languages: [ja]) @include(if: $translated) { language value }
      japaneseFamilyName: localizedFamilyName(languages: [ja]) @include(if: $translated) { language value }
      school
      initialTier
      order
      releaseAt
      attackType
      defenseType
      weaponType
      acquisitionType(region: gl)
      canUseCover
      skillEffectTags
      club {
        uid
        name @skip(if: $translated)
        localizedName(languages: $languages) @include(if: $translated) { language value }
      }
      studentVariant { primaryStudent { uid } }
      position
      tacticRole
      birthday
      role
      equipments
      catalog {
        profile @skip(if: $translated) {
          age
          schoolYear
          height
        }
        localizedProfile(languages: $languages) @include(if: $translated) {
          age { language value }
          schoolYear { language value }
          height { language value }
        }
        terrainAdaptations {
          street
          outdoor
          indoor
        }
      }
    }
  }
`);

/** A directory student as the source cache stores it, without the release state that goes stale. */
type CachedDirectoryStudent<Student> = Omit<Student, "released">;

type BaqlDirectoryStudent = StudentDirectoryQuery["students"][number];

/** The texts of a student that follow the language of the site. */
type DirectoryTexts<Text extends GameText, Name extends Text | null> = Pick<Student, "familyName" | "altNames"> & {
  name: Name;
  clubName: Text | null;
  profile: StudentDirectoryProfile<Text>;
};

function requireText<T>(value: T | undefined, field: string): T {
  if (value === undefined) {
    throw new Error(`BAQL student directory response is missing ${field}`);
  }
  return value;
}

function koreanTexts(student: BaqlDirectoryStudent): DirectoryTexts<string, string> {
  return {
    name: requireText(student.name, "name"),
    familyName: student.familyName ?? null,
    altNames: requireText(student.altNames, "altNames"),
    clubName: student.club?.name ?? null,
    profile: {
      age: student.catalog?.profile?.age ?? null,
      schoolYear: student.catalog?.profile?.schoolYear ?? null,
      height: student.catalog?.profile?.height ?? null,
    },
  };
}

function translatedTexts(
  student: BaqlDirectoryStudent,
  language: TranslatedLanguage,
): DirectoryTexts<GameText, GameText | null> {
  const name = toGameText(student.localizedName, language);
  const familyName = gameTextValue(toGameText(student.localizedFamilyName, language));
  const profile = student.catalog?.localizedProfile;
  // The family name and the other names are not shown; search reads them, so a Japanese name finds the student too.
  const otherNames = [student.japaneseName, student.japaneseFamilyName].flatMap((text) => {
    const value = gameTextValue(toGameText(text, language));
    return value && value !== familyName && value !== gameTextValue(name) ? [value] : [];
  });
  return {
    name,
    familyName,
    altNames: otherNames,
    clubName: toGameText(student.club?.localizedName, language),
    profile: {
      age: toGameText(profile?.age, language),
      schoolYear: toGameText(profile?.schoolYear, language),
      height: toGameText(profile?.height, language),
    },
  };
}

function normalizeStudentDirectoryStudent<Text extends GameText, Name extends Text | null>(
  student: BaqlDirectoryStudent,
  { name, familyName, altNames, clubName, profile }: DirectoryTexts<Text, Name>,
): CachedDirectoryStudent<DirectoryStudent<Text, Name>> {
  return {
    uid: student.uid,
    name,
    familyName,
    altNames,
    school: student.school,
    initialTier: student.initialTier,
    order: student.order,
    releaseAt: student.releaseAt === null ? null : toUtcIso(student.releaseAt),
    attackType: student.attackType,
    defenseType: student.defenseType,
    weaponType: student.weaponType ?? null,
    acquisitionType: student.acquisitionType ?? null,
    canUseCover: student.canUseCover ?? null,
    skillEffectTags: student.skillEffectTags ?? null,
    club: student.club ? { uid: student.club.uid, name: clubName } : null,
    studentVariant: student.studentVariant?.primaryStudent
      ? { primaryStudent: { uid: student.studentVariant.primaryStudent.uid } }
      : null,
    position: student.position,
    tacticRole: student.tacticRole,
    birthday: student.birthday,
    role: student.role,
    equipments: student.equipments,
    catalog: student.catalog
      ? {
          profile,
          terrainAdaptations: {
            street: student.catalog.terrainAdaptations.street,
            outdoor: student.catalog.terrainAdaptations.outdoor,
            indoor: student.catalog.terrainAdaptations.indoor,
          },
        }
      : null,
  };
}

const DIRECTORY_SOURCES: {
  [Language in SiteLanguage]: {
    cacheKey: string;
    normalize: (student: BaqlDirectoryStudent) => CachedDirectoryStudent<DirectoryStudents[Language]>;
  };
} = {
  ko: {
    cacheKey: cacheKey("source", "student-directory", 3, "all"),
    normalize: (student) => normalizeStudentDirectoryStudent(student, koreanTexts(student)),
  },
  en: {
    cacheKey: cacheKey("source", "student-directory", 3, "all:en"),
    normalize: (student) => normalizeStudentDirectoryStudent(student, translatedTexts(student, "en")),
  },
  ja: {
    cacheKey: cacheKey("source", "student-directory", 3, "all:ja"),
    normalize: (student) => normalizeStudentDirectoryStudent(student, translatedTexts(student, "ja")),
  },
};

async function fetchStudentDirectoryFromBaql<Language extends SiteLanguage>(
  language: Language,
): Promise<CachedDirectoryStudent<DirectoryStudents[Language]>[]> {
  const result = await runQuery(studentDirectoryQuery, localizedFieldVariables(language));
  if (result.error) {
    throw result.error;
  }
  if (!result.data || !Array.isArray(result.data.students)) {
    throw new Error("BAQL student directory response is missing students");
  }

  return result.data.students.map(DIRECTORY_SOURCES[language].normalize);
}

/** Whether a name still needs an English one: it is missing or shown in Japanese. */
function lacksEnglish(name: GameText | null): boolean {
  return typeof name !== "string";
}

/** Gives a student and its club MolluLog's English names where BAQL has no official ones. */
function withEnglishNames(
  student: CachedDirectoryStudent<StudentDirectoryStudent>,
  names: StudentNameTranslations,
): CachedDirectoryStudent<StudentDirectoryStudent> {
  const { club } = student;
  const name = lacksEnglish(student.name) ? names.students.get(student.uid) : undefined;
  const clubName = club && lacksEnglish(club.name) ? names.clubs.get(club.uid) : undefined;
  const replacedName = name === undefined ? null : gameTextValue(student.name);
  return {
    ...student,
    ...(name === undefined ? {} : { name }),
    // Search still finds the student by the Japanese name, which comes first as for a student with an official name.
    ...(replacedName === null ? {} : { altNames: [replacedName, ...student.altNames] }),
    ...(club && clubName !== undefined ? { club: { ...club, name: clubName } } : {}),
  };
}

function readStudentDirectorySource<Language extends SiteLanguage>(
  env: Env,
  language: Language,
  forceRefresh: boolean,
  options?: Parameters<typeof fetchSourceCached>[4],
): Promise<CachedDirectoryStudent<DirectoryStudents[Language]>[]> {
  return fetchSourceCached(
    env,
    DIRECTORY_SOURCES[language].cacheKey,
    () => fetchStudentDirectoryFromBaql(language),
    forceRefresh,
    options,
  );
}

/** The students of a language's directory with their names completed, before the release state is decided. */
async function readNamedStudents<Language extends SiteLanguage>(
  env: Env,
  language: Language,
  forceRefresh: boolean,
  options?: Parameters<typeof fetchSourceCached>[4],
): Promise<CachedDirectoryStudent<DirectoryStudents[Language]>[]> {
  const [students, names] = await Promise.all([
    readStudentDirectorySource(env, language, forceRefresh, options),
    language === "en" ? getEnglishStudentNames(env) : null,
  ]);
  if (names === null) return students;
  // Names are only read for the English directory, whose students these are; TypeScript cannot narrow `Language`.
  return students.map((student) => withEnglishNames(student, names)) as typeof students;
}

function toStudentDirectoryStudents<Directory extends StudentDirectoryStudent>(
  cachedStudents: CachedDirectoryStudent<Directory>[],
  forecastDates: ReadonlyMap<string, UtcIsoString>,
  now = Date.now(),
): Directory[] {
  // The Korean release time: BAQL's, else the forecast's (rule 7); `released` is decided from it.
  return cachedStudents.map((student) => {
    const releaseAt = koreanReleaseAt(student.releaseAt, forecastDates, student.uid);
    // TypeScript cannot see that a cached student and `released` make the student they came from.
    return { ...student, releaseAt, released: isStudentReleased(releaseAt, now) } as unknown as Directory;
  });
}

export async function syncStudentDirectory<Language extends SiteLanguage = "ko">(
  env: Env,
  forceRefresh = true,
  language = "ko" as Language,
): Promise<DirectoryStudents[Language][]> {
  const [students, forecastDates] = await Promise.all([
    readNamedStudents(env, language, forceRefresh, { rejectOnForcedRefresh: true }),
    getForecastReleaseDates(env),
  ]);
  return toStudentDirectoryStudents(students, forecastDates);
}

/**
 * The name of every student on a translated site, by uid, for screens that name students without showing the directory:
 * BAQL's official name, else MolluLog's own English one, else the Japanese one.
 */
export async function getTranslatedStudentNamesByUid(
  env: Env,
  language: TranslatedLanguage,
): Promise<Map<string, GameText | null>> {
  const students = await getStudentDirectoryStudents(env, true, language);
  return new Map(students.map(({ uid, name }) => [uid, name]));
}

/**
 * Every student's name on a translated site and the other texts the directory searches a student by, by uid, for screens
 * that name and search students without showing the directory. The release state is not read.
 */
export async function getTranslatedStudentSearchNames(
  env: Env,
  language: TranslatedLanguage,
): Promise<Map<string, { name: GameText | null; searchNames: string[] }>> {
  const students = await readNamedStudents(env, language, false);
  return new Map(
    students.map(({ uid, name, familyName, altNames }) => [
      uid,
      { name, searchNames: familyName ? [familyName, ...altNames] : altNames },
    ]),
  );
}

export async function getStudentDirectoryStudents<Language extends SiteLanguage = "ko">(
  env: Env,
  includeUnreleased = false,
  language = "ko" as Language,
): Promise<DirectoryStudents[Language][]> {
  const [cachedStudents, forecastDates] = await Promise.all([
    readNamedStudents(env, language, false),
    getForecastReleaseDates(env),
  ]);
  const students = toStudentDirectoryStudents(cachedStudents, forecastDates);
  return includeUnreleased ? students : students.filter(({ released }) => released);
}
