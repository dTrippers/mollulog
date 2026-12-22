import { graphql } from "~/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchLazySourceCached, ROUTE_CACHE_FRESH_TTL } from "~/lib/cache";
import { toUtcIso, type UtcIsoString } from "~/lib/date-time";

// BAQL's mini and group stories, and the students that open group stories, for the story screens. They are cached for
// the route cache's fresh time, as the timeline date rule caches BAQL's mini story list, so a new date shows soon.

const MINI_STORIES_CACHE_KEY = cacheKey("source", "story-mini", 1, "all");
const GROUP_STORIES_CACHE_KEY = cacheKey("source", "story-group", 1, "all");
const CLUB_STUDENTS_CACHE_KEY = cacheKey("source", "story-club-student", 1, "all");

export type StorySchedule = { region: string; releasedAt: UtcIsoString };

export type BaqlMiniStory = {
  uid: string;
  /** The Korean title, else the Japanese one (a story BAQL created from a JP notice has only that); null with neither. */
  title: string | null;
  /** Null for a story BAQL created from a notice before the client gives the count. */
  episodeCount: number | null;
  schedules: StorySchedule[];
};

export type BaqlGroupStory = {
  uid: string;
  title: string | null;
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
  query StoryMiniStories {
    miniStories {
      uid
      title
      titleJa: title(language: ja)
      episodeCount
      schedules {
        region
        releasedAt
      }
    }
  }
`);

const groupStoriesQuery = graphql(`
  query StoryGroupStories {
    groupStories {
      uid
      title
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

/** BAQL's mini stories in BAQL's order, source cached. */
export async function getMiniStories(env: Env, forceRefresh = false): Promise<BaqlMiniStory[]> {
  return fetchLazySourceCached(
    env,
    MINI_STORIES_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(miniStoriesQuery, {});
      if (error || !data) throw error ?? new Error("failed to fetch mini stories");
      return data.miniStories.map((story) => ({
        uid: story.uid,
        title: story.title ?? story.titleJa ?? null,
        episodeCount: story.episodeCount,
        schedules: toSchedules(story.schedules),
      }));
    },
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
}

/** BAQL's group stories in BAQL's order, source cached. */
export async function getGroupStories(env: Env, forceRefresh = false): Promise<BaqlGroupStory[]> {
  return fetchLazySourceCached(
    env,
    GROUP_STORIES_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(groupStoriesQuery, {});
      if (error || !data) throw error ?? new Error("failed to fetch group stories");
      return data.groupStories.map((story) => ({
        uid: story.uid,
        title: story.title ?? null,
        episodeCount: story.episodeCount,
        unlockClub: { uid: story.unlockClub.uid },
        unlockStudentCount: story.unlockStudentCount,
        schedules: toSchedules(story.schedules),
      }));
    },
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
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
