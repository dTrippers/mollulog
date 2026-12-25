import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, redirect, useLoaderData, useOutletContext } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import type { StudentStateWriteMode } from "~/db/postgres/student-state-projection";
import { isGrowthSortOrder } from "~/domain/growth-planner";
import { getRelationshipLevelValidationError } from "~/domain/relationship-level";
import {
  isStaleStudentStateRequestError,
  STUDENT_STATE_STALE_CODE,
  staleStudentStateMessage,
} from "~/domain/student-state-errors";
import { ActionValidationError } from "~/lib/action-errors";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { parseSiteAddress } from "~/lib/site-language";
import { saveGrowthPlannerSortOrder } from "~/models/planner-state";
import {
  type RecruitedStudentCurrentStateInput,
  RecruitedStudentValidationError,
  updateRecruitedStudentTier,
  upsertRecruitedStudent,
} from "~/models/recruited-student";
import { getStudentStateWriteMode, updateRelationshipLevel } from "~/models/relationship-level";
import { getAllStudentsMap } from "~/models/student";
import {
  removeStudentGrowth,
  reorderStudentGrowths,
  type StudentGrowthInput,
  StudentGrowthOrderConflictError,
  StudentGrowthValidationError,
  saveStudentGrowthAndCurrentState,
  upsertStudentGrowth,
} from "~/models/student-growth";
import GrowthTable from "./utils.growth._components/GrowthTable";
import { loadStudentRow } from "./utils.growth._components/growth-data.server";
import type { GrowthActionResult, GrowthLayoutContext } from "./utils.growth._components/types";

const currentStateFieldKeys = [
  "level",
  "weaponLevel",
  "skillEx",
  "skillNormal",
  "skillEnhanced",
  "skillSub",
  "equip1",
  "equip2",
  "equip3",
  "equipSpecial",
  "abilityHp",
  "abilityAtk",
  "abilityHeal",
] as const satisfies (keyof RecruitedStudentCurrentStateInput)[];

const targetGrowthFieldKeys = [
  "targetLevel",
  "targetWeaponLevel",
  "targetSkillEx",
  "targetSkillNormal",
  "targetSkillEnhanced",
  "targetSkillSub",
  "targetEquip1",
  "targetEquip2",
  "targetEquip3",
  "targetEquipSpecial",
  "targetTier",
  "targetAbilityHp",
  "targetAbilityAtk",
  "targetAbilityHeal",
] as const satisfies (keyof StudentGrowthInput)[];

const emptyGrowthInput = Object.fromEntries(targetGrowthFieldKeys.map((field) => [field, null])) as StudentGrowthInput;

const messages = defineMessages({
  ko: {
    signInRequired: "로그인이 필요해요",
    unsupportedMethod: "지원하지 않는 요청 방식이에요",
    invalidSortOrder: "정렬 기준이 올바르지 않아요",
    invalidOrder: "학생 순서가 올바르지 않아요",
    invalidStateFormat: "저장 형식이 올바르지 않아요",
    studentRequired: "학생 정보가 필요해요",
    unknownStudent: "존재하지 않는 학생이에요",
    unreleasedStudent: "출시되지 않은 학생이에요",
    relationshipRequired: "현재 또는 목표 인연 랭크를 입력해주세요",
    invalidTier: "성급 범위가 올바르지 않아요",
    invalidNumber: "숫자 형식이 올바르지 않아요",
    reloadFailed: "학생 정보를 다시 불러오지 못했어요",
    orderConflict: "학생 목록이 바뀌어 순서를 저장하지 못했어요",
    saveFailed: "저장하지 못했어요",
    // The English screen's stand-in for a model's Korean validation text; the Korean screen shows that text.
    rejectedInput: "입력한 값을 저장할 수 없어요",
  },
  en: {
    signInRequired: "Sign in to save.",
    unsupportedMethod: "This request isn't supported.",
    invalidSortOrder: "That sort option isn't valid.",
    invalidOrder: "That student order isn't valid.",
    invalidStateFormat: "That save format isn't valid.",
    studentRequired: "Choose a student.",
    unknownStudent: "That student doesn't exist.",
    unreleasedStudent: "That student isn't released yet.",
    relationshipRequired: "Enter a current or target Relationship Rank.",
    invalidTier: "That Star Level is out of range.",
    invalidNumber: "Enter a whole number.",
    reloadFailed: "Couldn't reload this student's data.",
    orderConflict: "The student list changed, so the order wasn't saved.",
    saveFailed: "Couldn't save.",
    rejectedInput: "Some values can't be saved. Check them and try again.",
  },
});

/** An input error this route words itself, in the language of the request. */
class GrowthRequestError extends ActionValidationError {}

type GrowthActionData = {
  _intent?: "growth";
  studentUid: string;
  _submissionId?: string;
  stateFormat?: "legacy" | "nullable";
} & Partial<RecruitedStudentCurrentStateInput> &
  Partial<StudentGrowthInput>;

type TierActionData = {
  _intent: "tier";
  studentUid: string;
  tier: number;
  _submissionId?: string;
  stateFormat?: "legacy" | "nullable";
};

type AddActionData = {
  _intent: "add";
  studentUid: string;
  _submissionId?: string;
  stateFormat?: "legacy" | "nullable";
};

type RemoveActionData = {
  _intent: "remove";
  studentUid: string;
  _submissionId?: string;
  stateFormat?: "legacy" | "nullable";
};

type EnrollActionData = {
  _intent: "enroll";
  studentUid: string;
  _submissionId?: string;
};

type RelationshipActionData = {
  _intent: "relationship";
  studentUid: string;
  currentLevel: number | null;
  targetLevel: number | null;
  _submissionId?: string;
  stateFormat?: "legacy" | "nullable";
};

type ResourceRequirementsActionData = {
  _intent: "resourceRequirements";
  studentUid: string;
  _submissionId?: string;
  stateFormat?: "legacy" | "nullable";
};

type StudentActionData =
  | GrowthActionData
  | TierActionData
  | AddActionData
  | RemoveActionData
  | EnrollActionData
  | RelationshipActionData
  | ResourceRequirementsActionData;

type SortActionData = {
  _intent: "sort";
  sortOrder: unknown;
};

type ReorderActionData = {
  _intent: "reorder";
  orderedStudentUids: unknown;
};

function parseNullableInteger(value: unknown, invalidNumber: string): number | null {
  if (value == null || value === "") {
    return null;
  }

  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return null;
    }
    if (!/^\d+$/.test(trimmed)) {
      throw new GrowthRequestError(invalidNumber);
    }
    return Number(trimmed);
  }

  throw new GrowthRequestError(invalidNumber);
}

function toGrowthInput(payload: Partial<GrowthActionData>, invalidNumber: string): Partial<StudentGrowthInput> {
  return targetGrowthFieldKeys.reduce(
    (acc, field) => {
      if (Object.hasOwn(payload, field)) acc[field] = parseNullableInteger(payload[field], invalidNumber);
      return acc;
    },
    {} as Partial<StudentGrowthInput>,
  );
}

function toCurrentStateInput(
  payload: Partial<GrowthActionData>,
  invalidNumber: string,
): Partial<RecruitedStudentCurrentStateInput> {
  return currentStateFieldKeys.reduce(
    (acc, field) => {
      if (Object.hasOwn(payload, field)) acc[field] = parseNullableInteger(payload[field], invalidNumber);
      return acc;
    },
    {} as Partial<RecruitedStudentCurrentStateInput>,
  );
}

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const env = context.cloudflare.env;
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) return redirect("/unauthorized");
  return { writeMode: await getStudentStateWriteMode(env) } satisfies { writeMode: StudentStateWriteMode };
};

export const action = async ({ context, request }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "utils.growth.students.action" });
  const currentUser = await getActiveSensei(env, request);
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const t = messages[language];
  if (!currentUser) {
    return data<GrowthActionResult>({ error: t.signInRequired }, { status: 401 });
  }

  if (request.method !== "POST") {
    return data<GrowthActionResult>({ error: t.unsupportedMethod }, { status: 405 });
  }

  try {
    const body = await request.json<Partial<StudentActionData | SortActionData | ReorderActionData>>();
    // Planner-wide choices; they name no single student.
    if (body._intent === "sort") {
      const { sortOrder } = body as Partial<SortActionData>;
      if (!isGrowthSortOrder(sortOrder)) {
        return data<GrowthActionResult>({ error: t.invalidSortOrder, retryable: false }, { status: 400 });
      }
      await saveGrowthPlannerSortOrder(env, currentUser.id, sortOrder);
      return data<GrowthActionResult>({ kind: "sortOrder", sortOrder });
    }
    if (body._intent === "reorder") {
      const { orderedStudentUids } = body as Partial<ReorderActionData>;
      if (
        !Array.isArray(orderedStudentUids) ||
        !orderedStudentUids.every((uid): uid is string => typeof uid === "string" && uid.length > 0)
      ) {
        return data<GrowthActionResult>({ error: t.invalidOrder, retryable: false }, { status: 400 });
      }
      await reorderStudentGrowths(env, currentUser.id, orderedStudentUids);
      return data<GrowthActionResult>({ kind: "order", orderedStudentUids });
    }
    const payload = body as Partial<StudentActionData>;
    if (
      "stateFormat" in payload &&
      payload.stateFormat != null &&
      payload.stateFormat !== "legacy" &&
      payload.stateFormat !== "nullable"
    ) {
      return data<GrowthActionResult>({ error: t.invalidStateFormat }, { status: 400 });
    }
    if (!payload.studentUid) {
      return data<GrowthActionResult>({ error: t.studentRequired }, { status: 400 });
    }

    const allStudentsMap = await getAllStudentsMap(env, true);
    if (!(payload.studentUid in allStudentsMap)) {
      return data<GrowthActionResult>({ error: t.unknownStudent }, { status: 400 });
    }

    if (payload._intent === "resourceRequirements") {
      // The primary save response updates the inputs first. Resource requirements are refreshed by a separate request.
    } else if (payload._intent === "enroll") {
      const student = allStudentsMap[payload.studentUid];
      if (!student?.released) {
        return data<GrowthActionResult>({ error: t.unreleasedStudent }, { status: 400 });
      }
      await upsertRecruitedStudent(env, currentUser.id, payload.studentUid, student.initialTier);
    } else if (payload._intent === "add") {
      await upsertStudentGrowth(env, currentUser.id, payload.studentUid, emptyGrowthInput);
      return data<GrowthActionResult>({ kind: "listChange", requiresRevalidation: true });
    } else if (payload._intent === "remove") {
      await removeStudentGrowth(env, currentUser.id, payload.studentUid);
      return data<GrowthActionResult>({ kind: "listChange", requiresRevalidation: true });
    } else if (payload._intent === "relationship") {
      const relationshipPayload = payload as Partial<RelationshipActionData>;
      const relationshipInput: { currentLevel?: number | null; targetLevel?: number | null } = {};
      if (Object.hasOwn(relationshipPayload, "currentLevel")) {
        relationshipInput.currentLevel = parseNullableInteger(relationshipPayload.currentLevel, t.invalidNumber);
      }
      if (Object.hasOwn(relationshipPayload, "targetLevel")) {
        relationshipInput.targetLevel = parseNullableInteger(relationshipPayload.targetLevel, t.invalidNumber);
      }
      if (Object.keys(relationshipInput).length === 0) {
        throw new GrowthRequestError(t.relationshipRequired);
      }
      const relationshipError = getRelationshipLevelValidationError(
        { currentLevel: relationshipInput.currentLevel ?? null, targetLevel: relationshipInput.targetLevel ?? null },
        relationshipPayload.stateFormat === "nullable",
        language,
      );
      if (relationshipError) throw new GrowthRequestError(relationshipError);
      await updateRelationshipLevel(
        env,
        currentUser.id,
        payload.studentUid,
        relationshipInput,
        payload.stateFormat ?? "legacy",
      );
    } else if (payload._intent === "tier") {
      const tierPayload = payload as Partial<TierActionData>;
      if (tierPayload.tier == null || tierPayload.tier < 1 || tierPayload.tier > 9) {
        throw new GrowthRequestError(t.invalidTier);
      }
      await updateRecruitedStudentTier(env, currentUser.id, payload.studentUid, tierPayload.tier);
    } else {
      const growthPayload = payload as Partial<GrowthActionData>;
      const currentInput = toCurrentStateInput(growthPayload, t.invalidNumber);
      const growthInput = toGrowthInput(growthPayload, t.invalidNumber);
      await saveStudentGrowthAndCurrentState(
        env,
        currentUser.id,
        payload.studentUid,
        currentInput,
        growthInput,
        allStudentsMap[payload.studentUid]?.initialTier ?? null,
        growthPayload.stateFormat ?? "legacy",
      );
    }

    const row = await loadStudentRow(env, currentUser.id, payload.studentUid, {
      logger,
      includeResourceRequirements: payload._intent === "resourceRequirements",
      language,
    });
    if (!row) {
      return data<GrowthActionResult>({ error: t.reloadFailed }, { status: 500 });
    }
    return data<GrowthActionResult>({ kind: "studentUpdate", student: row, submissionId: payload._submissionId });
  } catch (error) {
    if (error instanceof StudentGrowthOrderConflictError) {
      // The list changed in another tab; the screen reloads it instead of retrying an outdated order.
      return data<GrowthActionResult>({ error: t.orderConflict, retryable: false }, { status: 409 });
    }
    if (isStaleStudentStateRequestError(error)) {
      return data<GrowthActionResult>(
        {
          error: staleStudentStateMessage(language),
          code: STUDENT_STATE_STALE_CODE,
        },
        { status: 409 },
      );
    }
    if (
      error instanceof ActionValidationError ||
      error instanceof RecruitedStudentValidationError ||
      error instanceof StudentGrowthValidationError
    ) {
      const message = language === "ko" || error instanceof GrowthRequestError ? error.message : t.rejectedInput;
      return data<GrowthActionResult>({ error: message, retryable: false }, { status: 400 });
    }
    logger.error("Student growth save failed", error, { userId: currentUser.id });
    return data<GrowthActionResult>({ error: t.saveFailed, retryable: true }, { status: 500 });
  }
};

export default function GrowthStudentsPage() {
  const {
    managedStudents,
    availableStudents,
    updateStudent,
    sortOrder,
    sortOrderStored,
    setStudentPositions,
    stacked,
  } = useOutletContext<GrowthLayoutContext>();
  const loaderData = useLoaderData<typeof loader>();
  const [writeMode] = useState(loaderData.writeMode);

  return (
    <GrowthTable
      students={managedStudents}
      availableStudents={availableStudents}
      onStudentUpdate={updateStudent}
      writeMode={writeMode}
      stacked={stacked}
      sortOrder={sortOrder}
      sortOrderStored={sortOrderStored}
      onPositionsChange={setStudentPositions}
    />
  );
}
