import {
  type ContentNameSegments,
  composeEnglishContentName,
  type EnglishContentNameRow,
  type EnglishContentNameSources,
} from "~/domain/english-content-name";
import type { GameText } from "~/lib/game-text";
import { type BaqlMainStoryVolume, formatMainStorySeasonTitle, getEnglishMainStories } from "./main-story";
import { getAllRaidSchedules, getEnglishRaidBossNames } from "./raid";
import { getEnglishMiniStories } from "./side-story";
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

/** Names content rows on the English site. Every source is cached; a failed read fails the English page only. */
export async function getEnglishContentNamer(env: Env): Promise<(row: EnglishContentNameRow) => ContentNameSegments> {
  const [names, miniStories, mainStories, raidBosses, japanRaids, koreaRaids] = await Promise.all([
    getEnglishTimelineContentNames(env),
    getEnglishMiniStories(env),
    getEnglishMainStories(env),
    getEnglishRaidBossNames(env),
    getAllRaidSchedules(env, false, { region: "jp" }),
    getAllRaidSchedules(env),
  ]);
  const sources: EnglishContentNameSources = {
    events: new Map(names.events.map(({ uid, name }) => [uid, name])),
    miniEvents: new Map(names.miniEvents.map(({ uid, name }) => [uid, name])),
    miniStories: new Map(miniStories.map(({ uid, title }) => [uid, title])),
    mainStoryParts: mainStoryPartNames(mainStories),
    campaigns: new Map(names.campaigns.map((campaign) => [campaign.uid, campaign])),
    drills: new Map(names.drills.map((drill) => [drill.uid, drill])),
    raidBosses: new Map(raidBosses.map(({ uid, name }) => [uid, name])),
    raidScheduleBosses: new Map([...japanRaids, ...koreaRaids].map(({ uid, raidBoss }) => [uid, raidBoss.uid])),
  };
  return (row) => composeEnglishContentName(row, sources);
}
