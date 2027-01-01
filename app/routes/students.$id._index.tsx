import { ArrowRightIcon } from "@heroicons/react/24/outline";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, Link, useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { StudentStatisticsState } from "~/components/v2/features/raids/StudentStatisticsState";
import { RecruitmentHistoryList } from "~/components/v2/features/students/RecruitmentHistoryList";
import { StudentPreparingState } from "~/components/v2/features/students/StudentPreparingState";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { getPostgresConfirmedRecruitmentGroupRowsListingStudent } from "~/db/postgres/timeline-content-recruitment-groups";
import { type ContentNameSegments, NAME_UNAVAILABLE } from "~/domain/content-name";
import { validateStudentEquipmentLevels } from "~/domain/student-calculator";
import { localizeStudentDetail } from "~/domain/student-translation";
import {
  buildTranslatedStudentRelationshipStories,
  buildStudentRelationshipStories,
} from "~/domain/student-relationship-stories";
import { getExSkillLevelError, getStudentExSkillMaxLevel } from "~/domain/student-skill-configuration";
import type { StudentDeepCounselRead } from "~/domain/student-deep-counsel";
import { nameSkillStepMaterials, type StudentSkillStepMaterials } from "~/domain/student-skill-growth";
import {
  isStaleStudentStateRequestError,
  STUDENT_STATE_STALE_CODE,
  STUDENT_STATE_STALE_MESSAGE,
} from "~/domain/student-state-errors";
import { isActionValidationError } from "~/lib/action-errors";
import { isStudentNotFoundError } from "~/lib/baql/errors";
import { toUtcIso } from "~/lib/date-time";
import { routeError } from "~/lib/http-errors";
import { getLogger } from "~/lib/observability.server";
import { fetchRaidStatisticsByStudent, type RaidStatistics } from "~/lib/ranks/stats";
import { isTranslatedLanguage, parseSiteAddress } from "~/lib/site-language";
import { messages } from "~/messages/student-detail/overview";
import { createNameReader } from "~/models/content-namer";
import { getStudentSkillStepMaterials } from "~/models/growth-resource";
import { getNumberedKoreanRaidSchedules } from "~/models/raid-season.server";
import { getStudentRecruitmentGroupUids } from "~/models/recruitment";
import { getRecruitedStudents, type RecruitedStudentCurrentStateInput } from "~/models/recruited-student";
import { getRelationshipLevels, getStudentStateWriteMode } from "~/models/relationship-level";
import { getStudentDetailData } from "~/models/student";
import { saveStudentBasicInfo } from "~/models/student-basic-info";
import { getStudentGradingsByStudentWithUsers } from "~/models/student-grading.server";
import { getTagCountsByStudent } from "~/models/student-grading-tag.server";
import { readStudentRecruitmentPages } from "~/models/recruitment-pages.server";
import { getTimelineContentsByRecruitmentGroupUids, getTimelineContentsByUids } from "~/models/timeline-content.server";
import { applyTimelineDateRule } from "~/models/timeline-dates.server";
import { loadCrawlerStudentStatistics } from "~/views/crawler-statistics";
import { loadTranslatedResourceNaming } from "~/views/planner-names";
import { loadRaidBossNamingOrUnavailable } from "~/views/raid-names";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";
import { getStudentDetailContent } from "~/views/student-detail-content.server";
import {
  readStudentPageDeepCounsel,
  readStudentPageDetail,
  readStudentPageRelationshipStoryRows,
  readTranslatedStudentPageDetailTexts,
  readTranslatedStudentPageRelationshipStoryRows,
} from "~/views/student-page.server";
import { getStudentRelevantTimelineContents } from "./students.$id";
import StudentAiSummaryCard from "./students.$id._components/StudentAiSummaryCard";
import StudentBasicInfo from "./students.$id._components/StudentBasicInfo";
import { StudentRelationshipStorySection } from "./students.$id._components/StudentRelationshipStoryList";
import StudentGradingChart from "./students.$id._components/StudentGradingChart";
import { StudentKnowledgePopoverProvider } from "./students.$id._components/StudentKnowledgeAnnotations";
import StudentRaidUsageChart from "./students.$id._components/StudentRaidUsageChart";

/** The save errors of the translated sites, by what the visitor can do about them. */
const TRANSLATED_SAVE_ERRORS = {
  en: {
  request: "The request was invalid. Reload the page and try again.",
  signIn: "Sign in to save to your profile.",
  missingStudent: "This student doesn't exist.",
  unreleased: "This student isn't released on the Global server yet.",
  loadFailed: "Couldn't check the student info. Try again in a moment.",
  input: "Couldn't save these values. Reload the page and check your growth values.",
  saveFailed: "Couldn't save your growth to your profile.",
  },
  ja: {
    request: "リクエストが正しくありません。ページを再読み込みしてからもう一度お試しください。",
    signIn: "プロフィールに保存するにはログインしてください。",
    missingStudent: "存在しない生徒です。",
    unreleased: "グローバル版でまだ実装されていない生徒です。",
    loadFailed: "生徒の情報を確認できませんでした。しばらくしてからもう一度お試しください。",
    input: "入力した値を保存できませんでした。ページを再読み込みして、育成状況を確認してください。",
    saveFailed: "育成状況をプロフィールに保存できませんでした。",
  },
};

const currentStateFieldKeys = [
  "level",
  "skillEx",
  "skillNormal",
  "skillEnhanced",
  "skillSub",
  "equip1",
  "equip2",
  "equip3",
  "equip1Level",
  "equip2Level",
  "equip3Level",
  "equipSpecial",
  "weaponLevel",
  "abilityHp",
  "abilityAtk",
  "abilityHeal",
] as const satisfies (keyof RecruitedStudentCurrentStateInput)[];

type StudentBasicInfoActionData =
  | { ok: true }
  | {
      ok: false;
      error: string;
      code?: string;
      retryable?: boolean;
    };

function parseNullableInteger(value: unknown): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) return Number(value);
  throw new Error("숫자 형식이 올바르지 않아요");
}

export function toStudentBasicInfoCurrentStateInput(
  payload: Record<string, unknown>,
): Partial<RecruitedStudentCurrentStateInput> {
  return currentStateFieldKeys.reduce((result, field) => {
    if (!Object.hasOwn(payload, field)) {
      return result;
    }
    result[field] = parseNullableInteger(payload[field]);
    return result;
  }, {} as RecruitedStudentCurrentStateInput);
}

function parseRelatedBonds(value: unknown): Record<string, number> {
  if (value == null) return {};
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error("다른 의상 인연 정보가 올바르지 않아요");
  }
  const entries = Object.entries(value);
  if (entries.length > 20) {
    throw new Error("다른 의상 인연 정보가 너무 많아요");
  }
  return Object.fromEntries(
    entries.map(([studentUid, rawBond]) => {
      const bond = parseNullableInteger(rawBond);
      if (!studentUid || bond == null || bond < 1 || bond > 100) {
        throw new Error("다른 의상 인연 랭크는 1부터 100 사이만 입력할 수 있어요");
      }
      return [studentUid, bond];
    }),
  );
}

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const uid = params.id;
  if (!uid) {
    throw routeError(404, "student.not_found", "해당하는 학생 정보가 없어요");
  }

  const { env, ctx } = context.cloudflare;
  const publicReadEnv = env;
  const logger = getLogger(env, ctx, {
    route: "students.$id._index.loader",
    studentUid: uid,
  });
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const currentUserPromise = getActiveSensei(env, request);
  const allRaidsPromise = getNumberedKoreanRaidSchedules(env);
  // Read beside the Korean texts, only on the English site.
  const pageReads = { env, ctx };
  const translationPromise = isTranslatedLanguage(language)
    ? readTranslatedStudentPageDetailTexts(pageReads, language, uid)
    : Promise.resolve(null);
  const relationshipStoryRowsPromise = isTranslatedLanguage(language)
    ? readTranslatedStudentPageRelationshipStoryRows(pageReads, language, uid)
    : readStudentPageRelationshipStoryRows(pageReads, uid);
  // A failed read of the boss or recruitment names leaves only the names out, and the page says so.
  let namesUnavailable = false;
  const raidBossNamingPromise = loadRaidBossNamingOrUnavailable(env, language, (error) => {
    logger.error("Failed to load translated raid boss names", error);
    namesUnavailable = true;
  });
  translationPromise.catch(() => {});
  currentUserPromise.catch(() => {});
  allRaidsPromise.catch(() => {});
  relationshipStoryRowsPromise.catch(() => {});

  let studentDetailData: Awaited<ReturnType<typeof readStudentPageDetail>>;
  try {
    studentDetailData = await readStudentPageDetail(pageReads, uid);
  } catch (error) {
    logger.error("Failed to load student detail", error);
    if (isStudentNotFoundError(error)) {
      throw routeError(404, "student.not_found", "해당하는 학생 정보가 없어요");
    }
    throw routeError(500, "student.load_failed", "학생 정보를 불러오지 못했어요");
  }

  if (studentDetailData === undefined) {
    logger.error("Failed to load student detail without response data");
    throw routeError(500, "student.load_failed", "학생 정보를 불러오지 못했어요");
  }
  const student = studentDetailData.student;
  if (!student) {
    throw routeError(404, "student.not_found", "해당하는 학생 정보가 없어요");
  }

  // A failed story read fails only its section: the rest of the page, and a save's revalidation, keep working.
  // Null when the read failed, so a failure never reads as a student without episodes. Joined in the final
  // Promise.all below, so a slow story read does not hold back the page's other reads.
  const relationshipStoriesResultPromise = relationshipStoryRowsPromise
    .then((rows) => {
      // StudentDetail returned the student, so a missing student here is an inconsistent BAQL read, not absent data.
      if (!rows) throw new Error("relationship story read returned no student");
      return {
        relationshipStories:
          isTranslatedLanguage(language)
            ? buildTranslatedStudentRelationshipStories(rows as Parameters<typeof buildTranslatedStudentRelationshipStories>[0], language)
            : buildStudentRelationshipStories(rows as Parameters<typeof buildStudentRelationshipStories>[0]),
        relationshipStoriesStatus: "available" as const,
      };
    })
    .catch((error: unknown) => {
      logger.error("Failed to load student relationship stories", error);
      return { relationshipStories: null, relationshipStoriesStatus: "failed" as const };
    });

  const studentDetailContentPromise = getStudentDetailContent(publicReadEnv, uid, { ctx });
  // The skill rows' level-up materials. A failed read fails only the materials, never the page.
  const skillStepMaterialsPromise: Promise<StudentSkillStepMaterials> = getStudentSkillStepMaterials(
    publicReadEnv,
    uid,
    getStudentExSkillMaxLevel(student.skills),
  )
    .then((steps) => ({ status: "available" as const, steps }))
    .catch((error: unknown) => {
      logger.error("Failed to load student skill materials", error);
      return { status: "failed" as const };
    });
  // The 심층상담 tree. A student without one is `none`; a failed read, or a BAQL that does not have the field yet, fails
  // only this section, never the page.
  const deepCounselPromise: Promise<StudentDeepCounselRead> = readStudentPageDeepCounsel(pageReads, language, uid)
    .then((deepCounsel) => (deepCounsel ? { status: "available" as const, deepCounsel } : { status: "none" as const }))
    .catch((error: unknown) => {
      logger.error("Failed to load student deep counsel", error);
      return { status: "failed" as const };
    });
  const resourceNamingPromise =
    isTranslatedLanguage(language)
      ? loadTranslatedResourceNaming(env, language, (error) => {
          namesUnavailable = true;
          logger.error("Failed to load translated item names", error);
        })
      : Promise.resolve(null);
  const crawlerStatisticsPromise = loadCrawlerStudentStatistics({ env, ctx, request }, uid);

  const currentUser = await currentUserPromise;
  const writeModePromise = currentUser ? getStudentStateWriteMode(env) : Promise.resolve("legacy" as const);
  const primaryStudent = student.studentVariant.primaryStudent;
  // The groups of the student's GL banners. A student's "픽업 외 모집 가능" appearances are the rows that list it, and a
  // handed-out student appears on the pages whose run hands it out.
  const recruitmentGroupUids = await getStudentRecruitmentGroupUids(publicReadEnv, primaryStudent.uid);
  // The pages of forecast periods (featuring or listing the student, or confirmed into its groups) and of its runs.
  const extraPagesPromise = readStudentRecruitmentPages(publicReadEnv, primaryStudent.uid, recruitmentGroupUids, {
    ctx,
  });
  const nonPickupRowsPromise = getPostgresConfirmedRecruitmentGroupRowsListingStudent(
    publicReadEnv,
    primaryStudent.uid,
    {
      ctx,
    },
  );
  const timelineContentsPromise = Promise.all([nonPickupRowsPromise, extraPagesPromise]).then(
    async ([rows, extraPages]) => {
      const extraPageUids = extraPages.map((page) => page.timelineContentUid);
      const [byGroup, extra] = await Promise.all([
        getTimelineContentsByRecruitmentGroupUids(
          publicReadEnv,
          [...recruitmentGroupUids, ...rows.map((row) => row.recruitmentGroupUid)],
          { ctx },
        ),
        extraPageUids.length > 0 ? getTimelineContentsByUids(publicReadEnv, extraPageUids, { ctx }) : [],
      ]);
      // The recruitment history shows and orders the pages by their dates by the rule.
      return applyTimelineDateRule(
        env,
        [...byGroup, ...extra.filter((content) => !byGroup.some((candidate) => candidate.uid === content.uid))],
        { ctx },
      );
    },
  );
  const variantPrimaryStudentUids = student.character.studentVariants.map((variant) => variant.primaryStudent.uid);
  const recruitedStudentsPromise = currentUser ? getRecruitedStudents(env, currentUser.id) : Promise.resolve([]);
  const relationshipLevelsPromise = currentUser
    ? getRelationshipLevels(env, currentUser.id, variantPrimaryStudentUids)
    : Promise.resolve(null);

  const [
    nonPickupRows,
    extraPages,
    timelineContents,
    tagCounts,
    allGradings,
    allRaids,
    recruitedStudents,
    relationshipLevels,
    studentDetailContent,
    writeMode,
    { relationshipStories, relationshipStoriesStatus },
    skillStepMaterials,
    deepCounsel,
    crawlerStatistics,
  ] = await Promise.all([
    nonPickupRowsPromise,
    extraPagesPromise,
    timelineContentsPromise,
    getTagCountsByStudent(env, primaryStudent.uid),
    getStudentGradingsByStudentWithUsers(env, primaryStudent.uid, true, currentUser?.id),
    allRaidsPromise,
    recruitedStudentsPromise,
    relationshipLevelsPromise,
    studentDetailContentPromise,
    writeModePromise,
    relationshipStoriesResultPromise,
    skillStepMaterialsPromise,
    deepCounselPromise,
    crawlerStatisticsPromise,
  ]);

  if (studentDetailContent.publishedSummaryError) {
    logger.error("Failed to load published student summary", studentDetailContent.publishedSummaryError, {
      studentUid: uid,
    });
  }
  if (studentDetailContent.knowledgeLookupStatus === "failed") {
    logger.error("Failed to load published knowledge terms", studentDetailContent.knowledgeLookupError, {
      studentUid: uid,
    });
  }

  const stateStudentUid = primaryStudent.uid;
  const myStudentState =
    recruitedStudents.find((recruitedStudent) => recruitedStudent.studentUid === stateStudentUid) ?? null;
  const sortedGradings = [...allGradings].sort((a, b) => {
    const updatedDiff = new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    if (updatedDiff !== 0) return updatedDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  let translatedTexts: Awaited<typeof translationPromise>;
  try {
    translatedTexts = await translationPromise;
  } catch (error) {
    logger.error("Failed to load translated student texts", error);
    throw routeError(500, "student.load_failed", "학생 정보를 불러오지 못했어요");
  }
  const shown = translatedTexts && isTranslatedLanguage(language)
    ? localizeStudentDetail(student, studentDetailData.studentCatalog, translatedTexts, language)
    : { student, studentCatalog: studentDetailData.studentCatalog };

  const recruitmentPages = getStudentRelevantTimelineContents(
    timelineContents,
    recruitmentGroupUids,
    primaryStudent.uid,
    [...nonPickupRows.map((row) => ({ timelineContentUid: row.timelineContentUid, pickup: false })), ...extraPages],
  );
  let recruitmentTitle: ((content: (typeof recruitmentPages)[number]["content"]) => { nameSegments?: ContentNameSegments }) =
    () => ({});
  if (isTranslatedLanguage(language) && recruitmentPages.length > 0) {
    try {
      const nameOf = await createNameReader(env, language).namer(recruitmentPages.map(({ content }) => content));
      recruitmentTitle = (content) => ({ nameSegments: nameOf(content) });
    } catch (error) {
      logger.error("Failed to load translated recruitment names", error);
      namesUnavailable = true;
      recruitmentTitle = () => ({ nameSegments: [NAME_UNAVAILABLE[language]] });
    }
  }
  const nameRaidBoss = await raidBossNamingPromise;
  const nameResource = await resourceNamingPromise;

  return {
    student: {
      ...shown.student,
      releaseAt: student.releaseAt ? toUtcIso(student.releaseAt) : null,
    },
    studentCatalog: shown.studentCatalog,
    relationshipStories,
    relationshipStoriesStatus,
    deepCounsel,
    skillStepMaterials: nameResource ? nameSkillStepMaterials(skillStepMaterials, nameResource) : skillStepMaterials,
    myStudentState,
    myRelationshipLevels: Object.fromEntries(
      (relationshipLevels ?? []).map((relationshipLevel) => [
        relationshipLevel.studentId,
        relationshipLevel.currentLevel,
      ]),
    ),
    recruitments: recruitmentPages.map(({ content, pickup }) => ({
      uid: content.uid,
      name: content.name,
      ...recruitmentTitle(content),
      since: content.startAt,
      until: content.endAt,
      // An endless content's endAt is when it leaves the timeline, not when its recruitment ends.
      endless: content.endless,
      imageUrl: content.imageUrl ?? null,
      contentType: content.contentType,
      pickup,
    })),
    tagCounts,
    allGradings: sortedGradings.map((grading) => ({
      ...grading,
      student: { uid: student.uid, name: shown.student.name },
    })),
    publishedSummary: studentDetailContent.publishedSummary,
    knowledgeEntries: studentDetailContent.knowledgeEntries,
    knowledgeLookupStatus: studentDetailContent.knowledgeLookupStatus,
    currentUser,
    initialWriteMode: writeMode,
    allRaids: allRaids.map(nameRaidBoss),
    namesUnavailable,
    crawlerStatistics,
  };
};

export const action = async ({ params, context, request }: ActionFunctionArgs) => {
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  /** The Korean message, or the translated one for the same case on a translated site. */
  const message = (korean: string, key: keyof (typeof TRANSLATED_SAVE_ERRORS)["en"]) =>
    isTranslatedLanguage(language) ? TRANSLATED_SAVE_ERRORS[language][key] : korean;
  if (request.method !== "POST") {
    return data<StudentBasicInfoActionData>(
      { ok: false, error: message("지원하지 않는 요청 방식이에요", "request") },
      { status: 405 },
    );
  }

  const studentUid = params.id;
  if (!studentUid) {
    return data<StudentBasicInfoActionData>(
      { ok: false, error: message("학생 정보가 필요해요", "request") },
      { status: 400 },
    );
  }

  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "students.$id._index.action" });
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) {
    return data<StudentBasicInfoActionData>({ ok: false, error: message("로그인이 필요해요", "signIn") }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json<Record<string, unknown>>();
  } catch {
    return data<StudentBasicInfoActionData>(
      { ok: false, error: message("요청 형식이 올바르지 않아요", "request") },
      { status: 400 },
    );
  }

  // A save is checked against BAQL itself, never the cached answer the page shows.
  let studentDetailData: Awaited<ReturnType<typeof getStudentDetailData>>;
  try {
    studentDetailData = await getStudentDetailData(env, studentUid);
  } catch (error) {
    if (isStudentNotFoundError(error)) {
      return data<StudentBasicInfoActionData>(
        { ok: false, error: message("존재하지 않는 학생이에요", "missingStudent") },
        { status: 400 },
      );
    }
    logger.error("Failed to load student detail for save", error, { studentUid, userId: currentUser.id });
    return data<StudentBasicInfoActionData>(
      { ok: false, error: message("학생 정보를 확인하지 못했어요. 잠시 후 다시 시도해주세요", "loadFailed") },
      { status: 500 },
    );
  }
  const student = studentDetailData?.student;
  if (!student) {
    return data<StudentBasicInfoActionData>(
      { ok: false, error: message("존재하지 않는 학생이에요", "missingStudent") },
      { status: 400 },
    );
  }
  if (!student.released) {
    return data<StudentBasicInfoActionData>(
      { ok: false, error: message("출시되지 않은 학생이에요", "unreleased") },
      { status: 400 },
    );
  }

  let tier: number | undefined;
  let requestMode: "legacy" | "nullable" = "legacy";
  let currentState: Partial<RecruitedStudentCurrentStateInput>;
  let relationshipBonds: Record<string, number | null>;
  try {
    if (payload.stateFormat != null && payload.stateFormat !== "legacy" && payload.stateFormat !== "nullable") {
      throw new Error("저장 형식이 올바르지 않아요");
    }
    requestMode = payload.stateFormat === "nullable" ? "nullable" : "legacy";
    const parsedTier = Object.hasOwn(payload, "tier") ? parseNullableInteger(payload.tier) : null;
    tier = requestMode === "nullable" ? (parsedTier ?? undefined) : (parsedTier ?? student.initialTier);
    if (tier != null && tier < student.initialTier) {
      throw new Error(`성급은 최초 성급인 ${student.initialTier}성보다 낮게 설정할 수 없어요`);
    }
    currentState = toStudentBasicInfoCurrentStateInput(payload);
    // The student list cache can still have the previous cap after a catalog update.
    if (currentState.skillEx != null) {
      const error = getExSkillLevelError(currentState.skillEx, getStudentExSkillMaxLevel(student.skills));
      if (error) throw new Error(error);
    }
    if (requestMode === "legacy") {
      validateStudentEquipmentLevels(student, studentDetailData?.studentCatalog, {
        equip1: currentState.equip1 ?? 1,
        equip2: currentState.equip2 ?? 1,
        equip3: currentState.equip3 ?? 1,
        ...currentState,
      });
    }
    const bond = Object.hasOwn(payload, "bond") ? parseNullableInteger(payload.bond) : undefined;
    if (bond != null && (bond < 1 || bond > 100)) {
      throw new Error("인연 랭크는 1부터 100 사이만 입력할 수 있어요");
    }
    const relatedBonds = parseRelatedBonds(payload.relatedBonds);
    const allowedRelationshipStudentUids = new Set(
      student.character.studentVariants.map((variant) => variant.primaryStudent.uid),
    );
    if (Object.keys(relatedBonds).some((uid) => !allowedRelationshipStudentUids.has(uid))) {
      throw new Error("같은 학생의 다른 의상만 함께 저장할 수 있어요");
    }

    const stateStudentUid = student.studentVariant.primaryStudent.uid;
    relationshipBonds = { ...relatedBonds };
    if (bond !== undefined && (requestMode === "nullable" || bond != null)) {
      relationshipBonds[stateStudentUid] = bond;
    }
  } catch (error) {
    return data<StudentBasicInfoActionData>(
      { ok: false, error: message(error instanceof Error ? error.message : "입력값을 확인해주세요", "input") },
      { status: 400 },
    );
  }

  const stateStudentUid = student.studentVariant.primaryStudent.uid;
  try {
    await saveStudentBasicInfo(
      env,
      currentUser.id,
      stateStudentUid,
      { tier, currentState, relationshipBonds },
      {
        requestMode,
        ...(requestMode === "nullable"
          ? { equipmentValidation: { student, catalog: studentDetailData?.studentCatalog } }
          : {}),
      },
    );
    return data<StudentBasicInfoActionData>({ ok: true });
  } catch (error) {
    if (isStaleStudentStateRequestError(error)) {
      return data<StudentBasicInfoActionData>(
        { ok: false, error: STUDENT_STATE_STALE_MESSAGE, code: STUDENT_STATE_STALE_CODE },
        { status: 409 },
      );
    }
    if (isActionValidationError(error)) {
      return data<StudentBasicInfoActionData>({ ok: false, error: message(error.message, "input") }, { status: 400 });
    }
    logger.error("Student basic info save failed", error, {
      studentUid: stateStudentUid,
      userId: currentUser.id,
      operation: "save",
    });
    return data<StudentBasicInfoActionData>(
      { ok: false, error: message("육성 상태를 프로필에 반영하지 못했어요.", "saveFailed"), retryable: true },
      { status: 500 },
    );
  }
};

export default function StudentDetail() {
  const {
    student,
    recruitments,
    tagCounts,
    allGradings,
    currentUser,
    allRaids,
    studentCatalog,
    myStudentState,
    myRelationshipLevels,
    relationshipStories,
    relationshipStoriesStatus,
    skillStepMaterials,
    deepCounsel,
    namesUnavailable,
    initialWriteMode,
    publishedSummary,
    knowledgeEntries,
    knowledgeLookupStatus,
    crawlerStatistics,
  } = useLoaderData<typeof loader>();
  const t = messages[useSiteLanguage()];
  const [writeMode] = useState(initialWriteMode);
  const [statisticsLoading, setStatisticsLoading] = useState(crawlerStatistics === null);
  const [rawStatistics, setRawStatistics] = useState<RaidStatistics[]>(crawlerStatistics ?? []);
  const [statisticsFailed, setStatisticsFailed] = useState(false);
  const [statisticsAttempt, setStatisticsAttempt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the attempt counter is the explicit retry trigger for this request.
  useEffect(() => {
    let cancelled = false;
    const loadStatistics = async () => {
      setStatisticsLoading(true);
      setStatisticsFailed(false);
      try {
        const rawStatistics = await fetchRaidStatisticsByStudent(student.uid);
        if (cancelled) {
          return;
        }
        setRawStatistics(rawStatistics);
      } catch {
        if (!cancelled) setStatisticsFailed(true);
      } finally {
        if (!cancelled) {
          setStatisticsLoading(false);
        }
      }
    };
    loadStatistics();
    return () => {
      cancelled = true;
    };
  }, [student.uid, statisticsAttempt]);

  const recentReview = allGradings[0];
  const currentUserReview = allGradings.find(
    (grading) => currentUser && grading.user.username === currentUser.username,
  );
  const studentInfoReady = Boolean(studentCatalog && student.catalog);
  // The page's current 인연 랭크 as StudentBasicInfo holds it, saved or not, for the 인연 스토리 section below. It is
  // kept with the student it belongs to: after moving to another student the route stays mounted, so until that
  // student's StudentBasicInfo reports its rank the section uses the new student's saved rank, not the last one's.
  const primaryStudentUid = student.studentVariant.primaryStudent.uid;
  const savedBond = myRelationshipLevels[primaryStudentUid] ?? null;
  const [reportedBond, setReportedBond] = useState<{ studentUid: string; bond: number | null } | null>(null);
  const currentBond = reportedBond?.studentUid === student.uid ? reportedBond.bond : savedBond;
  const handleBondChange = useCallback(
    (bond: number | null) => setReportedBond({ studentUid: student.uid, bond }),
    [student.uid],
  );

  // The saved 성장도 that StudentBasicInfo lays the page's edits over. It is memoized so that it changes only when the
  // route reloads its data, and then the fields the page has not edited follow the reloaded values.
  const savedState = useMemo(
    () => ({
      level: myStudentState?.level ?? null,
      tier: myStudentState?.tier ?? null,
      bond: myRelationshipLevels[primaryStudentUid] ?? null,
      skillEx: myStudentState?.skillEx ?? null,
      skillNormal: myStudentState?.skillNormal ?? null,
      skillEnhanced: myStudentState?.skillEnhanced ?? null,
      skillSub: myStudentState?.skillSub ?? null,
      equip1: myStudentState?.equip1 ?? null,
      equip2: myStudentState?.equip2 ?? null,
      equip3: myStudentState?.equip3 ?? null,
      equip1Level: myStudentState?.equip1Level ?? null,
      equip2Level: myStudentState?.equip2Level ?? null,
      equip3Level: myStudentState?.equip3Level ?? null,
      equipSpecial: myStudentState?.equipSpecial ?? null,
      weaponLevel: myStudentState?.weaponLevel ?? null,
      abilityHp: myStudentState?.abilityHp ?? null,
      abilityAtk: myStudentState?.abilityAtk ?? null,
      abilityHeal: myStudentState?.abilityHeal ?? null,
    }),
    [myStudentState, myRelationshipLevels, primaryStudentUid],
  );

  // The first five sections, then the last three: the main column and, from 90rem of page width, the right column
  // (students.$id.tsx's V2Page width "reading-columns"). Narrower, they stack in this same order.
  return (
    <div className="v2-main-columns">
      <div className={studentInfoReady ? "min-w-0" : "min-w-0 space-y-6"}>
        {namesUnavailable ? <NamesUnavailableNotice className="mb-4" /> : null}
        <StudentKnowledgePopoverProvider>
          {studentInfoReady && studentCatalog && student.catalog ? (
            <StudentBasicInfo
              key={student.uid}
              student={student}
              schaleDbId={student.schaleDbId}
              catalog={studentCatalog}
              signedIn={currentUser !== null}
              currentUserId={currentUser?.id ?? null}
              released={student.released}
              recruited={myStudentState !== null}
              relatedRelationshipLevels={myRelationshipLevels}
              onBondChange={handleBondChange}
              nullableSemantics={writeMode === "nullable"}
              knowledgeEntries={knowledgeEntries}
              knowledgeLookupStatus={knowledgeLookupStatus}
              aiSummary={
                publishedSummary ? (
                  <StudentAiSummaryCard summary={publishedSummary.summary} entries={knowledgeEntries} />
                ) : null
              }
              gradingSummary={
                <StudentGradingChart
                  student={student}
                  tagCounts={tagCounts}
                  noGrading={allGradings.length === 0}
                  signedIn={currentUser !== null}
                  recentReview={recentReview}
                  currentUserReview={currentUserReview}
                  variant="embedded"
                />
              }
              savedState={savedState}
              skillStepMaterials={skillStepMaterials}
              deepCounsel={deepCounsel}
            />
          ) : (
            <div className="flex flex-col gap-6">
              <StudentPreparingState />
              <section>
                <div className="mb-2 flex min-h-7 items-center justify-between gap-2">
                  <h2 className="text-base leading-[1.4] font-semibold text-v2-fg">{t.reviewSummary}</h2>
                  <Link
                    to={`/students/${student.uid}/gradings`}
                    className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg active:bg-v2-filled-hover v2-interaction-transition"
                  >
                    {t.allReviews}
                    <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <StudentGradingChart
                  student={student}
                  tagCounts={tagCounts}
                  noGrading={allGradings.length === 0}
                  signedIn={currentUser !== null}
                  recentReview={recentReview}
                  currentUserReview={currentUserReview}
                  variant="embedded"
                />
              </section>
            </div>
          )}
        </StudentKnowledgePopoverProvider>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-base leading-[1.4] font-semibold text-v2-fg">{t.history}</h2>
            <Link
              to={`/students/${student.uid}/statistics`}
              {...getV2LinkTransitionProps("crossfade")}
              className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg active:bg-v2-filled-hover v2-interaction-transition"
            >
              {t.details}
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div>
            {statisticsLoading ? (
              <StudentStatisticsState state="loading" variant="chart" onRetry={() => setStatisticsAttempt((value) => value + 1)} />
            ) : statisticsFailed ? (
              <StudentStatisticsState state="failed" onRetry={() => setStatisticsAttempt((value) => value + 1)} />
            ) : rawStatistics.length === 0 ? (
              <StudentStatisticsState state="empty" onRetry={() => setStatisticsAttempt((value) => value + 1)} />
            ) : (
              <StudentRaidUsageChart
                releaseAt={student.releaseAt}
                raids={allRaids}
                statistics={rawStatistics}
                title={null}
              />
            )}
          </div>
        </div>

        {studentInfoReady ? (
          <StudentRelationshipStorySection stories={relationshipStories} status={relationshipStoriesStatus} bond={currentBond} />
        ) : null}

        {recruitments.length > 0 && <RecruitmentHistoryList recruitments={recruitments} />}
      </div>
    </div>
  );
}
