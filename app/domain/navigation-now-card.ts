import { selectScheduleSlot } from "@dtrippers/mollulog-sdk";
import { selectHomeEventSlot } from "~/domain/home-portal";
import type { TimelineContent } from "~/domain/timeline-content";
import type { UtcIsoString } from "~/lib/date-time";
import type { GameText } from "~/lib/game-text";

// The "what is on now" card of the desktop navigation: the home's main event, and the current or next total / grand assault.
// The card's sources are cached as candidates; the choice by time runs on every request with the request's time.

export type NavigationNowPart<T> = { status: "success"; data: T | null } | { status: "error" };

export type NavigationNowEvent = {
  uid: string;
  name: string;
  // The name on the English site; only a card read for an English page has it.
  translatedName?: GameText;
  imageUrl: string | null;
  imageBlurhash: string | null;
  contentType: TimelineContent["contentType"];
  runType: TimelineContent["runType"];
  startAt: UtcIsoString;
  endAt: UtcIsoString;
  ongoing: boolean;
};

export type NavigationNowRaid = {
  // The internal raid type: total_assault or elimination.
  raidType: string;
  seasonIndex: number;
  bossUid: string;
  // Null when BAQL has no name for the boss in any language.
  bossName: string | null;
  // The boss name on the English site; only a card read for an English page has it.
  translatedBossName?: GameText;
  startAt: UtcIsoString;
  endAt: UtcIsoString;
  ongoing: boolean;
};

export type NavigationNowCard = {
  // The time the choice and the chips are counted from: the request's time, the same on the server and in the browser.
  now: UtcIsoString;
  event: NavigationNowPart<NavigationNowEvent>;
  raid: NavigationNowPart<NavigationNowRaid>;
};

export type NavigationNowEventCandidate = TimelineContent & { translatedName?: GameText };

export type NavigationNowRaidCandidate = {
  uid: string;
  raidType: string;
  seasonIndex: number;
  bossUid: string;
  bossName: string | null;
  translatedBossName?: GameText;
  startAt: UtcIsoString;
  endAt: UtcIsoString | null;
};

export function selectNavigationNowEvent(
  candidates: NavigationNowEventCandidate[],
  now: UtcIsoString,
): NavigationNowEvent | null {
  const slot = selectHomeEventSlot(candidates, now);
  const hero = slot.main ?? slot.upcoming;
  if (!hero || hero.endAt === null) {
    return null;
  }
  return {
    uid: hero.uid,
    name: hero.name,
    ...((hero as NavigationNowEventCandidate).translatedName
      ? { translatedName: (hero as NavigationNowEventCandidate).translatedName }
      : {}),
    imageUrl: hero.imageUrl,
    imageBlurhash: hero.imageBlurhash,
    contentType: hero.contentType,
    runType: hero.runType,
    startAt: hero.startAt,
    endAt: hero.endAt,
    ongoing: slot.main !== null,
  };
}

export function selectNavigationNowRaid(
  candidates: readonly NavigationNowRaidCandidate[],
  now: UtcIsoString,
): NavigationNowRaid | null {
  const slot = selectScheduleSlot(candidates, now);
  const season = slot.ongoing[0] ?? slot.upcoming;
  if (!season || season.endAt === null) {
    return null;
  }
  return {
    raidType: season.raidType,
    seasonIndex: season.seasonIndex,
    bossUid: season.bossUid,
    bossName: season.bossName,
    ...(season.translatedBossName ? { translatedBossName: season.translatedBossName } : {}),
    startAt: season.startAt,
    endAt: season.endAt,
    ongoing: slot.ongoing.length > 0,
  };
}
