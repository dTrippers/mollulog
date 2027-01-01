import { describe, expect, it } from "@jest/globals";
import {
  type BaqlJointFiringDrill,
  type HomeCampaign,
  type HomeJointFiringDrill,
  type HomeLinkedJointFiringDrill,
  homeJointFiringDrillName,
  koreanJointFiringDrills,
  selectHomeCampaigns,
  selectHomeJointFiringDrill,
  selectHomeMainStory,
} from "~/domain/home-content";
import type { TimelineContent } from "~/domain/timeline-content";
import { Defense, Terrain } from "~/graphql/graphql";

const now = "2026-08-18T05:00:00.000Z";

function content(overrides: Partial<TimelineContent> & { uid: string }): TimelineContent {
  return {
    name: overrides.uid,
    nameI18n: {},
    startAt: "2026-08-18T02:00:00.000Z",
    endAt: "2026-09-22T02:00:00.000Z",
    endless: false,
    imageUrl: null,
    imageBlurhash: null,
    videos: [],
    contentType: "event",
    runType: "first",
    occurrence: null,
    contentUid: null,
    shopContentUid: null,
    recruitmentGroupUid: null,
    recruitmentGroupStudentUids: null,
    confirmed: true,
    isSpoiler: false,
    tags: [],
    earnablePyroxene: null,
    featuredUntil: null,
    ...overrides,
  };
}

function campaign(overrides: Partial<HomeCampaign> & Pick<HomeCampaign, "uid">): HomeCampaign {
  return {
    category: ["schedule"],
    multiplier: 2,
    startAt: "2026-08-17T00:00:00.000Z",
    endAt: "2026-08-20T00:00:00.000Z",
    ...overrides,
  };
}

describe("selectHomeCampaigns", () => {
  it("keeps ongoing campaigns, joins category labels, and sorts by end time", () => {
    const result = selectHomeCampaigns(
      [
        campaign({ uid: "later-ending", endAt: "2026-08-22T00:00:00.000Z" }),
        campaign({ uid: "ended", endAt: "2026-08-18T04:59:59.000Z" }),
        campaign({ uid: "upcoming", startAt: "2026-08-18T05:00:01.000Z" }),
        campaign({ uid: "multi-category", category: ["schedule", "scrimmage"], endAt: "2026-08-19T00:00:00.000Z" }),
      ],
      now,
    );

    expect(result).toEqual({
      status: "success",
      campaigns: [
        {
          uid: "multi-category",
          categoryLabel: "스케줄 · 학원교류회",
          multiplier: 2,
          endAt: "2026-08-19T00:00:00.000Z",
        },
        { uid: "later-ending", categoryLabel: "스케줄", multiplier: 2, endAt: "2026-08-22T00:00:00.000Z" },
      ],
    });
  });

  it("labels a virtual aptitude test campaign", () => {
    const result = selectHomeCampaigns(
      [campaign({ uid: "aptitude", category: ["mission_normal", "virtual_aptitude_test"] })],
      now,
    );

    expect(result).toMatchObject({
      status: "success",
      campaigns: [{ categoryLabel: "임무(Normal) · 가상적성시험" }],
    });
    expect(
      selectHomeCampaigns([campaign({ uid: "aptitude", category: ["virtual_aptitude_test"] })], now, "en"),
    ).toMatchObject({ status: "success", campaigns: [{ categoryLabel: "Virtual Aptitude Test" }] });
  });

  it("returns an error for an ongoing campaign with an unmapped category", () => {
    expect(selectHomeCampaigns([campaign({ uid: "unknown", category: ["future_category"] })], now)).toEqual({
      status: "error",
    });
  });
});

function drill(overrides: Partial<HomeLinkedJointFiringDrill> = {}): HomeJointFiringDrill {
  return {
    season: 52,
    drillType: "shooting",
    terrain: Terrain.Outdoor,
    defenseType: Defense.Elastic,
    schedules: [
      {
        startAt: "2026-08-20T00:00:00.000Z",
        endAt: "2026-08-23T00:00:00.000Z",
        row: null,
      },
    ],
    ...overrides,
  };
}

describe("selectHomeJointFiringDrill", () => {
  it("selects a drill whose terrain and defense type BAQL does not know yet, keeping them null", () => {
    expect(selectHomeJointFiringDrill([drill({ terrain: null, defenseType: null })], now)).toEqual({
      kind: "upcoming",
      season: 52,
      forecastRow: null,
      drillTypeLabel: "사격",
      terrain: null,
      defenseType: null,
      startAt: "2026-08-20T00:00:00.000Z",
    });
  });

  it("prefers an ongoing schedule over a closer upcoming schedule", () => {
    expect(
      selectHomeJointFiringDrill(
        [
          drill({
            season: 51,
            schedules: [{ startAt: "2026-08-10T00:00:00.000Z", endAt: "2026-08-19T00:00:00.000Z", row: null }],
          }),
          drill(),
        ],
        now,
      ),
    ).toEqual({
      kind: "ongoing",
      season: 51,
      forecastRow: null,
      drillTypeLabel: "사격",
      terrain: Terrain.Outdoor,
      defenseType: Defense.Elastic,
      endAt: "2026-08-19T00:00:00.000Z",
    });
  });

  it("selects the closest upcoming schedule and distinguishes no schedule", () => {
    const closest = drill({
      season: 53,
      schedules: [{ startAt: "2026-08-19T00:00:00.000Z", endAt: null, row: null }],
    });
    const farther = drill({
      season: 54,
      schedules: [{ startAt: "2026-08-25T00:00:00.000Z", endAt: null, row: null }],
    });

    expect(selectHomeJointFiringDrill([farther, closest], now)).toEqual({
      kind: "upcoming",
      season: 53,
      forecastRow: null,
      drillTypeLabel: "사격",
      terrain: Terrain.Outdoor,
      defenseType: Defense.Elastic,
      startAt: "2026-08-19T00:00:00.000Z",
    });
    expect(selectHomeJointFiringDrill([drill({ schedules: [] })], now)).toEqual({ kind: "none" });
  });

  it("treats an active schedule without an end or a type label as an error", () => {
    expect(
      selectHomeJointFiringDrill(
        [drill({ schedules: [{ startAt: "2026-08-18T00:00:00.000Z", endAt: null, row: null }] })],
        now,
      ),
    ).toEqual({ kind: "error" });
    expect(selectHomeJointFiringDrill([drill({ drillType: "future_type" })], now)).toEqual({ kind: "error" });
  });

  it("treats an announced drill (BAQL's GL schedule) without a season as an error, not a fallback", () => {
    expect(selectHomeJointFiringDrill([drill({ season: null })], now)).toEqual({ kind: "error" });
  });

  it("selects a forecast drill with the MolluLog row that dates it and BAQL's season, which may be null", () => {
    const row = {
      uid: "row-55",
      contentUid: "jfd-55",
      startAt: "2026-08-20T00:00:00.000Z",
      endAt: "2026-08-23T00:00:00.000Z",
      nameI18n: { ko: "55차: 사격시험" },
    };
    const forecast = (season: number | null) =>
      drill({ season, schedules: [{ startAt: row.startAt, endAt: row.endAt, row }] });

    expect(selectHomeJointFiringDrill([forecast(null)], now)).toEqual({
      kind: "upcoming",
      season: null,
      forecastRow: row,
      drillTypeLabel: "사격",
      terrain: Terrain.Outdoor,
      defenseType: Defense.Elastic,
      startAt: "2026-08-20T00:00:00.000Z",
    });
    expect(selectHomeJointFiringDrill([forecast(55)], now)).toMatchObject({ season: 55, forecastRow: row });
  });

  describe("with a MolluLog row that names no BAQL drill", () => {
    const unlinked = (startAt: string, endAt: string): HomeJointFiringDrill => {
      const row = { uid: "jfd-57", contentUid: null, startAt, endAt, nameI18n: { ko: "57차: 방어시험" } };
      return { unlinked: true, schedules: [{ startAt, endAt, row }] };
    };

    it("shows the linked upcoming drill when the unlinked row comes later", () => {
      expect(
        selectHomeJointFiringDrill(
          [drill({ season: 53 }), unlinked("2026-09-20T00:00:00.000Z", "2026-09-23T00:00:00.000Z")],
          now,
        ),
      ).toMatchObject({ kind: "upcoming", season: 53, startAt: "2026-08-20T00:00:00.000Z" });
    });

    it("is an error when the unlinked row is the next upcoming one", () => {
      expect(
        selectHomeJointFiringDrill([drill(), unlinked("2026-08-19T00:00:00.000Z", "2026-08-22T00:00:00.000Z")], now),
      ).toEqual({ kind: "error" });
    });

    it("shows the ongoing linked drill when the unlinked row starts during it", () => {
      const ongoing = drill({
        season: 51,
        schedules: [{ startAt: "2026-08-10T00:00:00.000Z", endAt: "2026-08-19T00:00:00.000Z", row: null }],
      });
      expect(
        selectHomeJointFiringDrill([ongoing, unlinked("2026-08-18T06:00:00.000Z", "2026-08-21T00:00:00.000Z")], now),
      ).toMatchObject({ kind: "ongoing", season: 51, endAt: "2026-08-19T00:00:00.000Z" });
    });
  });
});

describe("homeJointFiringDrillName", () => {
  const selected = {
    kind: "upcoming" as const,
    drillTypeLabel: "사격",
    terrain: Terrain.Outdoor,
    defenseType: Defense.Elastic,
    startAt: "2026-08-20T00:00:00.000Z",
  };
  const row = (nameI18n: { ko?: string }) => ({
    uid: "jfd-55",
    contentUid: "jfd-55",
    startAt: "2026-08-20T00:00:00.000Z",
    endAt: "2026-08-23T00:00:00.000Z",
    nameI18n,
  });

  it("names a forecast drill by its row's Korean title, with or without BAQL's season", () => {
    expect(homeJointFiringDrillName({ ...selected, season: null, forecastRow: row({ ko: "55차: 사격시험" }) })).toBe(
      "55차: 사격시험",
    );
    expect(homeJointFiringDrillName({ ...selected, season: 55, forecastRow: row({ ko: "55차: 사격시험" }) })).toBe(
      "55차: 사격시험",
    );
  });

  it("names an announced drill by BAQL's season and type", () => {
    expect(homeJointFiringDrillName({ ...selected, season: 55, forecastRow: null })).toBe("55차 사격시험");
  });

  it("gives no name for a forecast row without a Korean title or an announced drill without a season", () => {
    expect(homeJointFiringDrillName({ ...selected, season: 55, forecastRow: row({}) })).toBeNull();
    expect(homeJointFiringDrillName({ ...selected, season: null, forecastRow: null })).toBeNull();
  });
});

describe("koreanJointFiringDrills", () => {
  function baqlDrill(overrides: Partial<BaqlJointFiringDrill> = {}): BaqlJointFiringDrill {
    return {
      uid: "jfd-55",
      season: 55,
      drillType: "shooting",
      terrain: Terrain.Outdoor,
      defenseType: Defense.Elastic,
      schedules: [{ region: "jp", startAt: "2026-05-01T00:00:00.000Z", endAt: "2026-05-04T00:00:00.000Z" }],
      ...overrides,
    };
  }
  const row = {
    uid: "row-55",
    contentUid: "jfd-55",
    startAt: "2026-08-20T00:00:00.000Z",
    endAt: "2026-08-23T00:00:00.000Z",
    nameI18n: { ko: "55차: 사격시험" },
  };

  it("takes the type, terrain and defense type from BAQL and the dates from the drill row while BAQL has no GL schedule", () => {
    expect(koreanJointFiringDrills([baqlDrill()], [row])).toEqual({
      drills: [
        {
          season: 55,
          drillType: "shooting",
          terrain: Terrain.Outdoor,
          defenseType: Defense.Elastic,
          schedules: [{ startAt: "2026-08-20T00:00:00.000Z", endAt: "2026-08-23T00:00:00.000Z", row }],
        },
      ],
      unlinkedRows: [],
    });
  });

  it("takes BAQL's GL schedules over the drill row once BAQL has them", () => {
    const drill = baqlDrill({
      schedules: [
        { region: "jp", startAt: "2026-05-01T00:00:00.000Z", endAt: "2026-05-04T00:00:00.000Z" },
        { region: "gl", startAt: "2026-08-21T00:00:00.000Z", endAt: "2026-08-24T00:00:00.000Z" },
      ],
    });
    expect(koreanJointFiringDrills([drill], [row]).drills[0]?.schedules).toEqual([
      { startAt: "2026-08-21T00:00:00.000Z", endAt: "2026-08-24T00:00:00.000Z", row: null },
    ]);
  });

  it("leaves out a drill with neither a GL schedule nor a drill row", () => {
    expect(koreanJointFiringDrills([baqlDrill()], [])).toEqual({ drills: [], unlinkedRows: [] });
  });

  it("keeps a drill row that names no BAQL drill, or none, as an unlinked drill with its row's dates", () => {
    const unknown = { ...row, uid: "row-99", contentUid: "jfd-99" };
    const empty = { ...row, uid: "row-00", contentUid: null };
    expect(koreanJointFiringDrills([baqlDrill()], [row, unknown, empty])).toEqual({
      drills: [
        expect.objectContaining({ season: 55, schedules: [{ startAt: row.startAt, endAt: row.endAt, row }] }),
        { unlinked: true, schedules: [{ startAt: unknown.startAt, endAt: unknown.endAt, row: unknown }] },
        { unlinked: true, schedules: [{ startAt: empty.startAt, endAt: empty.endAt, row: empty }] },
      ],
      unlinkedRows: [unknown, empty],
    });
  });
});

describe("selectHomeMainStory", () => {
  it("keeps an ended published story eligible and rejects a not-yet-published row", () => {
    const ended = content({
      uid: "ended",
      contentType: "main_story",
      startAt: "2026-08-17T05:00:00.000Z",
      endAt: "2026-08-18T04:59:59.000Z",
    });
    const future = content({ uid: "future", contentType: "main_story", startAt: "2026-08-21T05:00:00.000Z" });
    const startsNow = content({ uid: "now", contentType: "main_story", startAt: now });

    expect(selectHomeMainStory(ended, now)).toBe(ended);
    expect(selectHomeMainStory(startsNow, now)).toBe(startsNow);
    expect(selectHomeMainStory(future, now)).toBeNull();
    expect(selectHomeMainStory(null, now)).toBeNull();
  });
});
