import { koreanReleaseDate } from "@dtrippers/mollulog-sdk";
import { cacheKey, fetchLazySourceCached, ROUTE_CACHE_FRESH_TTL } from "~/lib/cache";
import type { UtcIsoString } from "~/lib/date-time";
import { getRecruitmentPoolStudents, type RecruitmentPoolStudent } from "~/models/recruitment";
import { readForecastReleaseDates } from "~/models/recruitment-pages.server";

const FORECAST_RELEASE_DATES_CACHE_KEY = cacheKey("source", "forecast-release-date", 1, "all");

/**
 * The forecast release dates by BAQL student uid (`forecastPeriodReleaseDates`), from MolluLog's forecast periods and
 * the students that runs still forecast hand out. Derived from MolluLog rows as well as BAQL, so it is kept as fresh as
 * a route cache; the release state itself is decided on every read from the dates.
 */
export async function getForecastReleaseDates(env: Env, forceRefresh = false): Promise<ReadonlyMap<string, UtcIsoString>> {
  const entries = await fetchLazySourceCached(
    env,
    FORECAST_RELEASE_DATES_CACHE_KEY,
    async () => [...(await readForecastReleaseDates(env, { forceRefresh }))],
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
  return new Map(entries);
}

/** A student's Korean release time: BAQL's `gl` release time, else its forecast release date (rule 7). */
export function koreanReleaseAt(
  releaseAt: string | null,
  forecastDates: ReadonlyMap<string, UtcIsoString>,
  studentUid: string,
): string | null {
  return koreanReleaseDate(releaseAt, forecastDates, studentUid)?.releaseAt ?? null;
}

/** BAQL's recruitment pool students, each released at its Korean release time. */
export async function getKoreanRecruitmentPoolStudents(env: Env, forceRefresh = false): Promise<RecruitmentPoolStudent[]> {
  const [students, forecastDates] = await Promise.all([
    getRecruitmentPoolStudents(env, forceRefresh),
    getForecastReleaseDates(env, forceRefresh),
  ]);
  return students.map((student) => {
    if (student.releaseAt !== null) return student;
    const forecast = forecastDates.get(student.uid);
    // The wire value is an ISO string, as BAQL's own `releaseAt` is (codegen types it `Date`).
    return forecast === undefined ? student : { ...student, releaseAt: forecast as unknown as Date };
  });
}
