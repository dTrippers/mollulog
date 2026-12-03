import { formatInstant, getInstantTime, type UtcIsoString } from "~/lib/date-time";
import type { MainStoryChapter, MainStoryPart, MainStoryVolume } from "~/models/main-story";

// The story screens (`/story/main`, `/story/mini`, `/story/group`) show Global-server dates only.

export type StoryScreen = "main" | "mini" | "group";

export const STORY_SCREEN_PATHS: Record<StoryScreen, string> = {
  main: "/story/main",
  mini: "/story/mini",
  group: "/story/group",
};

/**
 * The story screen a pathname under `/story` shows, or null for any other path. Case-insensitive, as the router matches
 * routes, so `/story/Group` names the group screen it renders.
 */
export function getStoryScreen(pathname: string): StoryScreen | null {
  const normalized = pathname.replace(/\/+$/, "").toLowerCase();
  for (const [screen, path] of Object.entries(STORY_SCREEN_PATHS) as [StoryScreen, string][]) {
    if (normalized === path) return screen;
  }
  return null;
}

/** The main story screen's views, kept in the URL as `?view=release`; the story order is the default. */
export type MainStoryView = "story" | "release";

export function parseMainStoryView(value: string | null): MainStoryView {
  return value === "release" ? "release" : "story";
}

/** The earliest release of `region` among `schedules`, or null when there is none. */
export function firstRegionRelease(
  schedules: readonly { region: string; releasedAt: UtcIsoString }[],
  region = "gl",
): UtcIsoString | null {
  let first: UtcIsoString | null = null;
  for (const schedule of schedules) {
    if (schedule.region !== region) continue;
    if (first === null || getInstantTime(schedule.releasedAt) < getInstantTime(first)) first = schedule.releasedAt;
  }
  return first;
}

/**
 * `items` by their date, oldest first, with undated items last. Items of the same date, and the undated ones, keep their
 * given order (BAQL's list order).
 */
export function sortByReleaseDate<T>(items: readonly T[], dateOf: (item: T) => UtcIsoString | null): T[] {
  return items
    .map((item, index) => ({ item, index, date: dateOf(item) }))
    .sort((a, b) => {
      if (a.date === null && b.date === null) return a.index - b.index;
      if (a.date === null) return 1;
      if (b.date === null) return -1;
      return getInstantTime(a.date) - getInstantTime(b.date) || a.index - b.index;
    })
    .map(({ item }) => item);
}

/** Whether a story dated `releasedAt` is still to be released at `now`. */
export function isUpcomingRelease(releasedAt: UtcIsoString | null, now: UtcIsoString): boolean {
  return releasedAt !== null && getInstantTime(releasedAt) > getInstantTime(now);
}

/** A main story part's episodes, `N화` or `N~M화`; null when the part has no range yet. */
export function formatEpisodeRange(start: number | null, end: number | null): string | null {
  if (start === null || end === null) return null;
  return start === end ? `${start}화` : `${start}~${end}화`;
}

/** A mini or group story's episodes from its count: every story's episodes are numbered from 1. */
export function formatEpisodeCount(count: number): string | null {
  if (count < 1) return null;
  return formatEpisodeRange(1, count);
}

// ---------------------------------------------------------------------------------------------------------------------
// Main story: story order

export type StoryOrderRow =
  // A chapter of one unnamed part: the chapter row carries the part's episodes and date.
  | { kind: "chapter-part"; key: string; chapterTitle: string; part: MainStoryPart }
  // The heading of a chapter split into parts.
  | { kind: "chapter"; key: string; chapterTitle: string }
  | { kind: "part"; key: string; part: MainStoryPart };

export type StoryOrderVolume = { uid: string; title: string; rows: StoryOrderRow[] };
export type StoryOrderSeason = { season: number; volumes: StoryOrderVolume[] };

export function formatMainStoryChapterTitle(chapter: Pick<MainStoryChapter, "chapterNumber" | "name">): string {
  return [`제${chapter.chapterNumber}장`, chapter.name].filter(Boolean).join(" ");
}

/** A volume's title as the story screens write it: its label and name, such as `Vol.1 대책위원회 편`. */
export function formatStoryVolumeTitle(volume: Pick<MainStoryVolume, "label" | "name">): string {
  return [volume.label, volume.name].filter(Boolean).join(" ");
}

function sortedVolumes(volumes: readonly MainStoryVolume[]): MainStoryVolume[] {
  return [...volumes].sort((a, b) => a.season - b.season || a.sortOrder - b.sortOrder);
}

function sortedChapters(volume: MainStoryVolume): MainStoryChapter[] {
  return [...volume.chapters].sort((a, b) => a.chapterNumber - b.chapterNumber);
}

function sortedParts(chapter: MainStoryChapter): MainStoryPart[] {
  return [...chapter.parts].sort((a, b) => a.sortOrder - b.sortOrder);
}

/** The story order view: seasons, then volumes, then a row per chapter or part. */
export function buildStoryOrder(volumes: readonly MainStoryVolume[]): StoryOrderSeason[] {
  const seasons: StoryOrderSeason[] = [];
  for (const volume of sortedVolumes(volumes)) {
    let season = seasons.at(-1);
    if (season?.season !== volume.season) {
      season = { season: volume.season, volumes: [] };
      seasons.push(season);
    }
    const rows: StoryOrderRow[] = [];
    for (const chapter of sortedChapters(volume)) {
      const chapterTitle = formatMainStoryChapterTitle(chapter);
      const parts = sortedParts(chapter);
      const [onlyPart] = parts;
      if (parts.length === 1 && onlyPart && !onlyPart.name) {
        rows.push({ kind: "chapter-part", key: chapter.uid, chapterTitle, part: onlyPart });
        continue;
      }
      rows.push({ kind: "chapter", key: chapter.uid, chapterTitle });
      for (const part of parts) rows.push({ kind: "part", key: part.uid, part });
    }
    season.volumes.push({ uid: volume.uid, title: formatStoryVolumeTitle(volume), rows });
  }
  return seasons;
}

// ---------------------------------------------------------------------------------------------------------------------
// Main story: release order

export type ReleaseOrderRow = {
  key: string;
  volumeTitle: string;
  chapterTitle: string;
  partName: string | null;
  releasedAt: UtcIsoString | null;
};

/** A year of the release order; `year` null holds the parts without a date, last. */
export type ReleaseOrderYear = { year: number | null; rows: ReleaseOrderRow[] };

/**
 * The release order view: every part by its date, grouped by its year in `timeZone`. Parts of the same date keep the
 * story order; parts without a date come last.
 */
export function buildReleaseOrder(volumes: readonly MainStoryVolume[], timeZone: string | null): ReleaseOrderYear[] {
  const rows: ReleaseOrderRow[] = [];
  for (const volume of sortedVolumes(volumes)) {
    const volumeTitle = `${volume.season}부 ${formatStoryVolumeTitle(volume)}`;
    for (const chapter of sortedChapters(volume)) {
      const chapterTitle = formatMainStoryChapterTitle(chapter);
      for (const part of sortedParts(chapter)) {
        rows.push({
          key: part.uid,
          volumeTitle,
          chapterTitle,
          partName: part.name ?? null,
          releasedAt: part.koreanRelease?.releasedAt ?? null,
        });
      }
    }
  }
  const years: ReleaseOrderYear[] = [];
  for (const row of sortByReleaseDate(rows, (item) => item.releasedAt)) {
    const year = row.releasedAt === null ? null : Number(formatInstant(row.releasedAt, { timeZone, format: "YYYY" }));
    let group = years.at(-1);
    if (!group || group.year !== year) {
      group = { year, rows: [] };
      years.push(group);
    }
    group.rows.push(row);
  }
  return years;
}

// ---------------------------------------------------------------------------------------------------------------------
// Group story: unlock condition

/**
 * The club named in the unlock line. A club named as its story is "동아리", since the title just above names it; a
 * club named otherwise, such as 오컬트 연구회's 오컬연 (4동 404호), is named.
 */
export function formatGroupStoryUnlockClub(title: string | null, clubName: string | null): string {
  if (!clubName || clubName === title) return "동아리";
  return clubName;
}

export type GroupStoryUnlockStatus = { kind: "met" } | { kind: "short"; missing: number };

/**
 * Whether the recruited club students open the story. The game counts every owned student whose club matches, an
 * alternate version as its own student, so `recruitedCount` counts one per student entry.
 */
export function getGroupStoryUnlockStatus(requiredCount: number, recruitedCount: number): GroupStoryUnlockStatus {
  return recruitedCount >= requiredCount ? { kind: "met" } : { kind: "short", missing: requiredCount - recruitedCount };
}

/** The recruited students among a story's club students, one per student entry. */
export function countRecruitedClubStudents(students: readonly { recruited: boolean | null }[]): number {
  return students.filter((student) => student.recruited === true).length;
}

/** The students of a club, by name, so that the versions of one student sit together. */
export function sortClubStudents<T extends { name: string }>(students: readonly T[]): T[] {
  return [...students].sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

// ---------------------------------------------------------------------------------------------------------------------
// Mini and group story lists, as the loaders hand them to the screens

export type MiniStoryListItem = {
  uid: string;
  title: string | null;
  episodeCount: number;
  /** The Global-server release, else the start of the story's 미래시 row; null without either. */
  releasedAt: UtcIsoString | null;
};

export type GroupStoryStudent = {
  uid: string;
  name: string;
  /** Whether the signed-in Sensei recruited the student; null when it is not known (signed out, or failed to read). */
  recruited: boolean | null;
};

export type GroupStoryListItem = {
  uid: string;
  title: string | null;
  episodeCount: number;
  unlockClubName: string | null;
  unlockStudentCount: number;
  /** The first Global-server release; null before the story is out there. */
  releasedAt: UtcIsoString | null;
  /** The club's Global-server students, by name. */
  students: GroupStoryStudent[];
};
