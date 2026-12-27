import {
  firstRegionRelease,
  type GroupStoryListItem,
  type MiniStoryListItem,
  sortByReleaseDate,
  sortClubStudents,
} from "~/domain/story";
import { getStudentPersonalRecord, type StudentDirectoryPersonalState } from "~/domain/student-directory";
import { compareInstantAsc, type UtcIsoString } from "~/lib/date-time";
import type { GameText } from "~/lib/game-text";
import { DEFAULT_SITE_LANGUAGE, isTranslatedLanguage, type SiteLanguage } from "~/lib/site-language";

export type { GroupStoryListItem, GroupStoryStudent, MiniStoryListItem } from "~/domain/story";

import {
  type ClubStudent,
  getClubStudents,
  getTranslatedGroupStories,
  getTranslatedMiniStories,
  getGroupStories,
  getMiniStories,
} from "~/models/side-story";
import { getTranslatedStudentNamesByUid } from "~/models/student-directory";
import { getTimelineContentsByContentTypes } from "~/models/timeline-dates.server";
import { loadStudentDirectoryPersonalState } from "~/views/student-directory";

/**
 * BAQL's mini stories by their date, oldest first and undated last. A story's date is its `gl` release, else the start
 * of its `mini_story` timeline row by the timeline date rule (`createTimelineDateResolver`), as every MolluLog screen
 * reads it.
 */
export async function getMiniStoryList(
  env: Env,
  { ctx, language = DEFAULT_SITE_LANGUAGE }: { ctx?: ExecutionContext; language?: SiteLanguage } = {},
): Promise<MiniStoryListItem[]> {
  const [stories, rows] = await Promise.all([
    isTranslatedLanguage(language) ? getTranslatedMiniStories(env, language) : getMiniStories(env),
    getTimelineContentsByContentTypes(env, ["mini_story"], {}, { ctx }),
  ]);
  const rowStartByStory = new Map<string, UtcIsoString>();
  for (const row of rows) {
    if (row.contentUid === null) continue;
    const current = rowStartByStory.get(row.contentUid);
    if (current === undefined || compareInstantAsc(row.startAt, current) < 0)
      rowStartByStory.set(row.contentUid, row.startAt);
  }
  const items = stories.map((story) => ({
    uid: story.uid,
    title: story.title,
    episodeCount: story.episodeCount,
    releasedAt: firstRegionRelease(story.schedules) ?? rowStartByStory.get(story.uid) ?? null,
  }));
  return sortByReleaseDate(items, (item) => item.releasedAt);
}

export type GroupStoryPersonalStatus = StudentDirectoryPersonalState["status"];

export type GroupStoryList = {
  stories: GroupStoryListItem[];
  personalStatus: GroupStoryPersonalStatus;
  /** The failure of the personal records, for the route to report; the stories show without them. */
  personalError?: unknown;
};

export type GroupStoryListSources = {
  getGroupStories: typeof getGroupStories;
  getClubStudents: typeof getClubStudents;
  loadPersonalState: (
    env: Env,
    senseiId: number,
    students: ClubStudent[],
  ) => Promise<{ state: StudentDirectoryPersonalState; error?: unknown }>;
};

const defaultGroupStorySources: GroupStoryListSources = {
  getGroupStories,
  getClubStudents,
  loadPersonalState: (env, senseiId, students) => loadStudentDirectoryPersonalState(env, senseiId, students),
};

/**
 * BAQL's group stories by their first Global-server date, oldest first and undated last, each with its club's
 * Global-server students. `sensei` is the signed-in Sensei (null when signed out, "failed" when the sign-in could not be
 * read); a signed-in Sensei's recruitment records mark each student, read as the student directory reads them.
 */
export async function getGroupStoryList(
  env: Env,
  sensei: { id: number } | null | "failed",
  sources: GroupStoryListSources = defaultGroupStorySources,
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): Promise<GroupStoryList> {
  const [stories, clubStudents, translatedNames] = await Promise.all([
    isTranslatedLanguage(language) ? getTranslatedGroupStories(env, language) : sources.getGroupStories(env),
    sources.getClubStudents(env),
    isTranslatedLanguage(language) ? getTranslatedStudentNamesByUid(env, language) : null,
  ]);
  // A student the English directory does not have is shown as unnamed, never by the Korean name.
  const nameOf = (student: ClubStudent): GameText | null =>
    translatedNames ? (translatedNames.get(student.uid) ?? null) : student.name;
  const releasedByClub = new Map<string, ClubStudent[]>();
  for (const student of clubStudents) {
    if (!student.releasedGl) continue;
    releasedByClub.set(student.clubUid, [...(releasedByClub.get(student.clubUid) ?? []), student]);
  }
  const clubUids = new Set(stories.map((story) => story.unlockClub.uid));
  const shownStudents = [...releasedByClub].flatMap(([clubUid, students]) => (clubUids.has(clubUid) ? students : []));

  let personal: { state: StudentDirectoryPersonalState; error?: unknown };
  if (sensei === "failed") personal = { state: { status: "failed" } };
  else if (sensei === null) personal = { state: { status: "signed-out" } };
  else personal = await sources.loadPersonalState(env, sensei.id, shownStudents);

  const recruitedOf = (student: ClubStudent): boolean | null => {
    const record = getStudentPersonalRecord(student, personal.state);
    return record.status === "recruited" ? true : record.status === "unrecruited" ? false : null;
  };

  const items = stories.map((story) => ({
    uid: story.uid,
    title: story.title,
    episodeCount: story.episodeCount,
    unlockStudentCount: story.unlockStudentCount,
    releasedAt: firstRegionRelease(story.schedules),
    students: sortClubStudents(
      (releasedByClub.get(story.unlockClub.uid) ?? []).map((student) => ({
        uid: student.uid,
        name: nameOf(student),
        recruited: recruitedOf(student),
      })),
      language,
    ),
  }));
  return {
    stories: sortByReleaseDate(items, (item) => item.releasedAt),
    personalStatus: personal.state.status,
    ...(personal.error === undefined ? {} : { personalError: personal.error }),
  };
}
