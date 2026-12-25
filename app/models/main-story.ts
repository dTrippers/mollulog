import { graphql } from "~/graphql";
import type { MainStoriesQuery } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchSourceCached } from "~/lib/cache";
import type { UtcIsoString } from "~/lib/date-time";
import { type GameText, toGameText } from "~/lib/game-text";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";

const MAIN_STORIES_CACHE_KEY = cacheKey("source", "main-story", 2, "all");
const ENGLISH_MAIN_STORIES_CACHE_KEY = cacheKey("source", "main-story", 2, "all:en");

type MainStoryVolumeTitleInput = {
  season: number;
  label: string;
  name: string | null;
};

export function formatMainStorySeasonTitle(season: number, language: SiteLanguage = DEFAULT_SITE_LANGUAGE) {
  return language === "en" ? `Part ${season}` : `${season}부`;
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

// `Name` is a string on the Korean page. On the English page it is the text in the language the game data has it in.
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
  query MainStories($english: Boolean = false) {
    mainStories {
      uid name label season sortOrder
      localizedName(languages: [en, ja]) @include(if: $english) { language value }
      chapters {
        uid name chapterNumber
        localizedName(languages: [en, ja]) @include(if: $english) { language value }
        parts {
          uid name episodeStart episodeEnd sortOrder
          localizedName(languages: [en, ja]) @include(if: $english) { language value }
          schedules { region releasedAt }
        }
      }
    }
  }
`);

async function fetchMainStories(english: boolean) {
  const { data, error } = await runQuery(mainStoriesQuery, { english });
  if (error || !data) {
    throw error ?? "failed to fetch main stories";
  }
  return data.mainStories;
}

/** BAQL's main stories, source cached. */
export async function getMainStories(env: Env, forceRefresh = false): Promise<BaqlMainStoryVolume[]> {
  return fetchSourceCached(env, MAIN_STORIES_CACHE_KEY, () => fetchMainStories(false), forceRefresh);
}

/** BAQL's main stories with their names for the English page, source cached. */
export async function getEnglishMainStories(
  env: Env,
  forceRefresh = false,
): Promise<BaqlMainStoryVolume<GameText | null>[]> {
  return fetchSourceCached(
    env,
    ENGLISH_MAIN_STORIES_CACHE_KEY,
    async () =>
      (await fetchMainStories(true)).map(({ localizedName, chapters, ...volume }) => ({
        ...volume,
        name: toGameText(localizedName, "en"),
        chapters: chapters.map(({ localizedName, parts, ...chapter }) => ({
          ...chapter,
          name: toGameText(localizedName, "en"),
          parts: parts.map(({ localizedName, ...part }) => ({ ...part, name: toGameText(localizedName, "en") })),
        })),
      })),
    forceRefresh,
  );
}
