import { graphql } from "~/graphql";
import type { MainStoriesQuery } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchSourceCached } from "~/lib/cache";
import type { UtcIsoString } from "~/lib/date-time";
import { type GameText, localizedFieldVariables, toGameText } from "~/lib/game-text";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";

const MAIN_STORIES_CACHE_KEY = cacheKey("source", "main-story", 2, "all");

type MainStoryVolumeTitleInput = {
  season: number;
  label: string;
  name: string | null;
};

export function formatMainStorySeasonTitle(season: number, language: SiteLanguage = DEFAULT_SITE_LANGUAGE) {
  return { ko: `${season}부`, en: `Act ${season}`, ja: `第${season}部` }[language];
}

export function formatMainStoryVolumeTitle(volume: MainStoryVolumeTitleInput) {
  return [formatMainStorySeasonTitle(volume.season), volume.label, volume.name].filter(Boolean).join(" ");
}

/**
 * A main story part's Korean-server release date: BAQL's `gl` date (`confirmed`), or the start of the part's
 * `main_story` timeline row (`forecast`).
 */
export type MainStoryPartRelease = {
  kind: "confirmed" | "forecast";
  releasedAt: UtcIsoString;
};

type QueryVolume = MainStoriesQuery["mainStories"][number];
type QueryChapter = QueryVolume["chapters"][number];
type QueryPart = QueryChapter["parts"][number];

// `Name` is a string on the Korean page. On a translated page it is the text in the language the game data has it in.
type BaqlMainStoryPart<Name> = Omit<QueryPart, "name" | "localizedName"> & { name: Name };
type BaqlMainStoryChapter<Name> = Omit<QueryChapter, "name" | "localizedName" | "parts"> & {
  name: Name;
  parts: BaqlMainStoryPart<Name>[];
};

/** BAQL's main story volumes, as the source cache keeps them. */
export type BaqlMainStoryVolume<Name extends GameText | null = string | null> = Omit<
  QueryVolume,
  "name" | "localizedName" | "chapters"
> & { name: Name; chapters: BaqlMainStoryChapter<Name>[] };

/** A main story part with its Korean-server release date, or null when it has none. */
export type MainStoryPart<Name extends GameText | null = string | null> = Omit<BaqlMainStoryPart<Name>, "schedules"> & {
  koreanRelease: MainStoryPartRelease | null;
};
export type MainStoryChapter<Name extends GameText | null = string | null> = Omit<
  BaqlMainStoryChapter<Name>,
  "parts"
> & {
  parts: MainStoryPart<Name>[];
};
export type MainStoryVolume<Name extends GameText | null = string | null> = Omit<
  BaqlMainStoryVolume<Name>,
  "chapters"
> & { chapters: MainStoryChapter<Name>[] };

const mainStoriesQuery = graphql(`
  query MainStories($translated: Boolean!, $languages: [Language!]!) {
    mainStories {
      uid name label season sortOrder
      localizedName(languages: $languages) @include(if: $translated) { language value }
      chapters {
        uid name chapterNumber
        localizedName(languages: $languages) @include(if: $translated) { language value }
        parts {
          uid name episodeStart episodeEnd sortOrder
          localizedName(languages: $languages) @include(if: $translated) { language value }
          schedules { region releasedAt }
        }
      }
    }
  }
`);

async function fetchMainStories(language: SiteLanguage) {
  const { data, error } = await runQuery(mainStoriesQuery, localizedFieldVariables(language));
  if (error || !data) {
    throw error ?? "failed to fetch main stories";
  }
  return data.mainStories;
}

/** BAQL's main stories, source cached. */
export async function getMainStories(env: Env, forceRefresh = false): Promise<BaqlMainStoryVolume[]> {
  return fetchSourceCached(env, MAIN_STORIES_CACHE_KEY, () => fetchMainStories(DEFAULT_SITE_LANGUAGE), forceRefresh);
}

/** BAQL's main stories with their names for a translated page, source cached. */
export async function getTranslatedMainStories(
  env: Env, language: TranslatedLanguage,
  forceRefresh = false,
): Promise<BaqlMainStoryVolume<GameText | null>[]> {
  return fetchSourceCached(
    env,
    cacheKey("source", "main-story", 2, `all:${language}`),
    async () =>
      (await fetchMainStories(language)).map(({ localizedName, chapters, ...volume }) => ({
        ...volume,
        name: toGameText(localizedName, language),
        chapters: chapters.map(({ localizedName, parts, ...chapter }) => ({
          ...chapter,
          name: toGameText(localizedName, language),
          parts: parts.map(({ localizedName, ...part }) => ({ ...part, name: toGameText(localizedName, language) })),
        })),
      })),
    forceRefresh,
  );
}
