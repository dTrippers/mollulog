import {
  type ContentNameSegments,
  composeContentName,
  type ContentNameRow,
  type ContentNameSources,
} from "~/domain/content-name";
import { graphql } from "~/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchSourceCached } from "~/lib/cache";
import { GAME_TEXT_LANGUAGES, toGameText } from "~/lib/game-text";
import type { TranslatedLanguage } from "~/lib/site-language";

const translatedTimelineContentNamesQuery = graphql(`
  query TranslatedTimelineContentNames($region: String!, $languages: [Language!]!) {
    eventContents {
      uid
      localizedName(languages: $languages) { language value }
      japaneseName: localizedName(languages: [ja]) { language value }
    }
    miniStories {
      uid
      localizedTitle(languages: $languages) { language value }
    }
    miniEventContents {
      uid
      localizedName(languages: $languages) { language value }
    }
    campaigns(region: $region) {
      uid
      category
      multiplier
    }
    jointFiringDrills {
      uid
      season
      drillType
    }
  }
`);

async function fetchTranslatedTimelineContentNames(language: TranslatedLanguage) {
  // Campaigns of the Korean server, as the schedule rows point to them.
  const { data, error } = await runQuery(translatedTimelineContentNamesQuery, {
    region: "gl",
    languages: GAME_TEXT_LANGUAGES[language],
  });
  if (error || !data) {
    throw error ?? new Error("failed to fetch timeline content names");
  }
  return {
    // The event list is searched by the Japanese title too, also for an event shown by another one.
    events: data.eventContents.map(({ uid, localizedName, japaneseName }) => ({
      uid,
      name: toGameText(localizedName, language),
      japaneseName: japaneseName?.value.trim() || null,
    })),
    miniStories: data.miniStories.map(({ uid, localizedTitle }) => ({ uid, name: toGameText(localizedTitle, language) })),
    miniEvents: data.miniEventContents.map(({ uid, localizedName }) => ({
      uid,
      name: toGameText(localizedName, language),
    })),
    campaigns: data.campaigns,
    drills: data.jointFiringDrills,
  };
}

export function getTranslatedTimelineContentNames(env: Env, language: TranslatedLanguage, forceRefresh = false) {
  return fetchSourceCached(
    env,
    cacheKey("source", "timeline-content-name", 2, `all:${language}`),
    () => fetchTranslatedTimelineContentNames(language),
    forceRefresh,
    { rejectOnForcedRefresh: true },
  );
}

/** Names event and mini event rows only, from one cached read: for the navigation, which every page renders. */
export async function getEventNamer(env: Env, language: TranslatedLanguage): Promise<(row: ContentNameRow) => ContentNameSegments> {
  const names = await getTranslatedTimelineContentNames(env, language);
  const sources: ContentNameSources = {
    events: new Map(names.events.map(({ uid, name }) => [uid, name])),
    miniEvents: new Map(names.miniEvents.map(({ uid, name }) => [uid, name])),
    miniStories: new Map(names.miniStories.map(({ uid, name }) => [uid, name])),
    mainStoryParts: new Map(),
    campaigns: new Map(),
    drills: new Map(),
    raidBosses: new Map(),
    raidScheduleBosses: new Map(),
  };
  return (row) => composeContentName(row, sources, language);
}
