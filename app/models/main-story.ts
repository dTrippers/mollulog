import { graphql } from "~/graphql";
import type { MainStoriesQuery } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchSourceCached } from "~/lib/cache";
import type { UtcIsoString } from "~/lib/date-time";

const MAIN_STORIES_CACHE_KEY = cacheKey("source", "main-story", 2, "all");

type MainStoryVolumeTitleInput = {
  season: number;
  label: string;
  name: string | null;
};

export function formatMainStorySeasonTitle(season: number) {
  return `${season}부`;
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

/** BAQL's main story volumes, as the source cache keeps them. */
export type BaqlMainStoryVolume = MainStoriesQuery["mainStories"][number];
type BaqlMainStoryChapter = BaqlMainStoryVolume["chapters"][number];
type BaqlMainStoryPart = BaqlMainStoryChapter["parts"][number];

/** A main story part with its Korean-server release date, or null when it has none. */
export type MainStoryPart = Omit<BaqlMainStoryPart, "schedules"> & { koreanRelease: MainStoryPartRelease | null };
export type MainStoryChapter = Omit<BaqlMainStoryChapter, "parts"> & { parts: MainStoryPart[] };
export type MainStoryVolume = Omit<BaqlMainStoryVolume, "chapters"> & { chapters: MainStoryChapter[] };

const mainStoriesQuery = graphql(`
  query MainStories {
    mainStories {
      uid name label season sortOrder
      chapters {
        uid name chapterNumber
        parts {
          uid name episodeStart episodeEnd sortOrder
          schedules { region releasedAt }
        }
      }
    }
  }
`);

/** BAQL's main stories, source cached. */
export async function getMainStories(env: Env, forceRefresh = false): Promise<BaqlMainStoryVolume[]> {
  return fetchSourceCached(
    env,
    MAIN_STORIES_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(mainStoriesQuery, {});
      if (error || !data) {
        throw error ?? "failed to fetch main stories";
      }
      return data.mainStories;
    },
    forceRefresh,
  );
}
