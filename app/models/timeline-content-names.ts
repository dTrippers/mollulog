import {
  type ContentNameSegments,
  composeEnglishContentName,
  type EnglishContentNameRow,
  type EnglishContentNameSources,
} from "~/domain/english-content-name";
import { graphql } from "~/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchSourceCached } from "~/lib/cache";
import { toGameText } from "~/lib/game-text";

const ENGLISH_CONTENT_NAMES_CACHE_KEY = cacheKey("source", "timeline-content-name", 1, "all:en");

const englishTimelineContentNamesQuery = graphql(`
  query EnglishTimelineContentNames($region: String!) {
    eventContents {
      uid
      localizedName(languages: [en, ja]) { language value }
    }
    miniEventContents {
      uid
      localizedName(languages: [en, ja]) { language value }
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

async function fetchEnglishTimelineContentNames() {
  // Campaigns of the Korean server, as the schedule rows point to them.
  const { data, error } = await runQuery(englishTimelineContentNamesQuery, { region: "gl" });
  if (error || !data) {
    throw error ?? new Error("failed to fetch timeline content names");
  }
  return {
    events: data.eventContents.map(({ uid, localizedName }) => ({ uid, name: toGameText(localizedName, "en") })),
    miniEvents: data.miniEventContents.map(({ uid, localizedName }) => ({
      uid,
      name: toGameText(localizedName, "en"),
    })),
    campaigns: data.campaigns,
    drills: data.jointFiringDrills,
  };
}

export function getEnglishTimelineContentNames(env: Env, forceRefresh = false) {
  return fetchSourceCached(env, ENGLISH_CONTENT_NAMES_CACHE_KEY, fetchEnglishTimelineContentNames, forceRefresh, {
    rejectOnForcedRefresh: true,
  });
}

/** Names event and mini event rows only, from one cached read: for the navigation, which every page renders. */
export async function getEnglishEventNamer(env: Env): Promise<(row: EnglishContentNameRow) => ContentNameSegments> {
  const names = await getEnglishTimelineContentNames(env);
  const sources: EnglishContentNameSources = {
    events: new Map(names.events.map(({ uid, name }) => [uid, name])),
    miniEvents: new Map(names.miniEvents.map(({ uid, name }) => [uid, name])),
    miniStories: new Map(),
    mainStoryParts: new Map(),
    campaigns: new Map(),
    drills: new Map(),
    raidBosses: new Map(),
    raidScheduleBosses: new Map(),
  };
  return (row) => composeEnglishContentName(row, sources);
}
