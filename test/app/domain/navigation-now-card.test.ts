import { describe, expect, it } from "@jest/globals";
import {
  type NavigationNowRaidCandidate,
  selectNavigationNowEvent,
  selectNavigationNowRaid,
} from "~/domain/navigation-now-card";
import type { TimelineContent } from "~/domain/timeline-content";
import type { UtcIsoString } from "~/lib/date-time";

const iso = (value: string) => value as UtcIsoString;
const now = iso("2026-12-22T03:00:00.000Z");

function content(over: Partial<TimelineContent> & { uid: string }): TimelineContent {
  return {
    name: over.uid,
    nameI18n: {},
    startAt: iso("2026-12-20T03:00:00.000Z"),
    endAt: iso("2026-12-30T03:00:00.000Z"),
    endless: false,
    imageUrl: "https://example.test/image.png",
    imageBlurhash: null,
    videos: [],
    contentType: "event",
    runType: "first",
    occurrence: null,
    contentUid: over.uid,
    shopContentUid: null,
    recruitmentGroupUid: null,
    ...over,
  } as unknown as TimelineContent;
}

describe("navigation now card: event", () => {
  it("picks the same main event as the home when several are open", () => {
    const selected = selectNavigationNowEvent(
      [
        content({ uid: "ongoing-permanent", runType: "permanent" }),
        content({ uid: "ongoing-mini", contentType: "mini_event" }),
        content({ uid: "ongoing-a", startAt: iso("2026-12-21T03:00:00.000Z") }),
        content({ uid: "ongoing-b", startAt: iso("2026-12-19T03:00:00.000Z") }),
        content({ uid: "later", startAt: iso("2027-01-10T03:00:00.000Z"), endAt: iso("2027-01-20T03:00:00.000Z") }),
      ],
      now,
    );

    expect(selected).toMatchObject({ uid: "ongoing-b", ongoing: true });
  });

  it("shows the next event as upcoming only when nothing is ongoing, and counts by the request time", () => {
    const list = [
      content({ uid: "soon", startAt: iso("2026-12-25T03:00:00.000Z"), endAt: iso("2026-12-30T03:00:00.000Z") }),
      content({ uid: "ongoing-a", startAt: iso("2026-12-22T04:00:00.000Z") }),
    ];

    expect(selectNavigationNowEvent(list, now)).toMatchObject({ uid: "ongoing-a", ongoing: false });
    // An hour later the same cached candidates give that event as ongoing: it has started since.
    expect(selectNavigationNowEvent(list, iso("2026-12-22T05:00:00.000Z"))).toMatchObject({
      uid: "ongoing-a",
      ongoing: true,
    });
  });

  it("selects nothing when no event is open", () => {
    expect(selectNavigationNowEvent([], now)).toBeNull();
    expect(
      selectNavigationNowEvent([content({ uid: "ended", endAt: iso("2026-12-21T03:00:00.000Z") })], now),
    ).toBeNull();
  });
});

function raid(over: Partial<NavigationNowRaidCandidate> & { uid: string }): NavigationNowRaidCandidate {
  return {
    raidType: "total_assault",
    seasonIndex: 89,
    bossUid: "boss",
    bossName: "보스",
    startAt: iso("2026-12-20T03:00:00.000Z"),
    endAt: iso("2026-12-27T03:00:00.000Z"),
    ...over,
  };
}

describe("navigation now card: raid", () => {
  it("shows the ongoing season, then the next one, and nothing without either", () => {
    const list = [
      raid({ uid: "now", seasonIndex: 89 }),
      raid({
        uid: "next",
        raidType: "elimination",
        seasonIndex: 37,
        startAt: iso("2026-12-29T03:00:00.000Z"),
        endAt: iso("2027-01-05T03:00:00.000Z"),
      }),
    ];

    expect(selectNavigationNowRaid(list, now)).toMatchObject({
      raidType: "total_assault",
      seasonIndex: 89,
      ongoing: true,
    });
    expect(selectNavigationNowRaid(list, iso("2026-12-28T03:00:00.000Z"))).toMatchObject({
      raidType: "elimination",
      seasonIndex: 37,
      ongoing: false,
    });
    expect(selectNavigationNowRaid(list, iso("2027-02-01T03:00:00.000Z"))).toBeNull();
    expect(selectNavigationNowRaid([], now)).toBeNull();
  });

  it("keeps a boss without a name as null", () => {
    expect(selectNavigationNowRaid([raid({ uid: "x", bossName: null })], now)?.bossName).toBeNull();
  });
});
