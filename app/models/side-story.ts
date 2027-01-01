import { graphql } from "~/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchLazySourceCached, ROUTE_CACHE_FRESH_TTL } from "~/lib/cache";
import { toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { type GameText, localizedFieldVariables, toGameText } from "~/lib/game-text";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";

// BAQL's mini and group stories, and the students that open group stories, for the story screens. They are cached for
// the route cache's fresh time, as the timeline date rule caches BAQL's mini story list, so a new date shows soon.

const MINI_STORIES_CACHE_KEY = cacheKey("source", "story-mini", 1, "all");
const GROUP_STORIES_CACHE_KEY = cacheKey("source", "story-group", 1, "all");
const CLUB_STUDENTS_CACHE_KEY = cacheKey("source", "story-club-student", 1, "all");

export type StorySchedule = { region: string; releasedAt: UtcIsoString };

export type BaqlMiniStory<Title extends GameText | null = string | null> = {
  uid: string;
  /**
   * On the Korean page the Korean title, else the Japanese one (a story BAQL created from a JP notice has only that); on
   * a translated page the title in its language, else the Japanese one. Null with neither.
   */
  title: Title;
  /** Null for a story BAQL created from a notice before the client gives the count. */
  episodeCount: number | null;
  schedules: StorySchedule[];
};

export type BaqlGroupStory<Title extends GameText | null = string | null> = {
  uid: string;
  title: Title;
  episodeCount: number;
  unlockClub: { uid: string };
  unlockStudentCount: number;
  schedules: StorySchedule[];
};

/** A student with a club, and whether it is out on the Global server. */
export type ClubStudent = {
  uid: string;
  name: string;
  clubUid: string;
  releasedGl: boolean;
  studentVariant: { primaryStudent: { uid: string } } | null;
};

const miniStoriesQuery = graphql(`
  query StoryMiniStories($translated: Boolean!, $languages: [Language!]!) {
    miniStories {
      uid
      title
      titleJa: title(language: ja)
      localizedTitle(languages: $languages) @include(if: $translated) {
        language
        value
      }
      episodeCount
      schedules {
        region
        releasedAt
      }
    }
  }
`);

const groupStoriesQuery = graphql(`
  query StoryGroupStories($translated: Boolean!, $languages: [Language!]!) {
    groupStories {
      uid
      title
      localizedTitle(languages: $languages) @include(if: $translated) {
        language
        value
      }
      episodeCount
      unlockClub {
        uid
      }
      unlockStudentCount
      schedules {
        region
        releasedAt
      }
    }
  }
`);

const clubStudentsQuery = graphql(`
  query StoryClubStudents {
    students {
      uid
      name
      club {
        uid
      }
      released(region: gl)
      studentVariant {
        primaryStudent {
          uid
        }
      }
    }
  }
`);

function toSchedules(schedules: readonly { region: string; releasedAt: Date | string }[]): StorySchedule[] {
  return schedules.map((schedule) => ({ region: schedule.region, releasedAt: toUtcIso(schedule.releasedAt) }));
}

async function fetchMiniStories(language: SiteLanguage) {
  const { data, error } = await runQuery(miniStoriesQuery, localizedFieldVariables(language));
  if (error || !data) throw error ?? new Error("failed to fetch mini stories");
  return data.miniStories;
}

async function fetchGroupStories(language: SiteLanguage) {
  const { data, error } = await runQuery(groupStoriesQuery, localizedFieldVariables(language));
  if (error || !data) throw error ?? new Error("failed to fetch group stories");
  return data.groupStories;
}

/** BAQL's mini stories in BAQL's order, source cached. */
export async function getMiniStories(env: Env, forceRefresh = false): Promise<BaqlMiniStory[]> {
  return fetchLazySourceCached(
    env,
    MINI_STORIES_CACHE_KEY,
    async () =>
      (await fetchMiniStories(DEFAULT_SITE_LANGUAGE)).map((story) => ({
        uid: story.uid,
        title: story.title ?? story.titleJa ?? null,
        episodeCount: story.episodeCount,
        schedules: toSchedules(story.schedules),
      })),
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
}

/** The mini stories with the titles of a translated page, source cached. */
export async function getTranslatedMiniStories(env: Env, language: TranslatedLanguage): Promise<BaqlMiniStory<GameText | null>[]> {
  return fetchLazySourceCached(
    env,
    cacheKey("source", "story-mini", 1, `all:${language}`),
    async () =>
      (await fetchMiniStories(language)).map((story) => ({
        uid: story.uid,
        title: toGameText(story.localizedTitle, language),
        episodeCount: story.episodeCount,
        schedules: toSchedules(story.schedules),
      })),
    ROUTE_CACHE_FRESH_TTL,
  );
}

function toGroupStory<Title extends GameText | null>(
  story: Awaited<ReturnType<typeof fetchGroupStories>>[number],
  title: Title,
): BaqlGroupStory<Title> {
  return {
    uid: story.uid,
    title,
    episodeCount: story.episodeCount,
    unlockClub: { uid: story.unlockClub.uid },
    unlockStudentCount: story.unlockStudentCount,
    schedules: toSchedules(story.schedules),
  };
}

/** BAQL's group stories in BAQL's order, source cached. */
export async function getGroupStories(env: Env, forceRefresh = false): Promise<BaqlGroupStory[]> {
  return fetchLazySourceCached(
    env,
    GROUP_STORIES_CACHE_KEY,
    async () => (await fetchGroupStories(DEFAULT_SITE_LANGUAGE)).map((story) => toGroupStory(story, story.title ?? null)),
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
}

/** The group stories with the titles of a translated page, source cached. */
export async function getTranslatedGroupStories(env: Env, language: TranslatedLanguage): Promise<BaqlGroupStory<GameText | null>[]> {
  return fetchLazySourceCached(
    env,
    cacheKey("source", "story-group", 1, `all:${language}`),
    async () =>
      (await fetchGroupStories(language)).map((story) => toGroupStory(story, toGameText(story.localizedTitle, language))),
    ROUTE_CACHE_FRESH_TTL,
  );
}

/** Every BAQL student that belongs to a club, source cached. */
export async function getClubStudents(env: Env, forceRefresh = false): Promise<ClubStudent[]> {
  return fetchLazySourceCached(
    env,
    CLUB_STUDENTS_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(clubStudentsQuery, {});
      if (error || !data) throw error ?? new Error("failed to fetch club students");
      return data.students.flatMap((student) =>
        student.club
          ? [
              {
                uid: student.uid,
                name: student.name,
                clubUid: student.club.uid,
                releasedGl: student.released,
                studentVariant: student.studentVariant?.primaryStudent
                  ? { primaryStudent: { uid: student.studentVariant.primaryStudent.uid } }
                  : null,
              },
            ]
          : [],
      );
    },
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
}
