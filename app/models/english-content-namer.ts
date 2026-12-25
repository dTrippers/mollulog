import {
  type ContentNameSegments,
  composeEnglishContentName,
  type EnglishContentNameRow,
  type EnglishContentNameSource,
  type EnglishContentNameSources,
  englishContentNameSource,
} from "~/domain/english-content-name";
import type { GameText } from "~/lib/game-text";
import { type BaqlMainStoryVolume, formatMainStorySeasonTitle, getEnglishMainStories } from "./main-story";
import { getAllRaidSchedules, getEnglishRaidBossNames } from "./raid";
import { getEnglishStudentNamesByUid } from "./student-directory";
import { getEnglishTimelineContentNames } from "./timeline-content-names";

/** Main story titles by part, in two lines: the volume, then the chapter and its part. */
export function mainStoryPartNames(
  volumes: readonly BaqlMainStoryVolume<GameText | null>[],
): Map<string, ContentNameSegments> {
  const names = new Map<string, ContentNameSegments>();
  for (const volume of volumes) {
    const volumeWords = `${formatMainStorySeasonTitle(volume.season, "en")} ${volume.label}`;
    for (const chapter of volume.chapters) {
      for (const part of chapter.parts) {
        const segments: ContentNameSegments = [volumeWords];
        if (volume.name) segments.push(" ", volume.name);
        segments.push("\n", `Chapter ${chapter.chapterNumber}`);
        if (chapter.name) segments.push(": ", chapter.name);
        if (part.name) segments.push(" (", part.name, ")");
        names.set(part.uid, segments);
      }
    }
  }
  return names;
}

const EVERY_SOURCE: ReadonlySet<EnglishContentNameSource> = new Set(["timeline", "mainStories", "raids"]);

function once<T>(read: () => Promise<T>): () => Promise<T> {
  let value: Promise<T> | null = null;
  return () => {
    value ??= read();
    return value;
  };
}

/**
 * The English names of one request. Each source is read when a screen first needs it and at most once, so sections that
 * share a source share its read, and a source that fails fails only the sections that use it.
 */
export function createEnglishNameReader(env: Env) {
  const timeline = once(() => getEnglishTimelineContentNames(env));
  const mainStories = once(() => getEnglishMainStories(env));
  const raidBosses = once(async () => {
    const bosses = await getEnglishRaidBossNames(env);
    return new Map(bosses.map(({ uid, name }) => [uid, name]));
  });
  // The boss of a raid row that does not carry it is found through the schedule the row names.
  const raidScheduleBosses = once(async () => {
    const [japanRaids, koreaRaids] = await Promise.all([
      getAllRaidSchedules(env, false, { region: "jp" }),
      getAllRaidSchedules(env),
    ]);
    return new Map([...japanRaids, ...koreaRaids].map(({ uid, raidBoss }) => [uid, raidBoss.uid]));
  });
  const students = once(() => getEnglishStudentNamesByUid(env));

  async function load(
    sources: ReadonlySet<EnglishContentNameSource>,
    withRaidSchedules: boolean,
    // With it, a source that fails leaves only its own names out. Without it, the failure is the caller's.
    onSourceError?: (error: unknown) => void,
  ) {
    const read = <T>(source: () => Promise<T>): Promise<T | null> =>
      onSourceError
        ? source().catch((error) => {
            onSourceError(error);
            return null;
          })
        : source();
    const [names, volumes, bosses, scheduleBosses] = await Promise.all([
      sources.has("timeline") ? read(timeline) : null,
      sources.has("mainStories") ? read(mainStories) : null,
      sources.has("raids") ? read(raidBosses) : null,
      withRaidSchedules ? read(raidScheduleBosses) : null,
    ]);
    const content: EnglishContentNameSources = {
      events: new Map(names?.events.map(({ uid, name }) => [uid, name])),
      miniEvents: new Map(names?.miniEvents.map(({ uid, name }) => [uid, name])),
      miniStories: new Map(names?.miniStories.map(({ uid, name }) => [uid, name])),
      mainStoryParts: mainStoryPartNames(volumes ?? []),
      campaigns: new Map(names?.campaigns.map((campaign) => [campaign.uid, campaign])),
      drills: new Map(names?.drills.map((drill) => [drill.uid, drill])),
      raidBosses: bosses ?? new Map(),
      raidScheduleBosses: scheduleBosses ?? new Map(),
    };
    return (row: EnglishContentNameRow) => composeEnglishContentName(row, content);
  }

  return {
    students,
    raidBosses,
    /** The event, story and campaign names, for a screen that also searches by their Japanese names. */
    timeline,
    /** Names these rows, reading only the sources they need. */
    namer(rows: readonly EnglishContentNameRow[]) {
      const sources = rows.map((row) => ({ row, source: englishContentNameSource(row) }));
      return load(
        new Set(sources.flatMap(({ source }) => (source ? [source] : []))),
        sources.some(({ row, source }) => source === "raids" && !row.raidBossUid),
      );
    },
    /** Names any row: every source is read at once, for a screen whose rows are still being read. */
    everyNamer: (onSourceError?: (error: unknown) => void) => load(EVERY_SOURCE, true, onSourceError),
  };
}

export type EnglishNameReader = ReturnType<typeof createEnglishNameReader>;

/** Names content rows on the English site. Every source is cached; a failed read fails the English page only. */
export function getEnglishContentNamer(env: Env): Promise<(row: EnglishContentNameRow) => ContentNameSegments> {
  return createEnglishNameReader(env).everyNamer();
}
