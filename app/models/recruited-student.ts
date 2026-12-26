import { readStudentExSkillWriteError } from "~/models/student";
import { EX_SKILL_MAX_LEVEL } from "~/domain/student-skill-configuration";
import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { nanoid } from "nanoid/non-secure";
import { pgRecruitedStudentsTable, pgStudentStatesTable } from "~/db/postgres/schema";
import {
  patchCanonicalStudentState,
  type StudentStateTransaction,
  withStudentStateProjection,
} from "~/db/postgres/student-state-projection";
import { MAX_RECRUITED_STUDENT_BATCH_SIZE } from "~/domain/student-growth-edit";
import {
  ABILITY_RELEASE_MAX_LEVEL,
  assertAbilityReleaseAvailable,
  assertWeaponLevelRange,
  EQUIPMENT_LEVEL_MAX_LEVEL,
  getWeaponLevelMaxByTier,
  WEAPON_LEVEL_MAX_LEVEL,
} from "~/domain/student-growth-state";
import { withPostgresClient } from "~/lib/postgres.server";

const PG_IN_QUERY_CHUNK_SIZE = 500;

export { MAX_RECRUITED_STUDENT_BATCH_SIZE };

type RecruitedStudentsDb = NodePgDatabase;
export type RecruitedStudentsTransaction = StudentStateTransaction;

export const recruitedStudentsTable = pgRecruitedStudentsTable;

export type RecruitedStudentCurrentState = {
  level: number | null;
  skillEx: number | null;
  skillNormal: number | null;
  skillEnhanced: number | null;
  skillSub: number | null;
  equip1: number | null;
  equip2: number | null;
  equip3: number | null;
  equipSpecial: number | null;
  weaponLevel: number | null;
  abilityHp: number | null;
  abilityAtk: number | null;
  abilityHeal: number | null;
};

type RecruitedStudentEquipmentLevelFields = {
  equip1Level?: number | null;
  equip2Level?: number | null;
  equip3Level?: number | null;
};

export type RecruitedStudentCurrentStateInput = RecruitedStudentCurrentState & RecruitedStudentEquipmentLevelFields;

export type RecruitedStudent = RecruitedStudentCurrentState &
  RecruitedStudentEquipmentLevelFields & {
    uid: string;
    studentUid: string;
    tier: number;
  };

export type RecruitedStudentBatchInput = {
  studentUid: string;
  tier: number;
};

export class RecruitedStudentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecruitedStudentValidationError";
  }
}

const currentStateRanges = {
  level: { label: "레벨", min: 1, max: 90 },
  skillEx: { label: "EX 스킬", min: 1, max: EX_SKILL_MAX_LEVEL },
  skillNormal: { label: "기본 스킬", min: 1, max: 10 },
  skillEnhanced: { label: "강화 스킬", min: 1, max: 10 },
  skillSub: { label: "서브 스킬", min: 1, max: 10 },
  equip1: { label: "장비 1", min: 1, max: 10 },
  equip2: { label: "장비 2", min: 1, max: 10 },
  equip3: { label: "장비 3", min: 1, max: 10 },
  equip1Level: { label: "장비 1 레벨", min: 1, max: EQUIPMENT_LEVEL_MAX_LEVEL },
  equip2Level: { label: "장비 2 레벨", min: 1, max: EQUIPMENT_LEVEL_MAX_LEVEL },
  equip3Level: { label: "장비 3 레벨", min: 1, max: EQUIPMENT_LEVEL_MAX_LEVEL },
  equipSpecial: { label: "애용품", min: 1, max: 2 },
  weaponLevel: { label: "고유무기 레벨", min: 0, max: WEAPON_LEVEL_MAX_LEVEL },
  abilityHp: { label: "능력 개방 체력", min: 0, max: ABILITY_RELEASE_MAX_LEVEL },
  abilityAtk: { label: "능력 개방 공격력", min: 0, max: ABILITY_RELEASE_MAX_LEVEL },
  abilityHeal: { label: "능력 개방 치유력", min: 0, max: ABILITY_RELEASE_MAX_LEVEL },
} satisfies Record<keyof RecruitedStudentCurrentStateInput, { label: string; min: number; max?: number }>;

type RecruitedStudentRow = typeof pgStudentStatesTable.$inferSelect;

function toModel(recruitedStudent: RecruitedStudentRow): RecruitedStudent {
  if (recruitedStudent.recruitedStudentUid == null || recruitedStudent.tier == null) {
    throw new Error("Recruited student projection is missing required student state.");
  }

  return {
    uid: recruitedStudent.recruitedStudentUid,
    studentUid: recruitedStudent.studentUid,
    tier: recruitedStudent.tier,
    level: recruitedStudent.level,
    skillEx: recruitedStudent.skillEx,
    skillNormal: recruitedStudent.skillNormal,
    skillEnhanced: recruitedStudent.skillEnhanced,
    skillSub: recruitedStudent.skillSub,
    equip1: recruitedStudent.equip1,
    equip2: recruitedStudent.equip2,
    equip3: recruitedStudent.equip3,
    equip1Level: recruitedStudent.equip1Level,
    equip2Level: recruitedStudent.equip2Level,
    equip3Level: recruitedStudent.equip3Level,
    equipSpecial: recruitedStudent.equipSpecial,
    weaponLevel: recruitedStudent.weaponLevel,
    abilityHp: recruitedStudent.abilityHp,
    abilityAtk: recruitedStudent.abilityAtk,
    abilityHeal: recruitedStudent.abilityHeal,
  };
}

function withDb<T>(env: Env, operation: (db: RecruitedStudentsDb) => Promise<T>): Promise<T> {
  return withPostgresClient(env, (client) => operation(drizzle(client)));
}

export function validateRecruitedStudentCurrentStateInput(input: Partial<RecruitedStudentCurrentStateInput>) {
  for (const [field, range] of Object.entries(currentStateRanges) as [
    keyof RecruitedStudentCurrentStateInput,
    { label: string; min: number; max?: number },
  ][]) {
    const value = input[field];
    if (value == null) {
      continue;
    }

    if (!Number.isInteger(value)) {
      throw new Error(`${range.label}은(는) 숫자만 입력할 수 있어요`);
    }

    if (value < range.min || (range.max != null && value > range.max)) {
      if (range.max == null) {
        throw new Error(`${range.label}은(는) ${range.min} 이상만 입력할 수 있어요`);
      }
      throw new Error(`${range.label}은(는) ${range.min}부터 ${range.max} 사이만 입력할 수 있어요`);
    }
  }
}

export async function getRecruitedStudents(
  env: Env,
  senseiId: number,
  studentUids?: readonly string[],
): Promise<RecruitedStudent[]> {
  if (studentUids?.length === 0) return [];
  return withDb(env, async (db) => {
    if (!studentUids) {
      const rows = await db
        .select()
        .from(pgStudentStatesTable)
        .where(
          and(
            eq(pgStudentStatesTable.userId, senseiId),
            isNotNull(pgStudentStatesTable.recruitedStudentUid),
            isNull(pgStudentStatesTable.deletedAt),
          ),
        );
      return rows.map(toModel);
    }
    const uniqueStudentUids = [...new Set(studentUids)];
    const rows: RecruitedStudentRow[] = [];
    for (let offset = 0; offset < uniqueStudentUids.length; offset += PG_IN_QUERY_CHUNK_SIZE) {
      const chunk = uniqueStudentUids.slice(offset, offset + PG_IN_QUERY_CHUNK_SIZE);
      rows.push(
        ...(await db
          .select()
          .from(pgStudentStatesTable)
          .where(
            and(
              eq(pgStudentStatesTable.userId, senseiId),
              inArray(pgStudentStatesTable.studentUid, chunk),
              isNotNull(pgStudentStatesTable.recruitedStudentUid),
              isNull(pgStudentStatesTable.deletedAt),
            ),
          )),
      );
    }
    return rows.map(toModel);
  });
}

export async function getRecruitedStudentTiers(env: Env, senseiId: number): Promise<Record<string, number>> {
  const recruitedStudents = await getRecruitedStudents(env, senseiId);
  return recruitedStudents.reduce(
    (acc, { studentUid, tier }) => {
      acc[studentUid] = tier;
      return acc;
    },
    {} as Record<string, number>,
  );
}

export async function upsertRecruitedStudent(env: Env, senseiId: number, studentUid: string, tier: number) {
  if (!Number.isInteger(tier) || tier < 1 || tier > 9) {
    throw new RecruitedStudentValidationError("성급 범위가 올바르지 않아요");
  }
  await withDb(env, async (db) => {
    await db.transaction(async (tx) => {
      await withStudentStateProjection(
        tx,
        senseiId,
        [studentUid],
        "recruited_student",
        async (lockedTx, context) => {
          if (context.mode === "nullable") {
            const [existing] = await lockedTx
              .select()
              .from(pgStudentStatesTable)
              .where(and(eq(pgStudentStatesTable.userId, senseiId), eq(pgStudentStatesTable.studentUid, studentUid)))
              .limit(1);
            if (existing?.weaponLevel != null && existing.weaponLevel > getWeaponLevelMaxByTier(tier)) {
              throw new RecruitedStudentValidationError("고유무기 레벨이 변경하려는 성급의 상한을 초과해요");
            }
            try {
              assertAbilityReleaseAvailable(
                [existing?.abilityHp, existing?.abilityAtk, existing?.abilityHeal],
                tier,
                "능력 해방",
              );
            } catch (error) {
              if (error instanceof Error) throw new RecruitedStudentValidationError(error.message);
              throw error;
            }
            await patchCanonicalStudentState(lockedTx, senseiId, studentUid, {
              recruitedStudentUid: existing?.recruitedStudentUid ?? nanoid(8),
              recruitedAt: existing?.recruitedAt ?? new Date().toISOString(),
              tier,
            });
            return;
          }
          const [existing] = await lockedTx
            .select({
              weaponLevel: pgRecruitedStudentsTable.weaponLevel,
              abilityHp: pgRecruitedStudentsTable.abilityHp,
              abilityAtk: pgRecruitedStudentsTable.abilityAtk,
              abilityHeal: pgRecruitedStudentsTable.abilityHeal,
            })
            .from(pgRecruitedStudentsTable)
            .where(
              and(eq(pgRecruitedStudentsTable.userId, senseiId), eq(pgRecruitedStudentsTable.studentUid, studentUid)),
            )
            .limit(1)
            .for("update");
          // A missing business-key row cannot be row-locked; the unique index and
          // conflict target serialize a concurrent insert at the write boundary.
          if (existing?.weaponLevel != null && existing.weaponLevel > getWeaponLevelMaxByTier(tier)) {
            throw new RecruitedStudentValidationError("고유무기 레벨이 변경하려는 성급의 상한을 초과해요");
          }
          try {
            assertAbilityReleaseAvailable(
              [existing?.abilityHp, existing?.abilityAtk, existing?.abilityHeal],
              tier,
              "능력 해방",
            );
          } catch (error) {
            if (error instanceof Error) {
              throw new RecruitedStudentValidationError(error.message);
            }
            throw error;
          }
          await lockedTx
            .insert(pgRecruitedStudentsTable)
            .values({ uid: nanoid(8), userId: senseiId, studentUid, tier })
            .onConflictDoUpdate({
              target: [pgRecruitedStudentsTable.userId, pgRecruitedStudentsTable.studentUid],
              set: { tier, updatedAt: new Date() },
            });
        },
        null,
        null,
      );
    });
  });
}

function normalizeRecruitedStudentBatch(items: readonly RecruitedStudentBatchInput[]): RecruitedStudentBatchInput[] {
  if (!Array.isArray(items)) {
    throw new RecruitedStudentValidationError("학생 일괄 등록 요청이 올바르지 않아요");
  }

  const normalized = new Map<string, RecruitedStudentBatchInput>();
  for (const item of items) {
    if (
      item == null ||
      typeof item !== "object" ||
      typeof item.studentUid !== "string" ||
      item.studentUid.trim() === "" ||
      !Number.isInteger(item.tier) ||
      item.tier < 1 ||
      item.tier > 9
    ) {
      throw new RecruitedStudentValidationError("학생 일괄 등록 요청이 올바르지 않아요");
    }

    const studentUid = item.studentUid.trim();
    if (!normalized.has(studentUid)) {
      normalized.set(studentUid, { studentUid, tier: item.tier });
    }
  }

  if (normalized.size > MAX_RECRUITED_STUDENT_BATCH_SIZE) {
    throw new RecruitedStudentValidationError(
      `학생은 최대 ${MAX_RECRUITED_STUDENT_BATCH_SIZE}명까지 한 번에 등록할 수 있어요`,
    );
  }
  return [...normalized.values()];
}

export async function addRecruitedStudents(env: Env, senseiId: number, items: readonly RecruitedStudentBatchInput[]) {
  const normalizedItems = normalizeRecruitedStudentBatch(items);
  if (normalizedItems.length === 0) return;

  await withDb(env, async (db) => {
    await db.transaction(async (tx) => {
      await withStudentStateProjection(
        tx,
        senseiId,
        normalizedItems.map(({ studentUid }) => studentUid),
        "recruited_student_batch",
        async (lockedTx, context) => {
          if (context.mode === "nullable") {
            for (const { studentUid, tier } of normalizedItems) {
              const [existing] = await lockedTx
                .select({ recruitedStudentUid: pgStudentStatesTable.recruitedStudentUid })
                .from(pgStudentStatesTable)
                .where(and(eq(pgStudentStatesTable.userId, senseiId), eq(pgStudentStatesTable.studentUid, studentUid)))
                .limit(1);
              if (existing?.recruitedStudentUid != null) continue;
              await patchCanonicalStudentState(lockedTx, senseiId, studentUid, {
                recruitedStudentUid: nanoid(8),
                recruitedAt: new Date().toISOString(),
                tier,
              });
            }
            return;
          }
          await lockedTx
            .insert(pgRecruitedStudentsTable)
            .values(
              normalizedItems.map(({ studentUid, tier }) => ({ uid: nanoid(8), userId: senseiId, studentUid, tier })),
            )
            .onConflictDoNothing({
              target: [pgRecruitedStudentsTable.userId, pgRecruitedStudentsTable.studentUid],
            });
        },
        null,
        null,
      );
    });
  });
}

export async function upsertRecruitedStudentFromRecruitmentResult(
  env: Env,
  senseiId: number,
  studentUid: string,
  tier: number,
) {
  return withDb(env, (db) =>
    db.transaction((tx) => upsertRecruitedStudentFromRecruitmentResultInTransaction(tx, senseiId, studentUid, tier)),
  );
}

export async function upsertRecruitedStudentFromRecruitmentResultInTransaction(
  db: RecruitedStudentsTransaction,
  senseiId: number,
  studentUid: string,
  tier: number,
) {
  if (tier < 1 || tier > 9) {
    throw new Error(`Invalid tier: ${tier}`);
  }
  await withStudentStateProjection(
    db,
    senseiId,
    [studentUid],
    "recruitment_result",
    async (lockedTx, context) => {
      if (context.mode === "nullable") {
        const [existing] = await lockedTx
          .select()
          .from(pgStudentStatesTable)
          .where(and(eq(pgStudentStatesTable.userId, senseiId), eq(pgStudentStatesTable.studentUid, studentUid)))
          .limit(1);
        const currentTier = existing?.tier ?? 0;
        await patchCanonicalStudentState(lockedTx, senseiId, studentUid, {
          recruitedStudentUid: existing?.recruitedStudentUid ?? nanoid(8),
          recruitedAt: existing?.recruitedAt ?? new Date().toISOString(),
          tier: Math.max(currentTier, tier),
        });
        return;
      }
      await lockedTx
        .insert(pgRecruitedStudentsTable)
        .values({ uid: nanoid(8), userId: senseiId, studentUid, tier })
        .onConflictDoUpdate({
          target: [pgRecruitedStudentsTable.userId, pgRecruitedStudentsTable.studentUid],
          set: {
            tier: sql`greatest(${pgRecruitedStudentsTable.tier}, ${tier})`,
            updatedAt: new Date(),
          },
        });
    },
    null,
    null,
  );
}

export async function updateRecruitedStudentCurrentState(
  env: Env,
  senseiId: number,
  studentUid: string,
  input: Partial<RecruitedStudentCurrentStateInput>,
) {
  validateRecruitedStudentCurrentStateInput(input);
  const exSkillError = await readStudentExSkillWriteError(env, studentUid, input.skillEx);
  if (exSkillError) throw new RecruitedStudentValidationError(exSkillError);
  await withDb(env, async (db) => {
    await db.transaction(async (tx) => {
      await withStudentStateProjection(
        tx,
        senseiId,
        [studentUid],
        "recruited_student",
        async (lockedTx, context) => {
          if (context.mode === "nullable") {
            const [existing] = await lockedTx
              .select()
              .from(pgStudentStatesTable)
              .where(and(eq(pgStudentStatesTable.userId, senseiId), eq(pgStudentStatesTable.studentUid, studentUid)))
              .limit(1);
            if (existing?.recruitedStudentUid == null) return;
            const nextTier = existing.tier;
            const nextWeaponLevel = Object.hasOwn(input, "weaponLevel")
              ? (input.weaponLevel ?? null)
              : existing.weaponLevel;
            const nextAbility = [
              Object.hasOwn(input, "abilityHp") ? (input.abilityHp ?? null) : existing.abilityHp,
              Object.hasOwn(input, "abilityAtk") ? (input.abilityAtk ?? null) : existing.abilityAtk,
              Object.hasOwn(input, "abilityHeal") ? (input.abilityHeal ?? null) : existing.abilityHeal,
            ];
            assertWeaponLevelRange(nextWeaponLevel, nextTier, "고유무기 레벨");
            assertAbilityReleaseAvailable(nextAbility, nextTier, "능력 해방");
            await patchCanonicalStudentState(lockedTx, senseiId, studentUid, input);
            return;
          }
          const [existing] = await lockedTx
            .select({ tier: pgRecruitedStudentsTable.tier })
            .from(pgRecruitedStudentsTable)
            .where(
              and(eq(pgRecruitedStudentsTable.userId, senseiId), eq(pgRecruitedStudentsTable.studentUid, studentUid)),
            )
            .limit(1)
            .for("update");
          assertWeaponLevelRange(input.weaponLevel, existing?.tier ?? null, "고유무기 레벨");
          assertAbilityReleaseAvailable(
            [input.abilityHp, input.abilityAtk, input.abilityHeal],
            existing?.tier ?? null,
            "능력 해방",
          );
          await lockedTx
            .update(pgRecruitedStudentsTable)
            .set({ ...input, updatedAt: new Date() })
            .where(
              and(eq(pgRecruitedStudentsTable.userId, senseiId), eq(pgRecruitedStudentsTable.studentUid, studentUid)),
            );
        },
        null,
        null,
      );
    });
  });
}

export async function updateRecruitedStudentTier(env: Env, senseiId: number, studentUid: string, tier: number) {
  if (!Number.isInteger(tier) || tier < 1 || tier > 9) {
    throw new RecruitedStudentValidationError("성급 범위가 올바르지 않아요");
  }
  await withDb(env, async (db) => {
    await db.transaction(async (tx) => {
      await withStudentStateProjection(
        tx,
        senseiId,
        [studentUid],
        "recruited_student",
        async (lockedTx, context) => {
          if (context.mode === "nullable") {
            const [existing] = await lockedTx
              .select()
              .from(pgStudentStatesTable)
              .where(and(eq(pgStudentStatesTable.userId, senseiId), eq(pgStudentStatesTable.studentUid, studentUid)))
              .limit(1);
            if (existing?.recruitedStudentUid == null)
              throw new RecruitedStudentValidationError("모집하지 않은 학생이에요");
            if (existing.weaponLevel != null && existing.weaponLevel > getWeaponLevelMaxByTier(tier)) {
              throw new RecruitedStudentValidationError("고유무기 레벨이 변경하려는 성급의 상한을 초과해요");
            }
            try {
              assertAbilityReleaseAvailable(
                [existing.abilityHp, existing.abilityAtk, existing.abilityHeal],
                tier,
                "능력 해방",
              );
            } catch (error) {
              if (error instanceof Error) throw new RecruitedStudentValidationError(error.message);
              throw error;
            }
            await patchCanonicalStudentState(lockedTx, senseiId, studentUid, { tier });
            return;
          }
          const [existing] = await lockedTx
            .select({
              weaponLevel: pgRecruitedStudentsTable.weaponLevel,
              abilityHp: pgRecruitedStudentsTable.abilityHp,
              abilityAtk: pgRecruitedStudentsTable.abilityAtk,
              abilityHeal: pgRecruitedStudentsTable.abilityHeal,
            })
            .from(pgRecruitedStudentsTable)
            .where(
              and(eq(pgRecruitedStudentsTable.userId, senseiId), eq(pgRecruitedStudentsTable.studentUid, studentUid)),
            )
            .limit(1)
            .for("update");
          if (!existing) throw new RecruitedStudentValidationError("모집하지 않은 학생이에요");
          if (existing.weaponLevel != null && existing.weaponLevel > getWeaponLevelMaxByTier(tier)) {
            throw new RecruitedStudentValidationError("고유무기 레벨이 변경하려는 성급의 상한을 초과해요");
          }
          try {
            assertAbilityReleaseAvailable(
              [existing.abilityHp, existing.abilityAtk, existing.abilityHeal],
              tier,
              "능력 해방",
            );
          } catch (error) {
            if (error instanceof Error) throw new RecruitedStudentValidationError(error.message);
            throw error;
          }
          await lockedTx
            .update(pgRecruitedStudentsTable)
            .set({ tier, updatedAt: new Date() })
            .where(
              and(eq(pgRecruitedStudentsTable.userId, senseiId), eq(pgRecruitedStudentsTable.studentUid, studentUid)),
            );
        },
        null,
        null,
      );
    });
  });
}

export async function removeRecruitedStudent(env: Env, senseiId: number, studentUid: string) {
  await withDb(env, (db) =>
    db.transaction(async (tx) => {
      await withStudentStateProjection(
        tx,
        senseiId,
        [studentUid],
        "recruited_student",
        async (lockedTx, context) => {
          if (context.mode === "nullable") {
            await patchCanonicalStudentState(lockedTx, senseiId, studentUid, {
              recruitedStudentUid: null,
              recruitedAt: null,
              tier: null,
              level: null,
              skillEx: null,
              skillNormal: null,
              skillEnhanced: null,
              skillSub: null,
              equip1: null,
              equip2: null,
              equip3: null,
              equipSpecial: null,
              equip1Level: null,
              equip2Level: null,
              equip3Level: null,
              weaponLevel: null,
              abilityHp: null,
              abilityAtk: null,
              abilityHeal: null,
            });
            return;
          }
          await lockedTx
            .delete(pgRecruitedStudentsTable)
            .where(
              and(eq(pgRecruitedStudentsTable.userId, senseiId), eq(pgRecruitedStudentsTable.studentUid, studentUid)),
            );
        },
        null,
        null,
      );
    }),
  );
}
