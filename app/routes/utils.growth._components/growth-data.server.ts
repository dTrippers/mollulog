import type { StudentGearData, StudentGrowthResourceRequirements } from "~/domain/growth-resource";
import { isTranslatedLanguage, type SiteLanguage } from "~/lib/site-language";
import { getStudentGearData, getStudentGrowthResourceRequirements } from "~/models/growth-resource";
import { getGrowthPlannerSortOrder } from "~/models/planner-state";
import { getRecruitedStudents, type RecruitedStudent } from "~/models/recruited-student";
import { getRelationshipLevel, getRelationshipLevels } from "~/models/relationship-level";
import { getAllStudentsMap, type Student } from "~/models/student";
import {
  getStudentGrowthsWithMetadata,
  getStudentGrowthWithMetadata,
  type StudentGrowthWithMetadata,
} from "~/models/student-growth";
import { loadTranslatedResourceNaming, loadTranslatedStudentNaming, withResourceNames } from "~/views/planner-names";
import { listAvailableGrowthStudents } from "./growth-available-students";
import type {
  DeferredGrowthLayoutLoaderData,
  GrowthLayoutLoaderData,
  GrowthResourceRequirementsByStudent,
  GrowthStudent,
} from "./types";

type GrowthDataLoadOptions = {
  logger?: {
    error(message: string, error?: unknown, context?: Record<string, unknown>): void;
  };
  /** The language of the page; names are in Korean without it. */
  language?: SiteLanguage;
};

// The translated names of the planner's students and resources. A Korean page reads its names with the data itself.
async function loadPlannerNaming(env: Env, { logger, language }: GrowthDataLoadOptions) {
  if (!language || !isTranslatedLanguage(language)) return null;
  let namesUnavailable = false;
  const onError = (error: unknown) => {
    namesUnavailable = true;
    logger?.error("Failed to load translated planner names", error);
  };
  const [student, resource] = await Promise.all([
    loadTranslatedStudentNaming(env, language, onError),
    loadTranslatedResourceNaming(env, language, onError),
  ]);
  return { student, resource, namesUnavailable };
}

type PlannerNaming = NonNullable<Awaited<ReturnType<typeof loadPlannerNaming>>>;

function withStudentName<Row extends { uid: string; name: string }>(row: Row, naming: PlannerNaming | null): Row {
  if (!naming) return row;
  const { name, nameLanguage } = naming.student(row.uid, [row.name]);
  return { ...row, name, ...(nameLanguage ? { nameLanguage } : {}) };
}

function withRequirementNames(
  requirements: StudentGrowthResourceRequirements,
  naming: PlannerNaming | null,
): StudentGrowthResourceRequirements {
  if (!naming) return requirements;
  return {
    ...requirements,
    items: withResourceNames(
      requirements.items.map((item) => ({ ...item, name: item.name ?? "" })),
      naming.resource,
    ),
  };
}

function withRequirementsByStudentNames(
  requirements: GrowthResourceRequirementsByStudent,
  naming: PlannerNaming | null,
): GrowthResourceRequirementsByStudent {
  if (!naming) return requirements;
  return Object.fromEntries(
    Object.entries(requirements).map(([uid, value]) => [uid, withRequirementNames(value, naming)]),
  );
}

type GrowthPlannerCoreData = {
  managedStudents: Array<Omit<GrowthStudent, "resourceRequirements">>;
  availableStudents: GrowthLayoutLoaderData["availableStudents"];
  allStudentsMap: Awaited<ReturnType<typeof getAllStudentsMap>>;
  studentGearDataMap: Map<string, StudentGearData | null>;
};

type BuildStudentRowDataParams = {
  studentUid: string;
  student: Student | undefined;
  growth: StudentGrowthWithMetadata | undefined;
  recruitedStudent: RecruitedStudent | undefined;
  relationship: { currentLevel: number | null; targetLevel: number | null } | undefined;
  gearData: StudentGearData | null;
};

function buildStudentRowData(params: BuildStudentRowDataParams): Omit<GrowthStudent, "resourceRequirements"> {
  const { studentUid, student, growth, recruitedStudent, relationship, gearData } = params;
  const isRecruited = recruitedStudent != null;
  return {
    uid: studentUid,
    name: student?.name ?? studentUid,
    order: student?.order ?? -1,
    plannerCreatedAt: growth?.createdAt ?? null,
    plannerPosition: growth?.plannerPosition ?? null,
    isRecruited,
    released: student?.released ?? false,
    hasGear: gearData != null,
    exSkillMaxLevel: student?.exSkillMaxLevel,
    equipments: student?.equipments ?? [],
    tier: recruitedStudent?.tier ?? null,
    initialTier: student?.initialTier ?? 1,
    relationshipCurrentLevel: relationship?.currentLevel ?? null,
    relationshipTargetLevel: relationship?.targetLevel ?? null,
    level: recruitedStudent?.level ?? null,
    weaponLevel: recruitedStudent?.weaponLevel ?? null,
    abilityHp: recruitedStudent?.abilityHp ?? null,
    abilityAtk: recruitedStudent?.abilityAtk ?? null,
    abilityHeal: recruitedStudent?.abilityHeal ?? null,
    skillEx: recruitedStudent?.skillEx ?? null,
    skillNormal: recruitedStudent?.skillNormal ?? null,
    skillEnhanced: recruitedStudent?.skillEnhanced ?? null,
    skillSub: recruitedStudent?.skillSub ?? null,
    equip1: recruitedStudent?.equip1 ?? null,
    equip2: recruitedStudent?.equip2 ?? null,
    equip3: recruitedStudent?.equip3 ?? null,
    equipSpecial: gearData ? (recruitedStudent?.equipSpecial ?? null) : null,
    targetLevel: growth?.targetLevel ?? null,
    targetWeaponLevel: growth?.targetWeaponLevel ?? null,
    targetAbilityHp: growth?.targetAbilityHp ?? null,
    targetAbilityAtk: growth?.targetAbilityAtk ?? null,
    targetAbilityHeal: growth?.targetAbilityHeal ?? null,
    targetSkillEx: growth?.targetSkillEx ?? null,
    targetSkillNormal: growth?.targetSkillNormal ?? null,
    targetSkillEnhanced: growth?.targetSkillEnhanced ?? null,
    targetSkillSub: growth?.targetSkillSub ?? null,
    targetEquip1: growth?.targetEquip1 ?? null,
    targetEquip2: growth?.targetEquip2 ?? null,
    targetEquip3: growth?.targetEquip3 ?? null,
    targetEquipSpecial: gearData ? (growth?.targetEquipSpecial ?? null) : null,
    targetTier: growth?.targetTier ?? null,
  };
}

export async function loadStudentRow(
  env: Env,
  userId: number,
  studentUid: string,
  options: GrowthDataLoadOptions & { includeResourceRequirements?: boolean } = {},
): Promise<GrowthStudent | null> {
  const [growth, relationship, recruitedStudents, allStudentsMap, gearDataMap, naming] = await Promise.all([
    getStudentGrowthWithMetadata(env, userId, studentUid),
    getRelationshipLevel(env, userId, studentUid),
    getRecruitedStudents(env, userId),
    getAllStudentsMap(env, true),
    getStudentGearData(env, [studentUid]),
    loadPlannerNaming(env, options),
  ]);

  const student = allStudentsMap[studentUid];
  if (!student) {
    return null;
  }

  const gearData = gearDataMap.get(studentUid) ?? null;
  const recruitedStudent = recruitedStudents.find((entry) => entry.studentUid === studentUid);

  const base = buildStudentRowData({
    studentUid,
    student,
    growth: growth ?? undefined,
    recruitedStudent,
    relationship: relationship
      ? { currentLevel: relationship.currentLevel, targetLevel: relationship.targetLevel }
      : undefined,
    gearData,
  });

  const resourceRequirements = options.includeResourceRequirements
    ? ((
        await getStudentGrowthResourceRequirements(env, [base], allStudentsMap, gearDataMap, {
          logger: options.logger,
        })
      )[studentUid] ?? null)
    : null;

  return {
    ...withStudentName(base, naming),
    ...(naming?.namesUnavailable ? { namesUnavailable: true } : {}),
    resourceRequirements: resourceRequirements && withRequirementNames(resourceRequirements, naming),
  };
}

async function loadGrowthPlannerCoreData(env: Env, userId: number): Promise<GrowthPlannerCoreData> {
  const [recruitedStudents, growths, relationshipLevels, allStudentsMap] = await Promise.all([
    getRecruitedStudents(env, userId),
    getStudentGrowthsWithMetadata(env, userId),
    getRelationshipLevels(env, userId),
    getAllStudentsMap(env, true),
  ]);

  const growthMap = growths.reduce(
    (acc, growth) => {
      acc[growth.studentUid] = growth;
      return acc;
    },
    {} as Record<string, (typeof growths)[number]>,
  );
  const relationshipMap = relationshipLevels.reduce(
    (acc, relationshipLevel) => {
      acc[relationshipLevel.studentId] = relationshipLevel;
      return acc;
    },
    {} as Record<string, (typeof relationshipLevels)[number]>,
  );

  const managedUids = new Set(growths.map((growth) => growth.studentUid));
  const recruitedStudentMap = recruitedStudents.reduce(
    (acc, recruitedStudent) => {
      acc[recruitedStudent.studentUid] = recruitedStudent;
      return acc;
    },
    {} as Record<string, RecruitedStudent>,
  );

  const managedStudentsBase = [...managedUids]
    .map((studentUid) => ({
      studentUid,
      student: allStudentsMap[studentUid],
      growth: growthMap[studentUid],
      recruitedStudent: recruitedStudentMap[studentUid],
    }))
    .sort((a, b) => (b.student?.order ?? -1) - (a.student?.order ?? -1));

  const studentGearDataMap = await getStudentGearData(
    env,
    managedStudentsBase.map(({ studentUid }) => studentUid),
  );

  const managedStudentsData = managedStudentsBase.map((entry) => {
    const { studentUid, student, growth, recruitedStudent } = entry;
    const gearData = studentGearDataMap.get(studentUid) ?? null;
    const relationship = relationshipMap[studentUid];

    return buildStudentRowData({
      studentUid,
      student,
      growth,
      recruitedStudent,
      relationship: relationship
        ? { currentLevel: relationship.currentLevel, targetLevel: relationship.targetLevel }
        : undefined,
      gearData,
    });
  });

  return {
    managedStudents: managedStudentsData,
    availableStudents: listAvailableGrowthStudents(allStudentsMap, managedUids),
    allStudentsMap,
    studentGearDataMap,
  };
}

async function loadGrowthResourceRequirements(
  env: Env,
  coreData: GrowthPlannerCoreData,
  options: GrowthDataLoadOptions,
): Promise<GrowthResourceRequirementsByStudent> {
  return getStudentGrowthResourceRequirements(
    env,
    coreData.managedStudents,
    coreData.allStudentsMap,
    coreData.studentGearDataMap,
    { logger: options.logger },
  );
}

function withResourceRequirements(
  students: GrowthPlannerCoreData["managedStudents"],
  resourceRequirements: GrowthResourceRequirementsByStudent | null,
): GrowthStudent[] {
  return students.map((student) => ({
    ...student,
    resourceRequirements: resourceRequirements?.[student.uid] ?? null,
  }));
}

// The students of both lists under the names of the page.
function withPlannerNames(coreData: GrowthPlannerCoreData, naming: PlannerNaming | null) {
  if (!naming) {
    return { managedStudents: coreData.managedStudents, availableStudents: coreData.availableStudents };
  }
  return {
    managedStudents: coreData.managedStudents.map((student) => withStudentName(student, naming)),
    // The add search also finds a student by the Korean and Japanese names.
    availableStudents: coreData.availableStudents.map((student) => {
      const { name, nameLanguage, searchNames } = naming.student(student.uid, [student.name, ...student.altNames]);
      return { uid: student.uid, name, ...(nameLanguage ? { nameLanguage } : {}), altNames: searchNames };
    }),
    ...(naming.namesUnavailable ? { namesUnavailable: true } : {}),
  };
}

export async function loadGrowthPlannerData(
  env: Env,
  userId: number,
  options: GrowthDataLoadOptions = {},
): Promise<GrowthLayoutLoaderData> {
  const [coreData, naming] = await Promise.all([
    loadGrowthPlannerCoreData(env, userId),
    loadPlannerNaming(env, options),
  ]);
  const resourceRequirements = await loadGrowthResourceRequirements(env, coreData, options);
  const names = withPlannerNames(coreData, naming);

  return {
    ...names,
    managedStudents: withResourceRequirements(
      names.managedStudents,
      withRequirementsByStudentNames(resourceRequirements, naming),
    ),
  };
}

export async function loadDeferredGrowthPlannerData(
  env: Env,
  userId: number,
  options: GrowthDataLoadOptions = {},
): Promise<DeferredGrowthLayoutLoaderData> {
  // Only the planner screen sorts, so the sort choice is read here and not for the resource pages.
  const [coreData, sort, naming] = await Promise.all([
    loadGrowthPlannerCoreData(env, userId),
    getGrowthPlannerSortOrder(env, userId),
    loadPlannerNaming(env, options),
  ]);
  const names = withPlannerNames(coreData, naming);
  const resourceRequirements = loadGrowthResourceRequirements(env, coreData, options);

  return {
    ...names,
    managedStudents: withResourceRequirements(names.managedStudents, null),
    sortOrder: sort.sortOrder,
    sortOrderStored: sort.stored,
    resourceRequirements: naming
      ? resourceRequirements.then((value) => withRequirementsByStudentNames(value, naming))
      : resourceRequirements,
  };
}
