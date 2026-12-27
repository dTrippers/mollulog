import { formatInstant, getInstantTime, type UtcIsoString } from "~/lib/date-time";
import { type GameText, type GameTextLanguage, gameTextValue } from "~/lib/game-text";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";
import {
  formatMainStorySeasonTitle,
  type MainStoryChapter,
  type MainStoryPart,
  type MainStoryVolume,
} from "~/models/main-story";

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
export function formatEpisodeRange(
  start: number | null,
  end: number | null,
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): string | null {
  if (start === null || end === null) return null;
  if (language === "en") return start === end ? `Ep. ${start}` : `Ep. ${start}–${end}`;
  if (language === "ja") return start === end ? `第${start}話` : `第${start}〜${end}話`;
  return start === end ? `${start}화` : `${start}~${end}화`;
}

/**
 * A mini or group story's episodes from its count: every story's episodes are numbered from 1. Null when the count is
 * unknown (BAQL's null) or not positive.
 */
export function formatEpisodeCount(
  count: number | null,
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): string | null {
  if (count === null || count < 1) return null;
  return formatEpisodeRange(1, count, language);
}

// ---------------------------------------------------------------------------------------------------------------------
// Main story: story order

/**
 * A title made of MolluLog's words and a name of the game data, such as `Vol.1 대책위원회 편`. A name in the language of
 * the page joins them into one string; a name in another language stays apart, so the screen can mark it with `lang`.
 */
export type StoryTitle = string | { prefix: string; name: { value: string; language: GameTextLanguage } };

function composeStoryTitle(words: string, name: GameText | null): StoryTitle {
  if (name !== null && typeof name !== "string") return { prefix: words, name };
  return [words, name].filter(Boolean).join(" ");
}

export type StoryOrderRow =
  // A chapter of one unnamed part: the chapter row carries the part's episodes and date.
  | { kind: "chapter-part"; key: string; chapterTitle: StoryTitle; part: MainStoryPart<GameText | null> }
  // The heading of a chapter split into parts.
  | { kind: "chapter"; key: string; chapterTitle: StoryTitle }
  | { kind: "part"; key: string; part: MainStoryPart<GameText | null> };

export type StoryOrderVolume = { uid: string; title: StoryTitle; rows: StoryOrderRow[] };
export type StoryOrderSeason = { season: number; volumes: StoryOrderVolume[] };

export function formatMainStoryChapterTitle(
  chapter: Pick<MainStoryChapter<GameText | null>, "chapterNumber" | "name">,
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): StoryTitle {
  const number = {
    ko: `제${chapter.chapterNumber}장`,
    en: `Chapter ${chapter.chapterNumber}`,
    ja: `第${chapter.chapterNumber}章`,
  }[language];
  return composeStoryTitle(number, chapter.name);
}

/** A volume's title as the story screens write it: its label and name, such as `Vol.1 대책위원회 편`. */
export function formatStoryVolumeTitle(
  volume: Pick<MainStoryVolume<GameText | null>, "label" | "name">,
  words = "",
): StoryTitle {
  return composeStoryTitle([words, volume.label].filter(Boolean).join(" "), volume.name);
}

function sortedVolumes<Name extends GameText | null>(volumes: readonly MainStoryVolume<Name>[]) {
  return [...volumes].sort((a, b) => a.season - b.season || a.sortOrder - b.sortOrder);
}

function sortedChapters<Name extends GameText | null>(volume: MainStoryVolume<Name>) {
  return [...volume.chapters].sort((a, b) => a.chapterNumber - b.chapterNumber);
}

function sortedParts<Name extends GameText | null>(chapter: MainStoryChapter<Name>) {
  return [...chapter.parts].sort((a, b) => a.sortOrder - b.sortOrder);
}

/** The story order view: seasons, then volumes, then a row per chapter or part. */
export function buildStoryOrder(
  volumes: readonly MainStoryVolume<GameText | null>[],
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): StoryOrderSeason[] {
  const seasons: StoryOrderSeason[] = [];
  for (const volume of sortedVolumes(volumes)) {
    let season = seasons.at(-1);
    if (season?.season !== volume.season) {
      season = { season: volume.season, volumes: [] };
      seasons.push(season);
    }
    const rows: StoryOrderRow[] = [];
    for (const chapter of sortedChapters(volume)) {
      const chapterTitle = formatMainStoryChapterTitle(chapter, language);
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
  volumeTitle: StoryTitle;
  chapterTitle: StoryTitle;
  partName: GameText | null;
  releasedAt: UtcIsoString | null;
};

/** A year of the release order; `year` null holds the parts without a date, last. */
export type ReleaseOrderYear = { year: number | null; rows: ReleaseOrderRow[] };

/**
 * The release order view: every part by its date, grouped by its year in `timeZone`. Parts of the same date keep the
 * story order; parts without a date come last.
 */
export function buildReleaseOrder(
  volumes: readonly MainStoryVolume<GameText | null>[],
  timeZone: string | null,
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): ReleaseOrderYear[] {
  const rows: ReleaseOrderRow[] = [];
  for (const volume of sortedVolumes(volumes)) {
    const volumeTitle = formatStoryVolumeTitle(volume, formatMainStorySeasonTitle(volume.season, language));
    for (const chapter of sortedChapters(volume)) {
      const chapterTitle = formatMainStoryChapterTitle(chapter, language);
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
export function sortClubStudents<T extends { name: GameText | null }>(
  students: readonly T[],
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): T[] {
  return [...students].sort((a, b) =>
    (gameTextValue(a.name) ?? "").localeCompare(gameTextValue(b.name) ?? "", language),
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Mini and group story lists, as the loaders hand them to the screens

export type MiniStoryListItem = {
  uid: string;
  title: GameText | null;
  /** Null while BAQL does not know the count: the episodes are not shown. */
  episodeCount: number | null;
  /** The Global-server release, else the start of the story's 미래시 row; null without either. */
  releasedAt: UtcIsoString | null;
};

export type GroupStoryStudent = {
  uid: string;
  name: GameText | null;
  /** Whether the signed-in Sensei recruited the student; null when it is not known (signed out, or failed to read). */
  recruited: boolean | null;
};

export type GroupStoryListItem = {
  uid: string;
  title: GameText | null;
  episodeCount: number;
  unlockStudentCount: number;
  /** The first Global-server release; null before the story is out there. */
  releasedAt: UtcIsoString | null;
  /** The club's Global-server students, by name. */
  students: GroupStoryStudent[];
};
