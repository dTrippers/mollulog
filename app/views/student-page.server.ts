import type { Language } from "~/graphql/graphql";
import { cacheKey, cacheQuery, fetchRouteCached } from "~/lib/cache";
import { toUtcIso } from "~/lib/date-time";
import type { SiteLanguage, TranslatedLanguage } from "~/lib/site-language";
import {
  fetchStudentDetail,
  fetchStudentHeader,
  fetchStudentRelationshipStories,
  getStudentDetailData,
  getStudentHeader,
  getStudentRelationshipStoryRows,
} from "~/models/student";
import { fetchStudentDeepCounsel, getStudentDeepCounsel } from "~/models/student-deep-counsel";
import {
  fetchTranslatedStudentDetail,
  fetchTranslatedStudentHeader,
  fetchTranslatedStudentRelationshipStories,
  getTranslatedStudentDetailTexts,
  getTranslatedStudentHeader,
  getTranslatedStudentRelationshipStoryRows,
} from "~/models/student-translation.server";

// The BAQL reads of a student's page. A crawler opens the pages of many students at once, which is more than BAQL
// answers in time, so each answer is kept. The cache holds BAQL's answer as it came: what depends on the time or on
// MolluLog's own data (the Korean release, the names of the student list) is added by the models on every read.
//
// Raise a read's version whenever its query changes: an older answer lacks the new fields.

const HOUR = 60 * 60;
const DAY = 24 * HOUR;
const FRESH_TTL = DAY;
/** BAQL still fills in a student that is not released yet or was released within `RECENT_RELEASE`. */
const RECENT_STUDENT_FRESH_TTL = HOUR;
const RECENT_RELEASE = 14 * DAY;
const MAX_STALE_TTL = 7 * DAY;

type ReadOptions = { env: Env; ctx?: ExecutionContext };
type StudentVariables = { uid: string; languages?: Language | Language[] };

/** An answer without the student. It is thrown past the cache, which stores every value it is given. */
class AnswerWithoutStudent<Answer> extends Error {
  constructor(
    query: string,
    readonly answer: Answer | undefined,
  ) {
    super(`BAQL answered ${query} without the student`);
    this.name = "AnswerWithoutStudent";
  }
}

/** `fetchAnswer` through the route cache. A failure and an answer without the student reach the caller, unstored. */
function cached<Variables extends StudentVariables, Answer extends { student?: unknown }>(
  { env, ctx }: ReadOptions,
  query: string,
  version: number,
  fetchAnswer: (variables: Variables) => Promise<Answer | undefined>,
  freshTtl: number | ((answer: Answer) => number) = FRESH_TTL,
): (variables: Variables) => Promise<Answer | undefined> {
  return async (variables) => {
    const { uid, languages } = variables;
    const key = cacheKey(
      "route",
      "student-page",
      version,
      cacheQuery({ query, uid, languages: languages?.toString() }),
    );
    try {
      return await fetchRouteCached<Answer>(
        env,
        ctx,
        key,
        async () => {
          const answer = await fetchAnswer(variables);
          if (!answer?.student) throw new AnswerWithoutStudent(query, answer);
          return answer;
        },
        false,
        { freshTtl, maxStaleTtl: MAX_STALE_TTL },
      );
    } catch (error) {
      if (error instanceof AnswerWithoutStudent) return error.answer;
      throw error;
    }
  };
}

function freshTtlByRelease({ student }: { student?: { releaseAt: Date | null } | null }): number {
  if (!student?.releaseAt) return RECENT_STUDENT_FRESH_TTL;
  const sinceRelease = Date.now() - Date.parse(toUtcIso(student.releaseAt));
  return sinceRelease < RECENT_RELEASE * 1000 ? RECENT_STUDENT_FRESH_TTL : FRESH_TTL;
}

export function readStudentPageHeader(options: ReadOptions, uid: string) {
  return getStudentHeader(options.env, uid, cached(options, "StudentHeader", 1, fetchStudentHeader, freshTtlByRelease));
}

export function readStudentPageDetail(options: ReadOptions, uid: string) {
  return getStudentDetailData(
    options.env,
    uid,
    cached(options, "StudentDetail", 1, fetchStudentDetail, freshTtlByRelease),
  );
}

export function readStudentPageRelationshipStoryRows(options: ReadOptions, uid: string) {
  return getStudentRelationshipStoryRows(
    uid,
    cached(options, "StudentRelationshipStories", 1, fetchStudentRelationshipStories),
  );
}

export function readStudentPageDeepCounsel(options: ReadOptions, language: SiteLanguage, uid: string) {
  return getStudentDeepCounsel(uid, language, cached(options, "StudentDeepCounsel", 1, fetchStudentDeepCounsel));
}

export function readTranslatedStudentPageHeader(options: ReadOptions, language: TranslatedLanguage, uid: string) {
  return getTranslatedStudentHeader(
    options.env,
    language,
    uid,
    cached(options, "StudentTranslatedHeader", 1, fetchTranslatedStudentHeader),
  );
}

export function readTranslatedStudentPageDetailTexts(options: ReadOptions, language: TranslatedLanguage, uid: string) {
  return getTranslatedStudentDetailTexts(
    options.env,
    language,
    uid,
    cached(options, "StudentTranslatedDetail", 1, fetchTranslatedStudentDetail),
  );
}

export function readTranslatedStudentPageRelationshipStoryRows(
  options: ReadOptions,
  language: TranslatedLanguage,
  uid: string,
) {
  return getTranslatedStudentRelationshipStoryRows(
    language,
    uid,
    cached(options, "StudentTranslatedRelationshipStories", 1, fetchTranslatedStudentRelationshipStories),
  );
}
