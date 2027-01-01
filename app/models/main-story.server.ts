import { forecastMainStoryReleases, koreanMainStoryPartRelease } from "@dtrippers/mollulog-sdk";
import { toUtcIso } from "~/lib/date-time";
import type { GameText } from "~/lib/game-text";
import {
  type BaqlMainStoryVolume,
  getTranslatedMainStories,
  getMainStories,
  type MainStoryVolume,
} from "~/models/main-story";
import { getMainStoryScheduleRows } from "~/models/timeline-content.server";
import type { TranslatedLanguage } from "~/lib/site-language";

/**
 * BAQL's main stories, each part with its Korean-server release date (`koreanMainStoryPartRelease` of
 * `@dtrippers/mollulog-sdk`). The timeline rows are read on every call; a failure to read them is thrown.
 */
export async function getKoreanMainStories(
  env: Env,
  { forceRefresh = false, ctx }: { forceRefresh?: boolean; ctx?: ExecutionContext } = {},
): Promise<MainStoryVolume[]> {
  return withKoreanReleases(env, getMainStories(env, forceRefresh), ctx);
}

/** The same stories and dates, with the names of the English page. */
export async function getTranslatedNamedKoreanMainStories(
  env: Env, language: TranslatedLanguage,
  { ctx }: { ctx?: ExecutionContext } = {},
): Promise<MainStoryVolume<GameText | null>[]> {
  return withKoreanReleases(env, getTranslatedMainStories(env, language), ctx);
}

async function withKoreanReleases<Name extends GameText | null>(
  env: Env,
  stories: Promise<BaqlMainStoryVolume<Name>[]>,
  ctx: ExecutionContext | undefined,
): Promise<MainStoryVolume<Name>[]> {
  const [volumes, rows] = await Promise.all([stories, getMainStoryScheduleRows(env, { ctx })]);
  const forecastReleases = forecastMainStoryReleases(rows);
  return volumes.map((volume) => ({
    ...volume,
    chapters: volume.chapters.map((chapter) => ({
      ...chapter,
      parts: chapter.parts.map(({ schedules, ...part }) => {
        const release = koreanMainStoryPartRelease(part.uid, schedules, forecastReleases);
        return {
          ...part,
          koreanRelease: release ? { kind: release.kind, releasedAt: toUtcIso(release.releasedAt) } : null,
        };
      }),
    })),
  }));
}
