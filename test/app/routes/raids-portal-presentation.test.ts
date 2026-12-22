import { describe, expect, it } from "@jest/globals";
import { type ComponentProps, createElement, createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { RaidVideosScreen } from "~/components/v2/features/raids/RaidVideosScreen";
import { TimeZoneProvider } from "~/contexts/TimeZoneProvider";
import type { RaidPortalBattle, RaidPortalSeason } from "~/domain/raid-portal";
import type { RaidVideoItem } from "~/models/raid-videos";
import RaidPortalScreen from "~/routes/raids._components/RaidPortalScreen";
import RaidPortalVideoCard, { videoRankLabel } from "~/routes/raids._components/RaidPortalVideoCard";
import type { RaidPortalData } from "~/views/raid-portal";

const NOW = "2026-12-13T11:00:00.000Z";

function season(
  overrides: Partial<RaidPortalSeason> & Pick<RaidPortalSeason, "raidType" | "seasonIndex" | "startAt">,
): RaidPortalSeason {
  return {
    key: `${overrides.raidType}:${overrides.seasonIndex}`,
    endAt: null,
    terrain: "street",
    bossUid: `boss-${overrides.seasonIndex}`,
    bossName: `보스 ${overrides.seasonIndex}`,
    defenses: [{ defenseType: "heavy", difficulty: "lunatic" }],
    isForecast: false,
    ...overrides,
  };
}

const upcoming = season({
  raidType: "total_assault",
  seasonIndex: 89,
  startAt: "2026-12-15T02:00:00.000Z",
  endAt: "2026-12-22T02:00:00.000Z",
  bossName: "페로로지라",
  defenses: [{ defenseType: "special", difficulty: "lunatic" }],
});
const forecast = season({
  raidType: "elimination",
  seasonIndex: 37,
  startAt: "2026-12-29T02:00:00.000Z",
  bossName: "예상 보스",
  isForecast: true,
});
const ended = season({
  raidType: "elimination",
  seasonIndex: 36,
  startAt: "2026-11-30T02:00:00.000Z",
  endAt: "2026-12-07T02:00:00.000Z",
  bossName: "비나",
});
const crossYear = season({
  raidType: "total_assault",
  seasonIndex: 80,
  startAt: "2025-12-28T02:00:00.000Z",
  endAt: "2026-01-04T02:00:00.000Z",
  bossName: "연말 보스",
});

const battles: RaidPortalBattle[] = [
  {
    seasonKey: upcoming.key,
    defenseType: "special",
    clearLevels: { lunatic: 3030, torment: 16970 },
    studentCounts: { "10001": 15000 },
  },
  {
    seasonKey: ended.key,
    defenseType: "heavy",
    clearLevels: { lunatic: 20000 },
    studentCounts: { "10001": 5000, "20001": 2000 },
  },
];

const video: RaidVideoItem = {
  title: "페로로지라 루나틱",
  channelTitle: "채널",
  score: 51234567,
  youtubeId: "video-id",
  thumbnailUrl: "https://example.com/thumbnail.jpg",
  publishedAt: "2026-04-21T00:00:00.000Z",
  rankMatch: {
    rank: 3,
    finalRank: 2,
    parties: [1, 2].map((partyIndex) => ({
      partyIndex,
      slots: [0, 1, 2, 3, 4, 5].map((slotIndex) => ({
        slotIndex,
        tier: null,
        level: null,
        isAssist: null,
        studentUid: slotIndex === 0 ? "10001" : null,
      })),
    })),
  },
};

function render(element: ReturnType<typeof createElement>) {
  return renderToStaticMarkup(
    createElement(
      TimeZoneProvider,
      { timeZone: "Asia/Seoul" } as ComponentProps<typeof TimeZoneProvider>,
      createElement(MemoryRouter, null, element),
    ),
  );
}

function renderScreen(data: Partial<RaidPortalData> = {}) {
  const props: RaidPortalData = {
    now: NOW,
    seasons: [forecast, upcoming, ended, crossYear],
    featuredSeasonKey: upcoming.key,
    featuredVideos: { videos: [], status: "ready" },
    battles,
    battleStatus: "ready",
    students: {
      "10001": { name: "아루", role: "striker", representative: true },
      "20001": { name: "히나", role: "striker", representative: true },
    },
    ...data,
  };
  return render(createElement(RaidPortalScreen, props));
}

describe("RaidPortalScreen", () => {
  it("leads with the featured season and links its pages", () => {
    const markup = renderScreen();

    expect(markup).toContain("다음 시즌");
    expect(markup).toContain("페로로지라");
    expect(markup).toContain("총력전 #89");
    expect(markup).toContain("2일 후 시작");
    expect(markup).toContain('href="/raids/total-assault/89"');
    expect(markup).toContain('href="/raids/total-assault/89/ranks"');
    expect(markup).toContain('href="/raids/total-assault/89/videos"');
    expect(markup).toContain('href="/timelines?bossUid=boss-89&amp;terrain=street&amp;defenseType=special"');
    for (const label of ["통계", "편성", "영상", "공략"]) {
      expect(markup).toContain(label);
    }
  });

  it("shows relative times for running and upcoming seasons and periods for ended ones", () => {
    const markup = renderScreen();

    expect(markup).not.toContain("2026/12/15");
    expect(markup).toMatch(/16일 후 시작<span[^>]*>예상<\/span>/);
    expect(markup).toContain("2026/11/30 ~ 12/07");
    expect(markup).toContain("2025/12/28 ~ 2026/01/04");

    const running = renderScreen({ now: "2026-12-16T03:00:00.000Z" });
    expect(running).toContain("진행 중인 시즌");
    expect(running).toContain("6일 남음");
  });

  it("frames shares as platinum clears and never names the Japanese season or a ranker count", () => {
    const markup = renderScreen();

    expect(markup).toContain("플래티넘 클리어 난이도");
    expect(markup).toContain("15%");
    expect(markup).toContain("85%");
    expect(markup).toContain("플래티넘 기준");
    expect(markup).not.toContain("일본");
    expect(markup).not.toContain("20,000");
    expect(markup).not.toContain("2만");
  });

  it("lists every season with its group and count", () => {
    const markup = renderScreen();

    expect(markup).toContain("전체 시즌");
    expect(markup).toContain("4개 시즌");
    expect(markup).toContain("진행 중·예정");
    expect(markup).toContain("2026년");
    expect(markup).toContain("2025년");
    expect(markup).toContain('href="/raids/grand-assault/36"');
  });

  it("states a missing featured season and failed clears instead of empty boards", () => {
    const markup = renderScreen({ featuredSeasonKey: null, battles: [], battleStatus: "error" });

    expect(markup).toContain("현재 진행 중이거나 예정된 총력전·대결전이 없어요");
    expect(markup.match(/플래티넘 클리어 정보를 불러오지 못했어요/g)).toHaveLength(2);
    expect(markup).not.toContain("조건에 맞는 시즌이 없어요");
  });

  it("marks a partial clear load and a failed video load", () => {
    const markup = renderScreen({ battleStatus: "partial", featuredVideos: { videos: [], status: "error" } });

    expect(markup).toContain("일부 시즌의 플래티넘 클리어 정보를 불러오지 못했어요");
    expect(markup).toContain("공략 영상을 불러오지 못했어요");
  });

  it("shows the featured season's videos with a link to all of them", () => {
    const markup = renderScreen({ featuredVideos: { videos: [video], status: "ready" } });

    expect(markup).toContain("공략 영상");
    expect(markup).toContain("전체 보기");
    expect(markup).toContain("https://www.youtube.com/watch?v=video-id");
  });

  it("positions the video carousel so its sr-only names scroll inside it instead of widening the page", () => {
    const markup = renderScreen({ featuredVideos: { videos: [video], status: "ready" } });

    expect(markup).toMatch(/<ul class="relative grid snap-x /);
  });
});

describe("RaidPortalVideoCard", () => {
  it("shows the rank, the score, the party count and the first party", () => {
    const markup = render(
      createElement(RaidPortalVideoCard, {
        video,
        students: { "10001": { name: "아루", role: "striker", representative: true } },
        raidType: "total_assault",
      }),
    );

    expect(markup).toContain("최종 2위");
    expect(markup).toContain("51,234,567점");
    expect(markup).toContain("2파티");
    expect(markup).toContain("아루");
  });

  it("falls back to the rank hint", () => {
    expect(videoRankLabel({ rankHint: { rank: 1200 } })).toBe("최고 1,200위");
    expect(videoRankLabel({})).toBeNull();
  });
});

describe("RaidVideosScreen", () => {
  it("uses slash dates for published videos", () => {
    const markup = render(
      createElement(RaidVideosScreen, {
        videos: [
          {
            title: "공략 영상",
            channelTitle: "채널",
            youtubeId: "video-id",
            thumbnailUrl: "https://example.com/thumbnail.jpg",
            publishedAt: "2026-04-21T00:00:00.000Z",
          },
        ],
        hasMore: false,
        isLoading: false,
        loadingRef: createRef<HTMLDivElement>(),
        allStudents: {},
        recruitedStudentTiers: null,
        ranksPath: "/raids/total-assault/90/ranks",
        raidType: "total_assault",
      }),
    );

    expect(markup).toContain("2026/04/21");
  });
});
