import { getExSkillLevelError, getStudentExSkillMaxLevel } from "~/domain/student-skill-configuration";
import { isStudentReleased } from "~/domain/student-release";
import { graphql } from "~/graphql";
import type {
  Attack,
  Defense,
  StudentDetailQuery,
  StudentDetailQueryVariables,
  StudentGrowthVisualsQuery,
  StudentHeaderQuery,
  StudentHeaderQueryVariables,
  StudentRelationshipStoriesQuery,
  StudentRelationshipStoriesQueryVariables,
  StudentSkillTypeEnum,
} from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import {
  cacheKey,
  cacheQuery,
  fetchLazySourceCached,
  fetchLazySourceCachedBatch,
  fetchSourceCached,
} from "~/lib/cache";
import { toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { getForecastReleaseDates, koreanReleaseAt } from "~/models/forecast-release-dates.server";
import type { Position, TacticRole } from "./content.d";

export type Role = "striker" | "special";
export type Student = {
  uid: string;
  name: string;
  familyName: string | null;
  altNames: string[];
  school: string;
  initialTier: number;
  order: number;
  attackType: Attack;
  defenseType: Defense;
  position: Position;
  tacticRole: TacticRole;
  birthday: string | null;
  role: Role;
  equipments: string[];
  weaponType: string | null;
  exSkillMaxLevel?: number | null;
  /** Decided from the GL release time when the student is read, not stored in the source cache. */
  released: boolean;
};

/** A student as the source cache stores it: the release time instead of a release state that goes stale. */
type CachedStudent = Omit<Student, "released"> & { releaseAt: string | null };

export type StudentMap = { [id: string]: Student };

const allStudentsQuery = graphql(`
  query AllStudents {
    students {
      uid name familyName altNames school initialTier order attackType defenseType position tacticRole birthday role equipments weaponType releaseAt
      skills { skillType maxLevel }
    }
  }
`);

const studentDetailQuery = graphql(`
  query StudentDetail($uid: String!) {
    studentCatalog {
      version
      statLevelInterpolationEndLevel
      statLevelInterpolations {
        level
        ratios { growthType value }
      }
      equipment {
        uid
        category
        tier
        maxLevel
        growthType
        name
        modifiers { stat kind level1 levelMax }
      }
    }
    student(uid: $uid) {
      name familyName uid attackType defenseType role school schaleDbId releaseAt released
      initialTier position tacticRole equipments
      character {
        uid
        studentVariants {
          uid
          isMulticlass
          primaryStudent {
            uid name position tacticRole
            catalog {
              favorRewards {
                level
                modifiers { stat kind value }
              }
            }
          }
          students { uid name position tacticRole }
        }
      }
      studentVariant {
        uid
        isMulticlass
        primaryStudent {
          uid name
        }
        students { uid name position tacticRole }
      }
      catalog {
        profile {
          familyName personalName introduction hobby age schoolYear height weaponName
        }
        statProfile {
          growthType
          levelStats { stat level1 level100 }
          fixedStats { stat value }
        }
        terrainAdaptations { street outdoor indoor }
        starBonuses { star modifiers { stat kind value } }
        potentialBonuses {
          stat
          levels { level rate }
        }
        favorRewards {
          level
          modifiers { stat kind value }
        }
        weapon {
          name description imageUrl growthType
          levelStats { stat level1 level100 }
          stages {
            stage unlocked maxLevel learnSkillSlot learnSkillPosition
            modifiers { stat kind value }
          }
        }
        gear {
          name description
          tiers {
            tier openFavorLevel maxLevel growthType learnSkillSlot learnSkillPosition
            modifiers { stat kind level1 levelMax }
          }
        }
        skillConfigurations {
          formIndex minimumWeaponStar minimumGearTier selectExSkillActionSlot
          slots { slot skills { position skillUid } }
        }
      }
      skills(includeVariants: true) {
        uid skillType name iconUrl maxLevel
        levels {
          level cost
          statModifiers { stat kind value activation persistence }
        }
        description {
          template
          parameters {
            id emphasized
            values { level text }
          }
        }
        additionalSkillUids
        selectableSkills { condition skillUid }
      }
    }
  }
`);

const studentGrowthVisualsQuery = graphql(`
  query StudentGrowthVisuals($uids: [String!]) {
    students(uids: $uids) {
      uid
      catalog {
        gear {
          name
        }
        skillConfigurations {
          formIndex
          minimumWeaponStar
          minimumGearTier
          slots {
            slot
            skills { position skillUid }
          }
        }
      }
      skills(includeVariants: true) {
        uid
        skillType
        iconUrl
        maxLevel
      }
    }
  }
`);

const studentGrowthEquipmentQuery = graphql(`
  query StudentGrowthEquipment {
    studentCatalog {
      equipment {
        uid
        category
        tier
        maxLevel
      }
    }
  }
`);

const studentHeaderQuery = graphql(`
  query StudentHeader($uid: String!) {
    student(uid: $uid) {
      name
      familyName
      uid
      attackType
      defenseType
      role
      school
      schaleDbId
      releaseAt
      position
      tacticRole
      club {
        name
      }
      interactionFurnitures {
        uid
        name
        imageUrl
        rarity
      }
      catalog {
        profile {
          schoolYear
          age
          height
          hobby
        }
        terrainAdaptations {
          street
          outdoor
          indoor
        }
      }
      character {
        uid
        studentVariants {
          uid
          isMulticlass
          primaryStudent { uid name }
        }
      }
      studentVariant {
        uid
        isMulticlass
        primaryStudent { uid name }
        students { uid name tacticRole }
      }
    }
  }
`);

const studentPrimaryUidsQuery = graphql(`
  query StudentPrimaryUids($uids: [String!]) {
    students(uids: $uids) {
      uid
      studentVariant { primaryStudent { uid } }
    }
  }
`);

const homeStudentCharactersQuery = graphql(`
  query HomeStudentCharacters($uids: [String!]) {
    students(uids: $uids) {
      uid
      character { uid }
    }
  }
`);

const studentFormUidsQuery = graphql(`
  query StudentFormUids {
    students {
      uid
      studentVariant { students { uid } }
    }
  }
`);

const studentFormsQuery = graphql(`
  query StudentForms {
    students {
      studentVariant {
        isMulticlass
        primaryStudent { uid }
        students { uid name attackType defenseType role }
      }
    }
  }
`);

const studentGradeDetailQuery = graphql(`
  query StudentGradeDetail($uid: String!) {
    student(uid: $uid) {
      name familyName uid attackType defenseType role school schaleDbId
    }
  }
`);

export async function getAllStudents(env: Env, includeUnreleased = false): Promise<Student[]> {
  const students = await getRawStudents(env);
  return includeUnreleased ? students : students.filter(({ released }) => released);
}

export async function getAllStudentsMap(env: Env, includeUnreleased = false): Promise<StudentMap> {
  const students = await getAllStudents(env, includeUnreleased);
  return students.reduce((acc, student) => {
    acc[student.uid] = student;
    return acc;
  }, {} as StudentMap);
}

const rawStudentsKey = cacheKey("source", "student", 4, "all");

async function fetchStudentsFromBaql(): Promise<CachedStudent[]> {
  const result = await runQuery(allStudentsQuery, {});
  if (result.error) {
    throw result.error;
  }
  if (!result.data || !Array.isArray(result.data.students)) {
    throw new Error("BAQL student catalog response is missing students");
  }
  return result.data.students.map(
    ({ releaseAt, skills, ...student }) =>
      ({
        ...student,
        releaseAt: releaseAt === null ? null : toUtcIso(releaseAt),
        exSkillMaxLevel: getStudentExSkillMaxLevel(skills ?? []),
      }) satisfies CachedStudent,
  );
}

/** The write-side catalog uses the stored student UID and does not depend on release forecasts. */
export async function readStudentExSkillCaps(env: Env): Promise<ReadonlyMap<string, number | null>> {
  const students = await fetchSourceCached(env, rawStudentsKey, fetchStudentsFromBaql, false);
  return new Map(students.map(({ uid, exSkillMaxLevel }) => [uid, exSkillMaxLevel ?? null]));
}

export async function readStudentExSkillWriteError(
  env: Env,
  studentUid: string,
  ...levels: (number | null | undefined)[]
): Promise<string | null> {
  if (levels.every((level) => level == null)) return null;
  const maxLevel = (await readStudentExSkillCaps(env)).get(studentUid);
  for (const level of levels) {
    const error = getExSkillLevelError(level, maxLevel);
    if (error) return error;
  }
  return null;
}

function toStudents(
  cachedStudents: CachedStudent[],
  forecastDates: ReadonlyMap<string, UtcIsoString>,
  now = Date.now(),
): Student[] {
  return cachedStudents.map(({ releaseAt, ...student }) => ({
    ...student,
    // The Korean release time: BAQL's, else the forecast's (rule 7).
    released: isStudentReleased(koreanReleaseAt(releaseAt, forecastDates, student.uid), now),
  }));
}

export async function syncRawStudents(env: Env, forceRefresh = true): Promise<Student[]> {
  const [students, forecastDates] = await Promise.all([
    fetchSourceCached(env, rawStudentsKey, fetchStudentsFromBaql, forceRefresh, {
      rejectOnForcedRefresh: true,
    }),
    getForecastReleaseDates(env),
  ]);
  return toStudents(students, forecastDates);
}

async function getRawStudents(env: Env): Promise<Student[]> {
  const [students, forecastDates] = await Promise.all([
    fetchSourceCached(env, rawStudentsKey, fetchStudentsFromBaql, false),
    getForecastReleaseDates(env),
  ]);
  return toStudents(students, forecastDates);
}

export async function getStudentDetail(env: Env, uid: string) {
  const data = await getStudentDetailData(env, uid);
  return data?.student;
}

/**
 * `student` with its Korean release time (rule 7): BAQL's `gl` `releaseAt`, else its forecast release date, and
 * `released` decided from that time. The wire value is an ISO string, as BAQL's own `releaseAt` is (codegen types it
 * `Date`).
 */
function withKoreanRelease<S extends { uid: string; releaseAt: Date | null }>(
  student: S,
  forecastDates: ReadonlyMap<string, UtcIsoString>,
  now = Date.now(),
): S & { released: boolean } {
  const releaseAt = koreanReleaseAt(
    student.releaseAt === null ? null : toUtcIso(student.releaseAt),
    forecastDates,
    student.uid,
  );
  return {
    ...student,
    releaseAt: releaseAt as unknown as Date | null,
    released: isStudentReleased(releaseAt, now),
  };
}

/** BAQL's answer to `StudentDetail`, as `views/student-page.server.ts` caches it. */
export async function fetchStudentDetail(
  variables: StudentDetailQueryVariables,
): Promise<StudentDetailQuery | undefined> {
  const { data, error } = await runQuery(studentDetailQuery, variables);
  if (error) throw error;
  return data;
}

/** `read` gives BAQL's answer: from BAQL itself, or from the cache of the student pages. */
export async function getStudentDetailData(env: Env, uid: string, read = fetchStudentDetail) {
  const [data, forecastDates] = await Promise.all([read({ uid }), getForecastReleaseDates(env)]);
  if (!data?.student) return data;
  return { ...data, student: withKoreanRelease(data.student, forecastDates) };
}

const studentRelationshipStoriesQuery = graphql(`
  query StudentRelationshipStories($uid: String!) {
    student(uid: $uid) {
      studentVariant {
        relationshipStories(region: jp) {
          uid episode favorRank pyroxeneAmount memoryLobby
          title(language: ko)
        }
      }
    }
  }
`);

/** BAQL's answer to `StudentRelationshipStories`, as `views/student-page.server.ts` caches it. */
export async function fetchStudentRelationshipStories(
  variables: StudentRelationshipStoriesQueryVariables,
): Promise<StudentRelationshipStoriesQuery | undefined> {
  const { data, error } = await runQuery(studentRelationshipStoriesQuery, variables);
  if (error) throw error;
  return data;
}

/**
 * The JP relationship story rows of the student's variant, in BAQL's order (by episode), read apart from
 * `StudentDetail` so that a failure of these fields fails only the readers that show them. A GraphQL error or a
 * transport failure throws; a student BAQL does not return is `null`. `read` is as in `getStudentDetailData`.
 */
export async function getStudentRelationshipStoryRows(uid: string, read = fetchStudentRelationshipStories) {
  const data = await read({ uid });
  if (!data) throw new Error("failed to fetch student relationship stories");
  if (!data.student) return null;
  return data.student.studentVariant.relationshipStories;
}

export type StudentGrowthVisuals = {
  skillConfigurations: NonNullable<
    NonNullable<StudentGrowthVisualsQuery["students"][number]["catalog"]>
  >["skillConfigurations"];
  gearAvailable: boolean;
  skills: Array<{ uid: string; skillType: StudentSkillTypeEnum; iconUrl: string | null; maxLevel: number }>;
};

export type StudentGrowthEquipment = Array<{ uid: string; category: string; tier: number; maxLevel: number }>;

const STUDENT_GROWTH_VISUALS_TTL = 7 * 24 * 60 * 60;

function buildStudentGrowthVisualsCacheKey(uid: string): string {
  return cacheKey("source", "student-growth-visuals", 3, cacheQuery({ uid }));
}

async function fetchStudentGrowthVisualsFromBaql(studentUids: string[]): Promise<Map<string, StudentGrowthVisuals>> {
  const { data, error } = await runQuery(studentGrowthVisualsQuery, { uids: studentUids });
  if (error) throw error;
  if (!data) throw new Error("학생 성장 시각 자료의 스킬 설정을 확인하지 못했어요");
  const studentsByUid = new Map(data.students.map((student) => [student.uid, student]));
  const result = new Map<string, StudentGrowthVisuals>();
  for (const uid of studentUids) {
    const student = studentsByUid.get(uid);
    if (!student?.catalog) throw new Error("학생 성장 시각 자료의 스킬 설정을 확인하지 못했어요");
    result.set(uid, {
      skillConfigurations: student.catalog.skillConfigurations,
      gearAvailable: student.catalog.gear !== null,
      skills: student.skills.map((skill) => ({
        uid: skill.uid,
        skillType: skill.skillType,
        iconUrl: skill.iconUrl ?? null,
        maxLevel: skill.maxLevel,
      })),
    });
  }
  return result;
}

export async function getStudentGrowthVisualsBatch(
  env: Env,
  studentUids: string[],
  forceRefresh = false,
): Promise<Map<string, StudentGrowthVisuals>> {
  const uniqueUids = [...new Set(studentUids)].sort();
  if (uniqueUids.length === 0) return new Map();

  return fetchLazySourceCachedBatch(
    env,
    uniqueUids.map((uid) => ({ key: uid, dataKey: buildStudentGrowthVisualsCacheKey(uid) })),
    fetchStudentGrowthVisualsFromBaql,
    STUDENT_GROWTH_VISUALS_TTL,
    forceRefresh,
  );
}

const studentGrowthEquipmentKey = cacheKey("source", "student-growth-equipment", 2, "all");

async function fetchStudentGrowthEquipmentFromBaql(): Promise<StudentGrowthEquipment> {
  const { data, error } = await runQuery(studentGrowthEquipmentQuery, {});
  if (error) throw error;
  if (!data?.studentCatalog) throw new Error("학생 성장 시각 자료의 장비 카탈로그를 확인하지 못했어요");
  return data.studentCatalog.equipment;
}

export async function getStudentGrowthEquipmentCatalog(
  env: Env,
  forceRefresh = false,
): Promise<StudentGrowthEquipment> {
  return fetchLazySourceCached(
    env,
    studentGrowthEquipmentKey,
    fetchStudentGrowthEquipmentFromBaql,
    STUDENT_GROWTH_VISUALS_TTL,
    forceRefresh,
  );
}

/** BAQL's answer to `StudentHeader`, as `views/student-page.server.ts` caches it. */
export async function fetchStudentHeader(
  variables: StudentHeaderQueryVariables,
): Promise<StudentHeaderQuery | undefined> {
  const { data, error } = await runQuery(studentHeaderQuery, variables);
  if (error) throw error;
  return data;
}

/** `read` is as in `getStudentDetailData`. */
export async function getStudentHeader(env: Env, uid: string, read = fetchStudentHeader) {
  const [data, forecastDates] = await Promise.all([read({ uid }), getForecastReleaseDates(env)]);
  return data?.student ? withKoreanRelease(data.student, forecastDates) : data?.student;
}

/**
 * Maps each requested UID that BAQL knows to its representative (primary) student UID, or null when BAQL
 * reports no primary student for it. UIDs unknown to BAQL are absent from the map. Transport and GraphQL
 * failures throw.
 */
export async function getStudentPrimaryUids(_env: Env, uids: string[]): Promise<Map<string, string | null>> {
  if (uids.length === 0) return new Map();
  const { data, error } = await runQuery(studentPrimaryUidsQuery, { uids });
  if (error) {
    throw error;
  }
  if (!data || !Array.isArray(data.students)) {
    throw new Error("BAQL student identity response is missing students");
  }
  return new Map(data.students.map((row) => [row.uid, row.studentVariant?.primaryStudent?.uid ?? null]));
}

/**
 * Maps each requested UID that BAQL knows to its character UID, which is shared by every skin of one character and
 * equals the base student's UID. UIDs unknown to BAQL are absent from the map. Transport and GraphQL failures throw.
 */
export async function getStudentCharacterUids(_env: Env, uids: string[]): Promise<Map<string, string>> {
  if (uids.length === 0) return new Map();
  const { data, error } = await runQuery(homeStudentCharactersQuery, { uids });
  if (error) {
    throw error;
  }
  if (!data || !Array.isArray(data.students)) {
    throw new Error("BAQL student character response is missing students");
  }
  return new Map(data.students.map((row) => [row.uid, row.character.uid]));
}

const studentFormUidsKey = cacheKey("source", "student-form-uids", 1, "all");
const STUDENT_FORM_UIDS_TTL = 24 * 60 * 60;

async function fetchStudentFormUidsFromBaql(): Promise<Record<string, string[]>> {
  const { data, error } = await runQuery(studentFormUidsQuery, {});
  if (error) {
    throw error;
  }
  if (!data || !Array.isArray(data.students)) {
    throw new Error("BAQL student form response is missing students");
  }
  return Object.fromEntries(
    data.students.flatMap((row) => {
      const otherForms = row.studentVariant.students.map(({ uid }) => uid).filter((uid) => uid !== row.uid);
      return otherForms.length > 0 ? [[row.uid, otherForms]] : [];
    }),
  );
}

/**
 * Maps each representative student UID to the UIDs of its other form-change records, which the student catalog
 * omits. Representatives without another form are absent.
 */
export async function getStudentOtherFormUids(env: Env): Promise<Record<string, string[]>> {
  return fetchLazySourceCached(env, studentFormUidsKey, fetchStudentFormUidsFromBaql, STUDENT_FORM_UIDS_TTL);
}

export type StudentForm = {
  uid: string;
  name: string;
  attackType: Attack;
  defenseType: Defense;
  role: Role;
  primaryUid: string;
  /** 1-based position within the student variant, matching the in-game form number. */
  formIndex: number;
};

const studentFormsKey = cacheKey("source", "student-forms", 1, "all");

async function fetchStudentFormsFromBaql(): Promise<Record<string, StudentForm>> {
  const { data, error } = await runQuery(studentFormsQuery, {});
  if (error) {
    throw error;
  }
  if (!data || !Array.isArray(data.students)) {
    throw new Error("BAQL student form response is missing students");
  }
  // The catalog lists only representatives, so each multiclass variant appears once.
  return Object.fromEntries(
    data.students.flatMap(({ studentVariant }) =>
      studentVariant.isMulticlass
        ? studentVariant.students.map((form, index): [string, StudentForm] => [
            form.uid,
            { ...form, primaryUid: studentVariant.primaryStudent.uid, formIndex: index + 1 },
          ])
        : [],
    ),
  );
}

/**
 * Maps every record of a multiclass student variant, including the records the student catalog omits, to its
 * representative and in-game form number. Students without another form are absent.
 */
export async function getStudentForms(env: Env): Promise<Record<string, StudentForm>> {
  return fetchLazySourceCached(env, studentFormsKey, fetchStudentFormsFromBaql, STUDENT_FORM_UIDS_TTL);
}

const studentPrimaryUidQuery = graphql(`
  query StudentPrimaryUid($uid: String!) {
    student(uid: $uid) {
      uid
      studentVariant { primaryStudent { uid } }
    }
  }
`);

// Records shared by every form of a multiclass student (gradings, growth state) are keyed by the primary form's uid.
// Read uncached from BAQL: a stale or incomplete form cache would file a form's records under its own uid.
// Returns null when BAQL has no such student.
export async function getPrimaryStudentUid(_env: Env, uid: string): Promise<string | null> {
  const { data, error } = await runQuery(studentPrimaryUidQuery, { uid });
  if (error) {
    throw error;
  }
  if (!data) {
    throw new Error("BAQL student primary uid response is missing data");
  }
  if (!data.student) {
    return null;
  }
  return data.student.studentVariant.primaryStudent.uid;
}

export async function getStudentGradeDetail(_env: Env, uid: string) {
  const { data, error } = await runQuery(studentGradeDetailQuery, { uid });
  if (error) {
    throw error;
  }
  return data?.student;
}

const STUDENT_SKILL_ITEMS_TTL = 7 * 24 * 60 * 60;

const studentSkillItemsQuery = graphql(`
  query StudentSkillItems($uids: [String!]) {
    students(uids: $uids) {
      uid
      schaleDbId
      skillItems(skillType: ex, skillLevel: 5) {
        item { uid subCategory rarity }
      }
    }
  }
`);

const studentWeaponAvailabilityQuery = graphql(`
  query StudentWeaponAvailability($uids: [String!]) {
    students(uids: $uids) {
      uid
      catalog {
        weapon { name }
      }
    }
  }
`);

export type StudentSkillItem = { item: { uid: string; subCategory: string | null; rarity: number } };
export type StudentSkillItems = { schaleDbId: string | null; skillItems: StudentSkillItem[] };

function buildStudentSkillItemsCacheKey(uid: string): string {
  return cacheKey("source", "student-skill-item", 1, cacheQuery({ uid }));
}

async function fetchStudentSkillItemsFromBaql(uids: string[]): Promise<Map<string, StudentSkillItems>> {
  // A failed query must not be cached as students without skill items.
  const { data, error } = await runQuery(studentSkillItemsQuery, { uids });
  if (error) {
    throw error;
  }
  const itemsByUid = new Map<string, StudentSkillItems>(
    (data?.students ?? []).map((student) => [
      student.uid,
      {
        schaleDbId: student.schaleDbId ?? null,
        skillItems: (student.skillItems ?? []).map((si) => ({
          item: { uid: si.item.uid, subCategory: si.item.subCategory ?? null, rarity: si.item.rarity },
        })),
      },
    ]),
  );

  for (const uid of uids) {
    if (!itemsByUid.has(uid)) {
      itemsByUid.set(uid, { schaleDbId: null, skillItems: [] });
    }
  }

  return itemsByUid;
}

export async function getStudentSkillItemsBatch(
  env: Env,
  uids: string[],
  forceRefresh = false,
): Promise<Map<string, StudentSkillItems>> {
  const uniqueUids = [...new Set(uids)].sort();
  return fetchLazySourceCachedBatch(
    env,
    uniqueUids.map((uid) => ({ key: uid, dataKey: buildStudentSkillItemsCacheKey(uid) })),
    fetchStudentSkillItemsFromBaql,
    STUDENT_SKILL_ITEMS_TTL,
    forceRefresh,
  );
}

export async function getStudentSkillItems(env: Env, uid: string): Promise<StudentSkillItems> {
  return fetchLazySourceCached(
    env,
    buildStudentSkillItemsCacheKey(uid),
    async () => (await fetchStudentSkillItemsFromBaql([uid])).get(uid) ?? { schaleDbId: null, skillItems: [] },
    STUDENT_SKILL_ITEMS_TTL,
  );
}

const STUDENT_WEAPON_AVAILABILITY_TTL = 7 * 24 * 60 * 60;

function buildStudentWeaponAvailabilityCacheKey(uid: string): string {
  return cacheKey("source", "student-weapon-availability", 1, cacheQuery({ uid }));
}

async function fetchStudentWeaponAvailabilityFromBaql(studentUids: string[]): Promise<Map<string, boolean>> {
  const { data, error } = await runQuery(studentWeaponAvailabilityQuery, { uids: studentUids });
  if (error) {
    throw error;
  }

  const availabilityByUid = new Map(
    (data?.students ?? []).map((student) => [student.uid, student.catalog?.weapon != null]),
  );
  return availabilityByUid;
}

export async function getStudentWeaponAvailability(
  env: Env,
  studentUids: string[],
  forceRefresh = false,
): Promise<Map<string, boolean>> {
  const uniqueUids = [...new Set(studentUids)].sort();
  return fetchLazySourceCachedBatch(
    env,
    uniqueUids.map((uid) => ({ key: uid, dataKey: buildStudentWeaponAvailabilityCacheKey(uid) })),
    fetchStudentWeaponAvailabilityFromBaql,
    STUDENT_WEAPON_AVAILABILITY_TTL,
    forceRefresh,
  );
}
